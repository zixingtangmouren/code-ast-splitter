import { Injectable, NotFoundException } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { fetchStore } from 'src/common/fetch-store';

export class Task {
  status: 'running' | 'completed' | 'failed';
  taskNodes: TaskNode[];
  state: Record<string, any>;
}

export interface TaskNode {
  id: string;
  status: 'running' | 'completed' | 'failed';
  startTime?: number;
  endTime?: number;
  title: string;
  description: string;
  children?: TaskNode[];
  viewData?: any;
}

@Injectable()
export class TaskCenterService {
  private tasksMap: Map<string, Task> = new Map();

  createTask(): string {
    const taskId = randomUUID();
    this.tasksMap.set(taskId, {
      status: 'running',
      taskNodes: [],
      state: {},
    });
    return taskId;
  }

  checkTask(taskId: string): void {
    if (!this.tasksMap.has(taskId)) {
      throw new NotFoundException('任务不存在');
    }
  }

  checkTaskStatus(taskId: string) {
    const tasks = this.tasksMap.get(taskId);
    if (!tasks || tasks.status !== 'running') {
      return false;
    }

    return true;
  }

  closeTask(taskId: string, status: 'completed' | 'failed'): void {
    this.checkTask(taskId);

    const tasks = this.tasksMap.get(taskId);
    if (tasks) {
      tasks.status = status;
    }

    // 取消所有的 llm 请求
    fetchStore.abort(taskId);
  }

  getTaskState(taskId: string): any {
    const task = this.tasksMap.get(taskId);
    if (task) {
      return task.state;
    }

    throw new NotFoundException('任务不存在或未找到状态');
  }

  updateTaskState(taskId: string, state: Record<string, any>): void {
    const task = this.tasksMap.get(taskId);
    if (task) {
      Object.assign(task.state, state);
    }
  }

  getTask(taskId: string): Omit<Task, 'state'> | null {
    const tasks = this.tasksMap.get(taskId);
    if (tasks) {
      return {
        status: tasks.status,
        taskNodes: tasks.taskNodes,
      };
    }
    return null;
  }

  getTasks(): Task[] {
    return Array.from(this.tasksMap.values());
  }

  getTaskNode(taskId: string, nodeId: string): TaskNode | null {
    return this.findTaskById(
      this.tasksMap.get(taskId)?.taskNodes || [],
      nodeId,
    );
  }

  /**
   * 添加任务节点
   */
  addTaskNode(taskId: string, taskNode: TaskNode, parentId?: string): void {
    if (parentId) {
      // 如果有 parentId，则添加到父节点的 children 数组中
      const parentNode = this.findTaskById(
        this.tasksMap.get(taskId)?.taskNodes || [],
        parentId,
      );
      if (parentNode) {
        if (!parentNode.children) {
          parentNode.children = [];
        }
        parentNode.children.push(taskNode);
      } else {
        throw new Error(`父节点 ${parentId} 不存在`);
      }
    } else {
      // 如果没有 parentId，则添加到根级别
      this.tasksMap.get(taskId)!.taskNodes.push(taskNode);
    }
  }

  /**
   * 递归查找任务节点
   */
  private findTaskById(tasks: TaskNode[], id: string): TaskNode | null {
    for (const task of tasks) {
      if (task.id === id) {
        return task;
      }
      if (task.children) {
        const found = this.findTaskById(task.children, id);
        if (found) {
          return found;
        }
      }
    }
    return null;
  }

  /**
   * 递归合并任务节点
   * 只更新提供了值的字段，避免 undefined 覆盖已有数据
   */
  private mergeTaskNode(
    taskId: string,
    existing: TaskNode,
    incoming: Partial<TaskNode>,
  ): void {
    // 只更新提供了值的字段（跳过 undefined）
    if (incoming.status !== undefined) {
      existing.status = incoming.status;
    }
    if (incoming.title !== undefined) {
      existing.title = incoming.title;
    }
    if (incoming.description !== undefined) {
      existing.description = incoming.description;
    }
    if (incoming.startTime !== undefined) {
      existing.startTime = incoming.startTime;
    }
    if (incoming.endTime !== undefined) {
      existing.endTime = incoming.endTime;
    }
    if (incoming.viewData !== undefined) {
      existing.viewData = incoming.viewData;
    }

    // 处理子节点
    if (incoming.children) {
      if (!existing.children) {
        existing.children = [];
      }

      // 合并子节点
      for (const child of incoming.children) {
        const existingChild = this.findTaskById(
          this.tasksMap.get(taskId)?.taskNodes || [],
          child.id,
        );
        if (existingChild) {
          this.mergeTaskNode(taskId, existingChild, child);
        } else {
          existing.children.push(child);
        }
      }
    }
  }

  /**
   * 更新任务状态
   */
  updateTask(taskId: string, taskNode: Partial<TaskNode>): void {
    const existingTask = this.findTaskById(
      this.tasksMap.get(taskId)?.taskNodes || [],
      taskNode.id!,
    );
    if (existingTask) {
      this.mergeTaskNode(taskId, existingTask, taskNode);
    }
  }

  /**
   * 删除任务
   */
  public deleteTask(taskId: string): void {
    this.tasksMap.delete(taskId);
  }
}

import { BadRequestException, Controller, Get, Post } from '@nestjs/common';
import { TaskCenterService, Task } from './task-center.service';
import { ApiOperation, ApiResponse } from '@nestjs/swagger';
import { Param } from '@nestjs/common';

@Controller('task-center')
export class TaskCenterController {
  constructor(private readonly taskCenterService: TaskCenterService) {}

  @Get(':taskId')
  @ApiOperation({ summary: '获取所有任务' })
  @ApiResponse({ status: 200, description: '获取所有任务成功', type: Task })
  @ApiResponse({ status: 400, description: '获取所有任务失败' })
  getTask(@Param('taskId') taskId: string): Omit<Task, 'state'> | null {
    const tasks = this.taskCenterService.getTask(taskId);
    if (!tasks) {
      throw new BadRequestException('任务不存在');
    }
    return tasks;
  }

  @Get()
  @ApiOperation({ summary: '获取所有任务' })
  @ApiResponse({ status: 200, description: '获取所有任务成功' })
  @ApiResponse({ status: 400, description: '获取所有任务失败' })
  getTasks(): Task[] {
    return this.taskCenterService.getTasks();
  }

  @Post('stop/:taskId')
  @ApiOperation({ summary: '停止任务' })
  @ApiResponse({ status: 200, description: '停止任务成功' })
  @ApiResponse({ status: 400, description: '停止任务失败' })
  stopTask(@Param('taskId') taskId: string) {
    this.taskCenterService.closeTask(taskId, 'failed');
    return '任务已停止';
  }
}

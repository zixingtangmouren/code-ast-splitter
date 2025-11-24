import { Injectable } from '@nestjs/common';
import { CreateDocDto } from './dto/create-doc.dto';
import { UpdateDocDto } from './dto/update-doc.dto';
import { GitService } from 'src/git/git.service';
import { TaskCenterService } from 'src/task-center/task-center.service';
import { TASK_NODE_ID } from 'src/task-center/constants/task-node-id';

@Injectable()
export class DocsService {
  constructor(
    private readonly gitService: GitService,
    private readonly taskCenterService: TaskCenterService,
  ) {}

  create(createDocDto: CreateDocDto) {
    const { taskId } = createDocDto;

    // 立即返回 taskId，异步执行文档生成任务
    this.executeDocumentGeneration(taskId);
    return { taskId, message: '文档生成任务已启动' };
  }

  private async executeDocumentGeneration(taskId: string) {
    // 添加文档生成任务节点
    this.taskCenterService.addTaskNode(taskId, {
      id: TASK_NODE_ID.DOCUMENT_UPLOAD,
      status: 'running',
      startTime: Date.now(),
      title: '上传文档',
      description: '正在上传文档...',
    });

    try {
      const { packageName, documentList } =
        this.taskCenterService.getTaskState(taskId);

      if (!documentList || documentList.length === 0) {
        throw new Error('未找到组件文档数据');
      }

      // 过滤掉内容为空的文档
      const validDocuments = documentList.filter((doc) => {
        if (!doc.markdown || doc.markdown.trim() === '') {
          console.warn(`组件 ${doc.componentName} 的文档内容为空，将跳过上传`);
          return false;
        }
        return true;
      });

      if (validDocuments.length === 0) {
        throw new Error('所有组件文档内容均为空，无法上传');
      }

      await this.gitService.commitFilesToGitLab({
        branch: packageName,
        files: validDocuments.map((doc) => ({
          action: 'create',
          filePath: `${doc.componentName}.md`,
          content: doc.markdown,
        })),
        commitMessage: `上传 ${packageName} 包文档`,
      });

      this.taskCenterService.updateTask(taskId, {
        id: TASK_NODE_ID.DOCUMENT_UPLOAD,
        status: 'completed',
        endTime: Date.now(),
        description: '文档上传成功！',
      });

      this.taskCenterService.closeTask(taskId, 'completed');
    } catch (error) {
      this.taskCenterService.updateTask(taskId, {
        id: TASK_NODE_ID.DOCUMENT_UPLOAD,
        status: 'failed',
        endTime: Date.now(),
        description: `文档上传失败: ${error instanceof Error ? error.message : String(error)}`,
      });
      this.taskCenterService.closeTask(taskId, 'failed');
    }
  }

  async findAll() {
    const branches = await this.gitService.getAllBranches();
    return branches;
  }

  async findOne(id: string) {
    const files = await this.gitService.getBranchFiles(id);
    return files;
  }

  async findOneFile(id: string, name: string) {
    const content = await this.gitService.getFileContent(id, name + '.md');
    return content;
  }

  /**
   * 更新指定分支中的组件文档内容
   * @param updateDocDto 更新文档的DTO，包含包名（分支名）、组件名和新内容
   * @returns 更新结果信息
   */
  async update(updateDocDto: UpdateDocDto) {
    const { packageName, componentName, content } = updateDocDto;

    try {
      // 使用 GitService 的 commitFilesToGitLab 方法更新文件
      const result = await this.gitService.commitFilesToGitLab({
        branch: packageName,
        files: [
          {
            action: 'update',
            filePath: `${componentName}.md`,
            content: content,
          },
        ],
        commitMessage: `更新 ${componentName} 组件文档`,
      });

      return {
        success: true,
        message: `成功更新 ${packageName} 分支中的 ${componentName}.md 文件`,
        commitId: result.commitId,
      };
    } catch (error) {
      return {
        success: false,
        message: `更新文件失败: ${error.message}`,
      };
    }
  }

  remove(id: number) {
    return `This action removes a #${id} doc`;
  }
}

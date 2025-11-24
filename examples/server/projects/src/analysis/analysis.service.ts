import { Injectable } from '@nestjs/common';
import { PackagesAnalysisDto } from './dto/project-analysis.dto';
import { ComponentsAnalysisDto } from './dto/package-analysis.dto';
import { DocumentGenerateDto } from './dto/component-analysis.dto';
import {
  AgentService,
  PackagesAnalysisInput,
  DocumentGenerateInput,
  CollectReferenceInput,
} from 'src/agent/agent.service';
import { TaskCenterService } from 'src/task-center/task-center.service';
import { TASK_NODE_ID } from 'src/task-center/constants/task-node-id';

@Injectable()
export class AnalysisService {
  constructor(
    private readonly agentService: AgentService,
    private readonly taskCenterService: TaskCenterService,
  ) {}

  /**
   * 包分析:分析项目中所有可发布的包
   * @param packagesAnalysisDto 包分析参数
   * @returns taskId
   */
  packagesAnalysis(packagesAnalysisDto: PackagesAnalysisDto): string {
    const taskId = this.taskCenterService.createTask();
    const { gitUrl, branch, accessToken } = packagesAnalysisDto;

    // 启动异步任务
    this.executePackagesAnalysis(taskId, { gitUrl, branch, accessToken });

    return taskId;
  }

  /**
   * 执行包分析
   */
  private async executePackagesAnalysis(
    taskId: string,
    input: PackagesAnalysisInput,
  ) {
    const startTime = Date.now();

    this.taskCenterService.addTaskNode(taskId, {
      id: TASK_NODE_ID.PACKAGES_ANALYSIS,
      status: 'running',
      startTime,
      title: '包分析',
      description: '正在分析项目中的包...',
    });

    try {
      const { packages } = await this.agentService.packagesAnalysis(input);

      this.taskCenterService.updateTask(taskId, {
        id: TASK_NODE_ID.PACKAGES_ANALYSIS,
        status: 'completed',
        endTime: Date.now(),
        description: `包分析成功，共找到 ${packages.length} 个包`,
        viewData: packages.map((pkg) => ({
          name: pkg.name,
          type: pkg.type,
        })),
      });

      this.taskCenterService.updateTaskState(taskId, {
        ...input,
        packages,
      });
    } catch (error) {
      this.taskCenterService.updateTask(taskId, {
        id: TASK_NODE_ID.PACKAGES_ANALYSIS,
        status: 'failed',
        endTime: Date.now(),
        description: `包分析失败: ${error instanceof Error ? error.message : String(error)}`,
      });
      this.taskCenterService.closeTask(taskId, 'failed');
    }
  }

  /**
   * 组件分析:分析包中的组件及其相关文件
   * @param componentsAnalysisDto 组件分析参数
   */
  componentsAnalysis(componentsAnalysisDto: ComponentsAnalysisDto) {
    const { taskId, packageName } = componentsAnalysisDto;

    const { gitUrl, branch, accessToken, packages } =
      this.taskCenterService.getTaskState(taskId);

    const targetPackage = packages.find((pkg) => pkg.name === packageName);
    if (!targetPackage) {
      throw new Error(`未找到包: ${packageName}`);
    }

    // 启动异步任务
    this.executeComponentsAnalysis(taskId, {
      packageName: targetPackage.name,
      packageType: targetPackage.type,
      packagePath: targetPackage.path || '',
      gitUrl,
      branch,
      accessToken,
    });
  }

  /**
   * 执行组件分析
   */
  private async executeComponentsAnalysis(
    taskId: string,
    input: CollectReferenceInput,
  ) {
    const startTime = Date.now();

    this.taskCenterService.addTaskNode(taskId, {
      id: TASK_NODE_ID.COMPONENTS_ANALYSIS,
      status: 'running',
      startTime,
      title: '组件分析',
      description: `正在分析包 ${input.packageName} 中的组件...`,
    });

    try {
      const { components } = await this.agentService.collectReference(input);

      this.taskCenterService.updateTask(taskId, {
        id: TASK_NODE_ID.COMPONENTS_ANALYSIS,
        status: 'completed',
        endTime: Date.now(),
        description: `组件分析成功，共找到 ${components.length} 个组件`,
        viewData: components.map((comp) => ({
          name: comp.componentName,
        })),
      });

      this.taskCenterService.updateTaskState(taskId, {
        ...input,
        components,
      });
    } catch (error) {
      this.taskCenterService.updateTask(taskId, {
        id: TASK_NODE_ID.COMPONENTS_ANALYSIS,
        status: 'failed',
        endTime: Date.now(),
        description: `组件分析失败: ${error instanceof Error ? error.message : String(error)}`,
      });
      this.taskCenterService.closeTask(taskId, 'failed');
    }
  }

  /**
   * 文档生成:为指定组件生成文档
   * @param documentGenerateDto 文档生成参数
   * @returns 文档内容
   */
  documentGenerate(documentGenerateDto: DocumentGenerateDto) {
    const { taskId, componentName } = documentGenerateDto;

    // 获取组件分析阶段的数据
    const {
      packageName,
      packagePath,
      gitUrl,
      branch,
      accessToken,
      components,
    } = this.taskCenterService.getTaskState(taskId);

    const targetComponent = components.find(
      (comp) => comp.componentName === componentName,
    );
    if (!targetComponent) {
      throw new Error(`未找到组件: ${componentName}`);
    }

    // 启动异步任务
    this.executeDocumentGenerate(taskId, {
      packageName,
      packagePath,
      componentName: targetComponent.componentName,
      relatedFilePaths: targetComponent.reference,
      gitUrl,
      branch,
      accessToken,
    });
  }

  /**
   * 执行文档生成
   */
  private async executeDocumentGenerate(
    taskId: string,
    input: DocumentGenerateInput,
  ) {
    const startTime = Date.now();

    this.taskCenterService.addTaskNode(taskId, {
      id: `${TASK_NODE_ID.DOCUMENT_GENERATE}_${input.componentName}`,
      status: 'running',
      startTime,
      title: '文档生成',
      description: `正在为组件 ${input.componentName} 生成文档...`,
    });

    try {
      const { markdown } = await this.agentService.documentGenerate(input);

      this.taskCenterService.updateTask(taskId, {
        id: `${TASK_NODE_ID.DOCUMENT_GENERATE}_${input.componentName}`,
        status: 'completed',
        endTime: Date.now(),
        description: `组件 ${input.componentName} 文档生成成功`,
      });

      const originalDocumentList =
        this.taskCenterService.getTaskState(taskId).documentList || [];

      this.taskCenterService.updateTaskState(taskId, {
        documentList: [
          ...originalDocumentList,
          {
            componentName: input.componentName,
            markdown,
          },
        ],
      });
    } catch (error) {
      this.taskCenterService.updateTask(taskId, {
        id: `${TASK_NODE_ID.DOCUMENT_GENERATE}_${input.componentName}`,
        status: 'failed',
        endTime: Date.now(),
        description: `文档生成失败: ${error instanceof Error ? error.message : String(error)}`,
      });
      this.taskCenterService.closeTask(taskId, 'failed');
    }
  }
}

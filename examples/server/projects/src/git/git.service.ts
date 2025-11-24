import { Inject, Injectable } from '@nestjs/common';
import execa from 'execa';
import fs from 'fs';
import axios from 'axios';
import { EnvConfigs } from 'src/common/types/env-configs';
import { ConfigService } from '@nestjs/config';
import path from 'path';
import { randomUUID } from 'node:crypto';

/**
 * GitLab API 返回的项目信息接口
 */
interface GitLabProject {
  id: number;
  name: string;
  path: string;
  ssh_url_to_repo: string;
  http_url_to_repo: string;
  default_branch: string;
}

/**
 * GitLab 项目克隆配置接口
 */
export interface GitLabCloneOptions {
  /** 项目 ID 或者项目路径（namespace/project-name） */
  gitUrl: string;
  /** GitLab 个人访问令牌（Private Access Token） */
  accessToken: string;
  /** 分支名称，默认为主分支 */
  branch?: string;
  /** 临时目录 */
  repoDir: string;
}

/**
 * 通用 Git 仓库克隆配置接口（支持 GitHub 和 GitLab）
 */
export interface GitCloneOptions {
  /** Git 仓库 URL */
  gitUrl: string;
  /** 访问令牌（可选，公开仓库不需要） */
  accessToken?: string;
  /** 分支名称，默认为主分支 */
  branch?: string;
  /** 临时目录 */
  repoDir: string;
}

/**
 * GitLab 文件提交配置接口
 */
export interface GitLabCommitFileOptions {
  /** 项目 ID 或者项目路径（namespace/project-name） */
  projectId: string;
  /** GitLab 个人访问令牌（Private Access Token） */
  accessToken: string;
  /** 目标分支名称 */
  branch: string;
  /** 文件路径（相对于仓库根目录） */
  filePath: string;
  /** 文件内容 */
  content: string;
  /** 提交信息 */
  commitMessage: string;
  /** 基准分支（创建新分支时的来源分支），默认为主分支 */
  sourceBranch?: string;
}

/**
 * 文件操作类型
 */
export type FileAction = 'create' | 'update' | 'delete';

/**
 * 文件操作接口
 */
export interface FileOperation {
  /** 操作类型：create（创建）、update（更新）或 delete（删除） */
  action: FileAction;
  /** 文件路径（相对于仓库根目录） */
  filePath: string;
  /** 文件内容（delete 操作时不需要） */
  content?: string;
}

/**
 * GitLab 批量文件提交配置接口
 */
export interface GitLabCommitFilesOptions {
  /** 目标分支名称 */
  branch: string;
  /** 文件操作列表 */
  files: FileOperation[];
  /** 提交信息 */
  commitMessage: string;
  /** 基准分支（创建新分支时的来源分支），默认为主分支 */
  sourceBranch?: string;
}

/**
 * GitLab API 返回的分支信息接口
 */
interface GitLabBranch {
  name: string;
  commit: {
    id: string;
    short_id: string;
    title: string;
  };
}

/**
 * GitLab API 返回的文件树项接口
 */
interface GitLabTreeItem {
  id: string;
  name: string;
  type: 'tree' | 'blob';
  path: string;
  mode: string;
}

/**
 * GitLab API 返回的文件信息接口
 */
interface GitLabFileInfo {
  file_name: string;
  file_path: string;
  size: number;
  encoding: string;
  content: string;
  content_sha256: string;
  ref: string;
  blob_id: string;
  commit_id: string;
  last_commit_id: string;
}

@Injectable()
export class GitService {
  @Inject(ConfigService)
  private readonly configService: ConfigService<EnvConfigs>;

  /**
   * 向 GitLab 仓库提交文件
   * 1. 检测分支是否存在，不存在则创建
   * 2. 提交文件内容到指定分支
   *
   * @param options 提交配置选项
   * @returns 提交结果信息
   */
  async commitFileToGitLab(
    options: GitLabCommitFileOptions,
  ): Promise<{ success: boolean; commitId?: string; message: string }> {
    const {
      projectId,
      branch,
      filePath,
      content,
      commitMessage,
      sourceBranch,
    } = options;

    const accessToken = this.configService.get('GITLAB_ADMIN_TOKEN') as string;

    try {
      // 1. 获取项目信息（用于获取默认分支）
      const project = await this.getGitLabProject(projectId, accessToken);

      // 2. 检查目标分支是否存在
      const branchExists = await this.checkBranchExists(
        projectId,
        branch,
        accessToken,
      );

      // 3. 如果分支不存在，创建新分支
      if (!branchExists) {
        const baseBranch = sourceBranch || project.default_branch;
        await this.createBranch(projectId, branch, baseBranch, accessToken);
      }

      // 4. 提交文件
      const commitId = await this.commitFile(
        projectId,
        branch,
        filePath,
        content,
        commitMessage,
        accessToken,
      );

      return {
        success: true,
        commitId,
        message: `文件 ${filePath} 已成功提交到分支 ${branch}`,
      };
    } catch (error) {
      if (axios.isAxiosError(error)) {
        throw new Error(
          `提交文件失败: ${error.response?.status} ${error.response?.statusText} - ${JSON.stringify(error.response?.data)}`,
        );
      }
      throw new Error(`提交文件失败: ${error.message}`);
    }
  }

  /**
   * 批量向 GitLab 仓库提交多个文件
   * 1. 检测分支是否存在，不存在则创建
   * 2. 在一次提交中处理多个文件操作（创建、更新或删除）
   *
   * @param options 批量提交配置选项
   * @returns 提交结果信息
   */
  async commitFilesToGitLab(
    options: GitLabCommitFilesOptions,
  ): Promise<{ success: boolean; commitId?: string; message: string }> {
    const { branch, files, commitMessage, sourceBranch } = options;

    const accessToken = this.configService.get('GITLAB_ADMIN_TOKEN') as string;
    const projectId = this.configService.get('GITLAB_DOC_PROJECT_ID') as string;

    if (!files || files.length === 0) {
      throw new Error('文件列表不能为空');
    }

    try {
      // 1. 获取项目信息（用于获取默认分支）
      const project = await this.getGitLabProject(projectId, accessToken);

      // 2. 检查目标分支是否存在
      const branchExists = await this.checkBranchExists(
        projectId,
        branch,
        accessToken,
      );

      // 3. 如果分支不存在，创建新分支
      if (!branchExists) {
        const baseBranch = sourceBranch || project.default_branch;
        await this.createBranch(projectId, branch, baseBranch, accessToken);
      }

      // 4. 批量提交文件
      const commitId = await this.commitMultipleFiles(
        projectId,
        branch,
        files,
        commitMessage,
        accessToken,
      );

      return {
        success: true,
        commitId,
        message: `成功提交 ${files.length} 个文件到分支 ${branch}`,
      };
    } catch (error) {
      if (axios.isAxiosError(error)) {
        throw new Error(
          `批量提交文件失败: ${error.response?.status} ${error.response?.statusText} - ${JSON.stringify(error.response?.data)}`,
        );
      }
      throw new Error(`批量提交文件失败: ${error.message}`);
    }
  }

  /**
   * 获取 GitLab 仓库的所有分支名称
   *
   * @param projectId 项目 ID 或路径
   * @param accessToken 访问令牌
   * @returns 分支名称列表
   */
  async getAllBranches(): Promise<string[]> {
    const projectId = this.configService.get('GITLAB_DOC_PROJECT_ID') as string;
    const accessToken = this.configService.get('GITLAB_ADMIN_TOKEN') as string;

    const encodedProjectId = encodeURIComponent(projectId);
    const apiUrl = `${this.configService.get('GITLAB_URL') as string}/api/v4/projects/${encodedProjectId}/repository/branches`;

    const token =
      accessToken || (this.configService.get('GITLAB_ADMIN_TOKEN') as string);

    const headers: Record<string, string> = {
      'PRIVATE-TOKEN': token,
    };

    try {
      const response = await axios.get<GitLabBranch[]>(apiUrl, {
        headers,
        params: {
          per_page: 100, // 每页获取 100 个分支
        },
      });

      // 提取分支名称
      return response.data.map((branch) => branch.name);
    } catch (error) {
      if (axios.isAxiosError(error)) {
        throw new Error(
          `获取分支列表失败: ${error.response?.status} ${error.response?.statusText}`,
        );
      }
      throw error;
    }
  }

  /**
   * 获取指定分支的所有文件路径
   *
   * @param branch 分支名称
   * @param path 目录路径，默认为根目录
   * @returns 文件路径列表（仅包含文件，不包含目录）
   */
  async getBranchFiles(branch: string, path = ''): Promise<string[]> {
    const projectId = this.configService.get('GITLAB_DOC_PROJECT_ID') as string;
    const accessToken = this.configService.get('GITLAB_ADMIN_TOKEN') as string;

    const encodedProjectId = encodeURIComponent(projectId);
    const apiUrl = `${this.configService.get('GITLAB_URL') as string}/api/v4/projects/${encodedProjectId}/repository/tree`;

    const headers: Record<string, string> = {
      'PRIVATE-TOKEN': accessToken,
    };

    try {
      const response = await axios.get<GitLabTreeItem[]>(apiUrl, {
        headers,
        params: {
          ref: branch, // axios 会自动编码 params，不要手动编码
          path: path,
          recursive: true, // 递归获取所有子目录
          per_page: 100,
        },
      });

      // 只返回文件（type 为 'blob'），过滤掉目录（type 为 'tree'）
      return response.data
        .filter((item) => item.type === 'blob')
        .map((item) => item.path.replace(`.md`, ''));
    } catch (error) {
      if (axios.isAxiosError(error)) {
        throw new Error(
          `获取分支文件列表失败: ${error.response?.status} ${error.response?.statusText}`,
        );
      }
      throw error;
    }
  }

  /**
   * 获取指定分支中指定文件的内容
   *
   * @param branch 分支名称
   * @param filePath 文件路径（相对于仓库根目录）
   * @returns 文件内容字符串
   */
  async getFileContent(
    branch: string,
    filePath: string,
    from: 'mcp' | 'api' = 'api',
  ): Promise<string> {
    const projectId = this.configService.get('GITLAB_DOC_PROJECT_ID') as string;
    const accessToken = this.configService.get('GITLAB_ADMIN_TOKEN') as string;

    const encodedProjectId = encodeURIComponent(projectId);
    const encodedFilePath = encodeURIComponent(filePath);
    const apiUrl = `${this.configService.get('GITLAB_URL') as string}/api/v4/projects/${encodedProjectId}/repository/files/${encodedFilePath}/raw`;

    const headers: Record<string, string> = {
      'PRIVATE-TOKEN': accessToken,
    };

    try {
      const response = await axios.get<string>(apiUrl, {
        headers,
        params: {
          ref: branch, // axios 会自动编码 params，不要手动编码
        },
        // 获取原始文本内容
        responseType: 'text',
      });

      return response.data;
    } catch (error) {
      if (axios.isAxiosError(error)) {
        if (error.response?.status === 404) {
          throw new Error(
            `文件未找到: 分支 ${branch} 中不存在文件 ${filePath}`,
          );
        }
        throw new Error(
          `获取文件内容失败: ${error.response?.status} ${error.response?.statusText}`,
        );
      }
      throw error;
    }
  }

  /**
   * 检查分支是否存在
   *
   * @param projectId 项目 ID 或路径
   * @param branch 分支名称
   * @param accessToken 访问令牌
   * @returns 分支是否存在
   */
  private async checkBranchExists(
    projectId: string,
    branch: string,
    accessToken: string,
  ): Promise<boolean> {
    const encodedProjectId = encodeURIComponent(projectId);
    const encodedBranch = encodeURIComponent(branch);
    const apiUrl = `${this.configService.get('GITLAB_URL') as string}/api/v4/projects/${encodedProjectId}/repository/branches/${encodedBranch}`;

    const headers: Record<string, string> = {
      'PRIVATE-TOKEN': accessToken,
    };

    try {
      await axios.get<GitLabBranch>(apiUrl, { headers });
      return true;
    } catch (error) {
      if (axios.isAxiosError(error) && error.response?.status === 404) {
        return false;
      }
      throw error;
    }
  }

  /**
   * 创建新分支
   *
   * @param projectId 项目 ID 或路径
   * @param branch 新分支名称
   * @param sourceBranch 源分支名称
   * @param accessToken 访问令牌
   */
  private async createBranch(
    projectId: string,
    branch: string,
    sourceBranch: string,
    accessToken: string,
  ): Promise<void> {
    const encodedProjectId = encodeURIComponent(projectId);
    const apiUrl = `${this.configService.get('GITLAB_URL') as string}/api/v4/projects/${encodedProjectId}/repository/branches`;

    const headers: Record<string, string> = {
      'PRIVATE-TOKEN': accessToken,
      'Content-Type': 'application/json',
    };

    const data = {
      branch,
      ref: sourceBranch,
    };

    try {
      await axios.post<GitLabBranch>(apiUrl, data, { headers });
    } catch (error) {
      if (axios.isAxiosError(error)) {
        throw new Error(
          `创建分支失败: ${error.response?.status} ${error.response?.statusText}`,
        );
      }
      throw error;
    }
  }

  /**
   * 提交文件到 GitLab（创建或更新文件）
   *
   * @param projectId 项目 ID 或路径
   * @param branch 分支名称
   * @param filePath 文件路径
   * @param content 文件内容
   * @param commitMessage 提交信息
   * @param accessToken 访问令牌
   * @returns 提交的 commit ID
   */
  private async commitFile(
    projectId: string,
    branch: string,
    filePath: string,
    content: string,
    commitMessage: string,
    accessToken: string,
  ): Promise<string> {
    const encodedProjectId = encodeURIComponent(projectId);
    const encodedFilePath = encodeURIComponent(filePath);
    const apiUrl = `${this.configService.get('GITLAB_URL') as string}/api/v4/projects/${encodedProjectId}/repository/files/${encodedFilePath}`;

    const headers: Record<string, string> = {
      'PRIVATE-TOKEN': accessToken,
      'Content-Type': 'application/json',
    };

    // 首先尝试创建文件
    const createData = {
      branch,
      content,
      commit_message: commitMessage,
      encoding: 'text',
    };

    try {
      const response = await axios.post(apiUrl, createData, { headers });
      return response.data.commit_id;
    } catch (error) {
      // 如果文件已存在（400 错误），则尝试更新
      if (axios.isAxiosError(error) && error.response?.status === 400) {
        const updateData = {
          branch,
          content,
          commit_message: commitMessage,
          encoding: 'text',
        };

        try {
          const response = await axios.put(apiUrl, updateData, { headers });
          return response.data.commit_id;
        } catch (updateError) {
          if (axios.isAxiosError(updateError)) {
            throw new Error(
              `更新文件失败: ${updateError.response?.status} ${updateError.response?.statusText}`,
            );
          }
          throw updateError;
        }
      }

      if (axios.isAxiosError(error)) {
        throw new Error(
          `提交文件失败: ${error.response?.status} ${error.response?.statusText}`,
        );
      }
      throw error;
    }
  }

  /**
   * 批量提交多个文件到 GitLab（在一次 commit 中完成）
   * 使用 GitLab Commits API 在一次提交中处理多个文件操作
   *
   * @param projectId 项目 ID 或路径
   * @param branch 分支名称
   * @param files 文件操作列表
   * @param commitMessage 提交信息
   * @param accessToken 访问令牌
   * @returns 提交的 commit ID
   */
  private async commitMultipleFiles(
    projectId: string,
    branch: string,
    files: FileOperation[],
    commitMessage: string,
    accessToken: string,
  ): Promise<string> {
    const encodedProjectId = encodeURIComponent(projectId);
    const apiUrl = `${this.configService.get('GITLAB_URL') as string}/api/v4/projects/${encodedProjectId}/repository/commits`;

    const headers: Record<string, string> = {
      'PRIVATE-TOKEN': accessToken,
      'Content-Type': 'application/json',
    };

    // 构建 GitLab Commits API 所需的 actions 数组
    const actions = files.map((file) => {
      const action: any = {
        action: file.action,
        file_path: file.filePath,
      };

      // 对于 create 和 update 操作，需要提供内容
      if (file.action !== 'delete') {
        if (!file.content) {
          throw new Error(
            `文件 ${file.filePath} 的操作为 ${file.action}，但未提供内容`,
          );
        }
        action.content = file.content;
        action.encoding = 'text';
      }

      return action;
    });

    const data = {
      branch,
      commit_message: commitMessage,
      actions,
    };

    try {
      const response = await axios.post(apiUrl, data, { headers });
      return response.data.id;
    } catch (error) {
      if (axios.isAxiosError(error)) {
        throw new Error(
          `批量提交文件失败: ${error.response?.status} ${error.response?.statusText} - ${JSON.stringify(error.response?.data)}`,
        );
      }
      throw error;
    }
  }

  /**
   * 通用 Git 仓库克隆方法（支持 GitHub 和 GitLab）
   *
   * @param options 克隆配置选项
   * @returns 克隆结果
   */
  async cloneGitRepo(
    options: GitCloneOptions,
  ): Promise<{ success: boolean; repoDir: string }> {
    const { gitUrl, accessToken, branch, repoDir } = options;

    // 判断是 GitHub 还是 GitLab
    const isGitHub = this.isGitHubUrl(gitUrl);

    if (isGitHub) {
      return this.cloneGitHubRepo({ gitUrl, accessToken, branch, repoDir });
    } else {
      // GitLab 需要 accessToken
      if (!accessToken) {
        throw new Error('GitLab 仓库需要提供 accessToken');
      }
      return this.cloneGitLabRepo({ gitUrl, accessToken, branch, repoDir });
    }
  }

  /**
   * 判断是否为 GitHub URL
   *
   * @param gitUrl Git 仓库 URL
   * @returns 是否为 GitHub URL
   */
  private isGitHubUrl(gitUrl: string): boolean {
    return gitUrl.includes('github.com') || gitUrl.includes('github.io');
  }

  /**
   * 克隆 GitHub 仓库（支持公开和私有仓库）
   *
   * @param options 克隆配置选项
   * @returns 克隆结果
   */
  async cloneGitHubRepo(
    options: GitCloneOptions,
  ): Promise<{ success: boolean; repoDir: string }> {
    const { gitUrl, accessToken, branch, repoDir } = options;

    let repoUrl = gitUrl;

    // 如果提供了 access token，将 token 嵌入到 URL 中（用于私有仓库）
    if (accessToken) {
      // 处理不同格式的 GitHub URL
      if (gitUrl.startsWith('https://')) {
        // HTTPS 格式：https://github.com/user/repo.git
        repoUrl = gitUrl.replace('https://', `https://${accessToken}@`);
      } else if (gitUrl.startsWith('git@')) {
        // SSH 格式转换为 HTTPS：git@github.com:user/repo.git -> https://token@github.com/user/repo.git
        repoUrl = gitUrl
          .replace('git@', `https://${accessToken}@`)
          .replace('.com:', '.com/');
      }
    }

    // 确保目标目录存在
    if (!fs.existsSync(repoDir)) {
      fs.mkdirSync(repoDir, { recursive: true });
    }

    // 执行 git clone 命令
    const cloneArgs = ['clone'];

    // 如果指定了分支，添加 --branch 参数
    if (branch) {
      cloneArgs.push('--branch', branch);
    }

    cloneArgs.push(repoUrl, repoDir);

    try {
      await execa('git', cloneArgs);
      return { success: true, repoDir };
    } catch (error) {
      throw new Error(`克隆 GitHub 仓库失败: ${error.message}`);
    }
  }

  /**
   * 克隆 GitLab 仓库
   *
   * @param options 克隆配置选项
   * @returns 克隆结果
   */
  async cloneGitLabRepo(
    options: GitLabCloneOptions,
  ): Promise<{ success: boolean; repoDir: string }> {
    const { gitUrl, accessToken, branch, repoDir } = options;
    const projectId = this.getRepoName(gitUrl);

    // 1. 通过 API 获取项目信息
    const project = await this.getGitLabProject(projectId, accessToken);

    let repoUrl = project.http_url_to_repo;
    // 如果使用 HTTP 方式并且提供了 access token，将 token 嵌入到 URL 中
    if (accessToken) {
      // 将 token 嵌入 URL：https://oauth2:TOKEN@gitlab.com/...
      repoUrl = repoUrl.replace('https://', `https://oauth2:${accessToken}@`);
    }

    // 3. 确保目标目录存在
    if (!fs.existsSync(repoDir)) {
      fs.mkdirSync(repoDir, { recursive: true });
    }

    // 4. 执行 git clone 命令
    const cloneArgs = ['clone'];

    // 如果指定了分支，添加 --branch 参数
    if (branch) {
      cloneArgs.push('--branch', branch);
    } else if (project.default_branch) {
      cloneArgs.push('--branch', project.default_branch);
    }

    cloneArgs.push(repoUrl, repoDir);

    await execa('git', cloneArgs);
    return { success: true, repoDir };
  }

  /**
   * 通过 GitLab API 获取项目信息
   *
   * @param gitlabUrl GitLab 实例 URL
   * @param projectId 项目 ID 或路径
   * @param accessToken 访问令牌
   * @returns 项目信息
   */
  private async getGitLabProject(
    projectId: string | number,
    accessToken?: string,
  ): Promise<GitLabProject> {
    // 对项目 ID 进行 URL 编码（如果是路径形式，例如 namespace/project）
    const encodedProjectId =
      typeof projectId === 'string' ? encodeURIComponent(projectId) : projectId;

    const apiUrl = `${this.configService.get('GITLAB_URL') as string}/api/v4/projects/${encodedProjectId}`;

    const headers: Record<string, string> = {};
    if (accessToken) {
      headers['PRIVATE-TOKEN'] = accessToken;
    }

    try {
      const response = await axios.get<GitLabProject>(apiUrl, { headers });
      return response.data;
    } catch (error) {
      if (axios.isAxiosError(error)) {
        throw new Error(
          `获取 GitLab 项目信息失败: ${error.response?.status} ${error.response?.statusText}`,
        );
      }
      throw error;
    }
  }

  private getRepoName(gitUrl: string): string {
    if (!gitUrl || typeof gitUrl !== 'string') {
      throw new Error('Git URL 不能为空');
    }

    const url = gitUrl.trim();

    // 移除 .git 后缀
    const urlWithoutGit = url.endsWith('.git') ? url.slice(0, -4) : url;

    let repoPath: string;

    // 处理 SSH 格式: git@host:path
    if (urlWithoutGit.includes('@') && urlWithoutGit.includes(':')) {
      const colonIndex = urlWithoutGit.lastIndexOf(':');
      repoPath = urlWithoutGit.substring(colonIndex + 1);
    }
    // 处理 HTTPS 格式: https://host/path
    else if (
      urlWithoutGit.startsWith('http://') ||
      urlWithoutGit.startsWith('https://')
    ) {
      const protocolEndIndex = urlWithoutGit.indexOf('://') + 3;
      const pathStartIndex = urlWithoutGit.indexOf('/', protocolEndIndex);

      if (pathStartIndex === -1) {
        throw new Error('无效的 Git URL 格式');
      }

      repoPath = urlWithoutGit.substring(pathStartIndex + 1);
    } else {
      throw new Error('不支持的 Git URL 格式');
    }

    // 移除可能的前导和尾随斜杠
    repoPath = repoPath.replace(/^\/+|\/+$/g, '');

    if (!repoPath) {
      throw new Error('无法从 URL 中提取仓库路径');
    }

    return repoPath;
  }
}

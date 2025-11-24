import { Injectable } from '@nestjs/common';
import { exec } from 'child_process';
import { promisify } from 'util';
import * as path from 'path';
import * as fs from 'fs/promises';
import { AppLoggerService } from '../common/logger/logger.service';

const execAsync = promisify(exec);

@Injectable()
export class GitService {
  constructor(private readonly logger: AppLoggerService) {}
  /**
   * 克隆 GitLab 仓库到本地
   * @param repoUrl 仓库的 URL（支持 HTTPS 和 SSH）
   * @param branch 要克隆的分支（默认为 'main'）
   * @param accessToken 访问令牌（用于私有仓库的 HTTPS 克隆）
   * @returns 返回克隆后的仓库完整绝对路径
   */
  async gitclone(
    repoUrl: string,
    branch: string = 'main',
    accessToken?: string,
  ): Promise<string> {
    // 获取当前工作目录
    const currentDir = process.cwd();
    const reposDir = path.join(currentDir, 'repos');

    // 确保 repos 目录存在
    try {
      await fs.mkdir(reposDir, { recursive: true });
    } catch (error) {
      const errorMessage =
        error instanceof Error ? error.message : String(error);
      throw new Error(`无法创建目录 ${reposDir}: ${errorMessage}`);
    }

    // 从 URL 中提取仓库名称
    const repoName = this.extractRepoName(repoUrl);
    // 先使用临时目录名进行克隆，稍后根据 commit hash 重命名
    const tempTargetPath = path.join(reposDir, `${repoName}_${branch}_temp`);

    // 构建克隆 URL
    let cloneUrl = repoUrl;
    let useSshOptions = false;

    // 如果提供了 accessToken，优先将 SSH URL 转换为 HTTPS URL
    if (accessToken) {
      if (repoUrl.startsWith('https://')) {
        // HTTPS URL：注入访问令牌
        // 格式: https://oauth2:token@gitlab.com/user/repo.git
        try {
          const url = new URL(repoUrl);
          url.username = 'oauth2';
          url.password = accessToken;
          cloneUrl = url.toString();
        } catch (error) {
          const errorMessage =
            error instanceof Error ? error.message : String(error);
          this.logger.warn(
            `无法解析 HTTPS URL，使用原始 URL: ${errorMessage}`,
            'Git',
          );
        }
      } else if (repoUrl.includes('@') && repoUrl.includes(':')) {
        // SSH URL：转换为 HTTPS URL
        // 格式: git@gitlab.com:user/repo.git -> https://gitlab.com/user/repo.git
        try {
          const sshMatch = repoUrl.match(/^git@([^:]+):(.+)$/);
          if (sshMatch) {
            const [, host, path] = sshMatch;
            cloneUrl = `https://${host}/${path}`;
            // 注入访问令牌
            const url = new URL(cloneUrl);
            url.username = 'oauth2';
            url.password = accessToken;
            cloneUrl = url.toString();
            this.logger.log(
              `已将 SSH URL 转换为 HTTPS URL: ${repoUrl} -> ${cloneUrl.replace(/oauth2:[^@]+@/, 'oauth2:***@')}`,
              'Git',
            );
          }
        } catch (error) {
          const errorMessage =
            error instanceof Error ? error.message : String(error);
          this.logger.warn(
            `无法将 SSH URL 转换为 HTTPS URL，将使用 SSH 配置: ${errorMessage}`,
            'Git',
          );
          useSshOptions = true;
        }
      }
    } else if (repoUrl.includes('@') && repoUrl.includes(':')) {
      // SSH URL 但没有 accessToken，需要配置 SSH 选项
      useSshOptions = true;
    }

    // 执行 git clone 命令
    try {
      const cloneCommand = `git clone -b ${branch} --single-branch --depth 1 "${cloneUrl}" "${tempTargetPath}"`;
      this.logger.log(`正在克隆仓库: ${repoUrl} (分支: ${branch})`, 'Git');

      // 配置 Git 环境变量
      const env: NodeJS.ProcessEnv = { ...process.env };

      if (useSshOptions) {
        // 配置 SSH 选项以跳过主机密钥验证（用于自动化环境）
        // 注意：这降低了安全性，但在容器/自动化环境中是常见的做法
        env.GIT_SSH_COMMAND =
          'ssh -o StrictHostKeyChecking=no -o UserKnownHostsFile=/dev/null';
        this.logger.log('使用 SSH 配置跳过主机密钥验证', 'Git');
      }

      const { stderr } = await execAsync(cloneCommand, { env });
      if (stderr && !stderr.includes('Cloning into')) {
        this.logger.warn(`Git 警告: ${stderr}`, 'Git');
      }
      this.logger.log(`仓库克隆成功: ${tempTargetPath}`, 'Git');

      // 获取最后一次 commit hash
      const { stdout: commitHash } = await execAsync('git rev-parse HEAD', {
        cwd: tempTargetPath,
        env,
      });
      const commitHashTrimmed = commitHash.trim();

      // 构建新的目录名：项目_分支_commit
      const finalDirName = `${repoName}_${branch}_${commitHashTrimmed}`;
      const finalTargetPath = path.join(reposDir, finalDirName);

      // 重命名目录
      await fs.rename(tempTargetPath, finalTargetPath);
      this.logger.log(`目录已重命名为: ${finalDirName}`, 'Git');

      // 删除 .git 目录
      const gitDir = path.join(finalTargetPath, '.git');
      await fs.rm(gitDir, { recursive: true, force: true });
      this.logger.log(`已删除 .git 目录`, 'Git');

      return path.resolve(finalTargetPath);
    } catch (error) {
      // 如果克隆失败，检查是否是分支不存在的问题
      const errorMessage =
        error instanceof Error ? error.message : String(error);

      // 检查错误信息中是否包含分支不存在的提示
      if (
        errorMessage.includes('Remote branch') &&
        errorMessage.includes('not found')
      ) {
        // 尝试获取远程分支列表
        try {
          this.logger.log(
            `分支 ${branch} 不存在，正在获取远程分支列表...`,
            'Git',
          );
          const lsRemoteCommand = `git ls-remote --heads "${cloneUrl}"`;
          const env: NodeJS.ProcessEnv = { ...process.env };
          if (useSshOptions) {
            env.GIT_SSH_COMMAND =
              'ssh -o StrictHostKeyChecking=no -o UserKnownHostsFile=/dev/null';
          }
          const { stdout } = await execAsync(lsRemoteCommand, { env });
          const branches = stdout
            .split('\n')
            .filter((line) => line.trim())
            .map((line) => {
              const match = line.match(/refs\/heads\/(.+)$/);
              return match ? match[1] : null;
            })
            .filter((b): b is string => b !== null);

          if (branches.length > 0) {
            throw new Error(
              `分支 "${branch}" 不存在。可用的分支有: ${branches.join(', ')}。请使用正确的分支名称重试。`,
            );
          } else {
            throw new Error(
              `分支 "${branch}" 不存在，且无法获取远程分支列表。请检查仓库 URL 和访问权限。`,
            );
          }
        } catch (lsError) {
          // 如果获取分支列表也失败，返回原始错误
          const lsErrorMessage =
            lsError instanceof Error ? lsError.message : String(lsError);
          // 如果错误信息已经包含分支列表，直接抛出
          if (lsErrorMessage.includes('可用的分支有')) {
            throw lsError;
          }
          // 否则返回更详细的错误信息
          throw new Error(
            `克隆仓库失败: ${errorMessage}。无法获取远程分支列表: ${lsErrorMessage}`,
          );
        }
      }

      // 如果克隆失败，清理可能创建的目录
      try {
        await fs.rm(tempTargetPath, { recursive: true, force: true });
      } catch {
        // 忽略清理错误
      }
      throw new Error(`克隆仓库失败: ${errorMessage}`);
    }
  }

  /**
   * 获取远程仓库指定分支的最新 commit hash
   * @param repoUrl 仓库的 URL（支持 HTTPS 和 SSH）
   * @param branch 分支名
   * @param accessToken 访问令牌（用于私有仓库的 HTTPS 克隆）
   * @returns commit hash
   */
  async getRemoteCommitHash(
    repoUrl: string,
    branch: string = 'main',
    accessToken?: string,
  ): Promise<string> {
    // 构建克隆 URL
    let cloneUrl = repoUrl;
    let useSshOptions = false;

    // 如果提供了 accessToken，优先将 SSH URL 转换为 HTTPS URL
    if (accessToken) {
      if (repoUrl.startsWith('https://')) {
        // HTTPS URL：注入访问令牌
        try {
          const url = new URL(repoUrl);
          url.username = 'oauth2';
          url.password = accessToken;
          cloneUrl = url.toString();
        } catch (error) {
          const errorMessage =
            error instanceof Error ? error.message : String(error);
          this.logger.warn(
            `无法解析 HTTPS URL，使用原始 URL: ${errorMessage}`,
            'Git',
          );
        }
      } else if (repoUrl.includes('@') && repoUrl.includes(':')) {
        // SSH URL：转换为 HTTPS URL
        try {
          const sshMatch = repoUrl.match(/^git@([^:]+):(.+)$/);
          if (sshMatch) {
            const [, host, path] = sshMatch;
            cloneUrl = `https://${host}/${path}`;
            // 注入访问令牌
            const url = new URL(cloneUrl);
            url.username = 'oauth2';
            url.password = accessToken;
            cloneUrl = url.toString();
          }
        } catch (error) {
          const errorMessage =
            error instanceof Error ? error.message : String(error);
          this.logger.warn(
            `无法将 SSH URL 转换为 HTTPS URL，将使用 SSH 配置: ${errorMessage}`,
            'Git',
          );
          useSshOptions = true;
        }
      }
    } else if (repoUrl.includes('@') && repoUrl.includes(':')) {
      // SSH URL 但没有 accessToken，需要配置 SSH 选项
      useSshOptions = true;
    }

    // 执行 git ls-remote 命令
    try {
      const lsRemoteCommand = `git ls-remote --heads "${cloneUrl}" refs/heads/${branch}`;
      const env: NodeJS.ProcessEnv = { ...process.env };
      if (useSshOptions) {
        env.GIT_SSH_COMMAND =
          'ssh -o StrictHostKeyChecking=no -o UserKnownHostsFile=/dev/null';
      }

      const { stdout } = await execAsync(lsRemoteCommand, { env });
      const lines = stdout.split('\n').filter((line) => line.trim());
      if (lines.length === 0) {
        throw new Error(`分支 ${branch} 不存在或无法访问`);
      }

      // 提取 commit hash（第一行的前 40 个字符）
      const commitHash = lines[0].split(/\s+/)[0];
      if (!commitHash || commitHash.length !== 40) {
        throw new Error(`无法解析 commit hash: ${lines[0]}`);
      }

      return commitHash;
    } catch (error) {
      const errorMessage =
        error instanceof Error ? error.message : String(error);
      throw new Error(`获取远程 commit hash 失败: ${errorMessage}`);
    }
  }

  /**
   * 从 Git URL 中提取仓库名称
   * @param repoUrl 仓库 URL
   * @returns 仓库名称
   */
  private extractRepoName(repoUrl: string): string {
    // 移除末尾的 .git（如果存在）
    let name = repoUrl.replace(/\.git$/, '');

    // 提取路径的最后一部分作为仓库名称
    // 支持格式:
    // - https://gitlab.com/user/repo.git
    // - git@gitlab.com:user/repo.git
    // - https://gitlab.com/user/repo
    // - git@gitlab.com:user/repo

    if (name.includes('://')) {
      // HTTPS URL
      const url = new URL(name);
      const parts = url.pathname.split('/').filter(Boolean);
      name = parts[parts.length - 1] || 'repository';
    } else if (name.includes('@') && name.includes(':')) {
      // SSH URL (git@gitlab.com:user/repo.git)
      const parts = name.split(':');
      const pathParts = parts[parts.length - 1].split('/');
      name = pathParts[pathParts.length - 1] || 'repository';
    } else {
      // 其他格式，尝试提取最后一部分
      const parts = name.split('/');
      name = parts[parts.length - 1] || 'repository';
    }

    return name;
  }
}

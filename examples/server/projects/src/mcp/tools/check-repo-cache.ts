import { z } from 'zod';
import * as path from 'path';
import * as fs from 'fs/promises';
import { GitService } from '../../git/git.service';
import { AppLoggerService } from '../../common/logger/logger.service';

export const toolName = 'check_repo_cache';

export const checkRepoCacheInputSchema = z.object({
  branch: z.string().describe('仓库的分支'),
  repoUrl: z
    .string()
    .refine(
      (url) => {
        // 支持 HTTPS/HTTP URL 格式
        if (url.includes('://')) {
          try {
            new URL(url);
            return true;
          } catch {
            return false;
          }
        }
        // 支持 SSH URL 格式 (git@host:path/repo.git)
        if (url.includes('@') && url.includes(':')) {
          // SSH URL 格式: git@host:path/repo.git
          const parts = url.split(':');
          if (parts.length >= 2) {
            const hostPart = parts[0];
            const pathPart = parts.slice(1).join(':');
            // 检查 host 部分包含 @，path 部分不为空
            return (
              hostPart.includes('@') &&
              hostPart.split('@').length === 2 &&
              pathPart.length > 0
            );
          }
          return false;
        }
        return false;
      },
      {
        message:
          '必须是有效的 Git URL（支持 HTTPS/HTTP 格式如 https://gitlab.com/user/repo.git，或 SSH 格式如 git@gitlab.com:user/repo.git）',
      },
    )
    .describe('仓库的 URL（支持 HTTPS/HTTP 和 SSH 格式）'),
  accessToken: z.string().describe('仓库的访问令牌'),
});

export const toolDescription =
  '检测当前 Git 仓库是否已经在服务器缓存，如果没有则会自动进行缓存，并返回仓库的绝对路径。' +
  '注意，在使用 read_text_file、directory_tree、search_files、get_file_info、grep 工具前，需要确保已经调用过该工具并获取了仓库的绝对路径。';

/**
 * 从 Git URL 中提取仓库名称
 */
function extractRepoName(repoUrl: string): string {
  // 移除末尾的 .git（如果存在）
  let name = repoUrl.replace(/\.git$/, '');

  // 提取路径的最后一部分作为仓库名称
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

/**
 * 查找匹配的仓库目录
 */
async function findRepoPath(
  repoUrl: string,
  branch: string,
): Promise<string | null> {
  const currentDir = process.cwd();
  const reposDir = path.join(currentDir, 'repos');
  const repoName = extractRepoName(repoUrl);
  const prefix = `${repoName}_${branch}_`;

  try {
    const entries = await fs.readdir(reposDir, { withFileTypes: true });
    for (const entry of entries) {
      if (entry.isDirectory() && entry.name.startsWith(prefix)) {
        return path.resolve(path.join(reposDir, entry.name));
      }
    }
  } catch {
    // 目录不存在或无法读取
  }
  return null;
}

/**
 * 从目录名中解析 commit hash
 * 目录名格式：项目_分支_commit
 */
function getLocalCommitHash(
  dirName: string,
  repoName: string,
  branch: string,
): string | null {
  const prefix = `${repoName}_${branch}_`;
  if (!dirName.startsWith(prefix)) {
    return null;
  }
  const commitHash = dirName.substring(prefix.length);
  // 验证 commit hash 格式（40 个字符的十六进制字符串）
  if (commitHash.length === 40 && /^[0-9a-f]{40}$/i.test(commitHash)) {
    return commitHash;
  }
  return null;
}

/**
 * 创建函数工厂，用于生成依赖注入的 func
 */
export function createCheckRepoCacheFunc(
  gitService: GitService,
  logger: AppLoggerService,
) {
  return async (args: z.infer<typeof checkRepoCacheInputSchema>) => {
    const { branch, repoUrl, accessToken } = args;
    try {
      const repoName = extractRepoName(repoUrl);

      // 查找匹配的仓库目录
      const existingRepoPath = await findRepoPath(repoUrl, branch);

      if (existingRepoPath) {
        // 从目录名解析 commit hash
        const dirName = path.basename(existingRepoPath);
        const localCommitHash = getLocalCommitHash(dirName, repoName, branch);

        if (localCommitHash) {
          // 获取远程仓库的最新 commit hash
          try {
            const remoteCommitHash: string =
              await gitService.getRemoteCommitHash(
                repoUrl,
                branch,
                accessToken,
              );

            // 比较本地和远程的 commit hash
            if (localCommitHash === remoteCommitHash) {
              logger.log(
                `仓库缓存已存在且是最新的：分支 ${branch}，仓库 ${repoUrl}，路径 ${existingRepoPath}`,
                'MCP',
              );
              return {
                content: [
                  {
                    type: 'text' as const,
                    text: JSON.stringify({ path: existingRepoPath }),
                  },
                ],
              };
            } else {
              const localShort = localCommitHash.substring(0, 7);
              const remoteShort = remoteCommitHash.substring(0, 7);
              logger.log(
                `仓库缓存已过期：本地 commit ${localShort}，远程 commit ${remoteShort}，需要重新下载`,
                'MCP',
              );
              // 删除旧目录
              await fs.rm(existingRepoPath, {
                recursive: true,
                force: true,
              });
            }
          } catch (error) {
            const errorMessage =
              error instanceof Error ? error.message : String(error);
            logger.warn(
              `无法获取远程 commit hash，使用现有缓存: ${errorMessage}`,
              'MCP',
            );
            // 如果无法获取远程 commit hash，使用现有缓存
            return {
              content: [
                {
                  type: 'text' as const,
                  text: JSON.stringify({ path: existingRepoPath }),
                },
              ],
            };
          }
        } else {
          // 无法解析 commit hash，删除旧目录并重新下载
          logger.log(
            `无法解析目录名中的 commit hash，删除旧目录并重新下载`,
            'MCP',
          );
          await fs.rm(existingRepoPath, {
            recursive: true,
            force: true,
          });
        }
      }

      // 仓库不存在或需要更新，调用 gitclone 进行克隆
      logger.log(
        `仓库缓存不存在或需要更新，开始克隆：分支 ${branch}，仓库 ${repoUrl}`,
        'MCP',
      );
      const clonedPath = await gitService.gitclone(
        repoUrl,
        branch,
        accessToken,
      );
      return {
        content: [
          {
            type: 'text' as const,
            text: JSON.stringify({ path: clonedPath }),
          },
        ],
      };
    } catch (error) {
      const errorMessage =
        error instanceof Error ? error.message : String(error);
      throw new Error(`检查仓库缓存失败: ${errorMessage}`);
    }
  };
}

export default {
  toolName,
  toolDescription,
  checkRepoCacheInputSchema,
  createCheckRepoCacheFunc,
};

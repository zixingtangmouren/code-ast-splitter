import fs from 'fs/promises';
import path from 'path';
import { PathHelpers } from './filesystem-helpers';

/**
 * 路径验证器类
 * 负责检查路径是否在允许的目录范围内，防止路径遍历攻击
 */
export class PathValidator {
  private allowedDirectories: string[];

  constructor(allowedDirectories: string[]) {
    this.allowedDirectories = Array.isArray(allowedDirectories)
      ? allowedDirectories
      : [];
  }

  /**
   * 检查路径是否在允许的目录范围内
   */
  isPathWithinAllowedDirectories(absolutePath: string): boolean {
    // Type validation
    if (
      typeof absolutePath !== 'string' ||
      !Array.isArray(this.allowedDirectories)
    ) {
      return false;
    }

    // Reject empty inputs
    if (!absolutePath || this.allowedDirectories.length === 0) {
      return false;
    }

    // Reject null bytes (forbidden in paths)
    if (absolutePath.includes('\x00')) {
      return false;
    }

    // Normalize the input path
    let normalizedPath: string;
    try {
      normalizedPath = path.resolve(path.normalize(absolutePath));
    } catch {
      return false;
    }

    // Verify it's absolute after normalization
    if (!path.isAbsolute(normalizedPath)) {
      throw new Error('Path must be absolute after normalization');
    }

    // Check against each allowed directory
    return this.allowedDirectories.some((dir) => {
      if (typeof dir !== 'string' || !dir) {
        return false;
      }

      // Reject null bytes in allowed dirs
      if (dir.includes('\x00')) {
        return false;
      }

      // Normalize the allowed directory
      let normalizedDir: string;
      try {
        normalizedDir = path.resolve(path.normalize(dir));
      } catch {
        return false;
      }

      // Verify allowed directory is absolute after normalization
      if (!path.isAbsolute(normalizedDir)) {
        throw new Error(
          'Allowed directories must be absolute paths after normalization',
        );
      }

      // Check if normalizedPath is within normalizedDir
      if (normalizedPath === normalizedDir) {
        return true;
      }

      // Special case for root directory to avoid double slash
      if (normalizedDir === path.sep) {
        return normalizedPath.startsWith(path.sep);
      }

      // On Windows, also check for drive root (e.g., "C:\\")
      if (path.sep === '\\' && normalizedDir.match(/^[A-Za-z]:\\?$/)) {
        const dirDrive = normalizedDir.charAt(0).toLowerCase();
        const pathDrive = normalizedPath.charAt(0).toLowerCase();
        return (
          pathDrive === dirDrive &&
          normalizedPath.startsWith(normalizedDir.replace(/\\?$/, '\\'))
        );
      }

      return normalizedPath.startsWith(normalizedDir + path.sep);
    });
  }

  /**
   * 验证路径并返回规范化后的真实路径
   * 包含安全检查：防止路径遍历和符号链接攻击
   */
  async validatePath(requestedPath: string): Promise<string> {
    const expandedPath = PathHelpers.expandHome(requestedPath);
    const absolute = path.isAbsolute(expandedPath)
      ? path.resolve(expandedPath)
      : path.resolve(process.cwd(), expandedPath);

    const normalizedRequested = PathHelpers.normalizePath(absolute);

    // Security: Check if path is within allowed directories before any file operations
    const isAllowed = this.isPathWithinAllowedDirectories(normalizedRequested);
    if (!isAllowed) {
      throw new Error(
        `Access denied - path outside allowed directories: ${absolute} not in ${this.allowedDirectories.join(', ')}`,
      );
    }

    // Security: Handle symlinks by checking their real path to prevent symlink attacks
    try {
      const realPath = await fs.realpath(absolute);
      const normalizedReal = PathHelpers.normalizePath(realPath);
      if (!this.isPathWithinAllowedDirectories(normalizedReal)) {
        throw new Error(
          `Access denied - symlink target outside allowed directories: ${realPath} not in ${this.allowedDirectories.join(
            ', ',
          )}`,
        );
      }
      return realPath;
    } catch (error) {
      // For new files that don't exist yet, verify parent directory
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
        const parentDir = path.dirname(absolute);
        try {
          const realParentPath = await fs.realpath(parentDir);
          const normalizedParent = PathHelpers.normalizePath(realParentPath);
          if (!this.isPathWithinAllowedDirectories(normalizedParent)) {
            throw new Error(
              `Access denied - parent directory outside allowed directories: ${realParentPath} not in ${this.allowedDirectories.join(
                ', ',
              )}`,
            );
          }
          return absolute;
        } catch {
          throw new Error(`Parent directory does not exist: ${parentDir}`);
        }
      }
      throw error;
    }
  }
}

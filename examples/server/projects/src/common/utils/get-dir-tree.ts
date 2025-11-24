import fs from 'fs';
import path from 'path';

export interface DirTreeOptions {
  maxDepth?: number;
  showHidden?: boolean;
  maxEntries?: number;
  skipDirs?: (string | RegExp)[];
}

export interface DirTreeResult {
  tree: string;
  totalFiles: number;
  totalDirs: number;
}

/**
 * 获取目录树结构，输出 Linux tree 格式
 * @param dirPath 目录路径
 * @param options 选项配置
 * @returns 目录树结构字符串和统计信息
 */
export function getDirTree(
  dirPath: string,
  options: DirTreeOptions = {},
): DirTreeResult {
  const {
    maxDepth = 3,
    showHidden = false,
    maxEntries = 200,
    skipDirs = [],
  } = options;

  let totalFiles = 0;
  let totalDirs = 0;
  let entryCount = 0;
  let truncated = false;

  // 检查目录是否存在
  if (!fs.existsSync(dirPath)) {
    throw new Error(`Directory does not exist: ${dirPath}`);
  }

  const stat = fs.statSync(dirPath);
  if (!stat.isDirectory()) {
    throw new Error(`Path is not a directory: ${dirPath}`);
  }

  const baseName = path.basename(dirPath);
  let result = `${baseName}/\n`;
  totalDirs++;

  /**
   * 检查目录是否应该被跳过
   * @param dirName 目录名
   * @returns 是否应该跳过
   */
  function shouldSkipDir(dirName: string): boolean {
    return skipDirs.some((skip) => {
      if (typeof skip === 'string') {
        return dirName === skip;
      } else if (skip instanceof RegExp) {
        return skip.test(dirName);
      }
      return false;
    });
  }

  /**
   * 递归构建目录树
   * @param currentPath 当前路径
   * @param prefix 前缀字符串
   * @param depth 当前深度
   * @returns 目录树字符串
   */
  function buildTree(
    currentPath: string,
    prefix: string,
    depth: number,
  ): string {
    if (depth >= maxDepth || entryCount >= maxEntries) {
      if (entryCount >= maxEntries && !truncated) {
        truncated = true;
      }
      return '';
    }

    let treeStr = '';

    try {
      const entries = fs.readdirSync(currentPath, { withFileTypes: true });

      // 过滤隐藏文件
      const filteredEntries = entries.filter((entry) => {
        if (!showHidden && entry.name.startsWith('.')) {
          return false;
        }
        return true;
      });

      // 排序：目录在前，文件在后，同类型按字母顺序
      filteredEntries.sort((a, b) => {
        if (a.isDirectory() && !b.isDirectory()) return -1;
        if (!a.isDirectory() && b.isDirectory()) return 1;
        return a.name.localeCompare(b.name);
      });

      filteredEntries.forEach((entry, index) => {
        if (entryCount >= maxEntries) {
          return;
        }

        entryCount++;
        const isLast = index === filteredEntries.length - 1;
        const connector = isLast ? '└── ' : '├── ';
        const nextPrefix = prefix + (isLast ? '    ' : '│   ');

        if (entry.isDirectory()) {
          totalDirs++;
          treeStr += `${prefix}${connector}${entry.name}/\n`;

          // 检查是否应该跳过此目录的递归
          if (!shouldSkipDir(entry.name)) {
            const subPath = path.join(currentPath, entry.name);
            treeStr += buildTree(subPath, nextPrefix, depth + 1);
          }
        } else {
          totalFiles++;
          treeStr += `${prefix}${connector}${entry.name}\n`;
        }
      });

      // 如果达到最大条目数限制，添加截断提示
      if (truncated && depth === 0) {
        treeStr += `${prefix}... (truncated, showing first ${maxEntries} entries)\n`;
      }
    } catch (error) {
      // 处理权限错误等情况
      treeStr += `${prefix}[Error reading directory: ${(error as Error).message}]\n`;
    }

    return treeStr;
  }

  result += buildTree(dirPath, '', 0);

  // 添加统计信息
  const stats: string[] = [];
  if (totalDirs > 1) stats.push(`${totalDirs - 1} directories`); // 减1是因为根目录不算在内
  if (totalFiles > 0) stats.push(`${totalFiles} files`);

  if (stats.length > 0) {
    result += `\n${stats.join(', ')}\n`;
  }

  return {
    tree: result,
    totalFiles,
    totalDirs: totalDirs - 1, // 根目录不计入统计
  };
}

/**
 * 简化版本，直接返回树结构字符串
 * @param dirPath 目录路径
 * @param options 选项配置
 * @returns 目录树结构字符串
 */
export function getDirTreeString(
  dirPath: string,
  options: DirTreeOptions = {},
): string {
  return getDirTree(dirPath, options).tree;
}

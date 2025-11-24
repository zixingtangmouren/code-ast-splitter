/* eslint-disable @typescript-eslint/no-unsafe-call */
import fs from 'fs/promises';
import os from 'os';
import path from 'path';
import { minimatch } from 'minimatch';

/**
 * 路径处理辅助函数
 */
export class PathHelpers {
  /**
   * 将路径转换为 Windows 格式
   */
  static convertToWindowsPath(p: string): string {
    // Handle WSL paths (/mnt/c/...)
    if (p.startsWith('/mnt/')) {
      return p; // Leave WSL paths unchanged
    }
    // Handle Unix-style Windows paths (/c/...)
    if (p.match(/^\/[a-zA-Z]\//) && process.platform === 'win32') {
      const driveLetter = p.charAt(1).toUpperCase();
      const pathPart = p.slice(2).replace(/\//g, '\\');
      return `${driveLetter}:${pathPart}`;
    }
    // Handle standard Windows paths, ensuring backslashes
    if (p.match(/^[a-zA-Z]:/)) {
      return p.replace(/\//g, '\\');
    }
    // Leave non-Windows paths unchanged
    return p;
  }

  /**
   * 展开 ~ 符号为实际的家目录路径
   */
  static expandHome(filepath: string): string {
    if (filepath.startsWith('~/') || filepath === '~') {
      return path.join(os.homedir(), filepath.slice(1));
    }
    return filepath;
  }

  /**
   * 规范化路径
   */
  static normalizePath(p: string): string {
    // Remove any surrounding quotes and whitespace
    p = p.trim().replace(/^["']|["']$/g, '');

    const isUnixPath =
      p.startsWith('/') &&
      (p.match(/^\/mnt\/[a-z]\//i) ||
        process.platform !== 'win32' ||
        (process.platform === 'win32' && !p.match(/^\/[a-zA-Z]\//)));

    if (isUnixPath) {
      return p.replace(/\/+/g, '/').replace(/\/+$/, '');
    }

    p = PathHelpers.convertToWindowsPath(p);

    // Handle double backslashes, preserving leading UNC \\
    if (p.startsWith('\\\\')) {
      let uncPath = p;
      uncPath = uncPath.replace(/^\\{2,}/, '\\\\');
      const restOfPath = uncPath.substring(2).replace(/\\\\/g, '\\');
      p = '\\\\' + restOfPath;
    } else {
      p = p.replace(/\\\\/g, '\\');
    }

    let normalized = path.normalize(p);

    // Fix UNC paths after normalization (path.normalize can remove a leading backslash)
    if (p.startsWith('\\\\') && !normalized.startsWith('\\\\')) {
      normalized = '\\' + normalized;
    }

    if (normalized.match(/^[a-zA-Z]:/)) {
      let result = normalized.replace(/\//g, '\\');
      if (/^[a-z]:/.test(result)) {
        result = result.charAt(0).toUpperCase() + result.slice(1);
      }
      return result;
    }

    if (process.platform === 'win32') {
      return normalized.replace(/\//g, '\\');
    }

    return normalized;
  }
}

/**
 * 文件操作辅助函数
 */
export class FileHelpers {
  /**
   * 规范化行结束符
   */
  static normalizeLineEndings(text: string): string {
    return text.replace(/\r\n/g, '\n');
  }

  /**
   * 读取文件尾部 N 行
   */
  static async tailFile(filePath: string, numLines: number): Promise<string> {
    const CHUNK_SIZE = 1024; // Read 1KB at a time
    const stats = await fs.stat(filePath);
    const fileSize = stats.size;
    if (fileSize === 0) return '';

    const fileHandle = await fs.open(filePath, 'r');
    try {
      const lines: string[] = [];
      let position = fileSize;
      const chunk = Buffer.alloc(CHUNK_SIZE);
      let linesFound = 0;
      let remainingText = '';

      // Read chunks from the end of the file until we have enough lines
      while (position > 0 && linesFound < numLines) {
        const size = Math.min(CHUNK_SIZE, position);
        position -= size;
        const { bytesRead } = await fileHandle.read(chunk, 0, size, position);
        if (!bytesRead) break;

        const readData = chunk.slice(0, bytesRead).toString('utf-8');
        const chunkText = readData + remainingText;
        const chunkLines =
          FileHelpers.normalizeLineEndings(chunkText).split('\n');

        if (position > 0) {
          remainingText = chunkLines[0];
          chunkLines.shift();
        }

        for (
          let i = chunkLines.length - 1;
          i >= 0 && linesFound < numLines;
          i--
        ) {
          lines.unshift(chunkLines[i]);
          linesFound++;
        }
      }
      return lines.join('\n');
    } finally {
      await fileHandle.close();
    }
  }

  /**
   * 读取文件头部 N 行
   */
  static async headFile(filePath: string, numLines: number): Promise<string> {
    const fileHandle = await fs.open(filePath, 'r');
    try {
      const lines: string[] = [];
      let buffer = '';
      let bytesRead = 0;
      const chunk = Buffer.alloc(1024); // 1KB buffer

      while (lines.length < numLines) {
        const result = await fileHandle.read(chunk, 0, chunk.length, bytesRead);
        if (result.bytesRead === 0) break; // End of file
        bytesRead += result.bytesRead;
        buffer += chunk.slice(0, result.bytesRead).toString('utf-8');

        const newLineIndex = buffer.lastIndexOf('\n');
        if (newLineIndex !== -1) {
          const completeLines = buffer.slice(0, newLineIndex).split('\n');
          buffer = buffer.slice(newLineIndex + 1);
          for (const line of completeLines) {
            lines.push(line);
            if (lines.length >= numLines) break;
          }
        }
      }

      if (buffer.length > 0 && lines.length < numLines) {
        lines.push(buffer);
      }

      return lines.join('\n');
    } finally {
      await fileHandle.close();
    }
  }

  /**
   * 读取文件内容
   */
  static async readFileContent(
    filePath: string,
    encoding: string = 'utf-8',
  ): Promise<string> {
    return await fs.readFile(filePath, encoding as BufferEncoding);
  }
}

interface SearchOptions {
  excludePatterns?: string[];
}

export async function searchFilesWithValidation(
  rootPath: string,
  pattern: string,
  allowedDirectories: string[],
  options: SearchOptions = {},
): Promise<string[]> {
  const { excludePatterns = [] } = options;
  const results: string[] = [];

  async function search(currentPath: string) {
    const entries = await fs.readdir(currentPath, { withFileTypes: true });

    for (const entry of entries) {
      const fullPath = path.join(currentPath, entry.name);

      try {
        const relativePath = path.relative(rootPath, fullPath);
        const shouldExclude = excludePatterns.some((excludePattern) =>
          minimatch(relativePath, excludePattern, { dot: true }),
        );

        if (shouldExclude) continue;

        // Use glob matching for the search pattern
        if (minimatch(relativePath, pattern, { dot: true })) {
          results.push(fullPath);
        }

        if (entry.isDirectory()) {
          await search(fullPath);
        }
      } catch {
        continue;
      }
    }
  }

  await search(rootPath);
  return results;
}

// Type definitions
interface FileInfo {
  size: number;
  created: Date;
  modified: Date;
  accessed: Date;
  isDirectory: boolean;
  isFile: boolean;
  permissions: string;
}

// File Operations
export async function getFileStats(filePath: string): Promise<FileInfo> {
  const stats = await fs.stat(filePath);
  return {
    size: stats.size,
    created: stats.birthtime,
    modified: stats.mtime,
    accessed: stats.atime,
    isDirectory: stats.isDirectory(),
    isFile: stats.isFile(),
    permissions: stats.mode.toString(8).slice(-3),
  };
}

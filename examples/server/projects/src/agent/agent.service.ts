import { Injectable } from '@nestjs/common';

import { callDifyStream } from './utils/dify-stream';

export interface PackageInfo {
  type: string;
  name: string;
  path?: string;
}

export interface PackagesAnalysisInput {
  gitUrl: string;
  branch: string;
  accessToken: string;
}

const PACKAGES_ANALYSIS_API_KEY = 'app-kG4UEmjPKpnApCGTjiriDoex';

export interface ComponentReference {
  componentName: string;
  reference: string[];
}

export interface CollectReferenceInput {
  packageName: string;
  packageType: string;
  packagePath: string;
  gitUrl: string;
  branch: string;
  accessToken: string;
}

const COLLECT_REFERENCE_API_KEY = 'app-qe04IiUdshqeyMzQOxQcmcT5';

export interface DocumentGenerateInput {
  packageName: string;
  packagePath: string;
  componentName: string;
  relatedFilePaths: string[];
  gitUrl: string;
  branch: string;
  accessToken: string;
}

const DOCUMENT_GENERATE_API_KEY = 'app-CQgyTKXT4F2nHOXyeHXlOFNr';

@Injectable()
export class AgentService {
  /**
   * 包分析:分析项目中所有可发布的包
   */
  async packagesAnalysis(
    input: PackagesAnalysisInput,
  ): Promise<{ packages: PackageInfo[] }> {
    const { gitUrl, branch, accessToken } = input;

    try {
      const response = await callDifyStream({
        apiKey: PACKAGES_ANALYSIS_API_KEY,
        inputs: {
          gitUrl,
          branch,
          accessToken,
        },
      });

      // 解析 answer 字段中的 JSON
      const answer = response.answer.trim();
      let result: { packages: PackageInfo[] };

      try {
        result = JSON.parse(answer);
      } catch (error) {
        throw new Error(`包分析结果解析失败: ${answer}`);
      }

      // 验证返回数据格式
      if (!Array.isArray(result?.packages)) {
        throw new Error('包分析结果格式错误:期望数组类型');
      }

      return result;
    } catch (error) {
      throw new Error(
        `包分析失败: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }

  /**
   * 组件分析:收集包中的组件及其相关文件
   */
  async collectReference(
    input: CollectReferenceInput,
  ): Promise<{ components: ComponentReference[] }> {
    const {
      packageName,
      packageType,
      packagePath,
      gitUrl,
      branch,
      accessToken,
    } = input;

    try {
      const response = await callDifyStream({
        apiKey: COLLECT_REFERENCE_API_KEY,
        inputs: {
          packageName,
          packageType,
          packagePath,
          gitUrl,
          branch,
          accessToken,
        },
      });

      // 解析 answer 字段中的 JSON
      const answer = response.answer.trim();
      let result: { components: ComponentReference[] };

      try {
        result = JSON.parse(answer);
      } catch (error) {
        throw new Error(`组件分析结果解析失败: ${answer}`);
      }

      // 验证返回数据格式
      if (!Array.isArray(result?.components)) {
        throw new Error('组件分析结果格式错误:期望数组类型');
      }

      return result;
    } catch (error) {
      throw new Error(
        `组件分析失败: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }

  /**
   * 文档生成:为指定组件生成 Markdown 文档
   */
  async documentGenerate(
    input: DocumentGenerateInput,
  ): Promise<{ markdown: string }> {
    const {
      packageName,
      packagePath,
      componentName,
      relatedFilePaths,
      gitUrl,
      branch,
      accessToken,
    } = input;

    try {
      const response = await callDifyStream({
        apiKey: DOCUMENT_GENERATE_API_KEY,
        inputs: {
          packageName,
          packagePath,
          componentName,
          relatedFilePaths: JSON.stringify(relatedFilePaths),
          gitUrl,
          branch,
          accessToken,
        },
      });

      // 直接返回 answer 字段中的 Markdown 内容
      return { markdown: response.answer };
    } catch (error) {
      throw new Error(
        `文档生成失败: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }
}

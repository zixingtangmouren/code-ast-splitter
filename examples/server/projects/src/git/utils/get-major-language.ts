import axios from 'axios';

/**
 * GitLab 项目语言配置接口
 */
export interface GitLabLanguageOptions {
  /** GitLab 实例的基础 URL，例如：https://gitlab.com */
  gitlabUrl: string;
  /** 项目 ID 或者项目路径（namespace/project-name） */
  projectId: string | number;
  /** GitLab 个人访问令牌（Private Access Token）,可选 */
  accessToken?: string;
}

/**
 * GitLab API 返回的语言统计信息
 * 格式为：{ "语言名称": 使用百分比 }
 * 例如：{ "TypeScript": 65.5, "JavaScript": 25.3, "HTML": 9.2 }
 */
export interface GitLabLanguages {
  [language: string]: number;
}

/**
 * 语言信息接口
 */
export interface LanguageInfo {
  /** 语言名称 */
  name: string;
  /** 使用百分比 */
  percentage: number;
}

/**
 * 通过 GitLab API 获取项目的编程语言统计信息
 *
 * @param options GitLab 语言配置选项
 * @returns 语言统计信息对象
 */
export async function getProjectLanguages(
  options: GitLabLanguageOptions,
): Promise<GitLabLanguages> {
  const { gitlabUrl, projectId, accessToken } = options;

  // 对项目 ID 进行 URL 编码（如果是路径形式，例如 namespace/project）
  const encodedProjectId =
    typeof projectId === 'string' ? encodeURIComponent(projectId) : projectId;

  const apiUrl = `${gitlabUrl}/api/v4/projects/${encodedProjectId}/languages`;

  const headers: Record<string, string> = {};
  if (accessToken) {
    headers['PRIVATE-TOKEN'] = accessToken;
  }

  try {
    const response = await axios.get<GitLabLanguages>(apiUrl, { headers });
    return response.data;
  } catch (error) {
    if (axios.isAxiosError(error)) {
      throw new Error(
        `获取 GitLab 项目语言信息失败: ${error.response?.status} ${error.response?.statusText}`,
      );
    }
    throw error;
  }
}

/**
 * 获取项目的核心编程语言（使用占比最高的语言）
 *
 * @param options GitLab 语言配置选项
 * @returns 核心编程语言信息
 */
export async function getMajorLanguage(
  options: GitLabLanguageOptions,
): Promise<LanguageInfo> {
  const languages = await getProjectLanguages(options);

  // 如果没有语言信息，返回 Unknown
  if (!languages || Object.keys(languages).length === 0) {
    return {
      name: 'Unknown',
      percentage: 0,
    };
  }

  // 找出占比最高的语言
  let majorLanguage = '';
  let maxPercentage = 0;

  for (const [language, percentage] of Object.entries(languages)) {
    if (percentage > maxPercentage) {
      maxPercentage = percentage;
      majorLanguage = language;
    }
  }

  return {
    name: majorLanguage,
    percentage: maxPercentage,
  };
}

/**
 * 获取项目的所有语言信息（按使用占比降序排列）
 *
 * @param options GitLab 语言配置选项
 * @returns 排序后的语言信息数组
 */
export async function getAllLanguagesSorted(
  options: GitLabLanguageOptions,
): Promise<LanguageInfo[]> {
  const languages = await getProjectLanguages(options);

  // 转换为数组并排序
  const languageArray: LanguageInfo[] = Object.entries(languages).map(
    ([name, percentage]) => ({
      name,
      percentage,
    }),
  );

  // 按百分比降序排序
  return languageArray.sort((a, b) => b.percentage - a.percentage);
}

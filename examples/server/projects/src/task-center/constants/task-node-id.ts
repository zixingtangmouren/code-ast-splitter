export enum TASK_NODE_ID {
  /**
   * 1. 包分析阶段
   */
  PACKAGES_ANALYSIS = 'packagesAnalysis',

  /**
   * 2. 组件分析阶段
   */
  COMPONENTS_ANALYSIS = 'componentsAnalysis',

  /**
   * 3. 文档生成阶段
   */
  DOCUMENT_GENERATE = 'documentGenerate',

  /**
   * 4. 文档上传阶段
   */
  DOCUMENT_UPLOAD = 'documentUpload',
}

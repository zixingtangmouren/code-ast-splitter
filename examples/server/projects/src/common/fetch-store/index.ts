class FetchStore {
  private fetchControllerMap: Map<string, AbortController[]> = new Map();

  register(taskId: string, controller: AbortController) {
    if (!this.fetchControllerMap.has(taskId)) {
      this.fetchControllerMap.set(taskId, []);
    }
    this.fetchControllerMap.get(taskId)?.push(controller);
  }

  abort(taskId: string) {
    const controllers = this.fetchControllerMap.get(taskId);
    if (controllers) {
      controllers.forEach((controller) => controller.abort());
      this.fetchControllerMap.delete(taskId);
    }
  }
}

export const fetchStore = new FetchStore();

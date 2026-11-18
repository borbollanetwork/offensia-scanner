import type { ScanRunnable } from "engine";
import type { BasicRequest, QueueTask, QueueTaskStatus } from "shared";

export class QueueStore {
  private static instance: QueueStore | undefined;
  private tasks = new Map<string, QueueTask>();
  private runnables = new Map<string, ScanRunnable>();
  private projectId: string | undefined;
  private passiveTaskQueue: unknown;

  static get(): QueueStore {
    if (QueueStore.instance === undefined) {
      QueueStore.instance = new QueueStore();
    }
    return QueueStore.instance;
  }

  switchProject(projectId: string | undefined): void {
    this.projectId = projectId;
    this.tasks.clear();
  }

  setPassiveTaskQueue(queue: unknown): void {
    this.passiveTaskQueue = queue;
  }

  addTask(id: string, request: BasicRequest): void {
    this.tasks.set(id, {
      id,
      request,
      status: "pending",
      executedChecks: [],
    });
  }

  updateTaskStatus(id: string, status: QueueTaskStatus, _detail?: string): void {
    const task = this.tasks.get(id);
    if (task) task.status = status;
  }

  addExecutedCheck(id: string, checkID: string): void {
    const task = this.tasks.get(id);
    if (task && !task.executedChecks.includes(checkID)) {
      task.executedChecks.push(checkID);
    }
  }

  addActiveRunnable(id: string, runnable: ScanRunnable): void {
    this.runnables.set(id, runnable);
  }

  removeActiveRunnable(id: string): void {
    this.runnables.delete(id);
  }

  getTasks(): QueueTask[] {
    return Array.from(this.tasks.values());
  }

  getTask(id: string): QueueTask | undefined {
    return this.tasks.get(id);
  }

  clearTasks(): void {
    this.tasks.clear();
  }
}

import type { ScanRunnable } from "engine";
import type { InterruptReason, ScanSession } from "shared";

import type { BackendSDK } from "../types";

export class ScannerStore {
  private static instance: ScannerStore | undefined;
  private sessions = new Map<string, ScanSession>();
  private runnables = new Map<string, ScanRunnable>();

  static get(): ScannerStore {
    if (ScannerStore.instance === undefined) {
      ScannerStore.instance = new ScannerStore();
    }
    return ScannerStore.instance;
  }

  async initialize(_sdk: BackendSDK): Promise<void> {}

  async switchProject(_projectId: string | undefined): Promise<void> {
    this.sessions.clear();
    this.runnables.clear();
  }

  addSession(session: ScanSession): void {
    this.sessions.set(session.id, session);
  }

  getSession(id: string): ScanSession | undefined {
    return this.sessions.get(id);
  }

  getSessions(): ScanSession[] {
    return Array.from(this.sessions.values());
  }

  deleteSession(id: string): void {
    this.sessions.delete(id);
    this.runnables.delete(id);
  }

  addRunnable(id: string, runnable: ScanRunnable): void {
    this.runnables.set(id, runnable);
  }

  getRunnable(id: string): ScanRunnable | undefined {
    return this.runnables.get(id);
  }

  listRunningSessionIds(): string[] {
    return this.getSessions()
      .filter((s) => s.status === "running" || s.status === "paused" || s.status === "stopping")
      .map((s) => s.id);
  }

  interruptSession(id: string, reason: InterruptReason, _trace: string): void {
    const session = this.sessions.get(id);
    if (session) {
      session.status = "cancelled";
      session.interruptReason = reason;
    }
  }
}

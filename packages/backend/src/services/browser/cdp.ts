import WebSocket from "../protocol/quick-websocket";

type Pending = {
  resolve: (value: unknown) => void;
  reject: (reason: Error) => void;
};

export class CdpConnection {
  private nextID = 1;
  private readonly pending = new Map<number, Pending>();
  private readonly events = new Map<string, Array<(params: unknown) => void>>();
  private readonly listeners = new Map<string, Set<(params: unknown) => void>>();

  private constructor(private readonly socket: WebSocket) {
    socket.on("message", (data) => {
      const message = JSON.parse(String(data)) as { id?: number; method?: string; params?: unknown; result?: unknown; error?: { message?: string } };
      if (message.method) {
        for (const notify of this.listeners.get(message.method) ?? []) notify(message.params);
        for (const notify of this.events.get(message.method) ?? []) notify(message.params);
        this.events.delete(message.method);
      }
      if (message.id === undefined) return;
      const pending = this.pending.get(message.id);
      if (!pending) return;
      this.pending.delete(message.id);
      if (message.error) pending.reject(new Error(message.error.message ?? "CDP error"));
      else pending.resolve(message.result);
    });
    socket.on("error", () => {
      for (const pending of this.pending.values()) pending.reject(new Error("CDP socket error"));
      this.pending.clear();
    });
  }

  static async connect(url: string): Promise<CdpConnection> {
    const socket = await WebSocket.connect(url);
    return new CdpConnection(socket);
  }

  async send<T>(method: string, params: Record<string, unknown> = {}): Promise<T> {
    const id = this.nextID++;
    const promise = new Promise<T>((resolve, reject) => {
      this.pending.set(id, { resolve: resolve as (value: unknown) => void, reject });
    });
    this.socket.send(JSON.stringify({ id, method, params }));
    return promise;
  }

  on(method: string, notify: (params: unknown) => void): () => void {
    const listeners = this.listeners.get(method) ?? new Set<(params: unknown) => void>();
    listeners.add(notify);
    this.listeners.set(method, listeners);
    return () => listeners.delete(notify);
  }

  async waitFor(method: string, timeoutMs = 10000): Promise<unknown> {
    return new Promise((resolve, reject) => {
      const timeout = setTimeout(() => {
        this.events.delete(method);
        reject(new Error(`Timed out waiting for ${method}`));
      }, timeoutMs);
      this.events.set(method, [(params) => {
        clearTimeout(timeout);
        resolve(params);
      }]);
    });
  }

  close(): void {
    this.socket.close();
  }
}

type Listener = (data?: unknown) => void;

/**
 * Raw WebSocket client — NEUTRALIZED for the Caido sandbox runtime.
 *
 * The original implementation opened a raw TCP socket (`net`) and did the
 * WebSocket handshake with `crypto`. Neither is available in the backend
 * sandbox, so this keeps the same shape (default export + `connect`/`on`/
 * `send`/`close`) for type compatibility, but `connect` throws only when
 * invoked — never at module load. WebSocket-dependent checks degrade to a skip.
 */
export default class QuickWebSocket {
  private readonly listeners = new Map<string, Set<Listener>>();

  static async connect(
    _url: string,
    _options: { headers?: Record<string, string> } = {},
  ): Promise<QuickWebSocket> {
    throw new Error("Raw WebSocket connections are not available in the Caido sandbox runtime");
  }

  on(event: string, listener: Listener): this {
    const set = this.listeners.get(event) ?? new Set<Listener>();
    set.add(listener);
    this.listeners.set(event, set);
    return this;
  }

  off(event: string, listener: Listener): this {
    this.listeners.get(event)?.delete(listener);
    return this;
  }

  send(_data: string): void {
    throw new Error("Raw WebSocket connections are not available in the Caido sandbox runtime");
  }

  close(): void {
    this.listeners.clear();
  }
}

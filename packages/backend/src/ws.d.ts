declare module "ws" {
  export default class WebSocket {
    constructor(address: string, options?: { headers?: Record<string, string> });
    on(event: "message" | "error", listener: (data: unknown) => void): this;
    once(event: "open" | "error", listener: (error?: Error) => void): this;
    send(data: string): void;
    close(): void;
  }

  export class WebSocketServer {
    constructor(options: { host: string; port: number });
    on(event: "connection", listener: (socket: WebSocket) => void): this;
    once(event: "listening", listener: () => void): this;
    address(): { port: number } | string | null;
    close(callback?: () => void): void;
  }
}

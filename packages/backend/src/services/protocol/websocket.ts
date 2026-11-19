import WebSocket from "./quick-websocket";

export class WebSocketClient {
  static async connect(url: string, options: { allowedOrigins: string[]; headers?: Record<string, string> }): Promise<WebSocket> {
    const origin = new URL(url).origin;
    if (!options.allowedOrigins.includes(origin)) throw new Error(`WebSocket origin is outside scope: ${origin}`);
    return WebSocket.connect(url, { headers: options.headers });
  }
}

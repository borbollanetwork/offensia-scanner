import type { LabConfig } from "shared";

/**
 * Raw TCP HTTP client — NEUTRALIZED for the Caido sandbox runtime.
 *
 * The backend runtime has no `net` module and cannot open raw TCP sockets, so
 * request smuggling / desync over raw sockets cannot run inside the plugin.
 * The class and signature are kept so dependents still type-check; `sendRaw`
 * throws only when actually invoked (never at module load), and the smuggling
 * check guards on lab mode and degrades gracefully.
 */
export class RawHttpClient {
  constructor(private readonly config: LabConfig, private readonly allowedHosts: string[]) {}

  async sendRaw(_input: {
    host: string;
    port: number;
    tls: boolean;
    bytes: Uint8Array;
    timeoutMs: number;
    maxResponseBytes?: number;
  }): Promise<Uint8Array> {
    void this.config;
    void this.allowedHosts;
    throw new Error("Raw TCP sockets are not available in the Caido sandbox runtime");
  }
}

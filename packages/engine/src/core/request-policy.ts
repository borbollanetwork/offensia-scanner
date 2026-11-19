export type RequestOutcome = "success" | "rate-limit" | "server-error" | "timeout" | "failure";

type RequestPolicyOptions = {
  maxRequests?: number;
  delayMs?: number;
  maxConsecutiveServerErrors?: number;
  sleep?: (ms: number) => Promise<void>;
};

const defaultSleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

export class RequestPolicy {
  private readonly maxRequests: number;
  private readonly delayMs: number;
  private readonly maxConsecutiveServerErrors: number;
  private readonly sleep: (ms: number) => Promise<void>;
  private requests = 0;
  private consecutiveServerErrors = 0;
  private stopped?: string;

  constructor(options: RequestPolicyOptions = {}) {
    this.maxRequests = options.maxRequests ?? 10000;
    this.delayMs = options.delayMs ?? 0;
    this.maxConsecutiveServerErrors = options.maxConsecutiveServerErrors ?? 3;
    this.sleep = options.sleep ?? defaultSleep;
  }

  async beforeRequest(_checkID: string): Promise<void> {
    if (this.stopped !== undefined) throw new Error(this.stopped);
    if (this.requests >= this.maxRequests) {
      this.stopped = "Request limit reached";
      throw new Error(this.stopped);
    }
    if (this.delayMs > 0) await this.sleep(this.delayMs);
    this.requests += 1;
    if (this.requests >= this.maxRequests) this.stopped = "Request limit reached";
  }

  async afterResponse(outcome: RequestOutcome, retryAfterMs?: number): Promise<void> {
    if (outcome === "rate-limit") {
      if (retryAfterMs !== undefined && retryAfterMs > 0) await this.sleep(retryAfterMs);
      return;
    }
    if (outcome === "server-error") {
      this.consecutiveServerErrors += 1;
      if (this.consecutiveServerErrors >= this.maxConsecutiveServerErrors) {
        this.stopped = "Too many consecutive server errors";
      }
      return;
    }
    if (outcome === "success") this.consecutiveServerErrors = 0;
  }

  stopReason(): string | undefined {
    return this.stopped;
  }

  requestsSent(): number {
    return this.requests;
  }
}

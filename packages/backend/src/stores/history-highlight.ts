import type { Severity } from "shared";

// Caido stores HTTP History highlights as request metadata. Keep the highest
// verified severity for a request even when checks finish out of order, and
// serialize concurrent updates per request. Ported from the v2.0.x line.
const HISTORY_HIGHLIGHT: Record<Severity, { rank: number; color: string }> = {
  info: { rank: 0, color: "var(--c-highlight-color-gray)" },
  low: { rank: 1, color: "var(--c-highlight-color-blue)" },
  medium: { rank: 2, color: "var(--c-highlight-color-yellow)" },
  high: { rank: 3, color: "var(--c-highlight-color-red)" },
  critical: { rank: 4, color: "var(--c-highlight-color-purple)" },
};

const UPDATE_REQUEST_HIGHLIGHT = `mutation OffensiaHighlightRequest($id: ID!, $input: UpdateRequestMetadataInput!) {
  updateRequestMetadata(id: $id, input: $input) { metadata { id color } }
}`;

type GraphqlResult = { errors?: { message: string }[]; data?: { updateRequestMetadata?: { metadata?: { id?: string | null } | null } | null } };
type HighlightSDK = { graphql?: { execute?: (query: string, variables: Record<string, unknown>) => Promise<GraphqlResult> }; console?: { error?: (message: string) => void } };

export class HistoryHighlightStore {
  private static instance: HistoryHighlightStore | undefined;
  private ranks = new Map<string, number>();
  private pending = new Map<string, Promise<void>>();
  private generation = 0;

  static get(): HistoryHighlightStore {
    if (HistoryHighlightStore.instance === undefined) HistoryHighlightStore.instance = new HistoryHighlightStore();
    return HistoryHighlightStore.instance;
  }

  getGeneration(): number {
    return this.generation;
  }

  switchProject(): void {
    this.generation += 1;
    this.ranks.clear();
    this.pending.clear();
  }

  async mark(sdk: HighlightSDK, requestID: string | undefined | null, severity: Severity): Promise<void> {
    const highlight = HISTORY_HIGHLIGHT[severity];
    if (!highlight || requestID === undefined || requestID === null || !sdk.graphql?.execute) return;
    const key = String(requestID);
    const generation = this.generation;
    const previous = this.pending.get(key) ?? Promise.resolve();
    const task = previous
      .catch(() => {})
      .then(async () => {
        if (generation !== this.generation || highlight.rank <= (this.ranks.get(key) ?? -1)) return;
        const result = await sdk.graphql!.execute!(UPDATE_REQUEST_HIGHLIGHT, { id: key, input: { color: highlight.color } });
        if (result.errors?.length || result.data?.updateRequestMetadata?.metadata?.id == null) {
          throw new Error(result.errors?.map((error) => error.message).join("; ") || "Caido did not update request metadata");
        }
        if (generation === this.generation) this.ranks.set(key, highlight.rank);
      });
    this.pending.set(key, task);
    try {
      await task;
    } finally {
      if (this.pending.get(key) === task) this.pending.delete(key);
    }
  }
}

export function logHistoryHighlightError(sdk: HighlightSDK, error: unknown): void {
  sdk.console?.error?.(`OffensIA could not highlight HTTP History: ${error}`);
}

export async function markHistoryWithRetry(
  sdk: HighlightSDK,
  requestID: string | undefined | null,
  severity: Severity,
  runGeneration?: number,
  getGeneration?: () => number,
): Promise<void> {
  for (const delay of [0, 250, 750, 1500]) {
    if (delay) await new Promise((resolve) => setTimeout(resolve, delay));
    if (getGeneration && runGeneration !== getGeneration()) return;
    try {
      await HistoryHighlightStore.get().mark(sdk, requestID, severity);
      return;
    } catch (error) {
      if (delay === 1500) logHistoryHighlightError(sdk, error);
    }
  }
}

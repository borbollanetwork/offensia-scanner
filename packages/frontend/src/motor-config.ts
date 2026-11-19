import type { CoverageRecord, StoredFinding } from "shared";

export const VERSION = "3.1.3";

export function shouldStopPolling(failures: number): boolean {
  return failures >= 3;
}

export function backendFailureMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export function coverageSummary(records: CoverageRecord[]) {
  return records.reduce<Record<string, number>>((summary, record) => {
    const key = record.status;
    summary[key] = (summary[key] ?? 0) + 1;
    return summary;
  }, {});
}

export function findingPresentation(finding: Pick<StoredFinding, "name">) {
  const isHighlight = finding.name.startsWith("[HIGHLIGHT]");
  return {
    isHighlight,
    badge: isHighlight ? "HIGHLIGHT" : "vulnerability",
  };
}

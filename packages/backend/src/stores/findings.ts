import type { StoredFinding } from "shared";

// Findings model (v2.0.x port): one stored finding per dedupe key, each
// carrying every request occurrence and (for cookie issues) every affected
// cookie. add() returns true for a new key and false when it folds a repeat
// into an existing finding's occurrences — the same contract callers relied on.
export class FindingsStore {
  private static instance: FindingsStore | undefined;
  private findings: StoredFinding[] = [];
  private seen = new Map<string, StoredFinding>();

  static get(): FindingsStore {
    if (FindingsStore.instance === undefined) {
      FindingsStore.instance = new FindingsStore();
    }
    return FindingsStore.instance;
  }

  private keyFor(finding: StoredFinding): string {
    const host = String(finding.host ?? "").toLowerCase();
    if (finding.groupKey) return `${finding.checkID}::${host}::${finding.groupKey}`;
    // Sensitive checks keep distinct paths and values while suppressing exact repeats.
    const sensitive =
      finding.checkID === "sensitive-discoverer" ||
      finding.checkID === "secrets-disclosure" ||
      finding.checkID === "serialized-data-marker";
    if (sensitive) return `${finding.checkID}::${host}::${finding.path ?? ""}::${finding.name}::${finding.description}`;
    // Host-level fingerprint checks collapse to one finding per component per host.
    const hostLevel = finding.checkID === "eol-components" || finding.checkID === "java-deser-watch";
    if (hostLevel) return `${finding.checkID}::${host}::${finding.name}`;
    return `${finding.checkID}::${host}::${finding.path ?? ""}::${finding.name}`;
  }

  add(finding: StoredFinding): boolean {
    const key = this.keyFor(finding);
    const occurrence = {
      requestID: finding.historyRequestID ?? finding.requestID,
      path: finding.path,
      detectedAt: finding.detectedAt,
    };
    const existing = this.seen.get(key);
    if (existing) {
      existing.occurrences ??= [];
      if (!existing.occurrences.some((item) => String(item.requestID) === String(occurrence.requestID))) {
        existing.occurrences.push(occurrence);
      }
      if (finding.affectedCookies?.length) {
        existing.affectedCookies ??= [];
        for (const cookie of finding.affectedCookies) {
          if (!existing.affectedCookies.some((item) => item.name === cookie.name && item.issue === cookie.issue && String(item.requestID) === String(cookie.requestID))) {
            existing.affectedCookies.push(cookie);
          }
        }
      }
      return false;
    }
    finding.occurrences = [occurrence];
    this.seen.set(key, finding);
    this.findings.push(finding);
    return true;
  }

  equivalent(finding: StoredFinding): StoredFinding | undefined {
    return this.seen.get(this.keyFor(finding));
  }

  getAll(): StoredFinding[] {
    return this.findings;
  }

  get(id: string): StoredFinding | undefined {
    return this.findings.find((finding) => finding.id === id);
  }

  clear(): void {
    this.findings = [];
    this.seen.clear();
  }
}

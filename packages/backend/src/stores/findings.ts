import type { StoredFinding } from "shared";

export class FindingsStore {
  private static instance: FindingsStore | undefined;
  private findings: StoredFinding[] = [];
  private seen = new Set<string>();

  static get(): FindingsStore {
    if (FindingsStore.instance === undefined) {
      FindingsStore.instance = new FindingsStore();
    }
    return FindingsStore.instance;
  }

  add(finding: StoredFinding): boolean {
    // Host-level checks dedupe across paths. Sensitive findings retain distinct
    // response paths and values while suppressing identical repeats.
    const sensitive = finding.checkID === "sensitive-discoverer" || finding.checkID === "secrets-disclosure" || finding.checkID === "serialized-data-marker";
    // Host-level fingerprint checks collapse to one finding per component per
    // host, regardless of which path disclosed it.
    const hostLevel = finding.checkID === "eol-components" || finding.checkID === "java-deser-watch";
    const key = sensitive
      ? `${finding.checkID}::${finding.host ?? ""}::${finding.path ?? ""}::${finding.name}::${finding.description}`
      : hostLevel
        ? `${finding.checkID}::${finding.host ?? ""}::${finding.name}`
        : `${finding.checkID}::${finding.host ?? ""}::${finding.path ?? ""}::${finding.name}`;
    if (this.seen.has(key)) return false;
    this.seen.add(key);
    this.findings.push(finding);
    return true;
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

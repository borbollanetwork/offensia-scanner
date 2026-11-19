import type { CoverageRecord, CoverageStatus, Finding } from "shared";

type Cell = Required<Pick<CoverageRecord, "status" | "evidenceRequestID" | "revisitWhen" | "confidence">> & { stale: boolean };

const NEGATIVE_REVISIT = ["deploy", "commit", "parser_changes", "guard_changes", "identity_or_scope_changes"];
const SUSPECTED_REVISIT = ["new_evidence", "retry_after_environment_change"];
const VALIDATED_REVISIT = ["deploy", "commit", "guard_changes", "parser_changes"];
const INCONCLUSIVE_REVISIT = ["new_evidence", "retry_after_environment_change", "configuration_changed"];
const NOT_APPLICABLE_REVISIT = ["identity_or_scope_changes"];

function rank(status: CoverageStatus): number {
  if (status === "validated") return 4;
  if (status === "suspected") return 3;
  if (status === "inconclusive") return 2;
  if (status === "tested_negative") return 1;
  return 0;
}

function revisitFor(status: CoverageStatus): string[] {
  if (status === "validated") return [...VALIDATED_REVISIT];
  if (status === "suspected") return [...SUSPECTED_REVISIT];
  if (status === "inconclusive") return [...INCONCLUSIVE_REVISIT];
  if (status === "not-applicable") return [...NOT_APPLICABLE_REVISIT];
  return [...NEGATIVE_REVISIT];
}

export class CoverageStore {
  private static instance: CoverageStore | undefined;
  private currentProject = "default";
  private readonly projects = new Map<string, Map<string, Cell>>();

  static get(): CoverageStore {
    this.instance ??= new CoverageStore();
    return this.instance;
  }

  switchProject(projectID?: string): void {
    this.currentProject = projectID ?? "default";
  }

  clear(): void {
    this.projects.get(this.currentProject)?.clear();
  }

  private cells(): Map<string, Cell> {
    const cells = this.projects.get(this.currentProject) ?? new Map<string, Cell>();
    this.projects.set(this.currentProject, cells);
    return cells;
  }

  private record(checkID: string, status: CoverageStatus, targetRequestID: string): void {
    const cells = this.cells();
    const current = cells.get(checkID);
    if (current && rank(current.status) > rank(status)) return;
    cells.set(checkID, {
      status,
      evidenceRequestID: targetRequestID,
      revisitWhen: revisitFor(status),
      stale: false,
      confidence: status === "validated" ? "high" : status === "suspected" ? "medium" : "low",
    });
  }

  recordNegative(checkID: string, targetRequestID: string): void {
    this.record(checkID, "tested_negative", targetRequestID);
  }

  recordCompletion(
    checkID: string,
    targetRequestID: string,
    status: "tested_negative" | "inconclusive" | "not-applicable" = "tested_negative",
  ): void {
    this.record(checkID, status, targetRequestID);
  }

  recordFinding(checkID: string, targetRequestID: string, status: Finding["validationStatus"]): void {
    this.record(
      checkID,
      status === "validated" || status === "exploitable"
        ? "validated"
        : status === "inconclusive"
          ? "inconclusive"
          : "suspected",
      targetRequestID,
    );
  }

  recordFailure(checkID: string, targetRequestID: string): void {
    this.record(checkID, "suspected", targetRequestID);
  }

  get(checkID: string): Cell | undefined {
    return this.cells().get(checkID);
  }

  markAllStale(reason: string): void {
    for (const cell of this.cells().values()) {
      cell.stale = true;
      if (!cell.revisitWhen.includes(reason)) cell.revisitWhen.push(reason);
    }
  }
}

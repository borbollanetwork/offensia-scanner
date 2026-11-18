import type { Request } from "caido:utils";
import { createPrefixedRandomId, Severity, type StoredFinding, type ValidationStatus } from "shared";

import { FindingsStore } from "../stores/findings";
import type { BackendSDK } from "../types";

const SEVERITY_BY_STATUS: Partial<Record<ValidationStatus, Severity>> = {
  exploitable: Severity.CRITICAL,
  validated: Severity.HIGH,
  suspected: Severity.MEDIUM,
  inconclusive: Severity.LOW,
};

const emittedByProject = new Map<string, Set<string>>();
const MAX_HIGHLIGHTS_PER_PROJECT = 500;

function remember(projectID: string, dedupeKey: string): void {
  const emitted = emittedByProject.get(projectID) ?? new Set<string>();
  if (emitted.size >= MAX_HIGHLIGHTS_PER_PROJECT) {
    const oldest = emitted.values().next().value;
    if (oldest) emitted.delete(oldest);
  }
  emitted.add(dedupeKey);
  emittedByProject.set(projectID, emitted);
}

export async function highlightRequest(input: {
  sdk: BackendSDK;
  request: Request;
  checkID: string;
  title: string;
  validationStatus: ValidationStatus;
  color: string;
}): Promise<void> {
  const requestID = input.request.getId();
  const project = await input.sdk.projects.getCurrent();
  const projectID = project?.getId() ?? "default";
  const dedupeKey = `highlight|${requestID}|${input.checkID}|${input.validationStatus}`;
  if (emittedByProject.get(projectID)?.has(dedupeKey)) return;

  // Surface the highlighted request in the plugin Findings tab as a passive entry.
  // The `[HIGHLIGHT]` name prefix makes the frontend render the HIGHLIGHT badge; the
  // real evidence status (suspected = potential, validated = confirmed) is preserved.
  const stored: StoredFinding = {
    id: createPrefixedRandomId("find-"),
    name: `[HIGHLIGHT] ${input.title}`,
    description: [
      `Request highlighted by \`${input.checkID}\` as \`${input.validationStatus}\`.`,
      "Review the correlated request in the HTTP History (highlighted row).",
      `Request ID: ${requestID}`,
    ].join("\n"),
    severity: SEVERITY_BY_STATUS[input.validationStatus] ?? Severity.INFO,
    validationStatus: input.validationStatus,
    checkID: input.checkID,
    sessionID: "highlight",
    requestID,
    host: typeof input.request.getHost === "function" ? input.request.getHost() : undefined,
    path: typeof input.request.getPath === "function" ? input.request.getPath() : undefined,
    detectedAt: Date.now(),
  };
  FindingsStore.get().add(stored);

  await input.sdk.findings.create({
    title: `[HIGHLIGHT] ${input.title}`,
    description: [
      "This entry records a visual highlight in the HTTP History.",
      `Check: ${input.checkID}`,
      `Evidence status: ${input.validationStatus}`,
      "Validation status: informational",
      `Request ID: ${requestID}`,
    ].join("\n"),
    reporter: "OffensIA Highlight",
    request: input.request,
    dedupeKey,
    validationStatus: "informational",
  } as never);

  const send = input.sdk.api.send as unknown as (event: string, payload: Record<string, unknown>) => Promise<void>;
  await send("highlight", {
    requestID,
    checkID: input.checkID,
    title: input.title,
    validationStatus: input.validationStatus,
    color: input.color,
  });
  remember(projectID, dedupeKey);
}

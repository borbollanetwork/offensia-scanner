import type { AffectedCookie, Severity, StoredFinding, ValidationStatus } from "shared";

// A check finding plus the optional grouping/cookie metadata some checks attach.
export type ClassifiableFinding = {
  name: string;
  description: string;
  severity: Severity;
  validationStatus?: ValidationStatus;
  groupKey?: string;
  affectedCookies?: AffectedCookie[];
};

type StoredFields = Omit<
  StoredFinding,
  "name" | "description" | "severity" | "validationStatus" | "suggestedSeverity" | "confirmationMethod" | "groupKey" | "affectedCookies"
>;

const CONFIRMED_STATUSES: ReadonlySet<ValidationStatus> = new Set(["validated", "exploitable"]);
const RANKED_SEVERITIES: ReadonlySet<Severity> = new Set(["low", "medium", "high", "critical"]);

// A stored finding counts as a confirmed vulnerability (publishable, History
// coloured at its real severity) only when actively verified at a ranked
// severity. Everything else is an informational signal.
export function isConfirmedVulnerability(finding: Pick<StoredFinding, "validationStatus" | "severity">): boolean {
  return CONFIRMED_STATUSES.has(finding.validationStatus) && RANKED_SEVERITIES.has(finding.severity);
}

function statusFor(finding: ClassifiableFinding): ValidationStatus {
  return finding.validationStatus ?? (finding.severity === "info" ? "informational" : "suspected");
}

// Classify a check finding for storage: an actively confirmed vulnerability
// (validated/exploitable at a ranked severity) keeps its severity and becomes a
// real finding; everything else is demoted to an informational signal that only
// carries a suggestedSeverity, so unproven high-severity guesses never masquerade
// as confirmed vulnerabilities.
export function storedFindingFor(finding: ClassifiableFinding, fields: StoredFields): StoredFinding {
  const status = statusFor(finding);
  const confirmed = CONFIRMED_STATUSES.has(status) && RANKED_SEVERITIES.has(finding.severity);
  return {
    ...fields,
    name: finding.name,
    description: finding.description,
    groupKey: finding.groupKey,
    affectedCookies: finding.affectedCookies,
    severity: confirmed ? finding.severity : "info",
    suggestedSeverity: finding.severity,
    validationStatus: confirmed ? status : CONFIRMED_STATUSES.has(status) ? "informational" : status,
    confirmationMethod: confirmed ? "automatic" : undefined,
  };
}

export function reporterForFinding(stored: Pick<StoredFinding, "host">, request?: { getHost?: () => string | undefined }): string {
  const host = String(request?.getHost?.() ?? stored.host ?? "").trim().toLowerCase().replace(/\.$/, "");
  if (!host) throw new Error("Confirmed finding requires a request host");
  return `OffensIA Scanner · ${host}`;
}

type NativeFindingSDK = {
  findings: { create: (input: { reporter: string; request: unknown; title: string; description: string; dedupeKey: string }) => Promise<{ getId?: () => string } | undefined> };
};

// Publish a confirmed vulnerability as a native Caido finding, grouped per host
// through the reporter and deduped by the stored finding id. Idempotent. `sdk`
// and `request` are passed through untyped to stay decoupled from the Caido SDK
// surface (the caller supplies the real BackendSDK and Request).
export async function publishConfirmedFinding(
  sdk: unknown,
  stored: StoredFinding,
  request: unknown,
  evidence?: string,
): Promise<StoredFinding> {
  if (!CONFIRMED_STATUSES.has(stored.validationStatus) || !RANKED_SEVERITIES.has(stored.severity)) {
    throw new Error("Only confirmed vulnerabilities can be published");
  }
  if (stored.nativeFindingID !== undefined) return stored;
  const description =
    `Severity: \`${stored.severity.toUpperCase()}\`. Validation: \`${stored.validationStatus}\` (${stored.confirmationMethod ?? "automatic"}). ` +
    `Check: \`${stored.checkID}\`.\n\n${stored.description}${evidence ? `\n\nManual verification: ${evidence}` : ""}`;
  const nativeFinding = await (sdk as NativeFindingSDK).findings.create({
    reporter: reporterForFinding(stored, request as { getHost?: () => string | undefined }),
    request,
    title: stored.name,
    description,
    dedupeKey: `offensia-confirmed:${stored.id}`,
  });
  stored.nativeFindingID = nativeFinding?.getId?.() ?? stored.id;
  stored.confirmedAt = Date.now();
  return stored;
}

// If automatic native publication fails, demote the finding back to an
// informational signal so the UI never shows an unpublished "confirmed".
export function handleAutomaticPublicationError(
  sdk: { console?: { error?: (message: string) => void } },
  stored: StoredFinding,
  error: unknown,
): void {
  stored.validationStatus = "suspected";
  stored.severity = "info";
  stored.confirmationMethod = undefined;
  stored.publicationError = error instanceof Error ? error.message : "Unknown publication error";
  sdk.console?.error?.(`OffensIA could not publish confirmed finding: ${error}`);
}

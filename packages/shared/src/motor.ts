export type ExecutionMode = "passive" | "active-bounded" | "assisted" | "lab";
export type OobProvider = "dnshook" | "generic-json";
export type Capability = "oob" | "browser" | "identity" | "raw-socket" | "lab";
export type CoverageStatus =
  | "passed"
  | "failed"
  | "blocked"
  | "not-applicable"
  | "not_tested"
  | "tested_negative"
  | "inconclusive"
  | "suspected"
  | "validated";

export type OobConfig = {
  provider: OobProvider;
  zones: string[];
  callbackApiUrl: string;
  pollTimeoutMs: number;
  maxEvents: number;
};

export type BrowserConfig = {
  enabled: boolean;
  executablePath: string;
  maxPages: number;
  allowedOrigins: string[];
};

export type IdentityConfig = {
  accountARequestID?: string;
  accountBRequestID?: string;
  syntheticObjectRequestIDs: string[];
};

export type LabConfig = {
  enabled: boolean;
  allowRawDesync: boolean;
  allowCommandProof: boolean;
  allowUploadExecution: boolean;
  maxParallel: number;
};

export type MotorConfig = {
  mode: ExecutionMode;
  maxRequests: number;
  maxVariantsPerFamily: number;
  timingThresholdMs: number;
  seed: string;
  oob: OobConfig;
  browser: BrowserConfig;
  identities: IdentityConfig;
  lab: LabConfig;
};

export type MotorConfigInput = Partial<Omit<MotorConfig, "oob" | "browser" | "identities" | "lab">> & {
  oob?: Partial<OobConfig>;
  browser?: Partial<BrowserConfig>;
  identities?: Partial<IdentityConfig>;
  lab?: Partial<LabConfig>;
};

export type CoverageRecord = {
  surface: string;
  checkID: string;
  status: CoverageStatus;
  confidence?: "low" | "medium" | "high";
  evidenceRequestID?: string;
  revisitWhen?: string[];
  stale?: boolean;
};

export type EvidenceRecord = {
  testID: string;
  checkID: string;
  targetRequestID: string;
  status: CoverageStatus;
  baselineRequestID?: string;
  controlRequestID?: string;
  probeRequestID?: string;
  oracle: string;
  negativeControl: string;
  repetitions: number;
  limitations: string[];
};

export type PayloadVariant = {
  id: string;
  family: string;
  value: string;
  encoding?: string;
  method?: string;
  contentType?: string;
  channel?: string;
  identity?: string;
  risk: "low" | "medium" | "high";
  oracle: string;
  negativeControl: string;
  maxRequests: number;
};

const DNSHOOK_ZONE = /^[a-f0-9-]{36}\.dnshook\.site$/;
const DNS_ZONE = /^[a-z0-9-]+(?:\.[a-z0-9-]+)+$/;

export function defaultMotorConfig(): MotorConfig {
  return {
    mode: "active-bounded",
    maxRequests: 10000,
    maxVariantsPerFamily: 250,
    timingThresholdMs: 4500,
    seed: "offensia",
    oob: {
      provider: "dnshook",
      zones: [],
      callbackApiUrl: "",
      pollTimeoutMs: 180000,
      maxEvents: 100,
    },
    browser: {
      enabled: false,
      executablePath: "chromium",
      maxPages: 8,
      allowedOrigins: [],
    },
    identities: {
      syntheticObjectRequestIDs: [],
    },
    lab: {
      enabled: false,
      allowRawDesync: false,
      allowCommandProof: false,
      allowUploadExecution: false,
      maxParallel: 2,
    },
  };
}

function boundedInteger(value: number, name: string, min: number, max: number): number {
  if (!Number.isInteger(value) || value < min || value > max) {
    throw new Error(`${name} must be an integer between ${min} and ${max}`);
  }
  return value;
}

function normalizeZones(input: Partial<OobConfig>, provider: OobProvider): string[] {
  const zones = [...new Set((input.zones ?? []).map((zone) => zone.trim().toLowerCase().replace(/\.$/, "")).filter(Boolean))];
  if (zones.length > 10) throw new Error("A maximum of 10 OOB zones is allowed");
  for (const zone of zones) {
    if (provider === "dnshook" && !DNSHOOK_ZONE.test(zone)) throw new Error(`Invalid DNSHook zone: ${zone}`);
    if (provider === "generic-json" && !DNS_ZONE.test(zone)) throw new Error(`Invalid OOB zone: ${zone}`);
  }
  return zones;
}

function normalizeCallbackUrl(input: Partial<OobConfig>): string {
  const callbackApiUrl = (input.callbackApiUrl ?? "").trim();
  if (input.provider === "dnshook") return callbackApiUrl;
  if (!callbackApiUrl.includes("{zone}")) throw new Error("The callback API URL must include {zone}");
  const parsed = new URL(callbackApiUrl.replaceAll("{zone}", "example.org"));
  const local = ["localhost", "127.0.0.1", "[::1]"].includes(parsed.hostname);
  if (parsed.protocol !== "https:" && !(parsed.protocol === "http:" && local)) {
    throw new Error("The callback API must use HTTPS or HTTP on localhost");
  }
  return callbackApiUrl;
}

export function normalizeMotorConfig(input: MotorConfigInput = {}): MotorConfig {
  const defaults = defaultMotorConfig();
  const provider = input.oob?.provider ?? defaults.oob.provider;
  const browserEnabled = input.browser?.enabled ?? defaults.browser.enabled;
  const labEnabled = input.lab?.enabled ?? defaults.lab.enabled;
  return {
    mode: input.mode ?? defaults.mode,
    maxRequests: boundedInteger(input.maxRequests ?? defaults.maxRequests, "maxRequests", 1, 10000),
    maxVariantsPerFamily: boundedInteger(input.maxVariantsPerFamily ?? defaults.maxVariantsPerFamily, "maxVariantsPerFamily", 1, 10000),
    timingThresholdMs: boundedInteger(input.timingThresholdMs ?? defaults.timingThresholdMs, "timingThresholdMs", 1, 120000),
    seed: input.seed ?? defaults.seed,
    oob: {
      provider,
      zones: normalizeZones(input.oob ?? {}, provider),
      callbackApiUrl: normalizeCallbackUrl(input.oob ?? {}),
      pollTimeoutMs: boundedInteger(input.oob?.pollTimeoutMs ?? defaults.oob.pollTimeoutMs, "oob.pollTimeoutMs", 1000, 600000),
      maxEvents: boundedInteger(input.oob?.maxEvents ?? defaults.oob.maxEvents, "oob.maxEvents", 1, 1000),
    },
    browser: {
      enabled: browserEnabled,
      executablePath: (input.browser?.executablePath ?? defaults.browser.executablePath).trim(),
      maxPages: boundedInteger(input.browser?.maxPages ?? defaults.browser.maxPages, "browser.maxPages", 1, 64),
      allowedOrigins: input.browser?.allowedOrigins ?? defaults.browser.allowedOrigins,
    },
    identities: {
      accountARequestID: input.identities?.accountARequestID,
      accountBRequestID: input.identities?.accountBRequestID,
      syntheticObjectRequestIDs: input.identities?.syntheticObjectRequestIDs ?? defaults.identities.syntheticObjectRequestIDs,
    },
    lab: {
      enabled: labEnabled,
      allowRawDesync: input.lab?.allowRawDesync ?? defaults.lab.allowRawDesync,
      allowCommandProof: input.lab?.allowCommandProof ?? defaults.lab.allowCommandProof,
      allowUploadExecution: input.lab?.allowUploadExecution ?? defaults.lab.allowUploadExecution,
      maxParallel: boundedInteger(input.lab?.maxParallel ?? defaults.lab.maxParallel, "lab.maxParallel", 1, 5),
    },
  };
}

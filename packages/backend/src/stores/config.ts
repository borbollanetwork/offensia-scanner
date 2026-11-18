import type { BackendSDK } from "../types";
import { defaultMotorConfig, normalizeMotorConfig, ScanAggressivity, type Severity, type UserConfig } from "shared";

const DEFAULT_SEVERITIES: Severity[] = [
  "info",
  "low",
  "medium",
  "high",
  "critical",
];

function defaultConfig(): UserConfig {
  return {
    scanMode: "medium",
    activeOverrides: {},
    passive: {
      enabled: true,
      aggressivity: ScanAggressivity.LOW,
      scopeIDs: [],
      concurrentTargets: 2,
      concurrentRequests: 5,
      severities: DEFAULT_SEVERITIES,
      overrides: {},
    },
    requestTimeout: 120,
    motor: defaultMotorConfig(),
    defaults: {
      aggressivity: ScanAggressivity.MEDIUM,
      concurrentChecks: 1,
      allowLoginSqlProbes: false,
      concurrentRequests: 10,
      concurrentTargets: 3,
      requestsDelayMs: 0,
    },
  };
}

export class ConfigStore {
  private static instance: ConfigStore | undefined;
  private config: UserConfig = defaultConfig();

  static get(): ConfigStore {
    if (ConfigStore.instance === undefined) {
      ConfigStore.instance = new ConfigStore();
    }
    return ConfigStore.instance;
  }

  async initialize(_sdk: BackendSDK): Promise<void> {
    // Config could be persisted via sdk storage; using defaults for now
  }

  async switchProject(_projectId: string | undefined): Promise<void> {
    // Reload per-project config if persisted
  }

  getUserConfig(): UserConfig {
    return this.config;
  }

  updateUserConfig(config: Partial<UserConfig>): UserConfig {
    const defaults = config.defaults;
    if (defaults) {
      const threads = defaults.concurrentChecks;
      if (threads !== undefined && (!Number.isInteger(threads) || threads < 1 || threads > 4)) {
        throw new Error("Threads must be between 1 and 4");
      }
      if (defaults.allowLoginSqlProbes !== undefined && typeof defaults.allowLoginSqlProbes !== "boolean") {
        throw new Error("Login SQL probes flag must be boolean");
      }
    }
    this.config = {
      ...this.config,
      ...config,
      motor: config.motor === undefined ? this.config.motor : normalizeMotorConfig(config.motor),
      defaults: { ...this.config.defaults, ...defaults },
    };
    return this.config;
  }
}

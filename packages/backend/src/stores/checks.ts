import type { Check } from "engine";
import type { CheckMetadata, CheckType } from "shared";

export type CheckOverride = { enabled: boolean };

export class ChecksStore {
  private static instance: ChecksStore | undefined;
  private checks: Check[] = [];

  static get(): ChecksStore {
    if (ChecksStore.instance === undefined) {
      ChecksStore.instance = new ChecksStore();
    }
    return ChecksStore.instance;
  }

  register(...checks: Check[]): void {
    this.checks.push(...checks);
  }

  getAll(): Check[] {
    return this.checks;
  }

  getMetadata(): CheckMetadata[] {
    return this.checks.map((check) => check.metadata);
  }

  select(options: {
    type: CheckType;
    overrides?: Record<string, CheckOverride>;
  }): Check[] {
    return this.checks.filter((check) => {
      if (check.metadata.type !== options.type) return false;
      const override = options.overrides?.[check.metadata.id];
      if (override !== undefined && !override.enabled) return false;
      return true;
    });
  }
}

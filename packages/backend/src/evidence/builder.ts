import type { Finding, RuntimeContext } from "engine";
import type { Severity, ValidationStatus } from "shared";

export class EvidenceBuilder {
  private control?: { requestID: string; description: string };
  private probe?: { requestID: string; payload: string };
  private oracle?: string;

  constructor(private readonly input: { checkID: string; name: string; targetRequestID: string }) {}

  withControl(input: { requestID: string; description: string }): this {
    this.control = input;
    return this;
  }

  withProbe(input: { requestID: string; payload: string }): this {
    this.probe = input;
    return this;
  }

  withOracle(oracle: string): this {
    this.oracle = oracle;
    return this;
  }

  build(status: ValidationStatus, severity: Severity): Finding {
    const validationStatus = (status === "validated" || status === "exploitable") && this.oracle === undefined
      ? "inconclusive"
      : status;
    const sections = [
      `## Validation\n${validationStatus}`,
      this.control ? `## Negative control\n${this.control.description} (request ${this.control.requestID})` : undefined,
      this.probe ? `## Probe\n${this.probe.payload} (request ${this.probe.requestID})` : undefined,
      this.oracle ? `## Oracle\n${this.oracle}` : undefined,
    ].filter((section): section is string => section !== undefined);
    return {
      name: this.input.name,
      description: sections.join("\n\n"),
      severity,
      validationStatus,
      correlation: {
        requestID: this.input.targetRequestID,
        locations: [],
      },
    };
  }
}

export type EvidenceRuntimeContext = RuntimeContext;

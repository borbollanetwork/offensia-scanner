import type { PayloadVariant } from "shared";

export type PayloadFamily = {
  id: string;
  baseValues: string[];
  risk: PayloadVariant["risk"];
  oracle: string;
  negativeControl: string;
  maxRequests: number;
};

export type PayloadContext = {
  seed: string;
  methods?: string[];
  contentTypes?: string[];
  channels?: string[];
  identities?: string[];
};

import type { BasicRequest } from "./request";

export type QueueTaskStatus =
  | "pending"
  | "running"
  | "completed"
  | "cancelled"
  | "failed";

export type QueueTask = {
  id: string;
  request: BasicRequest;
  status: QueueTaskStatus;
  executedChecks: string[];
  error?: string;
};

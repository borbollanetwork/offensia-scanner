import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const bundle = await readFile(new URL("../backend/index.js", import.meta.url), "utf8");
const moduleUrl = `data:text/javascript;base64,${Buffer.from(`${bundle}\nexport { FindingsStore, QueueStore, RequestLogStore };`).toString("base64")}`;
const { init, FindingsStore, QueueStore, RequestLogStore } = await import(moduleUrl);

test("switching Caido projects clears plugin findings from the previous project", async () => {
  const api = new Map();
  let onProjectChange;
  let currentProjectId = "project-a";
  const sdk = {
    api: { register: (name, handler) => api.set(name, handler) },
    projects: { getCurrent: async () => ({ getId: () => currentProjectId }) },
    events: {
      onInterceptResponse: () => {},
      onProjectChange: (handler) => { onProjectChange = handler; },
    },
  };

  await init(sdk);
  FindingsStore.get().add({
    checkID: "test-check",
    host: "project-a.invalid",
    path: "/only-in-a",
    name: "Synthetic finding",
    description: "Synthetic data only",
  });
  RequestLogStore.get().upsert("project-a-scan", { id: 1, method: "GET", host: "project-a.invalid", path: "/probe" });
  assert.equal(api.get("getFindings")().length, 1);
  await onProjectChange(sdk, { getId: () => currentProjectId });
  assert.equal(api.get("getFindings")().length, 1);
  let passiveCancelCalls = 0;
  QueueStore.get().addActiveRunnable("synthetic-passive", {
    cancel: async () => { passiveCancelCalls += 1; },
  });

  currentProjectId = "project-b";
  await onProjectChange(sdk, { getId: () => currentProjectId });
  assert.deepEqual(api.get("getFindings")(), []);
  assert.deepEqual(api.get("getRequestLogs")().entries, []);
  assert.equal(passiveCancelCalls, 1);
  assert.equal(QueueStore.get().runnables.size, 0);
});

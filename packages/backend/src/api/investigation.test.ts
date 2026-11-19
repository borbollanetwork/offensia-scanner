import { describe, expect, it, beforeEach } from "vitest";
import { type StoredFinding } from "shared";

import { apiGetFindingInvestigation, apiStartFindingInvestigation } from "./index";
import { FindingsStore } from "../stores/findings";
import { ChecksStore } from "../stores/checks";
import { ScannerStore } from "../stores/scanner";
import { setSDK } from "../sdk";

type ReqSpec = { path: string; method: string; body?: string; query?: string; inScope?: boolean };

const REQUESTS = new Map<string, ReqSpec>([
  ["41", { path: "/view", method: "POST", body: "jsf_tree_64=observed" }],
  ["42", { path: "/other", method: "GET", query: "jsf_tree_64=observed" }],
  ["43", { path: "/excluded", method: "POST", body: "jsf_tree_64=observed", inScope: false }],
  ["72", { path: "/form", method: "POST", body: "class.module.classLoader=1" }],
]);

function requestFor(id: string, host = "lab.invalid") {
  const spec = REQUESTS.get(id);
  if (!spec) return undefined;
  return {
    getId: () => id,
    getHost: () => host,
    getPath: () => spec.path,
    getMethod: () => spec.method,
    getQuery: () => spec.query ?? "",
    getBody: () => ({ toText: () => spec.body ?? "" }),
    inScope: spec.inScope !== false,
  };
}

function installSDK(host = "lab.invalid") {
  setSDK({
    requests: {
      get: async (id: string) => {
        const request = requestFor(id, host);
        return request ? { request, response: {} } : undefined;
      },
      inScope: (request: { inScope?: boolean }) => request?.inScope !== false,
    },
    console: { error: () => {} },
  } as never);
}

function fakeCheck(id: string) {
  return {
    metadata: { id, type: "active" },
    create: () => ({ getCurrentStepName: () => "synthetic", tick: async () => ({ status: "done" }), getFindings: () => [] }),
  } as never;
}

function stored(partial: Partial<StoredFinding> & Pick<StoredFinding, "id" | "checkID" | "name" | "validationStatus" | "requestID">): StoredFinding {
  return {
    description: "",
    severity: "info",
    sessionID: "s",
    host: "lab.invalid",
    path: "/view",
    detectedAt: 1,
    ...partial,
  } as StoredFinding;
}

describe("finding investigation (staged opt-in proofs)", () => {
  beforeEach(() => {
    FindingsStore.get().clear();
    installSDK();
  });

  it("stages a JSF proof dns -> rce, gating the command proof on DNS confirmation and an opt-in", async () => {
    const store = FindingsStore.get();
    store.add(stored({ id: "finding-41", checkID: "java-deser-watch", name: "JSF serialized ViewState observed", validationStatus: "suspected", requestID: "41", path: "/view" }));

    const plan = await apiGetFindingInvestigation(null, "finding-41");
    expect(plan.kind).toBe("jsf");
    expect(plan.occurrences.map((o) => o.requestID)).toEqual(["41"]);
    expect(plan.occurrences[0]?.proofEligible).toBe(true);

    // rce before any DNS confirmation (with consent) -> blocked on DNS evidence
    await expect(apiStartFindingInvestigation(null, "finding-41", "41", "rce", true)).rejects.toThrow(/DNS confirmado/i);
    // a request outside this finding's occurrences
    await expect(apiStartFindingInvestigation(null, "finding-41", "99", "dns", false)).rejects.toThrow(/request original/i);

    ChecksStore.get().register(fakeCheck("jsf-deser-dns-proof"));
    const dnsSessionID = await apiStartFindingInvestigation(null, "finding-41", "41", "dns", false);
    const dnsSession = ScannerStore.get().getSession(dnsSessionID);
    expect(dnsSession?.config.selectedCheckIDs).toEqual(["jsf-deser-dns-proof"]);
    expect(dnsSession?.config.allowCrawling).toBe(false);

    // a request-specific DNS proof unlocks dnsConfirmed for the same host+path
    store.add(stored({ id: "dns-proof", checkID: "jsf-deser-dns-proof", name: "JSF Java deserialization DNS callback", validationStatus: "validated", severity: "medium", requestID: "141", host: "lab.invalid", path: "/view" }));
    const advanced = await apiGetFindingInvestigation(null, "finding-41");
    expect(advanced.occurrences[0]?.dnsConfirmed).toBe(true);

    // rce still requires the explicit opt-in even once DNS is confirmed
    await expect(apiStartFindingInvestigation(null, "finding-41", "41", "rce", false)).rejects.toThrow(/opt-in/i);

    ChecksStore.get().register(fakeCheck("jsf-deser-rce-proof"));
    const rceSessionID = await apiStartFindingInvestigation(null, "finding-41", "41", "rce", true);
    const rceSession = ScannerStore.get().getSession(rceSessionID);
    expect(rceSession?.config.selectedCheckIDs).toEqual(["jsf-deser-rce-proof"]);
    expect(rceSession?.config.allowJsfRceProof).toBe(true);
    expect(rceSession?.config.allowCrawling).toBe(false);
  });

  it("refuses the DNS proof on a GET occurrence without jsf_tree_64 in the body", async () => {
    FindingsStore.get().add(stored({ id: "finding-42", checkID: "java-deser-watch", name: "JSF serialized ViewState observed", validationStatus: "suspected", requestID: "42", path: "/other" }));
    const plan = await apiGetFindingInvestigation(null, "finding-42");
    expect(plan.occurrences[0]?.proofEligible).toBe(false);
    await expect(apiStartFindingInvestigation(null, "finding-42", "42", "dns", false)).rejects.toThrow(/POST.*jsf_tree_64/i);
  });

  it("starts the Spring4Shell JSP proof only after explicit write consent", async () => {
    installSDK("spring.lab.invalid");
    const store = FindingsStore.get();
    store.add(stored({ id: "spring-candidate", checkID: "spring4shell-passive", name: "Spring4Shell classloader binding path observed", validationStatus: "suspected", requestID: "72", host: "spring.lab.invalid", path: "/form" }));

    await expect(apiStartFindingInvestigation(null, "spring-candidate", "72", "jsp", false)).rejects.toThrow(/opt-in/i);
    await expect(apiStartFindingInvestigation(null, "spring-candidate", "72", "dns", true)).rejects.toThrow(/Spring4Shell/i);

    ChecksStore.get().register(fakeCheck("spring4shell-jsp-proof"));
    const sessionID = await apiStartFindingInvestigation(null, "spring-candidate", "72", "jsp", true);
    const session = ScannerStore.get().getSession(sessionID);
    expect(session?.config.selectedCheckIDs).toEqual(["spring4shell-jsp-proof"]);
    expect(session?.config.allowSpring4ShellWriteProbe).toBe(true);
    expect(session?.config.allowDirectoryBruteforce).toBe(false);
  });
});

import { describe, expect, it, vi } from "vitest";

import { highlightRequest } from "./highlight";

function setup() {
  const request = { getId: () => "request-1", getHost: () => "example.test", getPath: () => "/login" };
  const sdk = {
    api: { send: vi.fn(async () => undefined) },
    findings: { create: vi.fn(async () => undefined) },
    projects: { getCurrent: vi.fn(async () => ({ getId: () => "project-1" })) },
  };
  return { sdk, request };
}

describe("highlightRequest", () => {
  it("emits the visual highlight and creates an informational native Finding", async () => {
    const { sdk, request } = setup();
    await highlightRequest({
      sdk: sdk as never,
      request: request as never,
      checkID: "richfaces",
      title: "Deserialization confirmed",
      validationStatus: "validated",
      color: "#f97316",
    });
    expect(sdk.api.send).toHaveBeenCalledWith("highlight", expect.objectContaining({
      requestID: "request-1",
      color: "#f97316",
      checkID: "richfaces",
    }));
    expect(sdk.findings.create).toHaveBeenCalledWith(expect.objectContaining({
      title: "[HIGHLIGHT] Deserialization confirmed",
      reporter: "OffensIA Highlight",
      request,
      dedupeKey: "highlight|request-1|richfaces|validated",
    }));
    expect(sdk.findings.create).toHaveBeenCalledWith(expect.objectContaining({
      description: expect.stringContaining("visual highlight"),
    }));
    expect(sdk.findings.create).toHaveBeenCalledWith(expect.objectContaining({
      description: expect.stringContaining("informational"),
      validationStatus: "informational",
    }));
  });

  it("does not duplicate an identical highlight", async () => {
    const { sdk, request } = setup();
    request.getId = () => "request-2";
    const input = {
      sdk: sdk as never,
      request: request as never,
      checkID: "richfaces",
      title: "Deserialization confirmed",
      validationStatus: "validated" as const,
      color: "#f97316",
    };
    await highlightRequest(input);
    await highlightRequest(input);
    expect(sdk.api.send).toHaveBeenCalledTimes(1);
    expect(sdk.findings.create).toHaveBeenCalledTimes(1);
  });

  it("allows a retry when native finding creation fails", async () => {
    const { sdk, request } = setup();
    request.getId = () => "request-3";
    sdk.findings.create
      .mockRejectedValueOnce(new Error("native unavailable"))
      .mockResolvedValueOnce(undefined);
    const input = {
      sdk: sdk as never,
      request: request as never,
      checkID: "richfaces",
      title: "Retry highlight",
      validationStatus: "validated" as const,
      color: "#f97316",
    };
    await expect(highlightRequest(input)).rejects.toThrow("native unavailable");
    await highlightRequest(input);
    expect(sdk.findings.create).toHaveBeenCalledTimes(2);
    expect(sdk.api.send).toHaveBeenCalledTimes(1);
  });
});

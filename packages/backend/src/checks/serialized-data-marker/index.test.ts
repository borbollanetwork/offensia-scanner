import { describe, expect, it } from "vitest";

import { detectSerializedData } from "./index";

describe("serialized data signatures", () => {
  it("detects Java binary magic bytes without decoding text", () => {
    const result = detectSerializedData(new Uint8Array([0xac, 0xed, 0x00, 0x05, 0x73]), "", "response body");
    expect(result).toEqual([{ format: "Java Object Serialization", section: "response body", evidence: "AC ED 00 05" }]);
  });

  it("detects PHP objects and Java Base64 in text", () => {
    const text = 'session=O:4:"User":1:{s:2:"id";i:1;} data=rO0ABXNhbXBsZWRhdGE=';
    const result = detectSerializedData(undefined, text, "request query");
    expect(result.map((item) => item.format)).toContain("PHP serialized object");
    expect(result.map((item) => item.format)).toContain("Java Object Serialization (Base64)");
  });

  it("detects URL-encoded Java streams and hex signatures", () => {
    const text = "state=rO0ABXNhbXBsZWRhdGE%3D&raw=aced00057300";
    const formats = detectSerializedData(undefined, text, "request query").map((item) => item.format);
    expect(formats).toContain("Java Object Serialization (Base64)");
    expect(formats).toContain("Java Object Serialization (hex)");
  });

  it("does not treat an invalid Java-like prefix as a serialized stream", () => {
    expect(detectSerializedData(undefined, "state=rO0ABinvalid___", "request query")).toEqual([]);
  });

  it("does not flag short or partial signatures", () => {
    expect(detectSerializedData(new Uint8Array([0xac, 0xed]), "O:4:User", "body")).toEqual([]);
  });
});

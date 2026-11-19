import { deflateSync, Gunzip } from "fflate/browser";

import { base64ToBytes, bytesToBase64, bytesToHex, concatBytes } from "../../utils/bytes";

export type RichFacesPadding = "keep" | "strip";

export function encodeRichFacesData(stream: Uint8Array, padding: RichFacesPadding = "keep"): string {
  const encoded = bytesToBase64(deflateSync(stream))
    .replaceAll("+", "-")
    .replaceAll("/", ".")
    .replaceAll("=", "_");
  return padding === "strip" ? encoded.replace(/_+$/g, "") : encoded;
}

export function detectRichFacesAlphabet(value: string): "." | "!" {
  return value.includes("!") ? "!" : ".";
}

export function decodeGzipJavaStream(value: string): boolean {
  try {
    const compressed = base64ToBytes(value.replace(/ /g, "+"));
    if (compressed.length < 18 || compressed.length > 200000) return false;
    const chunks: Uint8Array[] = [];
    let size = 0;
    const gunzip = new Gunzip((chunk) => {
      size += chunk.length;
      if (size > 1000000) throw new Error("GZIP output exceeds safety limit");
      chunks.push(chunk);
    });
    gunzip.push(compressed, true);
    const raw = concatBytes(chunks);
    return raw.length >= 8 && bytesToHex(raw.subarray(0, 4)) === "aced0005";
  } catch {
    return false;
  }
}

export function decodeJavaStream(value: string): boolean {
  try {
    const raw = base64ToBytes(value.replace(/ /g, "+"));
    return raw.length >= 8 && bytesToHex(raw.subarray(0, 4)) === "aced0005";
  } catch {
    return false;
  }
}

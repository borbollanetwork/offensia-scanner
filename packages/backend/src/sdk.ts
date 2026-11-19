import { type BackendSDK } from "./types";

let sdkInstance: BackendSDK | undefined;

export function setSDK(sdk: BackendSDK): void {
  sdkInstance = sdk;
}

export function getSDK(): BackendSDK {
  if (sdkInstance === undefined) {
    throw new Error("SDK not initialized");
  }
  return sdkInstance;
}

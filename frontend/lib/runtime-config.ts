import "server-only";

const defaultAPIBaseURL = "http://localhost:8080";
const legacyAPIBaseURLEnv = "NEXT_PUBLIC_API_BASE_URL";
const proxyPrefix = "/gateway";

export function runtimeAPIBaseURL() {
  return (
    process.env.TOKENHUB_API_BASE_URL?.trim() ||
    process.env[legacyAPIBaseURLEnv]?.trim() ||
    defaultAPIBaseURL
  );
}

// Base URL handed to the browser. When a same-origin proxy target is configured
// the console calls /gateway/* on its own origin and app/gateway forwards to the
// backend, which keeps the browser away from CORS and private backend addresses.
export function clientAPIBaseURL() {
  if (process.env.TOKENHUB_API_PROXY_TARGET?.trim()) {
    return proxyPrefix;
  }
  return runtimeAPIBaseURL();
}

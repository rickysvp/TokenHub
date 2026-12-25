import type { NextRequest } from "next/server";

// Same-origin API proxy for deployments where the Go backend is not reachable
// from the browser directly (no public inbound port, or cross-origin blocked).
// The browser talks to /gateway/* on this origin and the server forwards to
// TOKENHUB_API_PROXY_TARGET. Without that variable nothing is proxied and the
// console keeps talking to TOKENHUB_API_BASE_URL as before.

const hopByHopHeaders = new Set([
  "connection",
  "keep-alive",
  "proxy-authenticate",
  "proxy-authorization",
  "te",
  "trailer",
  "transfer-encoding",
  "upgrade",
  "host",
  "content-length",
]);

export const dynamic = "force-dynamic";

function proxyTarget(): string {
  return (process.env.TOKENHUB_API_PROXY_TARGET ?? "").trim().replace(/\/+$/, "");
}

async function forward(
  request: NextRequest,
  context: { params: Promise<{ path?: string[] }> },
): Promise<Response> {
  const base = proxyTarget();
  if (!base) {
    return new Response(
      JSON.stringify({
        error: {
          code: "proxy_unconfigured",
          message: "TOKENHUB_API_PROXY_TARGET is not configured",
          type: "server_error",
        },
      }),
      { status: 500, headers: { "content-type": "application/json" } },
    );
  }

  const { path } = await context.params;
  const suffix = (path ?? []).map(encodeURIComponent).join("/");
  const incomingURL = new URL(request.url);
  const target = new URL(`${base}/${suffix}`);
  target.search = incomingURL.search;

  const headers = new Headers();
  request.headers.forEach((value, key) => {
    if (!hopByHopHeaders.has(key.toLowerCase())) headers.set(key, value);
  });
  // Identify as a server-side proxy instead of forwarding the browser agent,
  // so tunnels and WAFs on the backend side treat this as machine traffic.
  headers.set("user-agent", "TokenHub-Console-Proxy/1.0");
  headers.delete("origin");
  headers.delete("referer");

  const method = request.method.toUpperCase();
  const hasBody = method !== "GET" && method !== "HEAD";

  const upstream = await fetch(target, {
    method,
    headers,
    body: hasBody ? await request.arrayBuffer() : undefined,
    redirect: "manual",
    cache: "no-store",
  });

  const responseHeaders = new Headers();
  upstream.headers.forEach((value, key) => {
    if (!hopByHopHeaders.has(key.toLowerCase())) responseHeaders.set(key, value);
  });

  return new Response(upstream.body, {
    status: upstream.status,
    statusText: upstream.statusText,
    headers: responseHeaders,
  });
}

export const GET = forward;
export const HEAD = forward;
export const POST = forward;
export const PUT = forward;
export const PATCH = forward;
export const DELETE = forward;
export const OPTIONS = forward;

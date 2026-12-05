// LC-X-NOAMZ: Global test network guard blocking all outbound HTTP/HTTPS requests to non-local hosts.
import http from "node:http";
import https from "node:https";

const ALLOWED_LOCAL_HOSTS = new Set(["127.0.0.1", "localhost", "::1"]);

export interface BlockedRequestRecord {
  transport: "fetch" | "http" | "https";
  host: string;
}

const blockedRequests: BlockedRequestRecord[] = [];
let installed = false;

function extractHostFromUrl(input: string | URL): string {
  try {
    const parsed = input instanceof URL ? input : new URL(input);
    return parsed.hostname.toLowerCase();
  } catch {
    return "unknown";
  }
}

function isAllowedLocalHost(host: string): boolean {
  return ALLOWED_LOCAL_HOSTS.has(host.toLowerCase());
}

export function getBlockedOutboundRequests(): readonly BlockedRequestRecord[] {
  return blockedRequests;
}

export function resetBlockedOutboundRequests(): void {
  blockedRequests.length = 0;
}

type NodeRequestFn = (
  urlOrOptions: string | URL | http.RequestOptions,
  ...rest: unknown[]
) => http.ClientRequest;

function wrapNodeTransport(mod: typeof http | typeof https, transport: "http" | "https"): void {
  const originalRequest = mod.request.bind(mod) as unknown as NodeRequestFn;

  const guardedRequest: NodeRequestFn = (urlOrOptions, ...rest) => {
    let host = "localhost";
    if (typeof urlOrOptions === "string" || urlOrOptions instanceof URL) {
      host = extractHostFromUrl(urlOrOptions);
    } else if (urlOrOptions && typeof urlOrOptions === "object") {
      const rawHost = String(urlOrOptions.hostname ?? urlOrOptions.host ?? "localhost");
      host = rawHost.split(":")[0]?.toLowerCase() ?? "localhost";
    }
    if (!isAllowedLocalHost(host)) {
      blockedRequests.push({ transport, host });
      throw new Error(
        `LC-X-NOAMZ: Outbound ${transport} request blocked by test network guard (host: ${host})`,
      );
    }
    return originalRequest(urlOrOptions, ...rest);
  };

  // Cast bridges Node's multi-signature http.request/get overloads.
  mod.request = guardedRequest as unknown as typeof mod.request;
  mod.get = ((urlOrOptions: string | URL | http.RequestOptions, ...rest: unknown[]) => {
    const request = guardedRequest(urlOrOptions, ...rest);
    request.end();
    return request;
  }) as unknown as typeof mod.get;
}

export function installNetworkGuard(): void {
  if (installed) {
    return;
  }
  installed = true;

  const originalFetch = globalThis.fetch;
  globalThis.fetch = (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const rawUrl =
      typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
    const host = extractHostFromUrl(rawUrl);
    if (!isAllowedLocalHost(host)) {
      blockedRequests.push({ transport: "fetch", host });
      return Promise.reject(
        new Error(`LC-X-NOAMZ: Outbound fetch blocked by test network guard (host: ${host})`),
      );
    }
    return originalFetch(input, init);
  };

  wrapNodeTransport(http, "http");
  wrapNodeTransport(https, "https");
}

installNetworkGuard();

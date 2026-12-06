// downloads images for the pdf pages on chrome's behalf, so chrome itself never touches the network.
// every name is resolved here first and refused if any of its addresses is private or internal.
// the connection then goes to the address that was checked, so a name cannot switch to a private
// address between the check and the download (dns rebinding). redirects are checked the same way.

import https from "https";
import { lookup as systemLookup, type LookupAddress } from "dns";
import { isIP } from "net";
import { isBlockedAddress, isBlockedHost } from "./blockedHosts";

export interface FetchedResource {
  status: number;
  contentType: string;
  body: Buffer;
}

// thrown when a link points somewhere the pdf may not load from
export class BlockedResourceError extends Error {}

export interface FetchOptions {
  maxBytes?: number;
  timeoutMs?: number;
  maxRedirects?: number;
  // name to addresses, swappable in tests
  resolveName?: (hostname: string) => Promise<LookupAddress[]>;
}

const DEFAULTS = { maxBytes: 5 * 1024 * 1024, timeoutMs: 8000, maxRedirects: 3 };

const defaultResolve = (hostname: string) =>
  new Promise<LookupAddress[]>((resolve, reject) =>
    systemLookup(hostname, { all: true }, (error, addresses) => (error ? reject(error) : resolve(addresses)))
  );

// the lookup node calls before connecting: resolve, refuse private answers, hand back only checked addresses
function checkedLookup(resolveName: (hostname: string) => Promise<LookupAddress[]>) {
  return (hostname: string, options: { all?: boolean }, callback: (...args: unknown[]) => void) => {
    resolveName(hostname)
      .then((addresses) => {
        if (addresses.length === 0) throw new BlockedResourceError(`${hostname} has no address`);
        const blocked = addresses.find((a) => isBlockedAddress(a.address));
        if (blocked) throw new BlockedResourceError(`${hostname} points to a private address`);
        if (options.all) callback(null, addresses);
        else callback(null, addresses[0].address, addresses[0].family);
      })
      .catch((error) => callback(error));
  };
}

function checkUrl(url: URL): void {
  if (url.protocol !== "https:") throw new BlockedResourceError("only https links are loaded");
  const host = url.hostname.replace(/^\[|\]$/g, "");
  if (isBlockedHost(host)) throw new BlockedResourceError(`${host} is a private or internal address`);
  // node connects to a plain ip without calling the lookup, so it is checked here
  if (isIP(host) && isBlockedAddress(host)) throw new BlockedResourceError(`${host} is a private address`);
}

function requestOnce(url: URL, options: Required<FetchOptions>): Promise<{ status: number; location?: string; contentType: string; body: Buffer }> {
  return new Promise((resolve, reject) => {
    let settled = false;
    const finish = (error: Error | null, value?: { status: number; location?: string; contentType: string; body: Buffer }) => {
      if (settled) return;
      settled = true;
      clearTimeout(deadline);
      if (error) reject(error);
      else resolve(value!);
    };

    const request = https.request(
      url,
      {
        method: "GET",
        lookup: checkedLookup(options.resolveName) as never,
        headers: { "user-agent": "DocEngine-PDF", accept: "image/*,*/*;q=0.5" },
      },
      (response) => {
        const status = response.statusCode || 0;
        const contentType = String(response.headers["content-type"] || "application/octet-stream");
        if (status >= 300 && status < 400) {
          response.resume();
          finish(null, { status, location: response.headers.location, contentType, body: Buffer.alloc(0) });
          return;
        }
        if (Number(response.headers["content-length"]) > options.maxBytes) {
          request.destroy();
          finish(new BlockedResourceError("file is too large"));
          return;
        }
        const chunks: Buffer[] = [];
        let size = 0;
        response.on("data", (chunk: Buffer) => {
          size += chunk.length;
          if (size > options.maxBytes) {
            request.destroy();
            finish(new BlockedResourceError("file is too large"));
            return;
          }
          chunks.push(chunk);
        });
        response.on("end", () => finish(null, { status, contentType, body: Buffer.concat(chunks) }));
        response.on("error", (error) => finish(error));
      }
    );
    // one deadline for the whole download, so a slow trickle cannot hold a render
    const deadline = setTimeout(() => {
      request.destroy();
      finish(new Error("download timed out"));
    }, options.timeoutMs);
    request.on("error", (error) => finish(error));
    request.end();
  });
}

// downloads a public https resource, following a few checked redirects
export async function fetchPublicResource(address: string, fetchOptions: FetchOptions = {}): Promise<FetchedResource> {
  const options: Required<FetchOptions> = { ...DEFAULTS, resolveName: defaultResolve, ...fetchOptions };
  let url = new URL(address);
  for (let hop = 0; hop <= options.maxRedirects; hop++) {
    checkUrl(url);
    const result = await requestOnce(url, options);
    if (result.status >= 300 && result.status < 400) {
      if (!result.location) throw new Error("redirect without a location");
      url = new URL(result.location, url);
      continue;
    }
    return { status: result.status, contentType: result.contentType, body: result.body };
  }
  throw new BlockedResourceError("too many redirects");
}

// recent downloads, so a batch of pdfs with the same logo downloads it once.
// only successful answers are kept, for a few minutes, within a total size budget.
const CACHE_TTL_MS = 10 * 60 * 1000;
const CACHE_MAX_BYTES = 25 * 1024 * 1024;
const cache = new Map<string, { expires: number; resource: FetchedResource }>();
const inFlight = new Map<string, Promise<FetchedResource>>();
let cachedBytes = 0;

function remember(address: string, resource: FetchedResource): void {
  if (resource.status !== 200 || resource.body.length > CACHE_MAX_BYTES / 4) return;
  const old = cache.get(address);
  if (old) {
    cachedBytes -= old.resource.body.length;
    cache.delete(address);
  }
  cache.set(address, { expires: Date.now() + CACHE_TTL_MS, resource });
  cachedBytes += resource.body.length;
  // drop the oldest entries until it fits (a map keeps insertion order)
  for (const [key, entry] of cache) {
    if (cachedBytes <= CACHE_MAX_BYTES) break;
    cache.delete(key);
    cachedBytes -= entry.resource.body.length;
  }
}

export function fetchPublicResourceCached(address: string, options?: FetchOptions): Promise<FetchedResource> {
  const hit = cache.get(address);
  if (hit && hit.expires > Date.now()) return Promise.resolve(hit.resource);
  const pending = inFlight.get(address);
  if (pending) return pending;
  const request = fetchPublicResource(address, options)
    .then((resource) => {
      remember(address, resource);
      return resource;
    })
    .finally(() => inFlight.delete(address));
  inFlight.set(address, request);
  return request;
}

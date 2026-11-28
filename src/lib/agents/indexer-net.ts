import "server-only";
import { lookup as dnsLookup } from "node:dns";
import { request } from "node:https";
import type { LookupFunction } from "node:net";
import { isFetchableHostname, isPublicAddress, type Fetcher } from "@/lib/agents/indexer";

/**
 * Looks the host up and refuses any answer that is not a public address. Node connects to the address this
 * returns, so the check cannot be sidestepped by a name that changes between the check and the connection.
 */
export const publicOnlyLookup: LookupFunction = (hostname, options, callback) => {
  dnsLookup(hostname, { ...options, all: true }, (err, addresses) => {
    if (err) return callback(err, "", 4);
    const list = Array.isArray(addresses) ? addresses : [];
    if (list.length === 0 || list.some((a) => !isPublicAddress(a.address))) {
      return callback(Object.assign(new Error("Not a public address"), { code: "EBLOCKED" }) as NodeJS.ErrnoException, "", 4);
    }
    if (options.all) return (callback as unknown as (e: null, a: typeof list) => void)(null, list);
    return callback(null, list[0].address, list[0].family);
  });
};

/** One https GET: no redirects, a time limit, a size limit, public addresses only. Rejects on anything unsafe. */
export const safeFetcher: Fetcher = (url, { maxBytes, accept }) =>
  new Promise((resolve, reject) => {
    const u = new URL(url);
    if (u.protocol !== "https:" || !isFetchableHostname(u.hostname)) return reject(new Error("Not fetchable"));
    const req = request(
      {
        protocol: "https:",
        hostname: u.hostname,
        port: 443,
        path: u.pathname + u.search,
        method: "GET",
        lookup: publicOnlyLookup,
        timeout: 5000,
        headers: { "user-agent": "DamdleBot (+https://damdle.com/directory)", accept, "accept-encoding": "identity" },
      },
      (res) => {
        const status = res.statusCode ?? 0;
        if (status >= 300 && status < 400) {
          res.resume();
          return resolve({ status, headers: {}, body: "" }); // redirects are not followed
        }
        const chunks: Buffer[] = [];
        let size = 0;
        res.on("data", (chunk: Buffer) => {
          size += chunk.length;
          if (size > maxBytes) {
            req.destroy(new Error("Too large"));
            return;
          }
          chunks.push(chunk);
        });
        res.on("end", () => resolve({ status, headers: { "content-type": String(res.headers["content-type"] ?? "") }, body: Buffer.concat(chunks).toString("utf8") }));
        res.on("error", reject);
      },
    );
    req.on("timeout", () => req.destroy(new Error("Timed out")));
    req.on("error", reject);
    req.end();
  });

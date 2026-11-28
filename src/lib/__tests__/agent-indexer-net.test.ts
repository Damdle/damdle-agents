import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

let answers: { address: string; family: number }[] = [];
let failure: Error | null = null;
vi.mock("node:dns", () => ({
  lookup: (_host: string, _opts: unknown, cb: (e: Error | null, a?: unknown) => void) => (failure ? cb(failure) : cb(null, answers)),
}));

import { publicOnlyLookup, safeFetcher } from "../agents/indexer-net";

const resolve = (host: string, all = false) =>
  new Promise<{ err: (Error & { code?: string }) | null; value: unknown }>((done) => {
    (publicOnlyLookup as unknown as (h: string, o: object, cb: (e: Error | null, a?: unknown, f?: number) => void) => void)(host, { all }, (err, address, family) =>
      done({ err, value: all ? address : { address, family } }),
    );
  });

beforeEach(() => {
  failure = null;
  answers = [];
});

describe("publicOnlyLookup", () => {
  it("returns a public address", async () => {
    answers = [{ address: "93.184.216.34", family: 4 }];
    expect(await resolve("example.com")).toEqual({ err: null, value: { address: "93.184.216.34", family: 4 } });
  });
  it("refuses a name that resolves to loopback, private, metadata or mapped addresses", async () => {
    for (const address of ["127.0.0.1", "10.0.0.8", "192.168.0.1", "169.254.169.254", "::1", "::ffff:127.0.0.1"]) {
      answers = [{ address, family: address.includes(":") ? 6 : 4 }];
      const r = await resolve("looks-public.example.com");
      expect(r.err?.code).toBe("EBLOCKED");
    }
  });
  it("refuses when any one of several answers is not public", async () => {
    answers = [{ address: "93.184.216.34", family: 4 }, { address: "10.0.0.1", family: 4 }];
    expect((await resolve("mixed.example.com", true)).err?.code).toBe("EBLOCKED");
  });
  it("returns the whole list when asked and all of it is public", async () => {
    answers = [{ address: "93.184.216.34", family: 4 }, { address: "2606:4700:4700::1111", family: 6 }];
    expect((await resolve("both.example.com", true)).value).toEqual(answers);
  });
  it("refuses an empty answer and passes lookup errors through", async () => {
    expect((await resolve("nothing.example.com")).err?.code).toBe("EBLOCKED");
    failure = new Error("ENOTFOUND");
    expect((await resolve("missing.example.com")).err?.message).toBe("ENOTFOUND");
  });
});

describe("safeFetcher", () => {
  it("refuses addresses it must not touch before connecting", async () => {
    for (const url of ["http://example.com/", "https://127.0.0.1/", "https://localhost/", "https://intranet/x", "https://[::1]/"]) {
      await expect(safeFetcher(url, { maxBytes: 100, accept: "text/plain" })).rejects.toThrow();
    }
  });
});

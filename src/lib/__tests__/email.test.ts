import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { unsubscribeToken, unsubscribeUrl, verifyUnsubscribeToken } from "../email/unsubscribe";
import { authHeader, toZeptoPayload } from "../email/zeptomail";

describe("ZeptoMail payload", () => {
  it("adds the Zoho-enczapikey prefix once", () => {
    expect(authHeader("abc")).toBe("Zoho-enczapikey abc");
    expect(authHeader("Zoho-enczapikey abc")).toBe("Zoho-enczapikey abc");
  });

  it("matches the ZeptoMail send-mail API shape", () => {
    const payload = toZeptoPayload(
      { to: { address: "ada@example.com", name: "Ada" }, subject: "Hi", html: "<p>Hi</p>", text: "Hi", headers: { "List-Unsubscribe": "<https://x>" } },
      { address: "hello@damdle.com", name: "Damdle" },
    );
    expect(payload).toEqual({
      from: { address: "hello@damdle.com", name: "Damdle" },
      to: [{ email_address: { address: "ada@example.com", name: "Ada" } }],
      subject: "Hi",
      htmlbody: "<p>Hi</p>",
      textbody: "Hi",
      mime_headers: { "List-Unsubscribe": "<https://x>" },
    });
  });
});

describe("unsubscribe tokens", () => {
  it("verify for the right user and secret only", () => {
    const t = unsubscribeToken("user-1", "secret");
    expect(verifyUnsubscribeToken("user-1", t, "secret")).toBe(true);
    expect(verifyUnsubscribeToken("user-2", t, "secret")).toBe(false);
    expect(verifyUnsubscribeToken("user-1", t, "other")).toBe(false);
    expect(verifyUnsubscribeToken("user-1", "short", "secret")).toBe(false);
  });

  it("build a link to the unsubscribe route", () => {
    expect(unsubscribeUrl("https://damdle.com", "u1", "s")).toMatch(/^https:\/\/damdle\.com\/api\/unsubscribe\?u=u1&t=/);
  });
});

import { isDemoAddress } from "../email/zeptomail";

describe("demo addresses", () => {
  it("recognises the demo cast and nobody else", () => {
    expect(isDemoAddress("amara.okafor@demo.damdle.test")).toBe(true);
    expect(isDemoAddress(" Amara@Demo.Damdle.Test ")).toBe(true);
    expect(isDemoAddress("amara@example.com")).toBe(false);
    expect(isDemoAddress("someone@damdle.test.example.com")).toBe(false);
  });
});

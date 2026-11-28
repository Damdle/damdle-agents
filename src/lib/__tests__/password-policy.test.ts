import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { MIN_PASSWORD_LENGTH, isBreachedPassword } from "../password-policy";

const suffixOf = (pw: string) => createHash("sha1").update(pw).digest("hex").toUpperCase().slice(5);
const reply = (body: string, status = 200) => (async () => new Response(body, { status })) as unknown as typeof fetch;

describe("password policy", () => {
  it("asks for ten characters", () => {
    expect(MIN_PASSWORD_LENGTH).toBe(10);
  });
  it("flags a password found in the breach list", async () => {
    const body = `0000000000000000000000000000000000A:0\r\n${suffixOf("password123")}:48213\r\n`;
    expect(await isBreachedPassword("password123", reply(body))).toBe(true);
  });
  it("lets a password through that is not listed, or only padded with a zero count", async () => {
    expect(await isBreachedPassword("a-very-unlikely-passphrase-92", reply("ABCDEF:3\r\n"))).toBe(false);
    expect(await isBreachedPassword("x", reply(`${suffixOf("x")}:0\r\n`))).toBe(false);
  });
  it("sends only the first five characters of the hash", async () => {
    let seen = "";
    const fetcher = (async (url: string) => {
      seen = url;
      return new Response("");
    }) as unknown as typeof fetch;
    await isBreachedPassword("password123", fetcher);
    expect(seen).toBe(`https://api.pwnedpasswords.com/range/${createHash("sha1").update("password123").digest("hex").toUpperCase().slice(0, 5)}`);
  });
  it("fails open when the service is down or slow", async () => {
    expect(await isBreachedPassword("password123", reply("", 503))).toBe(false);
    const broken = (async () => {
      throw new Error("network");
    }) as unknown as typeof fetch;
    expect(await isBreachedPassword("password123", broken)).toBe(false);
  });
});

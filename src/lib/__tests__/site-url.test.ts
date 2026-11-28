import { describe, expect, it } from "vitest";
import { pickSiteUrl } from "../env";

describe("the public site address", () => {
  it("uses the configured address", () => {
    expect(pickSiteUrl({ NEXT_PUBLIC_SITE_URL: "https://www.damdle.com/", VERCEL: "1", VERCEL_ENV: "production", VERCEL_PROJECT_PRODUCTION_URL: "damdle.vercel.app" })).toBe("https://www.damdle.com");
  });
  it("never says localhost in production when the example value was copied", () => {
    expect(pickSiteUrl({ NEXT_PUBLIC_SITE_URL: "http://localhost:3000", VERCEL: "1", VERCEL_ENV: "production", VERCEL_PROJECT_PRODUCTION_URL: "www.damdle.com" })).toBe("https://www.damdle.com");
  });
  it("uses the deployment address on previews and when nothing is set", () => {
    expect(pickSiteUrl({ VERCEL: "1", VERCEL_ENV: "preview", VERCEL_URL: "damdle-git-x.vercel.app" })).toBe("https://damdle-git-x.vercel.app");
  });
  it("is localhost only when running locally", () => {
    expect(pickSiteUrl({})).toBe("http://localhost:3000");
    expect(pickSiteUrl({ NEXT_PUBLIC_SITE_URL: "http://localhost:3100" })).toBe("http://localhost:3100");
  });
});

import { afterEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const verifyOtp = vi.fn();
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => ({ auth: { verifyOtp } }) }));

const call = async (query: string) => {
  const { GET } = await import("@/app/auth/confirm/route");
  return GET(new NextRequest(`http://localhost/auth/confirm?${query}`));
};

afterEach(() => {
  verifyOtp.mockReset();
  vi.resetModules();
});

describe("/auth/confirm", () => {
  it("verifies the token and goes to the next page", async () => {
    verifyOtp.mockResolvedValue({ error: null });
    const res = await call("token_hash=abc&type=email&next=/my-build/profile");
    expect(verifyOtp).toHaveBeenCalledWith({ type: "email", token_hash: "abc" });
    expect(res.headers.get("location")).toBe("http://localhost/my-build/profile");
  });

  it("sends a recovery link to the new-password page by default", async () => {
    verifyOtp.mockResolvedValue({ error: null });
    const res = await call("token_hash=abc&type=recovery");
    expect(res.headers.get("location")).toBe("http://localhost/reset-password");
  });

  it("never redirects off the site", async () => {
    verifyOtp.mockResolvedValue({ error: null });
    const res = await call("token_hash=abc&type=email&next=//evil.example");
    expect(res.headers.get("location")).toBe("http://localhost/overseer");
  });

  it("sends failed or unknown links back to sign in", async () => {
    verifyOtp.mockResolvedValue({ error: { message: "expired" } });
    expect((await call("token_hash=abc&type=email")).headers.get("location")).toBe("http://localhost/login?error=auth");
    expect((await call("token_hash=abc&type=nonsense")).headers.get("location")).toBe("http://localhost/login?error=auth");
    expect((await call("type=email")).headers.get("location")).toBe("http://localhost/login?error=auth");
  });
});

/** Optional invite gate for early cohorts. Off unless SIGNUP_INVITE_CODES is set (comma separated, server only). */
export function inviteCodes(env: string | undefined = process.env.SIGNUP_INVITE_CODES): string[] {
  return (env ?? "").split(",").map((c) => c.trim().toLowerCase()).filter(Boolean);
}

export const inviteRequired = (env?: string) => inviteCodes(env).length > 0;

export function inviteValid(code: string | null | undefined, env?: string) {
  const codes = inviteCodes(env);
  if (!codes.length) return true;
  return codes.includes((code ?? "").trim().toLowerCase());
}

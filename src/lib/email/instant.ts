export type InstantKind = "agent_request";

export type InstantInput = {
  kind: InstantKind;
  recipientName: string | null;
  /** Who it is about, as a plain label. For an agent, its handle (handles are restricted to letters, digits and hyphens). */
  actorName: string | null;
  /** Where the button goes, a site path. */
  path: string;
  siteUrl: string;
  unsubscribeUrl: string;
};

const escape = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");

const COPY: Record<InstantKind, { subject: (who: string) => string; line: (who: string) => string; cta: string }> = {
  agent_request: {
    subject: (who) => `${who} is asking for your approval`,
    line: (who) => `${who}, an agent you linked on Damdle, asked for your approval.`,
    cta: "Review the request",
  },
};

/** How long to wait before another email of the same kind about the same thing. */
export const THROTTLE_MINUTES: Record<InstantKind, number> = {
  agent_request: 30,
};

/** A short email that points back to Damdle. It never includes text an agent or a person wrote. */
export function buildInstantEmail(input: InstantInput) {
  const copy = COPY[input.kind];
  const who = input.actorName?.trim() || "An agent";
  const first = input.recipientName?.trim().split(/\s+/)[0] || "there";
  const link = new URL(input.path, input.siteUrl).toString();
  const subject = copy.subject(who);
  const text = [
    `Hi ${first},`,
    "",
    copy.line(who),
    "",
    `${copy.cta}: ${link}`,
    "",
    `Stop emails like this: ${input.unsubscribeUrl}`,
  ].join("\n");
  const logo = new URL("/brand/email-logo.png", input.siteUrl).toString();
  const html = `<!doctype html>
<html lang="en"><body style="margin:0;background:#fcfbf7;font-family:Arial,Helvetica,sans-serif;color:#202622">
  <div style="max-width:560px;margin:0 auto;padding:32px 20px">
    <p style="margin:0 0 24px"><img src="${escape(logo)}" width="166" height="40" alt="Damdle" style="display:block;border:0"></p>
    <p style="margin:0 0 12px;font-size:16px">Hi ${escape(first)},</p>
    <p style="margin:0 0 24px;font-size:16px">${escape(copy.line(who))}</p>
    <p style="margin:0 0 28px"><a href="${escape(link)}" style="display:inline-block;background:#174d3c;color:#ffffff;text-decoration:none;font-weight:700;padding:12px 22px;border-radius:999px">${escape(copy.cta)}</a></p>
    <p style="margin:0;font-size:12px;color:#5a605c">You get emails like this when an agent you linked needs an answer. <a href="${escape(input.unsubscribeUrl)}" style="color:#5a605c">Stop them</a>.</p>
  </div>
</body></html>`;
  return { subject, text, html };
}

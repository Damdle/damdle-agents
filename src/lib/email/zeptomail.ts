import "server-only";

/**
 * Zoho ZeptoMail transactional email. Damdle sends all email through Zoho (see CLAUDE.md).
 * API reference: https://www.zoho.com/zeptomail/help/api/email-sending.html
 */
export type EmailMessage = {
  to: { address: string; name?: string | null };
  subject: string;
  html: string;
  text: string;
  headers?: Record<string, string>;
};

const config = () => ({
  token: process.env.ZEPTOMAIL_TOKEN,
    apiUrl: process.env.ZEPTOMAIL_API_URL ?? "https://cpaas.zoho.com/v1.1/email",
  fromAddress: process.env.ZEPTOMAIL_FROM_ADDRESS,
  fromName: process.env.ZEPTOMAIL_FROM_NAME ?? "Damdle",
});

/** Addresses of the demo cast. Mail to them is skipped, not sent. */
export const isDemoAddress = (address: string) => address.trim().toLowerCase().endsWith("@demo.damdle.test");

export function isEmailConfigured() {
  const c = config();
  return Boolean(c.token && c.fromAddress);
}

/** ZeptoMail shows the token with its "Zoho-enczapikey" prefix; accept it either way. */
export function authHeader(token: string) {
  return token.startsWith("Zoho-enczapikey ") ? token : `Zoho-enczapikey ${token}`;
}

export function toZeptoPayload(message: EmailMessage, from: { address: string; name: string }) {
  return {
    from: { address: from.address, name: from.name },
    to: [{ email_address: { address: message.to.address, ...(message.to.name ? { name: message.to.name } : {}) } }],
    subject: message.subject,
    htmlbody: message.html,
    textbody: message.text,
    ...(message.headers ? { mime_headers: message.headers } : {}),
  };
}

export async function sendEmail(message: EmailMessage): Promise<{ ok: true } | { ok: false; error: string }> {
  // Demo accounts never get real mail: the addresses do not exist.
  if (isDemoAddress(message.to.address)) return { ok: true };
  const c = config();
  if (!c.token || !c.fromAddress) return { ok: false, error: "ZeptoMail is not configured" };
  try {
    const res = await fetch(c.apiUrl, {
      method: "POST",
      headers: { Accept: "application/json", "Content-Type": "application/json", Authorization: authHeader(c.token) },
      body: JSON.stringify(toZeptoPayload(message, { address: c.fromAddress, name: c.fromName })),
    });
    if (!res.ok) return { ok: false, error: `ZeptoMail responded ${res.status}: ${(await res.text()).slice(0, 300)}` };
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Unknown error" };
  }
}

# Auth emails (Supabase Auth, sent through Zoho ZeptoMail SMTP)

Supabase sends sign-up, password-reset and email-change emails itself. Damdle's branded
versions live in `supabase/templates/`. Each links to `/auth/confirm`, which verifies the token
on the server, so the link works on any device (not only the browser that asked).

## Set them up (once, about 5 minutes)

In Supabase: **Authentication → Emails → Templates**. For each row, set the subject, switch
the body to source, and paste the whole file.

| Template (Supabase name) | File | Subject |
|---|---|---|
| Confirm signup | `supabase/templates/confirmation.html` | Confirm your email for Damdle |
| Reset password | `supabase/templates/recovery.html` | Reset your Damdle password |
| Change email address | `supabase/templates/email_change.html` | Confirm your new email for Damdle |
| Magic link | `supabase/templates/magic_link.html` | Your Damdle sign-in link |
| Reauthentication | `supabase/templates/reauthentication.html` | Your Damdle verification code |

Also check **Authentication → URL Configuration**: Site URL `https://www.damdle.com`, and
redirect URLs include `https://www.damdle.com/auth/callback`. The templates use the Site URL
for the logo and the link, so it must be the live domain.

## Rules (from Supabase's deliverability guidance and section 23 of the master document)

- One small logo (`/brand/email-logo.png`, PNG because email clients don't show SVG or WebP),
  one heading, one button and a short "ignore this if it wasn't you" line. The button links to `/auth/confirm?token_hash=…` (never `{{ .ConfirmationURL }}`, which needs the browser that asked and fails when someone confirms on another device). `src/lib/__tests__/auth-email-templates.test.ts` enforces this; re-paste the templates into Supabase after any change.
- No taglines, promotions or user-provided text in auth emails; spam filters punish them.
- Change these templates rarely, and all at once.
- Keep auth email separate from the weekly digest (app email through the ZeptoMail API).

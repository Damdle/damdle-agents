import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const dir = path.resolve(import.meta.dirname, "../../../supabase/templates");
const read = (name: string) => readFileSync(path.join(dir, `${name}.html`), "utf8");

describe("Supabase auth email templates", () => {
  it.each(["confirmation", "recovery", "email_change", "magic_link"])(
    "%s has one button to the server-verified link and no visible fallback link",
    (name) => {
      const html = read(name);
      expect(html).toContain('<a href="{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}');
      // The button is the only use: the pasted-link fallback was removed.
      expect(html.match(/\/auth\/confirm\?token_hash=/g)).toHaveLength(1);
    },
  );

  it("every template carries the logo", () => {
    for (const file of readdirSync(dir)) {
      const html = readFileSync(path.join(dir, file), "utf8");
      expect(html).toContain('src="{{ .SiteURL }}/brand/email-logo.png"');
    }
  });

  it("the reauthentication email shows the code", () => {
    expect(read("reauthentication")).toContain("{{ .Token }}");
  });
});

import { z } from "zod";
import { sanitizeText } from "./query";
import type { Option } from "./taxonomy";

export type Organisation = {
  id: string;
  slug: string;
  name: string;
  kind: string;
  tagline: string | null;
  description: string | null;
  website: string | null;
  country: string | null;
  city: string | null;
  verified_at: string | null;
  hidden_at: string | null;
  created_by: string | null;
};

export const ORGANISATION_COLUMNS = "id, slug, name, kind, tagline, description, website, country, city, verified_at, hidden_at, created_by";

export const ORGANISATION_KINDS: Option[] = [
  { value: "accelerator", label: "Accelerator" },
  { value: "incubator", label: "Incubator" },
  { value: "fund", label: "Investment fund" },
  { value: "university", label: "University" },
  { value: "coworking", label: "Coworking space" },
  { value: "community", label: "Tech community" },
  { value: "agency", label: "Agency or service provider" },
  { value: "company", label: "Company" },
  { value: "government", label: "Government or development agency" },
  { value: "ngo", label: "Non-profit" },
  { value: "other", label: "Other" },
];

/** "Acme Startup Hub!" -> "acme-startup-hub". Valid by the database's slug rule, or "". */
export function slugify(name: string) {
  const slug = name
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 50)
    .replace(/-+$/g, "");
  return /^[a-z0-9](?:[a-z0-9-]{1,48}[a-z0-9])$/.test(slug) ? slug : "";
}

const schema = z.object({
  q: z
    .string()
    .optional()
    .transform((v) => sanitizeText(v ?? "").slice(0, 80) || undefined),
  kind: z
    .string()
    .optional()
    .transform((v) => (ORGANISATION_KINDS.some((k) => k.value === v) ? v : undefined)),
  country: z
    .string()
    .optional()
    .transform((v) => sanitizeText(v ?? "").slice(0, 60) || undefined),
});

export function parseOrganisationParams(raw: Record<string, string | string[] | undefined>) {
  const flat = Object.fromEntries(Object.entries(raw).map(([k, v]) => [k, Array.isArray(v) ? v[0] : v]));
  return schema.parse(flat);
}

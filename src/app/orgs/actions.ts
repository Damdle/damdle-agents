"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { CACHE_TAGS, dropPublicCache } from "@/lib/public-cache";
import { normaliseCountry } from "@/lib/countries";
import { ORGANISATION_KINDS, slugify } from "@/lib/organisations";
import { createClient } from "@/lib/supabase/server";

export type OrgState = { error?: string; message?: string };

const optional = (max: number) => z.string().trim().max(max).transform((v) => v || null);
const details = z.object({
  name: z.string().trim().min(2, "Add the organisation's name.").max(100),
  kind: z.enum(ORGANISATION_KINDS.map((k) => k.value) as [string, ...string[]]),
  tagline: optional(140),
  description: optional(2000),
  website: z
    .string()
    .trim()
    .max(300)
    .refine((v) => v === "" || /^https?:\/\/[^\s/$.?#][^\s]*$/i.test(v), "Websites start with https://")
    .transform((v) => v || null),
  country: optional(60).transform((v) => normaliseCountry(v)),
  city: optional(60),
});

async function requireUser(next = "/orgs/new") {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect(`/login?next=${encodeURIComponent(next)}`);
  return { supabase, user };
}

export async function createOrganisation(_prev: OrgState, formData: FormData): Promise<OrgState> {
  const { supabase, user } = await requireUser();
  const parsed = details.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const base = slugify(parsed.data.name);
  if (!base) return { error: "Use a name with at least two letters or numbers." };

  for (let attempt = 0; attempt < 5; attempt++) {
    const slug = attempt === 0 ? base : `${base.slice(0, 46)}-${attempt + 1}`;
    const { error } = await supabase.from("organisations").insert({ ...parsed.data, slug, created_by: user.id });
    if (!error) {
      dropPublicCache(CACHE_TAGS.organisations);
      revalidatePath("/orgs");
      redirect(`/orgs/${slug}`);
    }
    if (error.code === "P0429") return { error: "You have created several organisations today. Please try again tomorrow." };
    if (error.code !== "23505") return { error: "We couldn't create the organisation. Please try again." };
  }
  return { error: "That name is taken. Try adding your city." };
}

export async function updateOrganisation(_prev: OrgState, formData: FormData): Promise<OrgState> {
  const id = z.uuid().safeParse(formData.get("id"));
  const slug = String(formData.get("slug") ?? "");
  const { supabase } = await requireUser(`/orgs/${slug}/edit`);
  if (!id.success) return { error: "Something went wrong." };
  const parsed = details.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const { data, error } = await supabase.from("organisations").update(parsed.data).eq("id", id.data).select("slug");
  if (error || !data?.length) return { error: "Only this organisation's admins can edit it." };
  revalidatePath(`/orgs/${slug}`);
  redirect(`/orgs/${slug}?saved=1`);
}

export async function removeOrganisationAdmin(formData: FormData) {
  const { supabase } = await requireUser();
  const org = z.uuid().safeParse(formData.get("organisation_id"));
  const person = z.uuid().safeParse(formData.get("user_id"));
  if (!org.success || !person.success) return;
  await supabase.from("organisation_admins").delete().eq("organisation_id", org.data).eq("user_id", person.data);
  revalidatePath(`/orgs`, "layout");
}


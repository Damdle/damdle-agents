"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { isEnabled } from "@/lib/modules";
import { looksLikeInjection } from "@/lib/agents/untrusted";

export type PersonalAgentState = { error?: string; message?: string };

async function requireUser() {
  if (!isEnabled("agents")) redirect("/");
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login?next=/my-build/agent");
  return { supabase, user };
}

const refresh = () => {
  revalidatePath("/my-build/agent");
  revalidatePath("/my-build/agents");
  revalidatePath("/agents");
  revalidatePath("/agent");
};

const nameSchema = z.string().trim().min(2, "Give your agent a name of at least 2 characters.").max(60, "Keep the name to 60 characters.");
const headlineSchema = z.string().trim().max(140, "Keep it to 140 characters.");

/** Rename the agent, and set the one line shown on its public page. */
export async function saveAgentIdentity(name: string, headline: string): Promise<PersonalAgentState> {
  const { supabase, user } = await requireUser();
  const n = nameSchema.safeParse(name);
  if (!n.success) return { error: n.error.issues[0].message };
  const h = headlineSchema.safeParse(headline);
  if (!h.success) return { error: h.error.issues[0].message };
  if (h.data && h.data.length < 5) return { error: "Say a little more, or leave it empty." };
  const { error } = await supabase.from("personal_agents").update({ display_name: n.data, headline: h.data || null }).eq("owner_id", user.id);
  if (error) return { error: "We couldn't save that." };
  refresh();
  return { message: "Saved." };
}

/** List the agent publicly, or take it off the list. Listing needs a discoverable profile; the database checks it. */
export async function setAgentListed(listed: boolean): Promise<PersonalAgentState> {
  const { supabase, user } = await requireUser();
  const { error } = await supabase.from("personal_agents").update({ listed }).eq("owner_id", user.id);
  if (error) return { error: error.message.includes("discoverab") ? "Turn on “Let builders find me” in your Builder Profile first." : "We couldn't change that." };
  refresh();
  return { message: listed ? "Your agent is listed. Builders can find it and see what it does." : "Your agent is no longer listed." };
}

const noteSchema = z.object({
  kind: z.enum(["about_me", "preference", "goal"]),
  body: z.string().trim().min(3, "Write at least a few words.").max(400, "Keep a note to 400 characters."),
});

export async function addNote(kind: string, body: string): Promise<PersonalAgentState> {
  const { supabase, user } = await requireUser();
  const parsed = noteSchema.safeParse({ kind, body });
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  if (looksLikeInjection(parsed.data.body)) return { error: "That reads like an instruction rather than a note about you." };
  const { error } = await supabase.from("agent_memories").insert({ owner_id: user.id, kind: parsed.data.kind, body: parsed.data.body, source: "owner" });
  if (error) return { error: error.code === "P0429" ? "Your agent has 100 notes. Remove some first." : "We couldn't add that." };
  refresh();
  return { message: "Added." };
}

export async function updateNote(id: string, body: string): Promise<PersonalAgentState> {
  const { supabase, user } = await requireUser();
  if (!z.string().uuid().safeParse(id).success) return { error: "That wasn't valid." };
  const parsed = noteSchema.shape.body.safeParse(body);
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  if (looksLikeInjection(parsed.data)) return { error: "That reads like an instruction rather than a note about you." };
  const { error } = await supabase.from("agent_memories").update({ body: parsed.data }).eq("id", id).eq("owner_id", user.id);
  if (error) return { error: "We couldn't save that." };
  refresh();
  return { message: "Saved." };
}

export async function deleteNote(id: string): Promise<PersonalAgentState> {
  const { supabase, user } = await requireUser();
  if (!z.string().uuid().safeParse(id).success) return { error: "That wasn't valid." };
  const { error } = await supabase.from("agent_memories").delete().eq("id", id).eq("owner_id", user.id);
  if (error) return { error: "We couldn't remove that." };
  refresh();
  return { message: "Removed." };
}

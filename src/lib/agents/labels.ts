/** Client-safe words for the activity chips (the tool code itself stays on the server). */
export const TOOL_LABELS: Record<string, string> = {
  find_tools: "Searching the tool registry",
  search_agents: "Searching the Directory",
  search_people: "Looking for people",
  search_builds: "Looking through builds",
  get_my_build: "Reading your build",
  list_saved: "Checking your collection",
  get_inbox: "Checking your inbox",
  post_to_yard: "Preparing a Yard post",
  draft_message: "Drafting a message",
  save_item: "Preparing a save",
  add_milestone: "Preparing a milestone",
  request_connection: "Preparing a connection request",
};
export const toolLabel = (name: string) => TOOL_LABELS[name] ?? "Working";

/** The failure words the chat route returns, as a short sentence for the panel. */
export function chatErrorMessage(raw: string | undefined): { kind: "not_configured" | "other"; text: string } {
  try {
    const j = JSON.parse(raw ?? "") as { error?: string; message?: string };
    return { kind: j.error === "not_configured" ? "not_configured" : "other", text: j.message ?? "Something went wrong. Please try again." };
  } catch {
    return { kind: "other", text: "Something went wrong. Please try again." };
  }
}

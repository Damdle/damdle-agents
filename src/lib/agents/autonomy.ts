/**
 * How much a personal agent may do without asking.
 *
 * The owner chooses a level. The database enforces that the shape is never looser than the level says
 * (see `agent_policies` in the personal agents migration); this module makes the per-call decision and is
 * deliberately pure so every rule can be tested.
 *
 *  - ask_first: every change is a proposal the owner approves. The default, and what every account starts on.
 *  - routine / autopilot: the owner names which kinds of action happen without asking, with daily caps.
 *
 * No tool may act alone today: the only tool that changes anything is the agent's notes, which have their own rule below.
 * The list of kinds grows only when a new tool is added and reviewed. Never automatic, at any level: anything with no tool,
 * which includes spending money, editing the account or its privacy settings, deleting data, and contacting people.
 */
export const AUTONOMY_LEVELS = ["ask_first", "routine", "autopilot"] as const;
export type Autonomy = (typeof AUTONOMY_LEVELS)[number];

export const AUTO_TOOL_IDS: readonly string[] = [];
export type AutoToolId = string;

/** Routine covers only things that change the owner's own account. None today. */
export const ROUTINE_TOOLS: readonly AutoToolId[] = [];
/** These reach other people, so they also count against the (lower) daily people cap. None today. */
export const PEOPLE_TOOLS: ReadonlySet<string> = new Set<AutoToolId>();

export const TOOL_PLAIN_NAMES: Record<AutoToolId, { label: string; detail: string }> = {};

export type Policy = {
  autonomy: Autonomy;
  auto_tools: AutoToolId[];
  max_auto_per_day: number;
  max_people_per_day: number;
  paused: boolean;
};

export const DEFAULT_POLICY: Policy = { autonomy: "ask_first", auto_tools: [], max_auto_per_day: 20, max_people_per_day: 5, paused: false };

/** Notes the agent writes about its owner are always allowed (the owner sees and deletes them), with their own small cap. */
export const MEMORY_PER_DAY = 10;

const isAutoTool = (t: unknown): t is AutoToolId => typeof t === "string" && AUTO_TOOL_IDS.includes(t);
const clampInt = (value: unknown, min: number, max: number, fallback: number) => {
  const n = typeof value === "number" && Number.isFinite(value) ? Math.round(value) : fallback;
  return Math.min(Math.max(n, min), max);
};

/** Turn whatever came from the form or the database into a policy that is never looser than its level allows. */
export function normalizePolicy(raw: Partial<Record<keyof Policy, unknown>> | null | undefined): Policy {
  const autonomy = AUTONOMY_LEVELS.find((l) => l === raw?.autonomy) ?? "ask_first";
  const chosen = Array.isArray(raw?.auto_tools) ? [...new Set(raw.auto_tools.filter(isAutoTool))] : [];
  const auto_tools = autonomy === "ask_first" ? [] : autonomy === "routine" ? chosen.filter((t) => ROUTINE_TOOLS.includes(t)) : chosen;
  return {
    autonomy,
    auto_tools: autonomy === "routine" && auto_tools.length === 0 ? [...ROUTINE_TOOLS] : auto_tools,
    max_auto_per_day: clampInt(raw?.max_auto_per_day, 0, 100, DEFAULT_POLICY.max_auto_per_day),
    max_people_per_day: clampInt(raw?.max_people_per_day, 0, 20, DEFAULT_POLICY.max_people_per_day),
    paused: raw?.paused === true,
  };
}

export type CapClass = "any" | "people" | "memory";
/** Each unit of a class is claimed atomically in the database before the agent acts alone. */
export type Hit = { class: CapClass; max: number };

export type Decision =
  | { mode: "ask"; reason: "not_allowed" | "paused" | "no_policy" | "not_eligible" }
  | { mode: "auto"; hits: Hit[] };

/**
 * Should this tool run by itself, or wait for the owner? Only a write tool the owner has named, while the agent is not
 * paused. `eligible` lets a tool refuse a particular request (for example a pitch) even when its kind is allowed.
 */
export function decide(policy: Policy | null | undefined, tool: string, eligible = true): Decision {
  if (!policy) return { mode: "ask", reason: "no_policy" };
  if (policy.paused) return { mode: "ask", reason: "paused" };
  if (!isAutoTool(tool) || !policy.auto_tools.includes(tool)) return { mode: "ask", reason: "not_allowed" };
  if (policy.autonomy === "ask_first") return { mode: "ask", reason: "not_allowed" };
  if (policy.autonomy === "routine" && !ROUTINE_TOOLS.includes(tool)) return { mode: "ask", reason: "not_allowed" };
  if (!eligible) return { mode: "ask", reason: "not_eligible" };
  const hits: Hit[] = [{ class: "any", max: policy.max_auto_per_day }];
  if (PEOPLE_TOOLS.has(tool)) hits.push({ class: "people", max: policy.max_people_per_day });
  return { mode: "auto", hits };
}

/** Notes about the owner: allowed at every level while the agent is on, with their own small daily cap. */
export function decideAlways(policy: Policy | null | undefined): Decision {
  if (!policy) return { mode: "ask", reason: "no_policy" };
  if (policy.paused) return { mode: "ask", reason: "paused" };
  return { mode: "auto", hits: [{ class: "memory", max: MEMORY_PER_DAY }] };
}

/** One plain sentence for the agent's instructions and the owner's settings page. */
export function describePolicy(policy: Policy | null | undefined): string {
  if (!policy || policy.autonomy === "ask_first") return "ask first before any change";
  if (policy.paused) return "paused: it asks first about everything";
  const names = policy.auto_tools.map((t) => (TOOL_PLAIN_NAMES[t]?.label ?? t).toLowerCase());
  return `act alone only for: ${names.join(", ")}; ask first about everything else`;
}

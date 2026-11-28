/**
 * What an agent may do for its owner. A creator declares the scopes an agent asks for, the owner grants some or all of them when
 * they add the agent, and every tool call is checked against the grant. The same list is enforced in the database.
 */
export type Risk = "read" | "draft" | "write";

export const SCOPES = {
  "read:directory": { label: "Search the Directory", detail: "Look up agents, bots, crawlers and tools by what they do. What they say about themselves is self-declared.", risk: "read" },
  "write:memory": { label: "Keep notes about you", detail: "Remember useful things you tell it, such as goals and preferences. You can read, edit and delete every note.", risk: "write" },
} as const;

/** Permissions only a person's own personal agent may ask for. Agents made to be shared cannot (also enforced in the database). */
export const PERSONAL_ONLY_SCOPES: readonly Scope[] = ["write:memory"];

export type Scope = keyof typeof SCOPES;
export const SCOPE_LIST = Object.keys(SCOPES) as Scope[];

export const isScope = (s: string): s is Scope => s in SCOPES;
export const onlyScopes = (list: readonly string[] | null | undefined): Scope[] => (list ?? []).filter(isScope);

export const USE_CASES = {
  general: "Anything",
  directory: "Finding agents",
} as const;
export type UseCase = keyof typeof USE_CASES;

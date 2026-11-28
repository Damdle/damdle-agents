# Agent capability and data map

**Status:** Code-grounded inventory, 18 November 2026, with the personal-agent tools added 21 November 2026 (`search_agents`, `respond_to_connection`, `remember`; three more tools than the twelve first shipped). This maps the current first-party in-app runtime, then identifies gaps against the proposed seven-agent crew in [`agent_definition.md`](../agent_definition.md). It is not a claim that planned connectors already exist.

## Current execution path

The in-app crew runs in the Damdle Next.js server through `src/lib/agents/runtime.ts` using Vercel AI SDK `ToolLoopAgent`. `src/lib/agents/tools.ts` defines the executable capabilities and their Zod input schemas. `src/lib/agents/scopes.ts` defines the grants. Rental grants are intersected with the agent's declared scopes (`src/lib/agents/data.ts`); the host exposes only matching tools. Reads use the signed-in Supabase client, so RLS applies. Writes first create an `agent_actions` proposal; approval execution and audit records are handled server-side. The model is selected through `src/lib/agents/model.ts`.

At approval time, the executor claims the proposal once, then checks expiry, pinned tool-contract version, current published-agent status and declared scope, the active rental grant, and (for first-party agents) the canonical implemented-tool ceiling before validating the stored input and running it. Connection-request execution rechecks that the target profile remains discoverable. Approval is not yet bound to a version of every destination record; assess this per write tool where a record can change between proposal and execution. A migration expires pending proposals created before the tool-version field existed, requiring a fresh proposal/approval.

## Existing tools, data, risk, and agent availability

All tools below are available only when the user's effective grant includes the tool scope. The first-party agents declare distinct scopes in `supabase/migrations/20261106173210_agents.sql`; `effectiveScopes` and `buildToolSet` enforce those grants. In addition, `src/lib/agents/crew.ts` enforces the canonical implemented tool-ID ceiling per first-party agent in both runtime entry points and approval execution. “Data” names the tables/records directly read or mutated by the tool, not every table RLS may indirectly reference.

| Tool | Scope / risk | Data accessed | Result or effect | Current control |
|---|---|---|---|---|
| `search_toolbox` | `read:toolbox` / read | `resources` (filtered by query, kind, category, stage, pricing) | Up to six resource summaries and links | RLS-backed read; output is treated as untrusted |
| `search_opportunities` | `read:opportunities` / read | `opportunities` (query, kind, stage, region) | Up to six opportunity summaries, deadline/region, apply link | RLS-backed read; freshness/verification of external deadlines is not guaranteed by the tool |
| `search_people` | `read:people` / read | Discoverable `profiles` via the discovery query | Up to six public/discoverable profile summaries | Search filters and RLS; only discoverable profiles |
| `search_builds` | `read:builds` / read | Public `projects`/build records via the builds query | Up to six public build summaries | RLS-backed public search |
| `get_my_build` | `read:my_build` / read | Caller’s `profiles`, first owned `projects` record, that project’s `milestones` | Selected profile/build fields and up to 30 milestones | Signed-in user client and owner filter; profile fields are clipped before model use |
| `list_saved` | `read:collection` / read | Caller’s `saved_items`, then referenced `resources` and `opportunities` | Saved resources/opportunities | User filter and RLS |
| `get_inbox` | `read:my_build` / read | Caller’s pending `connections`, unread `messages` count, recent `notifications` | Counts and brief notification/request summaries | User/recipient filters and RLS; does not return message bodies |
| `draft_message` | `draft:message` / draft | Target `profiles` row, `connections` existence/check | Draft recipient and message text; does not send | No external side effect |
| `save_item` | `write:save` / write | Validate target `resources`/`opportunities`; inspect and insert caller’s `saved_items` | Saves an item | Action proposal first; builder approval required; action logged |
| `add_milestone` | `write:milestone` / write | Caller’s `projects`; insert into `milestones` | Adds milestone | Action proposal first; builder approval required; action logged |
| `request_connection` | `write:connection` / write | Target discoverable `profiles`; check/insert `connections`; optional notification | Sends a connection request | Proposal first; approval required; target/discoverability rechecked; action logged |
| `post_to_yard` | `write:post` / write | Insert caller-authored `posts` | Publishes a Yard post | Proposal first; approval required unless the owner allowed it on their rules; action logged |
| `search_agents` | `read:people` / read | `personal_agents` listed by their owners (RLS: owner discoverable, not suspended) | Up to six listed agents with their owner's id | Personal agents only; read as the caller |
| `respond_to_connection` | `write:respond` / write | Caller's pending `connections`; update status, decline reason, `responded_via_agent` | Accepts or declines a request sent to the caller | Proposal first; automatic only on the owner's rules and only for plain "connect" requests (never guidance or pitch); labelled; rechecked at execution |
| `remember` | `write:memory` / write | Insert `agent_memories` (source agent) with the server client | Adds a short note about the owner | Allowed at every level while the agent is on, ten a day; refused if it reads like an instruction; the owner sees, edits and deletes it |

Tool events are recorded in `agent_actions`; runs also write `agent_usage`, `agent_conversations`, and `agent_messages`. Reads/drafts retain event metadata and a small count summary, not their raw input; write proposals retain exact inputs because approval and execution need them. Conversation user/assistant messages remain full records so users can review context. These are runtime operational records, not domain research data. Relevant platform data tables include `profiles`, `projects`, `milestones`, `resources`, `opportunities`, `saved_items`, `connections`, `messages`, `notifications`, and `posts`.

The current agents migration limits each message record to 100 KB and each conversation to 400 messages. Conversation and action rows can be deleted by deleting their conversation or account; this inventory found no time-based retention/purge job, and an action's one-day `expires_at` only expires a proposal, not its stored record. A retention period and user-visible memory controls remain unresolved product/privacy requirements.

## Current-to-proposed crew mapping

The application still implements five first-party agent personas (Builder, Rhino, Hornbill, Tortoise, Meerkat), not the seven target domain agents. First-party instructions and explicit tool ceilings now live in the runtime projection `src/lib/agents/crew.ts`; user grant and database agent scopes remain additional required gates. The product authority is `agent_definition.md`, not that runtime projection.

| Proposed agent | Current closest implementation | Current support | Main missing capability/data/tool work |
|---|---|---|---|
| Founder Operations / Builder (primary orchestrator) | Builder persona | Reads own build, inbox, collection; searches toolbox, opportunities, people, public builds; proposes milestones and saves | Specialist routing and task lifecycle; orchestration permission; calendar/task/email connectors; shared approved context; delegation audit and budget controls |
| Product Validation / Tortoise | Tortoise (currently a planner) | Own build and milestones; platform searches; milestone proposal | Interview/research workspace, feedback intake, evidence/source citations, assumption register, experiment/result tracking, analytics and customer-support connectors (opt-in) |
| Market & Growth / Rhino | Rhino is currently a Toolbox specialist, not a growth agent | Toolbox search; own Build Space and saved collection; save proposals | CRM and funnel data, channel/market research with dated sources, lead qualification, campaign drafts, conversion analytics; explicit send/modify approvals |
| Technical Builder / Weaverbird | None | None in app agent tools | Repository/issue/CI connector, isolated workspace, tests, patch/PR workflow, secret isolation and explicit deployment/migration gates |
| Finance & Runway / Owl | None | None | Opt-in accounting/invoice/bank statement sources; normalized cash-flow model with provenance; forecast assumptions; no payment capability; finance-specific controls |
| Funding & Investor Readiness / Hornbill | Hornbill currently searches opportunities | Opportunity catalogue; own-build context if `read:my_build` is granted; save proposals | Eligibility evidence and source freshness, funding pipeline, approved metrics/materials/data room, application drafts and deadline follow-up |
| People & Partnerships / Meerkat | Meerkat currently finds people | Discoverable profiles, public builds, own Build Space; draft messages and propose connection requests | Partnership/org matching, explicit consent and relationship context, introductions; no direct contact/send capability |

Current declared scopes resolve to these callable tool sets (subject to the founder's narrower grant):

| Current agent | Tools exposed by declared scopes |
|---|---|
| Builder | `search_toolbox`, `search_opportunities`, `search_people`, `search_builds`, `get_my_build`, `list_saved`, `get_inbox`, `draft_message`, `save_item`, `add_milestone` |
| Rhino | `search_toolbox`, `get_my_build`, `list_saved`, `save_item` |
| Hornbill | `search_opportunities`, `get_my_build`, `list_saved`, `save_item` |
| Tortoise | `search_people`, `get_my_build`, `draft_message`, `add_milestone` |
| Meerkat | `search_people`, `search_builds`, `get_my_build`, `draft_message`, `request_connection` |

## Data and connector design requirements not yet implemented

- **Founder-owned source catalog:** define each connector, data types/fields, tenant boundary, provenance, sensitivity, retention, deletion/export behavior, freshness, and whether the model provider receives the data.
- **Retention policy:** define a retention period and user controls for conversations, assistant/tool message parts, expired proposal arguments, and usage/audit records; implement and verify cleanup and deletion propagation. Do not equate proposal expiry with record deletion.
- **Tool registry clarity:** the code enforces an explicit implemented-tool ceiling per built-in persona, beyond the database-scope ceiling. `src/lib/agents/tools.ts` now has a versioned output schema, data class, connector label, output byte limit, and idempotency class for every current executor; Zod input schemas are sent to the model and executor results are validated before use. The consistency test fails if any executor is missing a contract. Tool timeout and pagination metadata, typed error taxonomy, source provenance fields, and record-version binding for approved actions remain to be implemented.
- **New domains:** product research and customer feedback; acquisition/CRM and analytics; code hosting/issues/CI; finance/accounting; funding pipeline/materials; calendar/tasks and approved communications. Each needs a connector and user-visible authorization flow before agents can use it.
- **Tool contracts:** stable IDs and versions, strict input/output JSON Schema, bounded result size, pagination, timeouts, idempotency behavior, typed errors, rate limits, audit category, data sensitivity, and approval binding to exact destination and arguments.
- **Evidence and freshness:** external market, funding, and regulatory claims need source URL, retrieval timestamp, source date where available, and confidence/verification status in structured outputs.
- **Orchestration controls:** typed task envelopes; specialist allowlist; no inherited scopes; one-level delegation initially; output validation; cancellation/deadline/token/tool-call limits; child trace IDs; partial failure and disagreement handling.
- **Evaluation:** fixture data and tests for tool schemas, tenant isolation/RLS, scope denial, proposal/approval/revocation, injection through tool results, stale facts, and each agent’s task success criteria.

## Source files to keep in sync

- `src/lib/agents/tools.ts` — executable tool definitions, input validation, data reads/writes and action proposal flow.
- `src/lib/agents/scopes.ts` — current grants and user-facing permission labels.
- `src/lib/agents/data.ts` — available scopes and rental intersection.
- `src/lib/agents/runtime.ts` — model loop, per-turn limits, usage logging, persistence.
- `src/lib/agents/crew.ts` and `src/lib/agents/specs.ts` — runtime projection of the seven product definitions, current instructions, and implemented first-party tool ceilings. `agent_definition.md` remains the product authority.
- `supabase/migrations/20261106173210_agents.sql` — agent, rental, conversation, message, action, usage, token and review data model/RLS.

When these files change, update this map and add or adjust a focused test covering the relevant contract. Do not infer that a proposed capability exists from an agent's description alone.

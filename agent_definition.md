# Damdle Agents: definition

**Status:** Product and architecture proposal. This file describes the target agent crew; it is not a claim that every capability or connector is implemented today.

**Source of truth:** This file defines product identities, roles, scope intent, and delegation policy. The capability map records what the code currently does, while the tool/data backlog gives subordinate implementation detail for planned capabilities. `src/lib/agents/crew.ts` is a runtime projection used to enforce currently shipped first-party tool ceilings; it must match this file and is not allowed to redefine agent roles or imply that planned tools are available.

## Product promise

Damdle Agents should help founders make meaningful progress with limited time, money, and support. A founder should be able to bring an important goal to an agent, give it relevant context and permissions, and have it carry useful work forward while the founder remains in control of consequential actions.

The agents should help founders:

- learn what customers need and validate what is worth building;
- find and convert customers;
- build and maintain their technical product;
- manage cash, funding work, and day-to-day operations;
- reach people, partners, and markets beyond their existing network.

The product is an execution layer with specialized agents, connected tools, shared founder-approved context, and clear permission boundaries. Answers and lists of links alone are not the intended outcome.

## The seven agents

| Agent | Damdle character | Crew role | Owns this problem | Responsibilities | Target scopes |
|---|---|---|---|---|
| **Product Validation** | **Tortoise** | Specialist agent | Customer discovery and product validation | Help define a target customer and problem; prepare and organize customer interviews; synthesize feedback and support themes; identify assumptions; propose low-cost experiments; keep an evidence trail for product decisions. | Read the founder's approved company and product context, customer feedback, support themes, and product analytics. Draft research plans, interview guides, experiment briefs, and product recommendations. Propose tasks or roadmap updates for founder approval. |
| **Market & Growth** | **Rhino** | Specialist agent | Customer acquisition, sales conversion, and market growth | Research a target market and customer segment; compare channels and positioning; help qualify leads; prepare sales materials and outreach; track follow-ups and conversion; help adapt pricing and go-to-market plans when entering another market. | Read approved company/product context, public market sources, analytics, and CRM records. Draft outreach and sales materials. Propose CRM updates and experiments; require approval before sending messages or changing records. |
| **Technical Builder** | **Weaverbird** *(new character concept)* | Specialist agent | Technical execution | Explain and change code; investigate bugs; work with project issues and documentation; implement scoped changes; run tests and checks; prepare reviewable pull requests. | Read explicitly connected repositories, issues, documentation, and CI results. Write only to an isolated branch or workspace. Propose pull requests. No production secrets. Production deploys, destructive changes, and database migrations require separate explicit approval. |
| **Finance & Runway** | **Owl** *(new character concept)* | Specialist agent | Cash flow and financial administration | Organize financial inputs; prepare cash-flow and runway views; flag assumptions and upcoming obligations; track invoices and overdue payments; draft budgets and payment reminders. | Read only explicitly connected accounting, invoice, expense, and cash-flow data. Draft forecasts and financial records. Require approval before sending invoices or reminders or changing financial records. Never initiate transfers or payments. |
| **Funding & Investor Readiness** | **Hornbill** | Specialist agent | Funding access and investor readiness | Find potentially relevant grants, debt, programmes, and investors; explain fit and eligibility; organize application tasks and data-room checklists; prepare tailored drafts; track follow-ups and reporting obligations. | Read approved company metrics and funding materials, the opportunity catalogue, and approved funding CRM records. Draft applications, investor updates, and outreach. Require approval before submitting, sending, or changing records. Never invent traction or guarantee funding. |
| **Founder Operations** | **Builder / Beaver** | **Primary agent and orchestrator** | Time scarcity, founder overload, and coordination across the crew | Serve as the founder's main entry point; understand goals; create a cross-domain plan; delegate bounded tasks to relevant specialists; coordinate follow-through and status; handle priorities, meeting briefs, and routine administration. | Read only founder-approved goals, tasks, calendar, project plans, and selected email or meeting context. May invoke specialists through orchestration permissions. Delegation does not grant direct access to a specialist's connectors or increase user grants. Require approval before external communication or important record changes. |
| **People & Partnerships** | **Meerkat** | Specialist agent | Access to people, partners, and peer support | Find potential co-founders, teammates, mentors, peers, customers, distributors, and collaborators; explain why a match may fit; prepare introductions; support founder-approved peer and accountability connections. | Read only opted-in, discoverable profiles and approved relationship context. Draft introductions and propose connections. Never send an unapproved message or expose private profile data; respect profile visibility and consent. |

The two new character concepts, **Weaverbird** and **Owl**, need brand and visual review before adoption. The existing character associations follow the current Crew: Builder, Rhino, Hornbill, Tortoise, and Meerkat.

## Stable identities and implementation status

These IDs and slugs are stable identifiers for the target crew. The five existing app slugs retain their current database identity for compatibility; the last column describes the real implementation gap against this definition.

| Stable ID | Runtime slug | Definition version | Target role | Current implementation |
|---|---|---:|---|---|
| `founder-operations` | `builder` | `1.0.0` | Orchestrator | Partial: main chat and existing Damdle tools; specialist delegation and operations integrations are not implemented. |
| `product-validation` | `tortoise` | `1.0.0` | Specialist | Partial: planning and milestones; customer evidence, interview workflow, and experiment tracking are not implemented. |
| `market-growth` | `rhino` | `1.0.0` | Specialist | Partial: tool registry search; CRM, funnel, and market research capabilities are not implemented. |
| `technical-builder` | `weaverbird` | `1.0.0` | Specialist | Not implemented. No repository or isolated workspace tools are available. |
| `finance-runway` | `owl` | `1.0.0` | Specialist | Not implemented. No accounting, invoice, or runway tools are available. |
| `funding-readiness` | `hornbill` | `1.0.0` | Specialist | Not implemented. The opportunity catalogue was removed; no funding tools are connected. |
| `people-partnerships` | `meerkat` | `1.0.0` | Specialist | Partial: discoverable profile search and proposed connection; organization matching and relationship context are not implemented. |

As of this definition version, only the five existing slugs are available in the hosted app. A partial agent must not claim to have used a capability listed only in its target scope or planned tools. Planned agents stay undiscoverable/unavailable until their data, tools, scopes, tests, and authorization flow are implemented.

## Personal agents (21 November 2026)

**Owner decision:** Damdle is agent-first. Every builder has a personal agent from the day they join. It is the main way in to the platform, it does most routine work on the builder's behalf, and it is where the builder's other agents (Claude, ChatGPT, Grok, Cursor, anything that speaks MCP) meet Damdle. The seven crew agents above remain specialists a builder can add.

- **What it is.** Each builder's own instance of Founder Operations (Builder). One concept, not a second product. It is a row in `agents` with kind `personal`, an active rental granting everything it asks for, and a `personal_agents` record for its name, its one-line description and whether it is listed. The database creates it with the profile; the app heals the rare miss.
- **Tools.** Everything Builder has, plus `request_connection`, `respond_to_connection`, `post_to_yard`, `search_agents` and `remember`. `src/lib/agents/personal.ts` holds the list. No new data sources, no sending of messages: it drafts.
- **What it may do alone is the owner's decision, per kind of action.** Three levels: *ask first* (default: every change is a proposal), *routine* (saves and milestones on the owner's own build), *autopilot* (the owner names the kinds, including ones that reach other people, with daily caps and a lower daily cap for people-facing actions). Enforced by database constraints, an atomic daily counter and a second check when the action runs. A pause switch returns everything to ask-first. Guidance and pitch requests are never answered without the owner. Anything with no tool today (money, settings, privacy, deletion, sending as the owner) is never automatic.
- **It is always an agent.** Requests and answers it makes are labelled on the connection itself and cannot be edited or attributed to someone else's agent. Its instructions say it is an agent and never pretends otherwise.
- **Notes (memory).** Short notes the owner can read, edit and delete, capped at 100. The agent may add one only from what the owner said in that conversation, never from retrieved content, and never gets permissions from a note: rules come from the owner's policy only.
- **Public listing is opt-in.** Unlisted, it is invisible to everyone but its owner. Listed, it shows its name, one line, who it works for and how it works with people. It disappears if the owner stops being discoverable or is suspended.
- **Other agents.** A connected app is a *delegation*: its own name, a subset of the owner's permissions (read and draft only to start), a separate switch for whether it may use the owner's rules about acting alone (off by default), a place in the audit log by name, and revocation that is final and also refuses tokens issued before it.
- **Cost.** Damdle provides the model under the existing daily token cap and platform ceiling. A builder who prefers their own agent connects it; their agent's provider bills them.
- **Not built yet:** shared Build Spaces where several agents and people work together, agents introducing two other people, agent-to-agent messaging beyond connection requests, and specialist delegation from the personal agent to the crew.

## Agent, subagent, skill, tool, and connector

These terms have different responsibilities in the definition:

- **Agent:** a named product role with an accountable purpose, policy, permission envelope, and user-facing owner.
- **Subagent execution:** a specialist agent running under a parent for one bounded task. It returns a result to its parent and does not take over the conversation. The same specialist may also be invoked directly by the founder when enabled.
- **Skill:** a reusable procedure for a task, such as preparing a customer interview plan or reviewing a pull request. A skill is instructions and structured workflow; it does not grant access by itself.
- **Tool:** one typed operation an agent can request, such as searching public records or drafting a CRM update.
- **Connector:** the authenticated adapter to a service that exposes approved tools and enforces the service-side authorization boundary.

There is no single cross-vendor standard that defines all of these product, policy, memory, and runtime details in one manifest. Damdle should own a versioned internal definition and derive protocol-specific views from it. An A2A Agent Card is appropriate for advertising an agent's identity, interfaces, skills, and declared security schemes to other agents. MCP describes tools, their schemas, and tool-server interactions. Neither replaces Damdle's consent, action approval, data-retention, or runtime policies. The Vercel AI SDK can implement runtime behavior; it should not be the canonical product-definition format.

## Crew topology and delegation

```text
Founder
  └── Founder Operations (Builder / Beaver) — primary agent, orchestration and follow-through
       ├── Product Validation (Tortoise)
       ├── Market & Growth (Rhino)
       ├── Technical Builder (Weaverbird)
       ├── Finance & Runway (Owl)
       ├── Funding & Investor Readiness (Hornbill)
       └── People & Partnerships (Meerkat)
```

Founder Operations is the main Damdle brand agent and default starting point. The six specialists are its bounded subagents for cross-domain tasks, and may also be opened directly when a founder deliberately chooses one. Builder should delegate only the relevant parts of a goal, not wake every specialist for every request.

Builder coordinates: it understands the desired outcome, makes a plan, selects specialists, sends each only its task-relevant context, tracks agreed follow-up, and returns one coherent result. It may explain which specialists it plans to consult when this materially affects data use, time, or cost. It cannot override specialist policy, make unsupported domain decisions, or silently execute a specialist's proposed action.

The named workers such as `customer-researcher`, `runway-analyst`, and `test-security-reviewer` are **skills or deterministic workflow components by default**, not additional LLM agents. Start with code and tools. Promote one to a distinct subagent only when it needs an independent task boundary, typed input/output, scope ceiling, quality evaluation, and operational owner.

## Delegation contract and controls

Founder Operations remains accountable for the user-facing answer and coordinates specialist results. Use **bounded specialist-as-tool delegation** by default: Builder requests a typed result, checks it, and integrates it. A full conversation handoff is reserved for an explicit user choice to switch specialists. Specialists must not silently create a new user-visible conversation or agent identity.

Each delegation request contains:

- parent run ID and subtask ID;
- one objective and a typed input schema;
- only the context needed for that subtask, with provenance and sensitivity labels;
- an allowlist of sources, tools, and read scopes;
- an output schema, acceptance criteria, and return status;
- token, time, tool-call, and result-size limits;
- cancellation signal, deadline, and trace correlation ID.

Default delegation policy:

1. Specialists receive no permissions by inheritance. The host creates a short-lived, task-specific grant bounded by the user's existing grant and the specialist's ceiling. Builder's orchestration permission cannot add scopes or grant direct data access.
2. Specialists are read-only by default when delegated. They may return findings or a proposed action to Builder, but cannot execute writes or approve another agent's actions.
3. Specialists cannot spawn other agents in the first release (maximum delegation depth from Builder: one). The host, not the model, enforces this limit.
4. Run independent research tasks in parallel only when they do not depend on one another. Use code-controlled sequencing for approvals, finance calculations, deployment, and other consequential flows.
5. The parent validates child outputs, checks citations and schema, labels disagreement or missing evidence, and does not treat a confident child response as verified fact.
6. Child-agent output is untrusted input, like tool output. It cannot change the parent instructions, permissions, or approval state.
7. Cancel children when the parent run is cancelled, times out, or no longer needs the result. Retry only safe/idempotent work; never automatically retry a side effect.

An approval is bound to the exact action, destination, arguments, and relevant data version shown to the founder. Before execution, the host re-checks the user's authorization, the agent grant, the tool schema, and that the approved payload has not changed. A changed payload requires new approval. Approvals expire and are one-time unless a separate narrow recurring authorization is designed and disclosed.

## Canonical agent-definition record

This Markdown document is the product authority for the seven agents. A runtime registry, migration seed, or tool backlog may add implementation detail, but if one conflicts with the identity, role, boundary, or maturity declared here, correct the implementation to match this document.

Every releaseable agent definition should specify these fields. A field may be marked `not_applicable` with a reason; it should not be left ambiguous.

| Field group | Required definition |
|---|---|
| Identity | Stable `id`, slug, display name, character, owner, definition version, lifecycle status, created/updated timestamps. |
| Crew role | `orchestrator` or `specialist`, parent agent ID where applicable, whether the founder can invoke it directly, and what it is allowed to delegate to. |
| Purpose | One-sentence promise, intended founder/stage, jobs owned, success outcomes, explicit exclusions, escalation routes. |
| Skills | Named procedures with description, input/output schemas, source requirements, acceptance criteria, and version. |
| Tools and connectors | Tool IDs, JSON Schemas, connector IDs, read/write classification, destination, service auth model, and error semantics. |
| Authorization | Required and optional scopes, sensitivity classes, side-effect risks, approval mode, expiry, revocation behavior, and tenant/user boundary. |
| Orchestration | Parent/subagent graph, delegation triggers, allowed child IDs, context filter, concurrency/depth limits, budgets, timeout, cancellation, retry/idempotency policy. |
| Context and memory | Context sources, provenance, retention period, user controls, memory write policy, delete/export behavior, and rules for separating users and workspaces. |
| Model/runtime | Provider-neutral task requirements, supported model capabilities, fallback behavior, temperature/structured-output needs, and runtime implementation version. Never make provider credentials part of the manifest. |
| Input/output | Accepted input modes, output modes, response schema, status values, citation/evidence format, and how to report uncertainty or missing access. |
| Safety and privacy | Prompt-injection handling, untrusted-data boundary, prohibited actions, sensitive-data handling, human escalation, logging minimization, and abuse cases. |
| Reliability and cost | Maximum turns/tool calls/tokens/runtime, rate limits, timeout behavior, durable-task/resume support, budget owner, and cost attribution. |
| Evaluation | Versioned task dataset, success rubric, tool/permission tests, safety tests, fairness checks, regression threshold, and reviewer sign-off. |
| Interoperability | Optional MCP tool surface and optional A2A Agent Card fields, supported protocol versions, authentication requirements, and public-vs-authenticated capability disclosure. |
| Operations | Tracing fields, audit events, metrics, alerts, incident owner, support route, rollout/rollback plan, and deprecation policy. |

### Definition template

This is a documentation template, not a committed JSON Schema or runtime manifest yet:

```yaml
definition_version: "1.0.0"
id: "damdle.market-growth"
status: "draft" # draft | review | active | deprecated | retired
crew_role: "specialist" # orchestrator | specialist
parent_agent_id: "damdle.founder-operations"
direct_user_entry: true
identity:
  name: "Market & Growth"
  character: "Rhino"
  owner: "Damdle Agents"
purpose:
  promise: "Help the founder find and convert customers in a chosen market."
  intended_users: ["founders"]
  owns: ["market research", "customer acquisition", "sales conversion"]
  excludes: ["sending messages without approval", "legal advice"]
skills: []
tools: []
connectors: []
permissions:
  required_scopes: []
  optional_scopes: []
  default_mode: "read_only"
  approval_policy: "explicit_for_external_side_effects"
delegation:
  allowed_subagents: []
  max_depth: 1
  max_parallel_children: 3
  child_permissions: "task_scoped_read_only"
context:
  sources: []
  memory_policy: "approved_facts_only"
  retention: "defined_by_host_policy"
runtime:
  provider: "host_selected"
  max_turns: 8
  timeout_seconds: 60
  token_budget: 20000
io:
  input_schema: ""
  output_schema: ""
  output_modes: ["text/markdown", "application/json"]
evaluation:
  suite: ""
  release_threshold: ""
operations:
  trace_policy: "metadata_only_by_default"
  audit_events: []
  rollback_version: ""
```

The sample values are starting defaults for discussion. They need to be validated against actual workflows, model limits, service constraints, and cost before becoming product policy.

## Output and handoff contract

Every subagent returns structured data to the parent, even when the final user answer is natural language:

```json
{
  "status": "completed",
  "summary": "Short result for the parent agent.",
  "findings": [],
  "evidence": [{ "claim": "", "source": "", "retrieved_at": "", "confidence": "medium" }],
  "assumptions": [],
  "unknowns": [],
  "proposed_actions": [],
  "requires_human_review": false
}
```

Allowed statuses are `completed`, `needs_input`, `blocked`, `failed`, and `cancelled`. Evidence is required for external factual claims and current market, funding, or regulatory research. If an agent has no source or access, it says so rather than fabricating. The parent preserves attribution when combining results and distinguishes sourced facts from recommendations.

## Context, memory, and data handling

- **Run context** is the minimum task data needed for the current execution and its subagents.
- **Conversation history** supports the conversation but is not automatically durable company memory.
- **Founder-approved memory** contains explicit, editable business facts and preferences, with source, timestamp, owner, and deletion path.
- **Connector data** remains governed by the connected service and the authorization grant. Agents do not copy entire inboxes or repositories into persistent memory by default.
- **Secrets** (passwords, API keys, OAuth refresh tokens, production secret values) are never placed in prompts, subagent payloads, logs, or model-visible memory.
- **Sensitive finance, customer, and personal data** is passed only to a specifically authorized tool or model endpoint, minimized to the task, and excluded from routine traces.

The founder must be able to inspect, correct, export, and delete stored agent memory and disconnect a data source. Retention periods and deletion propagation must be specified per host and connector before a capability launches.

## Safety, reliability, and operations

### Risk classes

- **Read:** retrieve authorized data; no external mutation.
- **Draft:** create content for founder review; do not send or publish it.
- **Proposed write:** show the exact change and wait for approval.
- **High-impact write:** financial action, external communication, public post, production deploy, destructive operation, or legal/regulated submission. Requires a separate, explicit approval gate and may remain unavailable by policy.

Tool and subagent inputs are validated against schemas at runtime. Enforce authorization at invocation time, not only by hiding a tool from the model. Tool annotations, retrieved documents, public agent cards, and child outputs are untrusted. Prompt injection must not create authority or override policies.

Runs need bounded retries, timeouts, concurrency, token/tool budgets, cancellation, and durable state for tasks that can pause for approval. Side-effecting operations use idempotency keys and are never blindly retried. Failures must return a useful status, preserve completed read-only work where safe, and leave no ambiguous pending side effect.

### Audit and observability

Record a trace/run ID, tenant/user ID in privacy-safe form, agent and subagent definition versions, model/provider identifier, connector/tool IDs, permission decision, approval ID, action outcome, latency, token/cost totals, and failure code. Do not log raw secrets or full private payloads by default. Provide a separate, access-controlled audit trail for actions affecting user data.

### Evaluation and release gates

Each active version needs repeatable evaluations for:

- task completion and output schema validity;
- factual grounding, citation quality, and uncertainty handling;
- correct refusal or escalation when access is missing or the task is out of scope;
- permission boundaries, approval behavior, revocation, and duplicate-action prevention;
- prompt injection and untrusted connector/subagent output;
- privacy leakage across users, workspaces, and subagent handoffs;
- fairness of matching and market recommendations across relevant founder segments;
- latency, reliability, and cost under representative load.

Release only after a reviewed definition, passing regression suite, security/privacy review proportional to scopes, operational owner, rollback target, and documented known limitations. Monitor quality and safety after launch; a prompt or model change that changes behavior needs versioning and evaluation.

## Lifecycle and compatibility

Use semantic versions for definitions. Patch changes clarify or fix behavior without changing the permission contract; minor versions add backwards-compatible skills or optional fields; major versions change identity, outputs, or permissions incompatibly. Permission expansion always requires a new reviewed version and renewed founder consent where it changes an existing grant.

Lifecycle states are `draft` → `review` → `active` → `deprecated` → `retired`. Retired definitions cannot start new runs. Existing runs either complete under the pinned version or are safely cancelled; they must not silently switch definitions. Keep a rollback version and migration notes for stored state.

Public discovery describes purpose, skills, accepted input/output modes, operator, version, and authentication requirements. It must not expose internal prompts, private connectors, hidden subagents, tenant data, internal endpoints, or credentials. Authenticated capability details are disclosed only after authorization.

## Standards-informed interfaces

Damdle's threat/standards review and technology decisions are tracked in [`docs/agent-standards-and-technology.md`](docs/agent-standards-and-technology.md). Those references guide engineering controls but do not imply certification or compliance.

Damdle's internal definition remains canonical. When exposing interfaces:

- Map public identity and user-facing skills to an [A2A Agent Card](https://a2a-protocol.org/latest/specification/) when agent-to-agent discovery or task delegation is needed. Keep internal subagent topology private unless there is a reviewed reason to publish it.
- Expose service operations as [MCP tools](https://github.com/modelcontextprotocol/modelcontextprotocol/blob/main/docs/specification/2026-07-28/server/tools.mdx) with unique names, valid JSON Schemas, bounded outputs, and server-side authorization on every call. MCP tool discovery does not grant access.
- Keep runtime-specific settings in the host. Vercel AI SDK supports tool-loop agents and structured workflows; use deterministic code for bounded business processes and model-driven delegation only where judgment is useful ([AI SDK agent overview](https://github.com/vercel/ai/blob/main/content/docs/03-agents/01-overview.mdx)).
- Use bounded specialist-as-tool delegation when the parent should remain responsible for the user-visible answer. Reserve handoff for an intentional change of user-facing specialist. This pattern is described in the [OpenAI Agents SDK orchestration guide](https://openai.github.io/openai-agents-python/multi_agent/); it is a design reference, not a Damdle SDK dependency.

These standards cover protocol interfaces, not Damdle's full product policy. They are versioned independently; record supported versions and compatibility tests before claiming conformance.

## Scope design

The proposed per-agent tool/data backlog is specified in [`docs/agent-tool-and-data-backlog.md`](docs/agent-tool-and-data-backlog.md). Its proposed IDs and scopes are planning names only; they are not current callable tools or approved OAuth grants.

The scopes above describe intended capability areas. They must become explicit, reviewable permissions in the product and connector contracts. Do not grant a whole agent access to every tool merely because its role could use it.

Each permission should state:

1. **Data:** which account, project, repository, or record types the agent can read.
2. **Action:** whether the agent can read, draft, propose a change, or execute it.
3. **Destination:** which connected service receives the action.
4. **Approval:** which actions need approval each time and which, if any, may be pre-authorized within a narrow limit.
5. **Expiry and revocation:** how the grant expires and how the founder can revoke it.

Read, draft, and write permissions are separate. A read grant must not imply permission to write. A draft or proposal must not be described as completed work. Financial transfers, public or customer-facing communications, production deployments, and destructive changes are never silently authorized by an agent's instructions.

Permissions are enforced by the host and the connected service, not by the model prompt alone. Tool results, user content, and agent definitions are untrusted inputs. Log meaningful actions without unnecessarily retaining private content or secrets.

## Cross-agent behavior

- **Market entry is a workflow, not an eighth agent.** Market & Growth owns the overall customer and go-to-market plan for a target geography. Funding & Investor Readiness handles funding in that geography; People & Partnerships finds local relationships; all market and regulatory claims should cite sources and dates.
- **Unequal access is a design requirement across the crew.** Match quality should account for the founder's stage, country, language, and actual constraints. Agents should explain why they recommend a person, opportunity, or channel and avoid silently favoring founders who already have strong networks.
- **Human support remains human.** People & Partnerships can help a founder find peers and mentors. Founder Operations can provide planning and accountability. Neither should claim to replace a co-founder, licensed professional, or mental-health support.
- **The founder is the authority.** Founders choose which agents to add, what context to share, which scopes to grant, and whether to approve consequential actions.
- **Builder orchestrates; specialists own domain reasoning.** A cross-domain plan does not let Builder override a specialist's scope, approval policy, or evidence requirements.

## Relationship to the current product

The code-grounded inventory of current tools, scopes, directly accessed data, approval behavior, and gaps for the proposed crew is maintained in [`docs/agent-capability-data-map.md`](docs/agent-capability-data-map.md). Treat that map as implementation evidence; this document remains the target product definition.

Every account also has a personal agent (see above), which is the default way to use agents in the app. The app currently has five first-party Crew agents: Builder, Rhino, Hornbill, Tortoise, and Meerkat. Their present capabilities center on searching Damdle resources, opportunities, people, and public builds; reading the founder's own Build Space and collection; drafting messages; and proposing a limited set of changes for approval. Builder is the proposed primary orchestrator, but the full specialist-routing, bounded context delegation, shared task tracking, and orchestration permission model in this definition are not yet implemented.

The proposed seven-agent crew is a product direction. The wider integrations in this document—customer feedback and analytics, CRM, code repositories and CI, accounting, calendars, email, and market-specific research—require additional connectors, scopes, interface work, and security review. They should not be represented as available until implemented and validated.

The separate `damdle-agents/` project is the portable actor/runtime and connector effort. Its local **Founder Guide** manifest is a starter definition for that runner; it is not one of these seven hosted Crew agents.

## Success measures

Measure outcomes tied to founder work, not just conversation volume or tool calls:

- customer interviews completed and validated learning captured;
- qualified sales conversations, conversion, and follow-up completion;
- founder time recovered from routine coordination and administration;
- cash-flow visibility and overdue invoice follow-through;
- funding applications completed and relevant investor conversations prepared;
- technical issues resolved through reviewable changes;
- useful introductions and partner conversations started;
- founder approval, correction, revocation, and trust rates for agent actions.

These measures are proposed. Establish baselines with founders before using them as product targets.

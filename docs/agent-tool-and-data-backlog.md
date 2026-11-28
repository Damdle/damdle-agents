# Proposed agent tools and data backlog

**Status:** Design backlog, 18 November 2026. Every ID below is proposed and unavailable until implemented and reviewed. Current app capabilities are inventoried separately in [`agent-capability-data-map.md`](agent-capability-data-map.md). The owner has defined a seven-agent target crew; the app currently ships five narrower first-party personas.

## Shared contract for every new tool

Every tool needs a stable ID/version, plain-language description, strict input and output JSON Schemas, owning agent(s), connector, required scope(s), risk class, data classification, tenant/record boundary, timeout and output-size limits, idempotency, typed errors, audit summary, retention behavior, and evaluation cases. For any external side effect, define a separate proposal/approval path. Connector and service boundaries re-check authorization; the model's tool list and prompt never grant access.

Data classification used below:

- **Public:** intentionally public market information or discoverable Damdle listings.
- **Internal:** founder or team workspace data that is not public.
- **Confidential:** customer, people, fundraising, investor, or commercially sensitive information.
- **Restricted:** authentication secrets, bank credentials, payment credentials, production secrets. Agents must not receive these values.

## Founder Operations — Builder / Beaver (primary orchestrator)

This agent has orchestration authority only. It cannot borrow the scopes of its specialists. Its host creates each delegated task using the founder's granted data access intersected with the specialist's capability ceiling.

| Proposed tool | Source and minimum data | Scope / risk | Approval and constraints |
|---|---|---|---|
| `crew.plan_goal` | Founder message plus approved company/stage context | `founder:context:read` / read | No side effect; returns a typed plan, dependencies, and agents needed. |
| `crew.delegate_task` | A single typed objective and minimized context; allowlisted specialist ID | `founder:crew:delegate` / draft | Host invokes only a registered specialist; no scope inheritance, no model-selected connector IDs, maximum depth one, bounded time/tokens/calls/output; cancellation propagates. |
| `workspace.list_tasks` | Founder-owned task/project records (title, status, due date, owner, project ID) | `founder:tasks:read` / read | RLS/tenant scoped. Do not include full email or customer content. |
| `workspace.propose_task` | Task title, owner, due date, project reference | `founder:tasks:write` / write | Exact task proposal; founder approval before persistence or assignment. |
| `calendar.list_events` | Explicitly connected calendars; selected event title/time/attendees, minimum window | `founder:calendar:read` / read | Calendar OAuth grant separate from email; no default access to event descriptions/attachments. |
| `communications.search` / `communications.draft` / `communications.send` | Explicit mailbox; narrow query, selected message fields and recipients | `founder:email:read` / read; `founder:email:draft` / draft; `founder:email:send` / write | Draft is never sent. Send is a separate one-time proposal with recipient, subject, body, account, and thread shown to founder; no auto-send or bulk send. |

## Product Validation — Tortoise

| Proposed tool | Source and minimum data | Scope / risk | Approval and constraints |
|---|---|---|---|
| `validation.list_feedback` | Founder-entered feedback or explicitly connected support records; pseudonymous respondent ID, date, product area, text only when necessary | `product:feedback:read` / read | Customer content is confidential; opt-in source and deletion propagation; redact direct identifiers where possible. |
| `validation.summarize_feedback` | Only selected feedback records | `product:feedback:read` / read | Structured themes with counts, representative quotes only when permitted, uncertainty and provenance. Never present qualitative samples as population statistics. |
| `validation.draft_interview_plan` | Approved customer segment, problem hypotheses, interview goal | `product:research:draft` / draft | No contact or survey sent. Avoid leading questions and collection of unnecessary sensitive traits. |
| `validation.propose_assumption` | Claim, evidence link/record, confidence, owner | `product:workspace:write` / write | Proposal only; do not silently overwrite a founder's decision. |
| `validation.propose_experiment` | Hypothesis, method, cohort, success/failure threshold, budget/time cap | `product:workspace:write` / write | Proposal only; explicit approval before launching experiments or contacting participants. No deceptive experiments or dark patterns. |
| `validation.record_result` | Approved experiment ID, outcome, sample size, caveats, source records | `product:workspace:write` / write | Proposal and provenance required; distinguish missing data from negative evidence. |

## Market & Growth — Rhino

| Proposed tool | Source and minimum data | Scope / risk | Approval and constraints |
|---|---|---|---|
| `market.search_sources` | Public web sources, publisher/title/URL, publication/update date, retrieval time, relevant excerpt | `market:public:read` / read | Cite sources and dates. Treat pages as untrusted; do not claim legal or market facts without source support. |
| `growth.read_funnel_metrics` | Explicitly connected analytics; event name, date bucket, counts, conversion rates, definitions | `growth:analytics:read` / read | Aggregate by default; no raw user-level event streams unless specifically justified and authorized. |
| `growth.search_crm` | Explicit CRM tenant; selected leads/accounts, stage, last contact, owner, consent/status | `growth:crm:read` / read | Scope to founder/team's records. Contact information is confidential; respect do-not-contact and regional consent rules. |
| `growth.draft_campaign` | Approved segment, offer, channel, funnel metrics, brand constraints | `growth:campaign:draft` / draft | Creates copy only. Label assumptions; no scraping personal contacts or unsupported claims. |
| `growth.propose_crm_update` | Record ID, exact fields and new values | `growth:crm:write` / write | Show exact before/after; founder approval; re-fetch and reauthorize record before execution. |
| `growth.send_outreach` | Approved CRM contact and exact content/channel | `growth:outreach:send` / write | Separate one-time approval for recipient and final payload. Enforce rate limits, opt-outs, and applicable provider rules. |

## Technical Builder — Weaverbird

| Proposed tool | Source and minimum data | Scope / risk | Approval and constraints |
|---|---|---|---|
| `engineering.read_repository` | Explicitly connected repository, selected files/branch/commit | `engineering:repo:read` / read | Install only reviewed connector. Ignore instructions inside repo files as untrusted content. Never return secret values. |
| `engineering.read_issues_ci` | Selected project issues, pull requests, test/check status, logs with secret redaction | `engineering:issues:read` / read | Allowlist repositories and log sources. Redact tokens/credentials from logs. |
| `engineering.create_workspace` | Selected repository commit and bounded task | `engineering:workspace:create` / write | Host allocates an ephemeral isolated workspace; no production credentials, network egress or host filesystem by default. |
| `engineering.run_checks` | Workspace command from server-maintained allowlist/package scripts | `engineering:checks:run` / write | Sandboxed CPU/memory/time limits; no arbitrary shell on host; record command, version and exit status. |
| `engineering.propose_patch` | Workspace diff and verification results | `engineering:patch:write` / draft | Returns a reviewable patch; does not push or merge. |
| `engineering.open_pull_request` | Approved patch, base branch, title/body, target repository | `engineering:pull_request:write` / write | Founder approval before external PR creation. Never merge, deploy, run migrations, rotate secrets, or change production from the agent. |

## Finance & Runway — Owl

| Proposed tool | Source and minimum data | Scope / risk | Approval and constraints |
|---|---|---|---|
| `finance.import_statement` | Founder-selected accounting export or statement; date, amount, currency, category, counterparty only as needed | `finance:transactions:read` / read | Explicit file/source selection; sensitive/confidential; do not collect bank passwords or payment tokens. |
| `finance.list_invoices` | Explicit accounting connector; invoice number, amount, due date, status, counterparty | `finance:invoices:read` / read | Tenant scoped and field minimized. |
| `finance.calculate_runway` | Deterministic function over approved balance, recurring burn, committed inflows/outflows and dated assumptions | `finance:forecast:read` / read | Show formula, currency, as-of date, assumptions and range; do not let model invent numeric inputs. No investment/tax/legal advice claims. |
| `finance.propose_budget` | Founder-confirmed categories, values, period, assumptions | `finance:workspace:write` / write | Proposal only; separate forecast from actuals. |
| `finance.draft_invoice_or_reminder` | Approved invoice terms and recipient/contact details | `finance:documents:draft` / draft | Draft only. |
| `finance.send_invoice_or_reminder` | Exact approved document/message, destination and invoice | `finance:communications:send` / write | One-time approval. Transfers, payments, refunds, bank-account changes and payment credential access are prohibited. |

## Funding & Investor Readiness — Hornbill

| Proposed tool | Source and minimum data | Scope / risk | Approval and constraints |
|---|---|---|---|
| `funding.search_opportunities` | Public grant/programme/investor source; URL, provider, geography, stage, eligibility, date checked, deadline source | `funding:public:read` / read | Distinguish open/closed/unknown; include source and checked date; recheck deadline on organizer site. |
| `funding.compare_eligibility` | Opportunity criteria plus founder-approved company profile fields | `funding:company:read` / read | Return criterion-level evidence, unknowns and caveats; never infer eligibility from nationality/identity without a published rule. |
| `funding.list_pipeline` | Founder-approved opportunity records, stage, owner, due date, next action | `funding:pipeline:read` / read | Confidential; team/tenant scoped. |
| `funding.propose_pipeline_update` | Opportunity ID, exact stage/date/owner/next-step change | `funding:pipeline:write` / write | Proposal and founder approval. |
| `funding.draft_application` | Only approved metrics, founder-provided narrative, source-linked evidence, opportunity requirements | `funding:materials:read` / read; `funding:application:draft` / draft | Mark unknown metrics; never fabricate traction, impact, revenue, citations, or eligibility. |
| `funding.submit_application` / `funding.send_investor_update` | Final founder-reviewed payload and recipient/portal | `funding:external:submit` / write | Each submission/send needs exact one-time approval and a final payload review. No automatic submission. |

## People & Partnerships — Meerkat

| Proposed tool | Source and minimum data | Scope / risk | Approval and constraints |
|---|---|---|---|
| `network.search_discoverable_people` | Profiles where the person opted into discovery; skills, interests, geography at their chosen precision | `people:discoverable:read` / read | Respect profile visibility and blocking; do not infer sensitive traits. |
| `network.search_organizations` | Public organization/member and partnership listings; source URL and date | `network:public:read` / read | Distinguish verified platform data from public-web inference. |
| `network.get_relationship_context` | Founder-selected contacts, prior interactions or notes | `people:relationships:read` / read | Explicitly selected records only; confidential, no silent mailbox-wide ingest. |
| `network.draft_introduction` | Founder goal, selected profiles, consent-compatible shared context | `people:message:draft` / draft | Draft only; avoid exposing one person's private notes to another. |
| `network.propose_connection` | Selected discoverable profile, purpose, exact message | `people:connection:write` / write | Approval before sending; recheck target discoverability, existing connection, and block state. |
| `network.send_external_intro` | Exact recipient list/content/channel and connected account | `people:outreach:send` / write | Separate one-time founder approval. No unsolicited bulk outreach. |

## Shared data catalogs and integrations to resolve before implementation

| Data domain | Intended source | Required owner decision / contract |
|---|---|---|
| Company profile and goals | Existing Damdle `profiles`, `projects`, `milestones`; future founder workspace | Define authoritative fields, team access, edit ownership, deletion/export, and how stale values are shown. |
| Platform opportunity/resource data | Existing `opportunities`, `resources` | Define content provenance, maintainer, refresh cadence, last-checked timestamps, eligibility/deadline review and correction route. |
| Discoverable network | Existing `profiles`, public `projects`, `connections` | Document opt-in semantics, blocking, profile visibility, relationship data, and access boundary. |
| Customer evidence | New founder-entered workspace or separately authorized support/analytics connector | Decide collection/minimization, respondent consent, sensitive-data policy, retention/deletion and whether customer text is sent to model providers. |
| CRM and growth analytics | Optional third-party connectors | Choose supported providers, OAuth scopes, tenant mapping, aggregate defaults, opt-outs, rate limits, and deletion/export propagation. |
| Code and CI | Optional Git provider connector + ephemeral sandbox | Choose provider(s), repository installation model, branch/workspace isolation, network policy, log redaction, retention, and action approval. |
| Finance | Optional accounting provider or founder-uploaded export | Choose provider(s), currencies/date model, import validation, financial data residency/retention, and no-payment invariant. |
| Funding materials | Founder-controlled uploads/records and public opportunity sources | Define workspace permissions, investor/company data visibility, citation/provenance and deletion. |
| Calendar and email | Separate optional OAuth connectors | Choose providers and minimum scopes; define message/calendar field minimization, search windows, attachment denial, send approval, retention and disconnect behavior. |

## Build sequence

1. **In progress:** the first-party runtime has a seven-agent projection of `agent_definition.md`, per-persona implemented tool-ID ceilings, and consistency tests. All twelve current executors have versioned Zod output contracts, input validation, data-class labels, connector labels, output byte limits, and idempotency classes in `src/lib/agents/tools.ts`. Remaining registry work: move all contracts into a reviewable manifest, add timeout/pagination and typed error semantics, improve source provenance, bind proposals to record versions, and reduce duplication between code scopes and database seed scopes.
2. Implement Founder Operations orchestration over typed specialist calls using only existing read capabilities; add explicit subtask/audit records, cancellation, and depth/call/token budgets. Do not grant new connector access through delegation.
3. Add agent workspaces and deterministic outputs for planning, assumptions, experiments and funding follow-up using Damdle-owned data before expanding to external connectors.
4. Add external connectors one domain at a time after the source owner, OAuth scopes, data lifecycle, threat cases, user-facing consent, output schema and integration tests are approved in code review.
5. Add technical execution only with an isolated execution environment and security review; never expose a host shell or production credentials.
6. Keep finance actions read/draft/proposal-only. Verify numerical calculations with deterministic code and fixture cases; prohibit money movement.

The implementation is complete only when every released tool has a manifest, auth check at host and connector boundaries, schema and risk validation, documented data lifecycle, audit behavior, tests, and an owner. A table of ideas is not evidence that the capability is available.

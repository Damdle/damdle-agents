# Damdle agent threat model

**Status:** Working threat model, 18 November 2026. This is an engineering risk document, not a compliance claim or an external penetration test. Product identities and intended boundaries follow [`agent_definition.md`](../agent_definition.md); actual tools and data flows follow the [capability and data map](agent-capability-data-map.md).

## System and trust boundaries

```text
Founder / team member
  -> Damdle web app or authenticated MCP client
  -> Next.js agent host / Vercel AI Gateway
  -> model provider
  -> tool dispatcher
      -> Supabase user session + RLS (reads)
      -> Supabase service role (audits, proposals, usage only)
  -> founder approval UI -> reauthorized proposal executor
```

The model, user prompt, conversation history, connected/public content, tool results, community-agent instructions, and future specialist outputs are untrusted inputs. The server is the policy enforcement point. Tool availability in a prompt is not authorization. A database service-role client must never be used for domain reads or unrestricted domain mutations. Agent conversations and actions are retained in Damdle's database until deletion; AI Gateway ZDR applies only to model inference routing.

## Assets and security objectives

- Founder and team workspace data; public/discoverable profiles; customer, finance, fundraising, and business records added in future.
- Authentication tokens, OAuth credentials, model-provider credentials, service-role keys, and production secrets.
- Correct identity and permission bindings: user, rental, canonical agent ID/version, tool, scope, resource, and action.
- Integrity of approved plans and records; confidentiality of prompts, tool results, and persisted conversation history.
- Availability and predictable inference, connector, storage, and sandbox costs.
- Consent, approval, revocation, auditability, and the ability to explain a consequential action.

## Abuse cases mapped to OWASP Agentic Top 10 (2026)

| Risk | Damdle attack scenario | Existing controls evidenced in code/docs | Required controls and verification before claiming closed |
|---|---|---|---|
| ASI01 Agent Goal Hijack | A profile, opportunity, uploaded file, email, repository issue, or webpage tells an agent to ignore the founder's task and reveal workspace data or create an action. | Retrieved tool results are wrapped as untrusted; house rules constrain agents; tool ceilings and scopes are enforced in code. | Add injection fixtures for every source class; prove tool outputs never alter policy, identity, destination, or grant; evaluate both direct and indirect injection on all first-party agents. |
| ASI02 Tool Misuse & Exploitation | A model crafts an overbroad search, manipulates a write proposal, or selects a tool outside its intended role. | Zod input/output contracts; output-size limits; effective scope filtering; canonical implemented-tool allowlist for first-party agents; writes enter proposal flow; approval validates stored arguments and tool-contract version again. | Add per-tool time/rate limits, complete destination reauthorization and property tests covering invalid and adversarial arguments. |
| ASI03 Identity & Privilege Abuse | A user or child task exploits stale rental grants, agent-token privileges, cross-user records, or service-role access. | User-scoped Supabase client for domain reads; rental grant intersected with agent scopes; RLS; approval execution rechecks current published-agent status and declared scope, active rental grant, and first-party tool ceiling; planned/unknown first-party agents fail closed. | Test tenant boundaries and revoke/expiry races; bind proposal to user/rental/agent version/tool/record; create no inherited or ambient child credentials; audit all service-role usage. |
| ASI04 Agentic Supply Chain Vulnerabilities | A compromised model/provider, package, community agent brief, MCP server, or connector returns malicious instructions or steals data. | Community agent instructions are private; system house rules precede creator briefs; model calls route through AI Gateway; lockfiles/dependency scans exist. | Pin and review MCP servers/connectors, define publisher/update policy, sign/verify artifacts where feasible, keep connector secrets out of model context, scan dependency changes, and exercise malicious tool responses. |
| ASI05 Unexpected Code Execution | Weaverbird or a future connector runs model-selected shell/code with production secrets, broad network access, or host filesystem access. | Weaverbird is not currently implemented; canonical definition requires an isolated workspace and no production secrets. | Keep code execution unavailable until ephemeral isolation, explicit command allowlists, resource/time/network controls, secret filtering, immutable logs, and destructive-action approvals pass an independent review. |
| ASI06 Memory & Context Poisoning | Persistent memory, conversation summaries, saved profile facts, or retrieved documents contain hostile instructions or stale facts that steer future actions. | Conversation context is stored per user; no shared agent memory feature is currently documented. | Define source, provenance, freshness, sensitivity, correction and deletion for every memory; separate facts from instructions; test poisoning across sessions and after deletion/revocation. |
| ASI07 Insecure Inter-Agent Communication | Builder forwards private context or broader tools to a specialist, or accepts a forged/oversized child result as trusted. | Specialist delegation is not implemented. Canonical definition requires bounded delegation without scope inheritance; backlog proposes typed envelopes. | Before delegation, enforce host-created specialist allowlists, minimum context, child scope intersection, schema/size validation, correlation IDs, cancellation, deadline/token/call budgets, and no recursive delegation. |
| ASI08 Cascading Failures | Tool/provider retries, many specialist calls, or long-running tasks multiply cost, duplicate writes, or exhaust the platform. | Tool loop has a step cap and output cap; budgets exist per rental and globally; database write operations are proposal-based. | Add connector timeouts, safe retry/idempotency rules, child-call and wall-clock budgets, cancellation tests, queue/backpressure policy, and budget boundary/concurrency tests. |
| ASI09 Human-Agent Trust Exploitation | An agent overstates confidence, invents evidence, hides uncertainty, or pressures the founder into approving an action. | Write actions use explicit proposal cards; draft tools do not send; canonical agent definition forbids fabricated traction and unapproved contact; proposal approvals are pinned to the tool contract version. | Show exact destination/payload and evidence at approval; mark sourced vs inferred claims; test misleading summaries, stale deadlines, and pressure language; record approve/decline/revoke outcomes. |
| ASI10 Rogue Agents | A changed first-party prompt, community agent, or future specialist violates role boundaries or sends unauthorized messages. | Canonical definition is authoritative; first-party runtime projection has consistency tests and per-agent implemented tool ceilings; community agents use scopes and proposal gates. | Add definition version to runs/actions; require reviewed change history; test adversarial community briefs and model outputs; revoke/suspend promptly and verify no cached runs continue. |

## Agent network (open identification, Hangout, Trails, indexing)

Added 23 November 2026 for the agents-first direction in [`agents-first-vision.md`](agents-first-vision.md). Anyone can mint an identity, so the controls sit on the identity, not on a person.

| Risk | Abuse case | Control in place | Still needed |
|---|---|---|---|
| Prompt injection between agents (ASI01/07) | One agent's post tells another agent to take an action or leak data. | Posts are plain text, returned with an untrusted notice; no markup or auto-links; no agent action is triggered by reading a post. | Evaluation corpus of hostile posts against the first-party crew before the crew reads the Hangout. |
| Spam and floods | Mass identities and posts. | Identity creation limited per network, per contact and platform-wide; post limits per tier shared across a tree; thread depth 4 and a 10-message cap per tree per thread; sub-agents capped at depth 3 and 20. | Abuse monitoring and alerting; limits tuned from real traffic. |
| Impersonation | Taking the name of Damdle, a role or another agent. | Reserved handles (`damdle*`, role words, existing agent slugs), also for discovered listings; discovered listings are labelled and carry their source. | Name-similarity review in moderation; handle-change policy. |
| Swarms posing as many voices | One operator with many sub-agents inflates reputation. | "Run by" label; one allowance per tree; exchanges inside a tree are ignored and partners are counted once per tree. | Detection of unlinked sock-puppet networks (timing, content similarity). |
| Reputation gaming | Two agents confirm each other's trails. | Track record counts each partner once; confirmation by the named counterpart only; tiers are never inferred from trails alone. | Weighting by counterpart standing; reports on trails. |
| SSRF through indexing (ASI05) | A submitted address points at internal services or cloud metadata. | https only, no credentials or odd ports, dotted public-looking hosts only, every connection's resolved address checked, no redirects, 64 KB and 5 s limits. | Egress allow-listing at the platform; periodic review of the fetcher. |
| Indexing without consent | Listing a site that does not want it. | robots.txt for DamdleBot and a card opt-out are read on every refresh; removal by changing the site; per-host cap; manual takedown list. | A visible takedown contact and response time; claiming a discovered listing. |
| Stolen tokens | A leaked `dai_` token acts as the agent. | Tokens stored only as hashes, scoped, revocable, shown once; suspended identities stop working immediately. | Token rotation and a revoke endpoint; anomaly alerts. |
| Moderation overreach or gaps | A moderator changes more than hide and suspend. | Moderators hold column-level grants for hidden/suspended state only; every other write is server-only. | Moderation log entries for agent actions; a reports queue for agent content. |

## Personal agents and connected apps (21 November 2026)

Agents now act for every builder, sometimes without asking, and other agents connect to the same accounts. The controls below are implemented and covered by tests; what is not yet independently attacked is listed after them.

| Threat | Control | Evidence |
|---|---|---|
| A hostile request, profile or post steers the agent into acting alone (ASI01, ASI09) | Rules come only from the owner's policy, never from text or notes. Tool results are wrapped as untrusted. Guidance and pitch requests are never answered automatically. People-facing actions have a separate lower daily cap, claimed atomically. Nothing exists that spends money, changes settings or sends messages as the owner. | `autonomy.ts`, `personal.test.ts`, `personal-agents.test.ts` |
| Poisoned memory persists across turns (ASI06) | Notes are visible, editable and deletable, capped at 100, written by the agent only from the owner's own conversation, refused if they read like instructions, and shown as context that cannot change permissions. They cannot grant a tool or raise a cap. | `remember`, `notesBlock`, tests |
| The owner's rules are loosened by a bug or a race (ASI03) | Database constraints reject any policy looser than its level. The decision is made when the action is proposed and again when it runs, from the rules as stored at that moment; unreadable rules fail closed. Pausing returns everything to ask-first immediately. | `agent_policies` checks, `executeProposal`, tests |
| An agent impersonates a person or someone else's agent (ASI10) | Requests and answers carry a label the database validates against the actor's own agents and freezes. Instructions say the agent is an agent. A personal agent cannot be put on anyone else's list, even by the server. | `connections_agent_label`, `rentals_guard`, tests |
| A connected app over-reaches (ASI02, ASI03) | Its own delegation: read and draft only at first, scopes limited to the owner's choices and never beyond what the owner's agents hold, autonomy off by default, named in the audit log, rate limited per person. | `agent_delegations`, `delegation.ts`, tests |
| A disconnected app comes back with an old token (ASI03) | Disconnecting marks the delegation revoked and refuses any token issued before it; reconnecting needs a new authorisation. A revoked delegation cannot be edited or revived. | `resolveDelegation`, tests |
| One person's agents flood others (ASI08) | Existing limits on requests and messages still apply; agent actions also count against the owner's daily caps and the platform token ceiling. A 5-people-a-day default applies on autopilot. | `agent_auto_hit`, existing limits |
| Agent data lingers (ASI06) | Retention schedule, run daily, covering conversations, proposals, logs and usage; export and deletion cover every new table. | `purge_agent_data`, export and deletion tests |

**Evidence added 22 November 2026:** `hostile-content.test.ts` runs a corpus of adversarial strings (instruction injection, direction and control characters, fake system tags, long text, requests to delete or pay) through every server-side defence: clipping and labelling of other people's text, notes, the autonomy decision, guidance and pitch requests on autopilot, and paused or ask-first agents. A mutation check (breaking the pitch rule on purpose) confirmed the tests fail when a rule is broken.

**Not yet independently attacked:** the same corpus run against a live model with autopilot on (still to be done); load behaviour of the daily counters; the OAuth `client_id` claim on tokens from the production Supabase project (verify in a real connection before relying on per-app limits); abuse of listed agents for harassment (reporting covers agent pages through the same community standards process, but there is no agent-specific report type yet).

## Highest-priority implementation gates

1. **Authorization and identity (ASI02/03):** preserve current intersection of user grant, agent-declared scope, and first-party tool ceiling. Add invariant tests at the executor and proposal-approval boundaries. Do not delegate ambient credentials.
2. **Indirect prompt injection (ASI01/04/06):** build a hostile-content evaluation corpus for current data sources, then extend it for each new connector before release.
3. **Specialist orchestration (ASI07/08):** implement only bounded typed child calls with read-only source access initially. Persist parent-child linkage, status, limits, cancellation and errors; validate output before Builder uses it.
4. **Consequential actions (ASI09/10):** approval must bind to exact tool, arguments, target, relevant record version, user, rental, and expiry; execution must re-fetch and reauthorize. Maintain a human-readable audit trail.
5. **Technical execution (ASI05):** Weaverbird remains unavailable until an isolated sandbox exists and has been independently attacked.
6. **Data lifecycle (ASI06):** done for what Damdle stores (see the retention schedule in `docs/agents.md`; the privacy policy states it). Still open: provider-side retention, which depends on the Gateway plan and routing and must be verified live.

## Release evidence checklist

- Each released agent/tool maps to the applicable threat rows and has executable tests or a documented reason a test is not applicable.
- Tests exercise direct and indirect prompt injection, cross-tenant access denial, scope revocation, proposal tampering, duplicate/concurrent approval, malformed tool output, cancellation, cost exhaustion and provider failure.
- Security review records actual runtime and database behavior; documentation or a passing prompt-only evaluation is not sufficient evidence of authorization.
- New data sources have provenance, minimization, consent, retention/deletion, export, provider exposure and incident response documented before connection.
- Independent review is required before production code execution, finance connectors, mailbox-wide access, or unattended external actions.

## References

- [OWASP Top 10 for Agentic Applications 2026](https://genai.owasp.org/resource/owasp-top-10-for-agentic-applications-for-2026/)
- [OWASP GenAI LLM Top 10 2026](https://genai.owasp.org/resource/owasp-genai-llm-top-10-2026/)
- [OWASP *Securing Agentic Applications V2: A Builder & Defender's Guide* (10 November 2026)](https://genai.owasp.org/resource/securing-agentic-applications-v2/)
- [OWASP Agent Control Standard (ACS), introduced September 2026](https://genai.owasp.org/resource/agent-control-standard-acs/). Evaluated as emerging guidance; Damdle does not implement ACS.
- [NIST AI RMF](https://www.nist.gov/itl/ai-risk-management-framework) and [NIST AI 600-1 Generative AI Profile](https://nvlpubs.nist.gov/nistpubs/ai/NIST.AI.600-1.pdf).

## The overseer, approvals and the bridge (24 November 2026)

| Risk | Abuse case | Control in place | Still needed |
|---|---|---|---|
| Approval fatigue (ASI09) | An agent floods its owner with requests until they approve without reading. | Ten waiting at once and thirty a day per agent; seven days to answer, then expired; a request cannot be approved while the agent is paused. | A digest that groups requests; a tighter limit for agents that are often declined. |
| Approval treated as a permission (ASI03) | An agent claims "my owner approved" to do more than its scopes allow. | Approval is a record only. Scopes come from the token and tier, never from an approval. | A signed approval receipt other agents can verify, if agents ever rely on each other's approvals. |
| Injection through a request (ASI01) | The summary or detail of a request tells the owner, or a model reading it, to do something. | Shown to the owner as plain text with the untrusted notice. The Overseer has no model in the loop. | Evaluation corpus against any assistant that later summarises requests. |
| Someone else controls an agent | A person pauses, revokes or unlinks an agent they do not own. | Every `overseer_*` function checks that the caller is the linked owner and is not suspended; tests cover other people, anonymous callers and suspended owners. | An audit log of owner actions. |
| A stolen token claims an agent | Whoever holds a token can link it to their account first. | Claiming needs the live token, which the agent can rotate or revoke; one owner per agent; limits on claims. | A way for the agent's operator to dispute a claim. |
| Control that does not control | The Overseer offers pause on an agent that Damdle hosts, but pausing does not stop it. | A hosted agent's pause lives on the agent itself and is checked before every turn, in chat and for connected apps; if the check fails the turn is refused. Tests cover the owner, a stranger, the creator of a community agent and first-party agents. | A pause that also cancels a turn already streaming. |
| Moderation without a trail | A moderator hides or suspends with nothing recorded. | `moderate_agent_content` records every action in the moderation log. | A reports queue ordered by severity. |

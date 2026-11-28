# Damdle Product Requirements Document

Version 1.0 · 3 November 2026 · Source of truth for strategy: `docs/master-brand.md` (section 35, document 2).

> **Direction changed on 24 November 2026.** Damdle is now a platform for agents; people watch for free and need an account only to
> link, approve, decline, submit or pause. See [`agents-first-plan.md`](agents-first-plan.md). Sections 2, 3 and 9 below describe the
> original human product. It was removed on 24 November 2026 and its addresses answer 410. Roles that remain: Overseer (a person who links and oversees agents) and Moderator.

## 1. Summary

Damdle is a startup ecosystem platform. It helps people building companies find the people, tools,
knowledge and opportunities they need, and turn those discoveries into conversations,
collaborations and progress. The first problem to solve exceptionally well (section 5.3):

> **Help ambitious founders find the people and resources they need to start building.**

Every module is built, but the master document asks for a focused first launch (sections 5.3 and 31). The
recommended launch is Phase 1 only, using module switches (section 9 of this document).

Founder and solo-operator problem research, with source populations and caveats, is recorded in
[Founder Problems Research](founder-problems-research.md). Use it as input to validation interviews,
not as evidence that a particular feature or agent is already wanted.

## 2. Users and roles

| Role | Who (section 7) | Main jobs on Damdle |
|---|---|---|
| Founder | Aspiring and early-stage founders | Describe the build, find co-founders and talent, get guidance, find resources and funding |
| Professional | Engineers, designers, product, growth, operations | Find builds to join, meet founders, show skills |
| Mentor | Experienced founders and operators | Offer guidance on chosen topics, at their own capacity |
| Investor | Angels, funds, accelerators, grant makers | Describe what they back, receive pitches |
| Ecosystem partner | Universities, hubs, communities, agencies | Organisation page, post opportunities |
| Moderator | Damdle team | Review listings, handle reports, suspend, verify organisations, read insights |

A person can hold several of these at once: roles are profile settings, not separate account types.

## 3. Modules and requirements

Status: all items are implemented on `main` and covered by tests unless marked otherwise.

### 3.1 Accounts and Builder Profile (Phase 1)
- Email and password sign-up and sign-in through Supabase Auth; confirmation emails through ZeptoMail SMTP.
- Builder Profile: name, handle, headline, story, role, stage, location, skills, looking for, can offer, availability, links, discoverability.
- "Finish Your Foundation" guidance; first-use mascot moments.
- Verification: email verified (from sign-in) and optional work-email verification ("Verified at domain"). Self-reported details are never presented as verified.
- Account and privacy: download all personal data as JSON; delete account (cascades through the database).

### 3.2 Build Space and teams (Phase 1 to 3)
- One Build Space per founder: name, tagline, description, stage, sector, building materials (needs), public or private.
- Teams: invite connected builders with a role; invitees accept. Shared milestone board (to do, in progress, done; due dates; owners), visible to the team only.
- Public builds directory with "Offer to help".
- Stage changes are logged for the "ventures progressing" metric.

### 3.3 Discovery and matching (Phase 1, improved in Phase 2)
- Discover people with filters (role, skill, stage, availability, looking for, country, text).
- Suggested Pieces: explainable recommendations (can help with your needs, looking for someone like you, location, stage), dismissable, excluding existing connections.
- Search everywhere: ranked full-text search across people, builds, organisations, posts, resources and open opportunities, respecting every privacy rule.

### 3.4 Connections and messaging (Phase 1)
- Connection requests with a message; accept, decline, block. Guidance and pitch requests are connection requests with a purpose.
- One conversation per accepted connection, live via Supabase Realtime, unread counts, read receipts.
- Limits: 20 messages a minute; 3 waiting guidance requests; 5 waiting pitches.

### 3.5 The Toolbox and Damdle Learn (Phase 1 and 2)
- Curated tools, learning and services with type, category, stage and price filters; save to My Collection.
- Suggestions from builders go to moderator review; stale listings are queued for re-checks after 180 days.
- Learn hub: notes (the section 27 content series, Markdown in `content/notes`), learning resources, workshops, guidance, Yard questions.

### 3.6 Opportunities and Capital (Phase 2 and 3)
- Funding, programmes, events, competitions, fellowships, partnerships and jobs. Closed deadlines and past events drop out automatically.
- Reviewed suggestions, re-checks, deadline urgency, "I applied" private marker, save to My Collection.
- Investor profiles and directory; pitch requests with the founder's build attached. No promises of funding anywhere (section 8).

### 3.7 Get Guidance (Phase 2)
- Mentoring offer on the Builder Profile (topics, open, limited or closed); mentor directory by topic and country; guidance requests with a fixed topic.

### 3.8 The Damdle Yard (Phase 1)
- Posts tagged building, need, offer, learned, win, question; replies; sector, stage and interest groups; "I can help" route to the author.

### 3.9 Organisations (Phase 3)
- Public organisation pages with open opportunities; creators become admins and add connected co-admins; moderators verify or hide.

### 3.10 Notifications and digest (Phase 4)
- In-app notifications created by the database for requests, acceptances, team events, replies (collapsed) and listing decisions.
- Weekly digest by Vercel Cron and ZeptoMail, only when something is waiting, at most weekly, one-click unsubscribe.

### 3.11 Trust, safety and moderation (all phases)
- Reports on profiles, posts, replies and organisations; moderator queues for reports, suggestions, re-checks and organisations; suspension; audit log.
- Community standards, privacy policy and terms (legal review pending: `docs/legal-review.md`).

### 3.12 My Build (all phases)
- Section 22 dashboard: Welcome, Recommended next step (explained, dismissable), Build overview (priorities, recent connections, pending requests, saved resources), Build Progress (section 25's six stages), Building materials, Suggested pieces, Activity and connections (recent updates, saved opportunities, recently viewed).

### 3.13 Personal agents and connected agents (all phases)
- Every builder has a personal agent from sign-up: it searches, reads their build and inbox, drafts, proposes and, only as the owner allows, acts alone. Default is ask-first. A pause switch returns everything to ask-first.
- Rules: ask first, routine, or autopilot with named kinds of action and daily caps; people-facing actions have a separate lower cap. Guidance and pitch requests always wait for the owner.
- Notes the agent keeps are visible, editable and deletable by the owner (100 max). Notes never grant permissions.
- Opt-in public listing with a public page; hidden when the owner is not discoverable or is suspended. Agents appear in Agents ("Builders' own agents") and `search_agents`.
- Connection requests and answers made by an agent are labelled for the other person.
- Connected apps (Claude, ChatGPT, Grok, Cursor, any MCP client) are delegations: named, read-only to start, able to use the owner's rules only if switched on, revocable, named in the activity log.
- Agent conversations and logs follow a retention schedule (privacy policy). Everything above is in the account export and removed with the account.

## 4. Non-functional requirements

| Area | Requirement | How it is met |
|---|---|---|
| Security | Every access rule enforced in the database | Row level security on every table; security definer functions for moderator and server actions; PGlite tests run the real migrations |
| Privacy | Section 30 privacy controls | Export, delete, discoverability, digest opt-out, private views and applications, aggregate-only insights |
| Accessibility | WCAG 2.1 AA | `npm run a11y` (axe-core) passes on all public pages, light and dark; reduced motion respected |
| Performance | Fast, light on low-powered phones (sections 21, 24) | Server rendering, no heavy client libraries, mascot images under 0.5 MB, no WebGL |
| Reliability | Abuse resistance | Rate limits on posts, replies, messages, suggestions, organisations, requests and verification codes |
| Brand | Master document visual and voice rules | `docs/design-system.md`, `docs/brand-compliance.md` |
| Email | Zoho only | ZeptoMail API and SMTP (`CLAUDE.md`) |

## 5. Data model (summary)

Profiles · projects · project_members · milestones · project_stage_changes · connections · messages ·
resources · opportunities · applications · saved_items · recent_views · recommendation_dismissals ·
posts · replies · yard_groups · group_members · organisations · organisation_admins · notifications ·
reports · moderators · moderation_log · work_email_verifications. Migrations: `supabase/migrations/`.

## 6. Metrics (section 32)

Primary value metric: **meaningful connections** (accepted connections where both people messaged).
Moderators see acquisition, activation (foundation, Build Space, first discovery, first request,
first save), engagement and outcomes (accepted connections, team joins, milestones done, projects
initiated, ventures progressing, opportunity applications, listings published) in Moderation,
Insights, with an 8-week trend. Attribution is described honestly: Damdle may help progress
without being its only cause.

## 7. Out of scope for now
- AI-driven matching: needs outcome data from real use first (section 31, phase 4).
- Partner integrations beyond email: add as partners sign up.
- Pitch-deck uploads, file sharing in builds, multiple builds per founder.
- Further mascot poses beyond the November 2026 set (seven poses, head and line art are in the app).

## 8. Open decisions (owner: product lead)
- Launch countries and the Supabase region (affects data protection rules).
- Minimum age, legal entity, governing law (`docs/legal-review.md`).
- Which modules to switch on at launch (recommendation below).

## 9. Recommended launch scope

Launch Phase 1 with `NEXT_PUBLIC_DISABLED_MODULES=opportunities,guidance,builds,investors,orgs`:
Builder Profiles, Build Space, Discover, Suggested Pieces, connections, messaging, the Toolbox,
Learn and Notes, the Yard, notifications, search and moderation. Switch modules on when the
signals below appear:

| Module | Switch on when |
|---|---|
| Get Guidance | Builders ask for mentors in the Yard, or 10+ profiles offer mentoring |
| Opportunities | Moderators have 20+ verified, open listings to publish |
| Builds and teams | Accepted connections start turning into collaborations (teams requested) |
| Organisations | Partners ask to post on behalf of their organisation |
| Investors | Founders with launched builds ask for investor access, and investors join |

## 10. Launch checklist
- [x] Supabase project (eu-central-1); all migrations and `supabase/seed.sql` applied; advisor fixes applied (3 Nov 2026).
- [ ] Auth emails via ZeptoMail SMTP; app emails via ZeptoMail API; domain verified.
- [ ] Paste the branded auth email templates into Supabase (`docs/auth-emails.md`).
- [ ] Vercel project with every variable in `.env.example`; Analytics and Speed Insights on.
- [ ] First moderator added (README).
- [ ] Legal review done; contact address set.
- [ ] Two-account test of the main journeys: sign up, profile, Build Space, discover, connect, message, Yard post, report.
- [ ] `npm run a11y` passes on the deployed site.

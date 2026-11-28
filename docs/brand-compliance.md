# Brand compliance: master document vs. the app

> **Paused (24 November 2026).** The brand is changing, so gaps in this map are not being closed until the new brand arrives. New screens use the existing tokens and plain wording.

A working reference for following `docs/master-brand.md` and the brand board
(`brand/damdle-brand-board.png`). Each row says what the spec asks for, what the app does
today, and the gap. Status: ✅ done · 🟡 partly · ❌ missing · ⚠️ deviates from the spec.

Audited against the code on main, 6 November 2026. **Where the brand board and the master document differ, the master document wins.**

**Progress since the audit:** groups A and B of the fix list are done (see the end of this file).

---

## 1. Brand story and voice (sections 2, 10, 11, 12)

| Spec | Status | Notes |
|---|---|---|
| Voice: a knowledgeable builder talking to another builder. Direct, optimistic, practical (11.1) | ✅ | Copy across the app follows this. Keep it. |
| Words to use sparingly: disrupt, revolutionise, synergy, unicorn, game-changing, cutting-edge (11.4) | ✅ | None in the app. |
| Preferred verbs: build, gather, connect, discover, assemble, explore, grow (11.4) | ✅ | Used throughout. |
| Never promise funding, partnerships, employment or success (8, 35) | ✅ | Disclaimers on Opportunities, Investors and Insights. |
| Brand essence "Building is better together" and product philosophy "Discover. Connect. Build." (34) | 🟡 | "Discover. Connect. Build." is the hero eyebrow. The essence line appears nowhere. Use it in the About section and the footer. |
| Messaging pillars: Find your people / resources / opportunities / Build together (12) | ✅ | Homepage sections match. |
| Manifesto (Appendix A) | ❌ | Not used. It belongs on an About page. |
| The beaver story: gathering pieces into a dam, told without assuming people know beavers (2.2, 2.4) | ❌ | The site never explains the name or the mascot. Add a short "Why a beaver?" story to About. |
| Tagline (7.7) | ✅ | Owner decision, 5 November 2026: Damdle is a global product, so the line is now "Built for builders everywhere." (footer, About, final CTA). The master document's "African-founded" wording is superseded. |

## 2. The Damdle World: visual metaphors (section 16)

The spec lists seven metaphors: flowing river (opportunity), logs/materials (skills and resources), interlocking structures (collaboration), bridges (relationships and mentorship), growing vegetation (progress), workshops (focused work) and the builder mascot.

| Spec | Status | Notes |
|---|---|---|
| Metaphors expressed through supporting graphics, never replacing clear UI | ❌ | The only decoration is soft circles in the hero. There's no river, log, bridge, interlocking or growth motif anywhere. |
| Brand board scenes: a wooden dam structure on a river with the Damdle flag; a wooden build beside a river on the mobile mockup | ❌ | Not in the app. These are the illustrations for the hero and the build or progress areas. |
| Use metaphors per area: bridges for Get Guidance and Connections, growing vegetation for Build Progress, river for Opportunities, toolbox and materials for the Toolbox | ❌ | Each area uses the same plain cards. |

## 3. Design principles (section 17) and interface balance (section 20)

| Spec | Status | Notes |
|---|---|---|
| 80% clean software, 15% Damdle visual language, 5% mascot moments | ⚠️ | Today it's roughly 98% software, about 2% visual language and mascot (homepage and auth pages only). The app screens have no Damdle visual language. |
| Every piece has a purpose; modular cards and connected panels | ✅ | Cards and panels throughout. |
| Organic but structured: rounded geometry, interlocking forms, organic curves on structured grids | 🟡 | Rounded cards and grids exist. No interlocking forms or organic curves. |
| Playfulness in details: mascot expressions, empty states, success messages, subtle animation | ❌ | Empty states and success messages are text only, with no mascot and no animation. |
| Avoid excessive rounding that makes it feel childish (18) | 🟡 | Almost every control is a full pill (`rounded-full`). Consider smaller radii for inputs, tags and secondary buttons. |
| Communicate Discover → Connect → Build | 🟡 | Present in copy, not in the interface structure (see the stepper, section 6). |

## 4. Visual identity (section 18 and the brand board)

### Colour
| Spec | Status | Notes |
|---|---|---|
| Six-colour palette with stated roles | ✅ | Tokens in `src/app/globals.css` and `brand/tokens.css`. |
| River Blue for links, water and opportunity references, and secondary data | 🟡 | Used for eyebrows and focus rings, not for links or Opportunities. |
| Fresh Lime for highlights, accents, progress, selected emphasis | ⚠️ | Lime is also used as the **success** colour (save and status messages) and for unread badges. |
| Semantic colours distinct from decorative brand colours | ❌ | No semantic tokens. Errors use Tailwind `red-50`. Success borrows brand lime. Add success, warning, error and info tokens. |
| Light **and dark** theme support (18, governance 33) | ❌ | Light only. |
| Use green thoughtfully, avoid a generic environmental look | 🟡 | Forest dominates heroes and buttons. Lean more on Warm Sand surfaces and River Blue accents. |

### Typography
| Spec | Status | Notes |
|---|---|---|
| A distinctive heading face paired with a highly readable body face | 🟡 | Plus Jakarta Sans is used for everything. Either keep it for headings and add a body face (Inter or DM Sans), or record the single-family decision in the design system. |

### Logo (brand board)
| Spec | Status | Notes |
|---|---|---|
| D mark: forest D with a wood-to-lime blade and a green leaf | ✅ | `public/brand/logo-mark.svg`, redrawn from the board. Compare against the original vector when available. |
| Variants: dark app-icon tile (forest square, light mark), light tile (sand square), bare mark, wordmark lockup with a vertical divider | ❌ | Only the bare mark plus wordmark text exist. |
| Favicon, app icon, Apple touch icon, web manifest | ❌ | None. Browser tabs show the default icon. Use the dark tile. |
| Social share image: the forest square with mark, "Damdle", the tagline and a lime underline swoosh (brand board) | ❌ | No Open Graph or Twitter image. |
| Logo stands alone in investor, business and partner materials, independent of the mascot (19) | ✅ | The app logo never includes the mascot. |
| Wordmark in a heavy geometric sans | ✅ | Plus Jakarta Sans ExtraBold. |

### Shapes, illustration and iconography
| Spec | Status | Notes |
|---|---|---|
| Rounded cards, modular panels, interlocking shapes and subtle depth | 🟡 | Cards with light shadows. No interlocking shapes. |
| One consistent illustration style (editorial with playful 3D, or clean vector) using wood, tools, rivers, trees and structures | ❌ | No illustrations beyond the mascot cut-outs. |
| Consistent icon style and stroke system | ✅ | Lucide throughout. Record the stroke and size rules in the design system. |
| Icon themes: tools, construction, materials, nature, collaboration, navigation | 🟡 | Generic Lucide picks. Prefer themed ones, e.g. Hammer, Blocks or Layers for builds, Sprout for progress, Waves for opportunities, Bridge-like Link icons for connections. |
| Brand board icon tile: forest glyph in a lime-wash rounded square | ✅ | Used for homepage pathways. Reuse it in empty states and the dashboard. |
| Brand board value props: Connect with the right people (people), Discover useful resources (briefcase), Explore new opportunities (sprout), Build something great (rocket) | ❌ | Not on the homepage. A natural strip under the hero. |
| Script accent "Dream it. Build it." (brand board social tile) | ❌ | Unused. Fits marketing and the 404 page; keep it out of core UI. |

## 5. The mascot (section 19)

| Spec | Status | Notes |
|---|---|---|
| Original beaver-inspired builder, not realistic wildlife | ✅ | The 3D beaver in a forest hoodie with glasses, from the board. |
| Appears in onboarding and first-use guidance | ❌ | Builder Profile and Build Space setup have no mascot. |
| Empty states and helpful prompts | ❌ | All empty states are dashed boxes with text. |
| Success messages and progress moments | ❌ | Text only. |
| Educational content and explainers | ❌ | No explainer content yet. |
| Loading | ❌ | No loading states exist at all (no `loading.tsx` files). |
| Works in full colour and **monochrome**, as a **small icon** and a large illustration, **static and animated** | ❌ | Only two full-colour cut-outs. They're around 440px wide, extracted from the board, so they go soft at large sizes. |
| Poses on the board: standing with laptop ✅, thinking (hand on chin) ✅ | 🟡 | Spec behaviours also include gathering materials, using tools, connecting blocks, building, helping others and celebrating. Commission a pose set. |
| Selective, never on every screen, never a childish centrepiece | ✅ | Currently under-used rather than over-used. |
| Name decided later | ✅ | Unnamed. |

## 6. Homepage (section 21)

| Spec | Status | Notes |
|---|---|---|
| Nav: Discover · For Founders · Resources · Community · About · Sign In · Start Building | ⚠️ | The app shows Discover · Opportunities · Toolbox · Community · About. "For Founders" and "Resources" were replaced. Either restore the spec labels (Resources → Toolbox and Opportunities as a menu) or update the master document. Today "Community" and "About" only scroll to homepage sections. |
| Hero headline, supporting copy, CTAs Start Building and Explore the Ecosystem | ✅ | Word for word. |
| Hero illustration: the mascot assembling a structure from materials | ✅ | The building pose fitting logs together beside the dam scene. |
| Seven sections in order: pathways, don't build alone, people, resources, opportunities, build together, final CTA | ✅ | All present. Final CTA copy is word for word. |
| Discovery pathways lead somewhere | ❌ | The six pathway cards are static. Link them: co-founder → `/discover?looking=cofounder`, talent → `/discover`, tools → `/toolbox`, mentor → `/guidance`, funding → `/opportunities?kind=funding` or `/investors`, opportunities → `/opportunities`. |
| Subtle construction-inspired graphics | ❌ | None. |
| Fast, responsive, accessible | ✅ | Static, mobile-checked, focus rings, reduced motion. |

## 7. Dashboard, My Build (section 22 and the brand board laptop mockup)

| Spec | Status | Notes |
|---|---|---|
| Welcome: "Your startup is taking shape." | ✅ | |
| Board: hero card "Your Build is taking shape! Keep going. You're on the right track." with a lime "Explore next steps →" button and a build illustration | ❌ | The dashboard opens with a plain heading. |
| Board: a progress stepper **Foundation → Connect → Build → Grow** | ❌ | Not built. Section 25 lists six stages; the board shows four. Decide one model (the four-step version reads better) and show it on My Build. |
| Board: a left sidebar (Home, Discover, Community, Resources, Opportunities) | ⚠️ | The app uses a top tab bar. Fine on mobile; on desktop the spec layout is a sidebar. |
| Build overview: project, stage, **priorities**, **recent connections**, pending requests, **saved resources** | 🟡 | Project and stage only. Pending requests are a count. No priorities, recent connections or saved items. |
| Building materials | ✅ | |
| Suggested pieces, explainable and dismissable | ✅ | |
| Activity: requests, messages, collaboration updates, saved opportunities, recently viewed | 🟡 | Counts only. No recent activity list or recently viewed. |
| **Recommended next step**: one contextual suggestion | ❌ | The foundation checklist is close but isn't a single next step. |
| No fixed checklist | ✅ | |

## 8. Vocabulary and microcopy (section 23)

| Conventional | Damdle | Status |
|---|---|---|
| Dashboard | My Build | ✅ |
| Profile | Builder Profile | ✅ |
| Find a co-founder | **Find a Building Partner** | ⚠️ Homepage still says "Find a co-founder" (section 21 also uses it, so pick one). |
| Resources | **Building Materials** | 🟡 "Building materials" names build needs and saved resources, while resources live in "The Toolbox". Make sure "Building Materials" means one thing. |
| Tools | The Toolbox | ✅ |
| Mentorship | Get Guidance | ✅ |
| Community | The Damdle Yard | ✅ |
| Saved items | My Collection | ✅ |
| Recommendations | Suggested Pieces | ✅ |
| Complete profile | Finish Your Foundation | ✅ |
| Getting started | Lay Your First Logs | ✅ |
| Project workspace | Build Space | ✅ |
| Progress | Build Progress | ✅ |

Microcopy:
- **No co-founders:** "Every great build starts somewhere. Let's find someone to build with." ✅ used.
- **No saved tools:** "Your toolbox is looking a little empty. Discover some useful tools." ✅ used.
- **Successful connection:** "Nice! You've found another piece for your build." ⚠️ The app says "Nice! You and {name} are connected." Use the spec line.
- **Profile completion:** "Your foundation is taking shape." ✅
- **New opportunity:** "Something worth exploring has landed in your yard." 🟡 The empty state says "…will land here soon". Use the spec line in notifications and the digest when a new matching opportunity appears.

## 9. Motion (section 24)

| Spec | Status |
|---|---|
| Connection: components interlock | ❌ |
| Discovery: an item drops into the toolbox or collection when saved | ❌ |
| Progress: a structure develops as milestones are done | ❌ |
| Loading: the mascot carries or assembles a material in a short loop | ✅ The carrying pose in `BuildingLoader`. |
| Success: a component settles into place | ❌ |
| Short, purposeful, respects reduced motion, light on low-power phones, never delays actions | ✅ Reduced motion is handled globally; there is simply no motion yet. |

## 10. Gamification and Build Progress (section 25)

| Spec | Status | Notes |
|---|---|---|
| Progress visualised as a developing structure | ❌ | Today it's a progress bar and a milestone board. |
| Six stages: Lay the foundation, Gather the materials, Find your builders, Assemble the structure, Strengthen your build, Grow your venture | ❌ | Not modelled. See the stepper decision in section 7. |
| Rewards meaningful actions only, contextual and optional, no vanity metrics | ✅ | Foundation steps and milestones follow this. |

## 11. Community, trust and content (sections 26, 27, 30)

| Spec | Status | Notes |
|---|---|---|
| The Yard: share building, learned, needs, offers, wins; groups by sector, stage and interest | ✅ | |
| Distinguish self-reported from verified information | 🟡 | Links say "not verified". No **email-verified badge** on profiles, and no optional identity verification. |
| Content series: Build Notes, Meet the Builders, The Damdle Toolbox, Startup Opportunities, How It's Built, Field Notes | ❌ | No blog or editorial area. Needs a content home (e.g. `/notes`) when marketing starts. |

## 12. Design governance (section 33)

| Spec | Status | Notes |
|---|---|---|
| Documented standards for colours, typography, spacing, components, icons, illustration, accessibility, responsive layouts, motion, dark mode and brand assets | ❌ | Tokens exist in code but there's no design system document. Section 35 lists "UI/UX Design System" and "Visual Identity & Mascot Guidelines" as the next documents. |
| Same system across web, mobile, dashboard, social, decks and events | 🟡 | Web only so far. |
| Decision filter: does it help discover, connect or build? Trust, relevance, progress? Clear? Connected? | ✅ | Apply in every review. |

---

## Fix list, in priority order

**A. Quick fixes, no new artwork needed**
1. Link the six homepage pathway cards (section 6).
2. Favicon, app icon and Apple touch icon from the dark tile; web manifest; social share image from the forest-square layout.
3. Semantic colour tokens (success, warning, error, info) separate from brand lime; move success messages off lime.
4. Spec microcopy: "Nice! You've found another piece for your build.", "Something worth exploring has landed in your yard." Settle "Find a Building Partner" vs "Find a co-founder" and one meaning for "Building Materials".
5. Header nav: match section 21 (Discover · For Founders · Resources · Community · About), or update the master document.
6. Add the brand board's four value props (Connect with the right people, Discover useful resources, Explore new opportunities, Build something great) under the hero.
7. Brand essence line and a short beaver story and manifesto on a real About page.

**B. Dashboard to match the brand board**
8. Hero card "Your Build is taking shape!" with an "Explore next steps →" button and a **Recommended next step**.
9. Progress stepper **Foundation → Connect → Build → Grow**, mapped to real actions.
10. Build overview with priorities (open milestones), recent connections and saved items; a recent activity list.

**C. Mascot and Damdle World (needs artwork)**
11. Mascot in empty states, success moments, onboarding and loading, using the icon-tile pattern where no artwork exists yet.
12. Pose set: gathering, carrying, building, helping, celebrating, plus monochrome and small-icon versions, ideally as original high-resolution or vector files rather than crops from the board.
13. Damdle World illustrations: hero dam scene, river (Opportunities), bridge (Guidance and Connections), growing structure (Build Progress), toolbox (Toolbox).
14. Subtle construction-inspired graphic patterns for section backgrounds.

**D. System work**
15. Loading, error and not-found states across the app.
16. Motion set from section 24, with reduced-motion fallbacks.
17. Dark theme from the same palette, validated for contrast.
18. Email-verified badge on profiles.
19. `docs/design-system.md`: tokens, type scale, spacing, radii, component rules, icon rules, motion, dark mode, asset usage.

---

## Done since the audit

- ✅ Pathway cards link through (A1).
- ✅ App icon, Apple touch icon, manifest and social share image; a light logo mark for dark backgrounds (A2).
- ✅ Semantic success, warning, error and info colours with icons (A3).
- ✅ Section 23 microcopy: "Nice! You've found another piece for your build." and "Something worth exploring has landed in your yard." (A4). Homepage pathways keep section 21's "Find a co-founder"; the app uses "Find a Building Partner".
- ✅ Header navigation exactly as section 21; new Resources and About pages (A5, A7). The About page carries the name story, beaver table, vision, mission, purpose, values and manifesto.
- ⏭️ A6 (the board's value-prop strip) skipped: it isn't in the master document.
- ✅ My Build follows section 22: Welcome, Recommended next step (explained, with "Not now"), Build overview with priorities, recent connections, pending requests and saved resources, Building materials, Suggested pieces, Activity and connections with recent updates and saved opportunities (B8, B10).
- ✅ Build Progress uses the six stages of section 25, completed only by meaningful actions, drawn as a dam of logs over a river with growing vegetation at the last stage (B9).
- ✅ Mascot in empty states, the 404 and error pages and a loading state (C11, partly: onboarding and success moments still to do).
- ✅ Loading, error and not-found states (D15).

Second pass:
- ✅ Recently viewed builders and builds in Activity.
- ✅ Mascot in onboarding (Builder Profile and Build Space first use) and success moments (C11).
- ✅ Motion set complete: interlock, drop into collection, structure develops, loading, settle (D16).
- ✅ Dark theme from the same palette, with role tokens and a validated chart colour (D17).
- ✅ Email-verified badge synced from Supabase Auth (D18).
- ✅ `docs/design-system.md` (D19).

Third pass (artwork):
- ✅ Hero follows section 21: the real 3D builder on the riverbank beside gathered logs and the dam he is assembling, with the Damdle flag (C13).
- ✅ Damdle World scenes as clean vectors with one mascot style: dam and river (homepage), bridge (Get Guidance, Connections), toolbox (Toolbox, Resources), river banner (Opportunities) (C13).
- ✅ Construction-inspired log pattern on homepage sections (C14).
- ✅ Small-icon mascot and single-colour versions (C12): now the designer's `head`, `head-mono` and `<pose>-line` art (see the November 2026 entry below).
- ❌ Hand-drawn vector poses were tried and rejected: they broke section 18's single illustration style.

Closed in November 2026: the designer delivered the full pose set (see the entry at the end).

---

## Master document coverage pass (3 November 2026)

Everything remaining that doesn't need the owner:

- ✅ Section 30 privacy controls: data export (coverage-tested against every table), account deletion (cascade-tested), Account and privacy page. Community standards, privacy policy and terms; lawyer decisions in `docs/legal-review.md`.
- ✅ Section 30 optional verification: work-email verification ("Verified at domain").
- ✅ Sections 7.6 and 14: organisation profiles with admins, verification, reports, search and posting on behalf.
- ✅ Sections 13 and 27: Damdle Learn hub and the six content series with five first notes; sitemap and robots.
- ✅ Section 32: opportunity applications, projects initiated, ventures progressing, first discovery.
- ✅ Sections 21 and 33: accessibility audit, 0 issues on every public page in light and dark (`npm run a11y`).
- ✅ Sections 5.3 and 31: module switches for a Phase 1 launch (`NEXT_PUBLIC_DISABLED_MODULES`).
- ✅ Section 35 execution documents: Visual Identity and UI/UX design system (`docs/design-system.md`), PRD (`docs/prd.md`), Go-to-Market Strategy ([Docs](https://claude.ai/artifact/5c8evtYkpZPWCRNUgufwGh)), plus the [mascot artist brief](https://claude.ai/artifact/3KqJy2wfcVDX7tutvYyxWM).

Owner-only items: Supabase, ZeptoMail and Vercel setup and launch testing; legal review; the artist and new poses; launch city, partners, targets and budget; turning modules on as signals appear.
- ✅ Designer's 3D mascot set (November 2026): gathering, carrying, building, helping, celebrating, standing, thinking and head, plus one-colour line art and a flat head. Cut out with real transparency, placed per `docs/design-system.md` section 7 (hero, loading, success, onboarding, empty states). Replaces the brand-board cut-outs (C12 done).
- ✅ Design pass (November 2026): branded Supabase auth emails and a forgot-password flow (`supabase/templates`, `docs/auth-emails.md`); logo in every app email; dark and light tiles and the divider lockup from the brand board (row 69); themed icons (row 81); River Blue for every text link (row 54); hero builder kept inside the scene.
- 📋 Complete designer asset brief (288 assets in 13 groups, screen map, specs, delivery rounds): [Damdle Design Asset Brief](https://claude.ai/artifact/2RD39sgDnsS3djzsdxe3MD). Supersedes the mascot artist brief. Every stand-in (vector scenes, stock icons, code-drawn Build Progress, CSS motion, letter avatars, my redrawn logo mark) is replaced as its asset arrives.
- ✅ Corrected logo from the designer (November 2026): new mark in the header, tiles, lockups, app icons, link-share images and email logo, for light and dark. Traced to SVG from the PNGs; replace with the vector master (brief L1) when it arrives.
- ✅ Designer's icon set (I1 to I87) and patterns (J1 to J7) in the app (November 2026): navigation, Building materials, Yard post kinds, opportunity and toolbox kinds, roles, stages, organisation kinds, statuses, verification badges and actions. Stock icons remain only on Resources and Learn cards, opportunity dates and places, and Build Progress ticks. 13 icons and J6/J7 redrawn to tell the story; three missing icons drawn in the same style.
- ⏸️ Dark theme switched off (owner decision, 4 November 2026). Light-only until the 3D art is in and the dark palette is redone; tokens kept behind `data-theme="dark"`. Sections 18 and 33 still ask for dark support, so this is a deliberate, temporary gap.
- ✅ Audit fixes (4 November 2026, [audit](https://claude.ai/artifact/MqNj5pZTddPpCrWyNumgqn)): one illustration style (designer's 3D scenes replace every flat vector scene; hero, About story, sign-in and nine area headers), mascot kept to first-use, success and a few key empty states (icon tiles elsewhere), less rounding, Build Progress redrawn as a structure, Connections pattern fixed, no stock icons left (lucide-react removed; date and place icons drawn in the set's style), Moderation moved to the header so the tabs fit.
- ✅ Area pages carry placed cut-out objects from the designer's scenes instead of banners or strips (Toolbox, Resources, Learn, Opportunities, Investors, Builds, Build Space), at zero added height. Yard (notice board), Connections (bridge), Messages (rope coil), My Collection (sacks) and Discover (compass) carry objects; the bridge, notice board, rope coil and compass are drawn in code in the same style (design/pieces-src). Organisations carries a drawn lodge. Full-body characters (rhino, hornbill, meerkat, tortoise) still need the designer; the logo mark is already a clean vector in public/brand.
- ✅ Owner decisions, 4 November 2026: (1) the logo swoosh lime `#BEC20C` is intentional; (2) no blue text: links are Damdle Forest and underlined, small labels and icons are leaf green (`text-leaf`), and verification badges use forest on pale lime. This overrides the master document's River Blue for links (section 18); River Blue stays for focus rings. (3) Placed cut-out objects and characters replace framed pictures and banners; the homepage "build alone" scene and the About story now stand on the page with no frame.

## Agents, November 2026
- Surface added: Ask panel, `/chat`, `/agents`, My Agents, creator form, Moderation → Agents. See `docs/agents.md`.
- Mascot use: crew portraits (`public/brand/crew-*.webp`, cropped from the cast art) on cards and in chat; the Builder
  uses the mascot head. No mascot in the logo. Empty states use area icons, not the full mascot.
- Open: "Agents", "Add", "My Agents", "Ask" are not yet in master document section 23. Needs approval.
- Open (21 November 2026): "Your agent", "Other agents you use", "Builders' own agents" and "Connected app" are new product words for the personal agent. They need the same approval. Design review of the Your agent page is pending; it uses existing tokens and components only.

# Damdle design system

The working standards that section 33 of `docs/master-brand.md` asks for. The master document
is the source of truth; this file records how the app applies it. Tokens live in
`src/app/globals.css`.

Balance every screen as the document says: about **80% clean functional software, 15% Damdle
visual language, 5% mascot moments**. Brand expression supports clear navigation and standard
patterns; it never replaces them.

## 1. Colour

### Brand palette (decorative and identity)
| Token | Light | Use |
|---|---|---|
| `forest` | `#174D3C` | Primary buttons, heroes, active chips, brand anchors. Same in both themes. |
| `forest-deep` | `#0E3A2D` | Text on lime; hover for forest buttons. |
| `lime` | `#B8E36B` | Primary call to action, highlights, progress, selected emphasis. Always with `forest-deep` text. |
| `lime-wash` | `#EEF4DA` | Icon tiles, highlighted rows, reasons on suggestions. |
| `sand` | `#F3E9D7` | Warm sections, tags, secondary surfaces. |
| `river` | `#6AA6B8` | Focus rings, water and opportunity references in scenes. Too light for text. |
| `leaf` | `#276D4A` (dark: `#8FCF9C`) | Small uppercase labels and accent icons: a leaf green, 6:1 on every surface. **Replaces River Blue for text** (owner's decision, 4 November 2026: blue text didn't suit the brand). Links are `text-ink` (Damdle Forest) and underlined. River Blue (`river`) remains for focus rings and the logo-adjacent water motifs only. |
| `charcoal` | `#202622` | Body text. Opacity steps `/65`, `/70`, `/80` for hierarchy; never below `/65` for text, which fails contrast. |
| `soft` | `#FCFBF7` | Page background. |

### Role tokens (switch with the theme)
| Token | Light | Dark | Use |
|---|---|---|---|
| `surface` | `#FFFFFF` | `#18201B` | Cards, panels, inputs. Use `bg-surface`, never `bg-white`. |
| `ink` | `#174D3C` | `#CBE7A6` | Brand-coloured text and headings. Use `text-ink`, never `text-forest`. |
| `line` | `#174D3C` | `#CBE7A6` | Hairlines at `/10` to `/25`. Use `border-line/10`. |
| `chart` | `#2F7F57` | `#4FA673` | Single-series chart marks. Validated with the dataviz script. |

### Semantic status colours
Kept apart from the brand palette (section 18). Always shown with an icon and words; use the
`Notice` component.

| Tone | Text / background (light) | Dark |
|---|---|---|
| success | `#17603D` / `#E5F3EB` | `#8FD6AC` / `#13291D` |
| warning | `#7A4F00` / `#FDF1D2` | `#F0C56A` / `#2D2411` |
| error | `#9B2219` / `#FCEBE9` | `#F3A69E` / `#341813` |
| info | `#1D5A6A` / `#E5F0F3` | `#9FD0DE` / `#12262D` |

Never use lime for success, or red for anything that isn't an error or a destructive action.

### Dark theme: off for now
**The app is light-only** (owner decision, 4 November 2026): the dark theme looked poor next to
the flat stand-in art and wasn't worth shipping half-done. The master document still asks for
dark support (sections 18 and 33), so the work is kept, not deleted:

- The dark tokens in `globals.css` apply only under `<html data-theme="dark">`, which nothing
  sets. `dark:` utilities follow the same switch. The site ignores the device's dark setting.
- Dark versions of patterns, icons and the logo stay in `public/brand`.
- To bring it back: redo the dark palette against the designer's 3D art, then set the attribute
  from the system setting or a user toggle, and test with `npm run a11y`.

## 2. Typography
- **Plus Jakarta Sans** for everything (headings ExtraBold 800, body Regular, labels Bold).
  The master document allows a separate body face; one family is the current decision, chosen
  for readability and a consistent brand voice. Revisit only if long-form reading suffers.
- Scale: hero `text-4xl`→`text-6xl`; page title `text-3xl` ExtraBold; section `text-lg` Bold;
  body `text-sm`/`text-base`; eyebrow `text-xs`/`text-sm` Bold uppercase `tracking-widest`
  in `river`.
- Headings use `tracking-tight`. Never all-caps headings; uppercase is for eyebrows only.

## 3. Spacing, radii and depth
- Page gutter `px-4 sm:px-6`; content width `max-w-6xl` (forms `max-w-3xl`).
- Vertical rhythm between sections `space-y-8`; inside cards `p-5`/`p-6`.
- Radii: cards `--radius-card` (1.25rem); inputs, tabs, filter and choice chips `rounded-xl`; tags
  `rounded-lg`; full pills only for buttons and status badges. Section 18 warns against childish rounding.
- Depth: hairline `border-line/10` plus `shadow-sm`, rising to `shadow-md` on hover. No heavy
  shadows.

## 4. Components
| Component | File | Rules |
|---|---|---|
| Buttons | `components/button.tsx` | `primary` (lime) for the main action on dark or the one key action; `secondary` (forest) for form submits; `light` for tertiary; `ghost` only on forest backgrounds. One primary per view. |
| Status message | `components/notice.tsx` | Semantic tone, icon, screen-reader label. Success settles in. |
| Empty state | `components/empty-state.tsx` | Mascot (thinking), a short line, a next step. |
| Mascot moment | `components/moments.tsx` | First-use guidance and success. Sparing. |
| Loading | `components/building-loader.tsx` | Builder carrying a log. Every app segment has a `loading.tsx`. |
| Cards | `profile-card`, `resource-card`, `opportunity-card`, `post-card` | Whole card is the link target; secondary actions sit above it with `relative z-10`. |
| Chips | `components/chip-group.tsx` | Checkbox chips; selected = forest fill, white text. |
| Verified badge | `components/verified-badge.tsx` | The only platform-verified fact on a profile. Never style self-reported data like it. |

## 5. Iconography
- **Damdle's own icon set** (brief group I, 87 icons) lives in `design/icons` as the designer's SVGs:
  24px grid, 2px stroke, round caps, `currentColor`, an outline state and a tinted `active` state.
- `node scripts/build-icons.mjs` turns them into `src/components/icons/registry.ts` and refuses
  files with hard-coded colours, the wrong grid, a missing state or a duplicate name. Grouped icons
  carry a prefix (`nav-`, `need-`, `offer-`, `opportunity-`, `toolbox-`, `role-`, `stage-`, `org-`);
  interface and status icons don't.
- Use `<Icon name="…" active? />` from `components/icons/icon.tsx`, never a stock library, and
  `src/lib/icon-map.ts` to get the icon for a need, offer, opportunity kind, toolbox kind, role,
  stage or organisation kind. A test checks every taxonomy value has its own icon.
- Redrawn in the same style where the delivered icon told the wrong story: search (no "+"),
  notifications, account, connect and connections (two notched pieces locking), discover
  (compass), get guidance and mentor (signpost), design talent (pen nib), technical talent (code),
  event (pennant), partnership (linked rings), moderation
  (shield with a check), a question (a "?"), and the three missing ones (The Yard, partnerships, mentor role).
- Sizes: `h-4 w-4` in chips and inline text, `h-5 w-5` in controls, `h-6 w-6` in icon tiles.
- Decorative unless they are the only label (then pass `label`).

## 6. Damdle World and illustration
- Metaphors (section 16): river = opportunity; logs and materials = skills and resources;
  interlocking structures = collaboration; bridges = relationships and mentorship; growing
  vegetation = progress; workshop = focused work; the builder mascot = the spirit of Damdle.
- **One illustration style:** the designer's 3D world. The flat vector scenes are gone. Scenes are
  WebP files in `public/world`, shown with `<Place name="…">` or `<PlaceHeader>` from
  `components/world/places.tsx`. Each area shows its own place on the river: hero (building the
  dam together), "You don't have to build alone" (the walkway), About (four story scenes), sign-in
  (arriving with planks), Toolbox and Resources (the workbench), Learn (the blueprint wall),
  Get Guidance and Connections (the walkway bridge), Opportunities (log rafts on the river),
  Investors (the jetty), Organisations (the lodges), the Yard (the notice board), Builds (a
  platform going up), Build Space (the marked plot).
- Scenes beside page titles are decorative (`alt=""`); scenes that carry the story describe it.
- Build Progress is still drawn in code, in the same palette: a dam rising between two banks,
  solid logs for done stages, faint solid shapes for upcoming ones, braces at stage 5 and plants at
  stage 6. It will move to the designer's layered stages (brief group F) if they're made.
- Patterns and graphic elements (brief group J, `design/patterns`, served from `public/brand/patterns`):
  `bg-logs` (J1 log ends; `bg-logs-on-dark` on forest), `bg-river-lines` (J2, Opportunities; off in dark mode),
  `bg-interlock` (J3, Connections), and from `components/world/patterns.tsx`: `Sprig` (J4, success moments),
  `WaveDivider` (J5, between homepage sections) and `BuildMotif` (J7, Discover, Connect, Build). J6 is a
  wooden key for connected cards. J6 and J7 were redrawn so the pieces visibly lock.
- Palette for scenes: wood `#C98B45`/`#E4B070`, ring `#F0D9A8`, river `#6AA6B8`/`#A9D0DB`,
  leaves `#B8E36B`/`#6FB36B`/`#2F7F57`, bank `#8FBF5E`.

## 7. Mascot
- Original beaver-inspired builder; never realistic wildlife; never on every screen.
- Places: onboarding, empty states, success and progress moments, loading, explainers,
  campaigns. Never in the logo, never in investor or partner documents.
- Artwork: the designer's final 3D set (November 2026), cut out with real transparency and
  exported as WebP in `public/brand/`. Always use `<Mascot pose="…">` from
  `components/mascot.tsx`, never a file path, so sizes stay right.
- Poses and where they go:

  | Pose | Use |
  |---|---|
  | `building` | Homepage hero, assembling the dam (section 21); first Build Space |
  | `gathering` | Onboarding "Lay your first logs"; empty Toolbox and My Collection |
  | `carrying` | Loading (`BuildingLoader`, with `animate-carry`) |
  | `helping` | "You don't have to build alone"; empty Messages and Get Guidance; About |
  | `celebrating` | Success moments (`MascotMoment`, default) |
  | `standing` | Sign in and sign up; My Build welcome |
  | `thinking` | Default empty state; 404 and error pages |
  | `head` | Compact empty states and other small spots |

- One-colour versions: `<pose>-line` (forest line art with a white fill; works on light and on
  forest) for print, stamps and one-colour use, and `head-mono` (flat Damdle Forest, light
  backgrounds only) for small one-colour marks. Don't mix them with the 3D poses on one screen.
- The sticker-style sheets from the designer (chunkier proportions, all-green 3D versions) are
  not used in the app: one character style per product (section 18). Keep them for campaigns.
- The cast (rhino, hornbill, tortoise, meerkat) are full-body cut-outs from the same set:
  `public/brand/cast-<name>.webp`, used through `<Cast name="…">` in `components/mascot.tsx`. They
  are the planned voices of the future Damdle agents, so keep each one's outfit and props exactly
  as drawn. The homepage and sign-in group (`together`) and the About story figures are composed
  from these separate full-body cut-outs in `public/pieces`, not cropped from scenes.
- Known art gap: the designer's `gathering` pose has its log pile cut off at the right edge of
  the frame. Use it small (empty states) until a corrected file arrives.
- Size: files are 960 to 1100px on the long side for sharp phone screens; next/image serves the
  right size. Keep each under 0.5 MB.

## 8. Motion
| Moment (section 24) | Utility | Where |
|---|---|---|
| Connection: pieces interlock | `animate-interlock-left/right` | Connected state on a profile |
| Discovery: item enters the collection | `animate-drop` | Save button, after saving |
| Progress: the structure develops | `animate-settle` (staggered) | Build Progress logs |
| Loading: the builder carries a material | `animate-carry`, `animate-log` | `BuildingLoader` |
| Success: a component settles into place | `animate-settle` | Success notices and mascot moments |

Rules: under 600ms (loops excepted), never delays an action, and everything stops under
`prefers-reduced-motion` (handled globally in `globals.css`).

## 9. Accessibility

`npm run a11y` (with the app running) runs axe-core over every public page in light and dark mode
against WCAG 2.1 AA and best practices. It must report 0 issues before release.

- Text contrast WCAG AA in both themes; focus ring `river`, 3px, offset 2px.
- Status never by colour alone; charts have a table view and labels; identity never by colour.
- Every interactive card has a real link; forms have labels; live regions for results.
- Respect reduced motion; respect the system colour scheme.

## 10. Responsive layout
- Mobile first. Grids step `sm:grid-cols-2` → `lg:grid-cols-3`. Navigation scrolls
  horizontally on small screens. No horizontal page scroll at 360px.

## 11. Brand assets
| Asset | File | Use |
|---|---|---|
| Logo mark (dark) | `public/brand/logo-mark.svg` | Light backgrounds |
| Logo mark (light) | `public/brand/logo-mark-light.svg` | Dark backgrounds and dark mode |
| App icon | `src/app/icon.png`, `apple-icon.png`, `public/brand/icon-192/512.png` | Browser, home screen |
| Social image | `src/app/opengraph-image.png`, `twitter-image.png` | Link previews |
| Dark tile | `public/brand/logo-tile-dark.svg` | Forest square, light mark: app icons, avatars for Damdle, social profiles |
| Light tile | `public/brand/logo-tile-light.svg` | Warm Sand square, full-colour mark: light documents and slides |
| Divider lockup | `public/brand/logo-lockup.png`, `logo-lockup-light.png` (for dark backgrounds) | Mark, a vertical rule, then the wordmark: letterheads, partner pages, event banners |
| Email logo | `public/brand/email-logo.png` (PNG: email clients don't show SVG or WebP) | Every Damdle email, 166×40 |
| Brand board | `brand/damdle-brand-board.png` | Reference only |

The mark is the designer's corrected D (November 2026): a solid D with a lime swoosh, Damdle Forest `#174D3C` on light backgrounds and Soft White `#FAF9F4` on dark, with the swoosh in logo lime `#BEC20C` in both. `logo-mark.svg` and `logo-mark-light.svg` are traced from the designer's PNGs until the vector master (brief item L1) arrives. The swoosh lime `#BEC20C` is the designer's intentional logo colour (confirmed by the owner, 4 November 2026); it differs from Fresh Lime `#B8E36B` on purpose. It is for the logo only, not a UI colour. The wordmark is "Damdle" in Plus Jakarta Sans ExtraBold beside the mark. Keep the logo and the
mascot separate. Emails follow `docs/auth-emails.md`: logo, heading, one button, no taglines.

## 12. Voice
Section 11: a knowledgeable builder talking to another builder. Use the section 23 vocabulary
and microcopy word for word. Avoid disrupt, revolutionise, synergy, unicorn, game-changing and
cutting-edge. Never promise funding, partnerships, jobs or outcomes.

## Mobile rules (from the November 2026 phone review)
- **Phones first.** About 80% of visitors are on phones: design at 390px, then widen.
- **Bottom tab bar** on phones for signed-in builders: My Build, Discover, The Yard, Messages
  (unread badge) and More (Get Guidance, Opportunities, Toolbox, Connections, My Collection,
  Learn). It respects the iPhone safe area; sticky Save bars sit above it (`--tab-bar-h`).
- **Placed pieces, not banners** (owner's approach, 4 November 2026): area pages carry one cut-out
  object from the designer's world, with no box, no background and no height of its own (`<Piece>`,
  `components/world/piece.tsx`; files in `public/pieces`, full-size masters in `design/pieces`).
  On phones it floats at the top right of the title block so the text wraps around it; from `sm` up
  it sits in the header's empty right-hand area. Toolbox and Resources: the toolbox; Learn: the
  blueprint; Opportunities: the log raft; Investors: the jetty; Builds: the platform; Build Space:
  the marked plot and flag. Pages with no fitting object get none. Cut out locally with the
  ISNet background-removal model (no credits); objects that are part of a larger structure (lodges,
  the notice board, the bridge) can't be cut cleanly and need the designer's own transparent files.
  Check "zero added height": the page is the same height with and without the piece.
- **3D scenes only where they tell the story:** the homepage hero and "build alone", the About
  story, the sign-in panel (wide screens), empty states and onboarding. Spare area crops are kept
  in `design/world` for future use.
- **The world shows on phones** where it tells the story: the homepage hero, About, empty states and onboarding.
- **The Yard opens on the feed:** the composer is one line until tapped.
- Filter tabs scroll sideways in one row instead of wrapping.
- **Form fields are 16px on phones.** iPhones zoom into smaller fields and stay zoomed. `globals.css` enforces this below 768px; don't override it.
- **Tap targets are at least 44px** (`min-h-11`). Menu rows use `menuItem` from `menu-button.tsx`.
- **Navigation never disappears.** Public pages have a menu button below `lg`; signed-in builders get `AppHeader` on every page, public ones included, with account links in a menu below `md`.
- **Results come first.** Wrap GET filter forms in `FilterPanel`: folded behind a "Filters" button on phones, always open on desktop.
- **Long forms keep Save in reach** with a sticky bottom bar on phones (profile, Build Space).
- **Sideways-scrolling rows** (tabs, chips) hide their scrollbar and bring the active item into view. Inside a `fieldset` add `min-w-0`, and give any label wrapping an `sr-only` input `relative`, or the page grows wider than the screen.

## Agents
- Agent avatar: `AgentAvatar` (rounded square, crew portrait or initials on Forest). Always labelled "Agent" so no one
  mistakes it for a person; first-party agents say "By Damdle", community ones "Community".
- Chat: user bubbles Forest, agent bubbles `bg-surface` with a hairline; tool activity is a plain chip; results are
  small cards; every proposed change is an approval card with Approve and Decline. Status never relies on colour alone.
- Consent step lists each permission in plain words with a risk tag ("Looks things up", "Drafts for you", "Asks you first").

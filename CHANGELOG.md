# Changelog — Jananvarta School OS Enterprise

## `v4.3.0` (2026-12-30)

Deterministic **School Assistant** replacing the browser MLP and mandatory LLM dependency, **2026 UI/UX overhaul** across navigation/tabs/tables/drawers/mobile dock, **share-ready Flagship Homepage `#roles` showcase**, and **opt-in two-way WhatsApp command bot**.

### Highlights
- **Deterministic School Assistant (`ai-copilot-gateway`, `/ai`, `insights.ts`):**
  - Added `POST /assistant/query` and internal `POST /internal/assistant/query` (secret-protected via `WHATSAPP_INTERNAL_SECRET`) with EN / తెలుగు template routing (`parent_circular`, `fee_reminder`, `lesson_plan`, `question_paper`, `revision_checklist`, `attendance_help`), PII masking, safety flagging, and tenant-scoped audit logging.
  - Replaced `browser-ai.ts` MLP weights & pre-seeded `lastAcc` priors with pure deterministic rule calculators in `insights.ts`; rebranded `BrowserAiStrip.svelte` to **Smart Insights**.
  - Hardened `POST /generate`: blocks `Student` (`403`), labels client notes as unverified, defaults to deterministic routing (`ENABLE_LLM_ASSISTANT=false`), fixes `Admin` prompt mapping, caches backend probes (`15s`), and hides raw `err.message`.
- **Share-Ready Homepage (`FlagshipHome.svelte`):**
  - Added **Share** button (`navigator.share` / clipboard fallback), hero value strip (`7 role desks · EN / తెలుగు · Instant Assistant · WhatsApp ready`), and interactive **Before → With Jananvarta (`#roles`)** showcase with a symmetric `4×2` role grid and CTA card.
- **2026 UI/UX, Accessibility & Scrolling Overhaul:**
  - `app.css`: removed global smooth scroll; added `scrollbar-gutter: stable`, `@supports` scroll-driven masthead elevation, `@supports` CSS Anchor Positioning for menus, working sticky `thead` + sticky first column + theme-aware scroll shadows on `.table-wrap` (disabled on mobile `table.mob-cards`), `mask-image` overflow fades on `.tabs`, and upgraded frosted `.mobile-dock` (`48px` targets, `0.6875rem` labels, `97%` opacity).
  - `+layout.svelte` / `TabStrip.svelte` / `SchoolShell.svelte`: View Transitions API on navigation, progressive WAI-ARIA `tablist`/`tab`/`aria-selected` + `ArrowLeft`/`ArrowRight` enhancement across all tabbed routes, removed duplicate breadcrumb page title, body-scroll lock + drag-handle swipe-dismiss `.nav-sheet`, and re-tap active dock tab to scroll top.
  - `Drawer.svelte` & `CommandBar.svelte`: unified accessible Drawer / mobile Bottom Sheet (`$props.id()`, focus trap/restore, swipe-down dismiss) and WAI-ARIA combobox (`listbox`/`option`/`aria-activedescendant`, recents, Assistant shortcuts, debounced student search).
- **Opt-In Two-Way WhatsApp Commands (`whatsapp-bridge-service`):**
  - Added `messages.upsert` prefix command handler (`#help`, `#circular`, `#fees`, `#lesson`, `#quiz`, `#revision`, `#attendance`, `#te …`), gated behind `ENABLE_WHATSAPP_COMMANDS=false` default, DM-only with 5s sender cooldown, backed by `/internal/assistant/query`.

## `v4.1.0` – `v4.2.0` (2026-12-26)
- Owner identity, live Homepage CMS editor, Baileys WhatsApp QR bridge (`whatsapp-bridge-service` on `127.0.0.1:4109`), direct Gmail/SMTP setup, multi-school slug homepages (`/school?slug=…`), themed dashboard emails, whole-site theme engine, dynamic WhatsApp enquiry templates, and themed PNG dashboard image cards.

## `v4.0.0` (2026-12-26)

Major release delivering the **Admin Cloud & Infrastructure Dashboard**, **Dynamic 7-Role Access Matrix**, **WhatsApp & Live Enquiry Console**, **Payment Gateway Portal**, **Mist/Dusk Tactile Neumorphism**, **Google Cloud Deployment Kit**, and **SvelteKit 3 shallow tab & login fixes**.

### Highlights
- **Admin Cloud & Infrastructure Dashboard** (`f868617`):
  - Added Admin-only `GET /api/auth/system-metrics` (`requireAdmin`) reporting real DB ping latency, CPU load, RAM, root disk (`fs.statfsSync`), uptime, Node version, active branches, and role headcounts.
  - Added `AdminCloudPanel.svelte` on `/overview` (compact view for `Admin`) and `/admin?tab=system` (full 10-service health & latency mesh, SSE clients, alert channels, Ollama/`llama-server` status, role counts, and `30s` auto-refresh).
- **Dynamic Role Access Control Matrix & Role-Focused Navigation** (`2ba7a1a`):
  - Separated topnav and mobile dock links cleanly per role (`Admin`, `Principal`, `Teacher`, `Accountant`, `Staff`, `Parent`, `Student`).
  - Added `19 × 6` live **Role Access** matrix in `/admin?tab=access` backed by `siteSettings.roleAccess`, enforced across menus, mobile dock, and direct URL visits.
  - Added **Passwords & Logins** shortcut to `/logins` in `/admin?tab=people` and **Admin Control & Access**, **System & Server Health**, and **WhatsApp & Enquiries** shortcuts in Admin's profile menu.
- **WhatsApp & Live Homepage Enquiry Console** (`2ba7a1a`):
  - Added `enquiry_whatsapp_config` persistence, `GET`/`PUT /api/admissions/enquiry-config`, and `POST /api/admissions/enquiry-config/test` supporting `wa_link`, Meta Cloud API (`meta_cloud`), and custom webhooks (`webhook`).
  - Fixed silent `400` mismatch on public homepage `#enquiry` submission, aligned heading/lede layout, wired live contact defaults (`+91 70368 88559`, `juthi.rao.97@gmail.com`), and built live Enquiry Inbox with stage updates, WhatsApp reply link, and delete.
- **Payment Gateway Portal** (`b72a54a`):
  - Wired `payment_gateway_config`, `payment_orders`, `/gateway/config`, `/gateway/test`, `/orders`, `/orders/verify`, and per-tenant webhook secret validation in `finance-billing-service`.
  - Added **Payment Portal** tab, checkout drawer, and gateway config drawer in `/finance`.
- **Mist/Dusk Tactile Neumorphism & Skeuomorphism** (`8d58003`, `2ba7a1a`, `cc517de`):
  - Added specular bevels, pressed detents, recessed inset wells, metallic-knob rocker toggles on `.list-item` / `.switch` rows, and tactile rounded-square checkboxes with centered SVG checkmarks.
  - Mobile polish: fixed scrollable `.nav-sheet-body`, right-aligned toggle rows, centered `1024px` nav popover, compact `Admin` dock label, and zero horizontal overflow at `390×844`.
- **Google Cloud (GCE) Production Kit** (`2ba7a1a`, `6199fd3`, `c8d6ddd`):
  - Added `deploy/gcp/` (`docker-compose.gcp.yml`, `Caddyfile`, `.env.gcp.example`, `preflight.sh`, `setup-vm.sh`, `README.md`) with Caddy auto-HTTPS, sealed internal ports, URL-safe hex secret validation, and free `<STATIC_IP>.nip.io` support.
- **Full CRUD & Stateful Demo Sandbox** (`c83e889`, `b72a54a`, `2ba7a1a`):
  - Complete CRUD for Bus Routes, Hostel Rooms/Beds/Vacate, Canteen Menu, Weekly Mess Menu, Pay Bands, Expenses, and Payslips, mirrored in `demo-api.ts`.

### Bug Fixes
- **SvelteKit 3 shallow tab clicks fixed across all 15 tabbed routes** (`cc517de`): `tabs.svelte.ts` now reads `page.shallow?.url ?? page.url` and supports `defaultTab` fallback (plus role-aware defaults in `/hostel` and `/attendance`), fixing immediate tab switching, return-to-default clicks, and browser Back/Forward without page reloads.
- **Login "Remember" checkbox knob overlap fixed** (`cc517de`): scoped rocker toggle styling away from standalone checkboxes so `/login`, `Role Access` matrix, homework checklist, and drawer checkboxes render cleanly.
- **SvelteKit 3 bodyless `DELETE` CSRF `403` fixed** (`c83e889`): added `Content-Type: application/json` in `school.svelte.ts`.
- Bumped Service Worker cache to `v28`.

### Screenshots
See the full gallery in [README.md](README.md#screenshots).

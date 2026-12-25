# Changelog — Jananvarta School OS Enterprise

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

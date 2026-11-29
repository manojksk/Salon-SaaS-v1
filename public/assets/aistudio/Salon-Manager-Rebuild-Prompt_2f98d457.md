# Master Prompt: Build "Salon Manager" (self-hosted salon management system)

> How to use this: paste PART A (the master brief) into a new chat or Claude Code session first. Then feed PART B one phase at a time, reviewing each phase before moving to the next. Edit anything in [SQUARE BRACKETS] to fit your own salon. Building in phases gives a far closer result than asking for everything in one shot.

---

# PART A: MASTER BRIEF

## 1. Who I am and what I need

I own [SALON NAME], a family salon and bridal studio in [TOWN, STATE, COUNTRY]. I need one end-to-end operations app for the whole salon: billing, customers, staff, services, memberships, enquiries and appointments, attendance and roster, makeup bookings, back-bar stock and purchase orders, retail product inventory, expenses, overtime and incentives, outreach campaigns, reports, a profit and loss view for the admin, and an AI assistant that answers questions about the salon's real data.

It must run on **one computer at the salon**. The owner, manager and staff open it from their own phones or laptops over the salon WiFi, and from anywhere through Tailscale. **No cloud hosting, no monthly fee, no paid database.**

## 2. Hard technical constraints (do not deviate)

- **Backend:** one file, `server.py`, Python 3 **standard library only** (no pip installs, no frameworks, no ORM). Use `http.server` with a threading server.
- **Database:** SQLite, a single file at `data/salon.db`.
- **Frontend:** React 19 + Tailwind CSS, written as a single source file `app-remote.jsx`, compiled with **esbuild** and the Tailwind CLI into **one self-contained `salon-manager-remote.html`** with all JS and CSS inlined. It must work offline once loaded. Fonts (Sora for headings, Inter for text) load from Google Fonts when online and fall back to system fonts offline.
- **No** Node at runtime, no Docker, no reverse proxy, no message queue.
- **Upgrade model:** to upgrade, I replace exactly three files (`server.py`, `app-remote.jsx`, `salon-manager-remote.html`), leave the `data/` folder untouched, restart, and hard refresh (Ctrl+Shift+R). Every new version must migrate old data automatically on startup and never require manual DB work.
- **AI assistant:** Anthropic Claude API with tool-calling (model `claude-haiku-4-5`), key read from `data/anthropic-api-key.txt` or the settings screen. Optionally support Gemini as an alternative provider. The assistant must work only through defined scoped tools, never raw DB access.
- **Targets:** runs on Windows, macOS and Linux. Provide start scripts (`start-server-windows.bat`, `start-server-mac-linux.sh`), prerequisite checkers, and Python installers for each OS.

## 3. Data model rules

- Every entity table has the same shape: `id TEXT PRIMARY KEY, data TEXT NOT NULL (JSON), updated_at TEXT NOT NULL`. Adding a field never needs a schema migration.
- Exceptions with real columns: `users` (username, password_hash, salt, created_at, role) and `settings` (key, value).
- One **generic CRUD handler** serves every entity from a single `ENTITY_TABLES` dictionary: `GET/POST /api/<entity>`, `PUT/DELETE /api/<entity>/<id>`. Adding a feature table is a one-line change.
- Entities: customers, staff, services, bills, membership-plans, offer-codes, outreach-log, enquiries, appointments, attendance, roster, makeup-bookings, stock-entries (vendor invoices of retail products), pnl-liabilities, expenses, payroll-records, backbar-products, stock-moves, purchase-orders.
- Extra endpoints: `/api/bootstrap-status`, `/api/setup`, `/api/login`, `/api/logout`, `/api/users`, `/api/all` (bulk load for the frontend), `/api/settings`, `/api/backup`, `/api/pnl?from=&to=`, `/api/assistant`, `/api/assistant/status`, `/api/ping`.

## 4. Security and concurrency rules

- Passwords: PBKDF2-HMAC-SHA256, 100,000 iterations, random per-user salt. Never store plaintext.
- Sessions: random opaque tokens, **in memory only**, 12-hour expiry (sessions end on server restart by design).
- Roles: `owner` (whoever completes first-run setup), `staff` (added later by the owner), `admin` (single seeded account, username and password `admin`, auto-created on fresh installs and on upgrades). **Only admin can see Profit & Loss**, enforced both by hiding the nav item and by rejecting `/api/pnl` server-side for other roles.
- Locks held **through the DB commit** (not just around the check) for: sessions, invoice counter (`INV-00001`), stock/vendor invoice numbers and stock quantity adjustments, makeup advance, customer phone uniqueness (one customer per phone), and document numbers (`MK-0001` makeup booking IDs, `PO-0001` purchase orders). Stress-test with 30 to 40 simultaneous requests per scenario: zero duplicates or lost writes.
- Daily automatic JSON backup to `data/backups/` on first login of the day, plus an on-demand Backup button.

## 5. Look and feel

- Fresh, modern, warm palette designed with design tokens (CSS variables) in a `theme.css`, inlined at build. Rounded cards, soft shadows, clear spacing, Sora headings and Inter body text.
- Mobile-first: staff use phones at the front desk. Every screen must work at 390px width with no horizontal page scroll. Sidebar becomes a drawer on mobile. Sidebar items are grouped (Operations, People, Sales and Marketing, Stock and Money, Admin).
- Data-viz colours are richer than the app shell. Charts show values on bars and a hover breakdown.
- Show friendly empty states and clear error messages, never raw errors.

## 6. How I want you to work (this is important)

1. **Mockup first.** For any UI, show me a browser mockup and wait for my approval before building it into the app.
2. **Ask before guessing** when a business rule is ambiguous. Ask me concise multiple-choice questions, then proceed.
3. **Build, test, then sign off.** Write a Playwright + Chromium regression suite as you build (target 50+ tests covering every module, including concurrency and migration tests). Run it. Show me screenshots of desktop and mobile. I verify and approve before you package.
4. **Be honest about limits** and trade-offs (for example, WhatsApp cannot be fully automated without the paid API, so use click-to-send links). No over-promising.
5. **Never break old data.** Each release includes a v(N-1) to v(N) upgrade simulation test.
6. **Deliverables each release:** the three app files, a zip with scripts and docs (README, UPGRADE, USER-GUIDE, TECHNICAL-DOCUMENTATION with architecture diagrams, TEST-CASES, WHATS-NEW), and the test suite zip.

---

# PART B: FEATURE SPECIFICATION (feed phase by phase)

## Phase 1: Foundation, auth, settings

- First-run setup screen creates the **owner** account. Seed the `admin` account.
- Login, logout, user management (owner adds staff logins).
- Settings: salon name, inactive-customer threshold (default 45 days), birthday window (default 7 days), **working-month start day (default 11)**, last backup time, AI provider and key.
- Startup migrations are idempotent and run every launch.

## Phase 2: Customers, Staff, Services, Memberships

**Customers:** name, phone (unique, spaces ignored when searching), DOB, **gender (Female / Male / Other)**, membership plan, notes. List has search and a **gender filter**, gender column. Customer profile shows visit history, total spend, last visit, membership status.

**Staff:** name, role, phone, monthly target, **weekday daily target (Mon to Fri)** and **weekend daily target (Sat to Sun)** (both fall back to the old single `dailyTarget` if blank), incentive % settings, active flag.

**Services:** name, price, category (**Regular / Premium / Combo**), standard duration, and for Combo a **fixed combo incentive in rupees**. Each service can list **"Products usually used"**: back-bar product plus normal quantity (grams, ml or count), used to pre-fill bills.

**Memberships and offer codes:** plans with price, validity and discount rules; offer codes with usage tracking and an offer-code performance report.

## Phase 3: Billing

- Invoice numbers `INV-00001`, server-assigned under lock.
- A bill has line items; **each line item has its own `staffId`** (so two customers on one bill can be served by two different staff, and each staff gets credit for their own service).
- Fields: customer, date, services, discounts (flat and percent), membership or offer-code redemption, payment mode (Cash / UPI / Card / Mixed), **Product Amount**, **retail products sold** (picks from retail Product Inventory and **auto-deducts stock**), **products used per service** (back-bar usage, pre-filled from the service, optional but warn if blank), GST handling, and a **Notes** box that shows in the billing list.
- **Bill edit and delete must reconcile stock**: editing a retail quantity adjusts stock by the difference; deleting a bill returns the stock. Back-bar usage is read from bills, so editing or deleting a bill auto-corrects back-bar stock.
- Billing list: search by **name, phone (spaces ignored) or invoice number**, gender column, Female/Male/Other filter, date filters.
- If a back-bar product would go negative, show "Out of stock. Update Stock & Orders" but do not block the bill.
- Old bills with a "Makeup Advance" keep that amount on the bill so payments still add up, but it is **not counted in salon sales**, and the bill form no longer has a Makeup Advance box.

## Phase 4: Dashboard (build the mockup first)

- Timeline selector: **Today / 7 days / 30 days / This cycle / Custom range**.
- **Refresh button** with "Updated x min ago".
- **Sales chart** with rupee values on each bar and a hover breakdown.
- Cards: total clients, **new customers this month**, **premium services count**, **total enquiries**, week strip (appointments by day, using a timezone-safe date comparison), reminders (birthdays, inactive customers), **follow-up dues**, client mix (donut), **service mix including Combo**, **makeup balances due**, **back-bar products to reorder**, **bills missing product usage**.

## Phase 5: Enquiries, Appointments, Outreach

- Enquiries with source, status, follow-up date, notes. **Enquiry → Appointment → Bill funnel** with conversion tracking.
- Appointments with source, status including **no-show and cancellation analytics**, and reminder support via WhatsApp click-to-send links.
- Outreach: birthday and win-back (inactive customer) campaigns with message templates and a log.

## Phase 6: Attendance and Shift Roster

- Per-staff, per-date attendance (Present / Absent / Half day / Leave / Off) and a roster grid for shifts. Both feed payroll and OT calculations.

## Phase 7: Makeup Bookings (full workflow, mockup first)

- IDs `MK-0001`, server-assigned; a startup migration back-fills IDs on older records.
- **Six stages:** Enquiry → Confirmed → Trial done → Event done → Balance collected → Closed.
- Fields: client, package type (Bride / Groom / Party), package features, services, package notes, location, **event date and time**, trial date, makeup artist (staff), **Google Drive photos link**, **star rating and review**, notes.
- **Payment ledger:** every payment records date, amount, **mode** (Cash/UPI/Card/Bank), **who collected it**, and notes. Balance = package price minus payments.
- **Blockers:** cannot move to Confirmed without an advance payment; cannot **Close** until balance is ₹0 **and** a rating is given.
- Legacy records are read through a `normalizeMakeup` function (old free-text date stays, old advance shows as one payment).
- **Makeup money is NOT part of salon sales or salon P&L.** It is shown separately in P&L as a table of makeup payments received, each row linked by booking ID (clicking opens the booking).

## Phase 8: Stock & Orders (back-bar stock, mockup first)

Retail Product Inventory (things sold to customers) stays separate from **Stock & Orders** (things used on clients).

- **Back-bar products:** name, brand, kind (facial kit by count, or cream / gel / colour / developer by **grams or ml**), pack size, reorder level, cost per pack, vendor, expiry, opening stock. Facial kits are tracked by brand only (no per-kit IDs).
- **Balance = sum of stock-move quantities minus sum of `productsUsed` quantities across all bills.**
- Stock-moves record receipts, wastage and adjustments, each with reason and who recorded it.
- Tabs: **Stock levels** (days left, expiry warnings), **Usage log**, **Reorder suggestions grouped by vendor**, **Monthly stock count** (physical vs system, with variance), **Usage by staff** (flags heavy use), **Purchase orders** (`PO-0001`, WhatsApp send link, part and full receiving that creates stock-moves).
- P&L is unaffected by back-bar stock.

## Phase 9: Retail Product Inventory and Expenses

- Product Inventory with vendor invoices (`stock-entries`), landing price, sale price, quantity, auto-deduction from bills, manage/edit/delete products.
- Expenses log with category, date, amount, notes.

## Phase 10: OT and Incentives (business rules, follow exactly)

- **Gross sales** (salon) = services + Product Amount + retail products sold. **Makeup excluded.**
- **Net sales = Gross × NET_FROM_GROSS_FACTOR**, where the factor is (1 − 4.7%) [CHANGE 4.7% to your payment-gateway/GST/fee deduction]. The same rule must be used in OT & Incentives, Reports and P&L.
- Daily target per staff: weekday target on Mon to Fri, weekend target on Sat and Sun, with fallback to the old daily target.
- **Normal incentive:** percentage on net sales per your incentive slabs [DEFINE YOUR %, e.g. extra % above target], same logic as Reports.
- **Combo incentive:** a fixed rupee amount set on each Combo service, paid **only on days the staff member misses their target**. On days they meet the target they get the normal % incentive instead.
- OT calculator uses attendance and shift hours. Saved per staff per day in `payroll-records`. Show Gross and GST under Net Sales.

## Phase 11: Reports (8 tabs)

Business summary, Staff performance, Service-provider report, Premium services by staff, Offer-code performance, Age-bracket summary, Enquiry/appointment funnel, No-show analytics. All use the same Gross/Net definitions. Add export to CSV.

## Phase 12: Admin Profit & Loss (admin only)

- **Any From / To dates**, with shortcuts: Current cycle, Previous cycle, Calendar month. Cycle start day is a setting (default 11, so 11th to 10th).
- Income: service sales and retail **margin only** (sale price minus landing price for units actually sold in the range, computed from real bill records, never full sale value). Makeup is excluded.
- Liabilities (Rent, EB, Salary, etc.) are saved **per date range** under key `from_to` in `pnl-liabilities`.
- Separate table: makeup payments received in the range, linked by MK-ID.

## Phase 13: AI Assistant

- Chat UI. Tool-calling with exactly these scoped tools: `get_staff_report`, `get_premium_services_by_staff`, `get_business_summary`, `get_offer_code_performance`, `get_age_bracket_summary`, `get_enquiries`, `get_appointments`, `list_staff`, `list_services`. Chain up to 6 tool calls per turn. Status endpoint shows whether a key is configured.

## Phase 14: Testing, docs, packaging

- Playwright regression suite (50+ tests): auth and roles, every module, billing reconciliation, concurrency stress, dashboard timezone, P&L admin-only enforcement, v(N-1)→v(N) upgrade.
- Docs: README, UPGRADE, USER-GUIDE, TECHNICAL-DOCUMENTATION (architecture and ER diagrams), TEST-CASES, WHATS-NEW.
- Start scripts, prerequisite checkers and Python installers for Windows, macOS and Linux.
- Final zip with the three app files, scripts and docs; separate zip with the test suite.

---

# PART C: Reusable prompts for later changes

**Starting a change:** "Here is my change list: [list]. Ask me any questions as multiple choice, then show a browser mockup. Do not build until I approve."

**After approval:** "Build it as release vN+1, migrate old data automatically, run the full test suite plus an upgrade test from vN, show desktop and mobile screenshots, then give me the three files and the docs."

**Deployment:** "Give me step-by-step upgrade instructions: back up `data/` and the old three files, replace the three files, restart, hard refresh, a verification checklist, and rollback steps."

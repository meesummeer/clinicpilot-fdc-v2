# ClinicPilot FDC v2

React + Vite + Supabase rebuild of the billing/patients/appointments system
for Faseeh Dental Clinic (FDC), replacing the old Firebase/Google-Sheets app
(`meesummeer/clinicpilot-fdc`, no `-v2` — a separate, still-live repo, left
untouched during this rebuild). Owner: Dr. Faseeh. Managed by Pluto
(Meesum Mir) under CyberHealth Solutions.

## Status

Pre-cutover. The custom domain `clinicpilot.faseehdentalclinic.com` already
points at this app, but the old system at `app.faseehdentalclinic.com` is
still what clinic staff use day to day. Don't treat data created here as
disposable test data — the Supabase project is the real one that will go
live — but also don't assume real staff are depending on it yet.

## Stack

- React 18 + Vite, deployed to GitHub Pages via GitHub Actions
  (`.github/workflows/deploy.yml`, triggers on push to `main`)
- Supabase: Postgres + Auth + RLS (project "FDC", ref `pipddzentbstvatiioqm`,
  region `ap-south-1`). Role split (`admin` / `csr`) is enforced in Postgres
  via `staff_profiles.role` and RLS policies — **not** in the frontend. See
  `supabase/01_schema_and_rls.sql` for the schema and every policy.
- `react-router-dom`, `recharts` (Hub charts), `html2canvas` (invoice
  image export for WhatsApp)

## Local dev

```bash
npm install
cp .env.example .env   # fill in VITE_SUPABASE_ANON_KEY from Supabase dashboard -> Project Settings -> API
npm run dev
```

`npm run build` before calling anything done — it's the fastest way to
catch a broken import or JSX typo.

## Deploy

Push to `main` -> GitHub Actions builds and deploys to GitHub Pages
automatically. No separate deploy step. Two repo secrets already set
(`VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`). `gh run list` /
`gh run watch <id>` to check a deploy.

Note: the cloud sandbox this project was built in during Oct 2026 has a
`stop-hook-git-check.sh` that force-nags an uncommitted-changes commit+push
at the end of every turn. That hook lives in that sandbox's home directory,
not in this repo — a local Claude Code session won't have it. Commit and
push explicitly when a change is ready; don't assume it happens for you.

## Key invariants (don't relitigate these)

- **Invoice math is always derived, never stored.** `src/lib/billing.js`
  computes net/paid/due/status from `cost`, `discount`, `lab_cost`, and the
  linked `payments` rows every time, so a later discount or payment edit
  can't leave a stale number on screen. Never add a stored `due` or
  `status` column.
- **Billing KPI non-reconciliation is intentional.** The three Billings
  KPIs (Invoiced / Collected / Outstanding) use different date anchors by
  design (invoice date vs. payment date). They won't match each other for
  a given period — that's correct, not a bug to "fix."
- **Card fee (1.4%) is a clinic expense only, derived, never stored.** On every
  card payment the clinic (not the patient) pays the bank 1.4%. Patients are
  charged the invoice amount and nothing more, so it never appears on invoices
  or payment forms and never touches `invoicePaid/invoiceDue/invoiceStatus`,
  Billings "Total Collected" or Hub "Collected". `cardFee()` in
  `src/lib/billing.js` computes it from `payment_method === 'card'` on every
  read (whole rupees, rounded per payment), so old card payments get it too.
  It reaches the books only as an auto, read-only "Card Fee" expense row per
  day (`cardFeeExpenseRows` / `withCardFeeExpenses`) shown on the Expenses page
  and counted in the Hub's Expenses and Net P/L. Never insert it into
  `expenses`, never count it as income, never add a fee column. If the rate
  ever changes, add a dated schedule first or history will recalculate.
- **PostgREST caps a response at 1000 rows.** Always fetch patients/
  invoices/payments through `fetchAllRows()` / `fetchAllRowsByIds()` in
  `src/lib/supabaseClient.js`, never a bare `.select()`, or large clinics
  will silently lose rows past 1000. `fetchAllRowsByIds` also exists
  because a big `.in(id, [...])` list can blow the URL length limit.
- Every invoice/payment UPDATE or DELETE is logged to `audit_log`
  (admin-readable), including admin's own edits — don't bypass the
  existing update/delete paths with raw inserts that skip it.
- `patients.mr_no` keeps the legacy `25xxx` numbering via
  `patients_mr_no_seq` (DB default) — never assign it client-side.
- `patients.uid` (8 random characters, shown as `K7Q2-9XMD`, QR payload
  `FDC-K7Q2-9XMD`) is assigned and frozen by a DB trigger
  (`supabase/05_patient_uid.sql`) — never set or edit it from the client. It
  is deliberately random, not the sequential MR number, so a QR can't be
  guessed. `parsePatientCode` (`src/lib/visits.js`) and `src/lib/patientCard.js`
  (QR + PNG card) are the only places that know the format.
- GitHub Pages has no SPA fallback, so the build step copies
  `dist/index.html` to `dist/404.html` (see the workflow) — don't remove
  that step or deep links will 404 on refresh.

## Layout

- `src/pages/` — routed screens (Home, Patients, PatientProfile, Billings,
  Expenses, Hub, Settings, Login, CheckIn)
- `src/components/` — modals/drawers/forms shared across pages
  (PatientDrawer, InvoiceForm, EditInvoiceModal, PaymentModal,
  InvoiceViewModal, PatientPicker, ExpenseForm, EditExpenseModal,
  QrScanner)
- `src/lib/` — `supabaseClient.js` (client + pagination helpers),
  `billing.js` (invoice math), `format.js` (money/date formatting, WhatsApp
  number helper), `useAuth.js`, `visits.js` (check-in/out data calls and
  `parsePatientCode` — the one place that decides what a patient QR code
  means), `backup.js`

## Check-in (tablet)

The sidebar's **Portal** item opens `/portal` in its own named window with no
sidebar (names are not links there, so a patient holding the tablet can't
wander into billing). `/checkin` redirects to it. A tab that has shown the Portal stays locked to it
(sessionStorage flag) until the staff PIN is entered (`PORTAL_PIN` in
`src/lib/portal.js` — in the page code, so a casual-tap lock only; real
lock-down is iPad Guided Access / Android screen pinning). The portal scans a patient QR (jsQR, works on Android Chrome and iPad Safari;
needs HTTPS) and records a row in `visits` (`supabase/04_visits.sql`). Visit
times are stamped by the database clock via trigger, never the tablet's; one
open visit per patient is enforced by a unique index. Add any new table to
`BACKUP_TABLES` in `src/lib/backup.js` and run its SQL before deploying code
that reads it, or Back Up Now fails.

## Working style

Pluto directs requirements and reviews; ship short, single-concern changes
rather than broad refactors, run `npm run build` to verify, and say in one
line what changed and why rather than narrating the process.

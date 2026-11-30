# Vitastar Records: build context

Handoff document for **Vitastar Records**, the in-house patient records, billing and practice records system for Vitastar Medical Centre. It's built by Blue Monday Studios (GitHub org `bluemondaystudios`) and follows the same pattern as `bluemondaystudios/edramshuttleadmin`, reusing its stack, CI and conventions. Decisions below were made with the developer; don't reopen them unless the developer asks. Items marked **[CONFIRM]** still need an answer.

---

## 1. The practice and the people

- **Practice:** Vitastar Medical Centre, a family GP practice. K90 Centre, Suite N5B, Cnr North Rand & Rondebult Rd, Jansen Park, Boksburg, 1459. 010 500 0323 · 081 027 2523 · info@vitastar.co.za
- **Doctor:** Dr A.H. Narotam (GP).
- **Patients:** cash patients, plus Discovery Health, Bonitas, Bestmed, Sizwe Hosmed, Affinity Health and Kaelo.
- **Public website:** https://vitastar.co.za, from repo `edwardmawela222/vitastar` (static, GitHub Pages).
- **Developer:** Blue Monday Studios. Explain choices in plain language; the developer shares updates with a non-technical client.

## 2. The product

The practice currently uses **Sage** and planned to move to **QuickBooks**. Vitastar Records **replaces both** and adds what they asked for: *"a database … to store patient info, medical aid info, and upload clinical notes."* It's custom software paid for **once**, with no software subscription. The only running cost is database hosting, which the practice pays directly to Supabase (section 3).

**Goals**
1. A patient register: find any patient in seconds by name, ID number, phone or file number.
2. Medical aid details per patient: scheme, plan, member number, dependant code, main member.
3. Clinical notes per visit, typed or uploaded (lab results, referrals, scripts, scanned notes), visible to clinicians only.
4. **Billing:** invoices per visit for cash and medical aid patients (tariff, ICD-10 and NAPPI codes per line), and payments.
5. **Claims tracking:** what was submitted to each scheme, what it paid or rejected, and the shortfall the patient owes.
6. **Expenses** with receipt photos, and a **tax-year pack** for SARS or an accountant (port from EDRAM).
7. An **appointments diary** for bookings by phone, WhatsApp, email and walk-in.
8. Keep records confidential, unaltered, and for as long as the law requires.

**Non-goals (for now)**
- **Electronic claim submission.** That needs a licensed switching house (Healthbridge, MediKredit, Altron). Claims are submitted on each scheme's own portal and tracked here.
- Payroll, full double-entry accounting, e-prescribing, a patient portal, and lab integrations.

**VAT:** the practice isn't VAT-registered, but VAT is a **setting** (`practice_settings.vat_registered`, `vat_no`, `vat_rate_bp`). Off: the document says **INVOICE** and shows no VAT. On: it says **TAX INVOICE**, shows the practice VAT number, and adds VAT (15%) to the subtotal. An invoice takes the setting in force on the day it's issued, and keeps it forever (`seller_snapshot`). Turning VAT on requires a VAT number.

## 3. Decisions

| Decision | Choice | Why |
|---|---|---|
| App type | PWA, like EDRAM | Works on reception's PC and the doctor's phone or tablet; no app store |
| Layout | Works on phone and desktop: bottom tabs on phones, a left rail from 900px | Reception desk and consulting room are desktops; the doctor also uses a phone |
| Repo | `bluemondaystudios/vitastar-admin` (public: code only) | No patient data or secrets ever go in Git |
| Address | `admin.vitastar.co.za` (set up: DNS done, GitHub Pages custom domain set) | Separate origin from the public site |
| Hosting | GitHub Pages via Actions | Free |
| Backend | **Supabase free plan for now** (project `qlvpqgqogldnaminjbtu`), moving to **Pro** once the practice is satisfied (developer's decision) | While on free: no restorable backups, so the in-app **Backup** (download everything, as in EDRAM) is the practice's only copy; the project pauses after about a week of inactivity; storage is about 1 GB. Pro adds daily backups and no pausing (about US$25/month; check current pricing) |
| Region | Closest Supabase region on offer. If outside South Africa, it's a cross-border transfer of health information (POPIA s72); Supabase's DPA covers it. Tell the practice **[CONFIRM]** | |
| Users | Staff allowlist (`staff`) with a **role** (`clinician` or `reception`) and an **admin** flag. Sign-ups off | Reception never sees clinical information |
| Sign-in | Email + password. The **authenticator app code (TOTP MFA) is a setting** (`practice_settings.require_mfa`, Settings → Security), **off for now** (developer's decision, migration `0007_mfa_switch.sql`). When on, the database refuses everything without the second step (`aal2`), via `mfa_ok()` | Health data: turn it on once real patient records are in |
| Idle sign-out | After `idle_sign_out_minutes` (default 15) without activity | Shared reception PCs |
| Connectivity | Online-only for data; the app shell opens offline. Expense capture may work offline later (as EDRAM) | Health data shouldn't sit in a browser's offline store |
| Numbers | Patient files `VS-00001`; invoices `INV-0001` **[CONFIRM prefixes]**. Payment terms 30 days | |

## 4. Architecture

Same as EDRAM: a React + Vite + TypeScript PWA on GitHub Pages; Supabase for Auth, Postgres and Storage. **Business rules live in the database** (`supabase/migrations/0001_init.sql`), not only in the UI:

- **Access:** `is_staff()`, `is_clinician()` and `is_admin()` all require an active staff row **and** `mfa_ok()` (`aal2`, or the practice has `require_mfa` off). `whoami()` works before MFA, so the app can tell someone they aren't set up yet.
- **No self-escalation:** nobody can change their own role, admin flag or active state (`guard_staff`). An admin therefore can't make themselves a clinician to read notes.
- **Clinical information** (`patient_clinical`, `clinical_notes`, `documents`) has **no table grants**. It's read and written only through security-definer functions, which check the role and **log each access** in `access_log`:
  - `patient_clinical_record(patient_id)` → `{summary, notes}`; others' unsigned drafts stay private
  - `save_clinical_summary(...)`, `save_note(...)`, `sign_note(id)`, `delete_draft_note(id)`
  - `add_document(...)` registers a file and returns its `storage_path`; **then** the app uploads to that path
  - `patient_documents(patient_id)`: clinicians see everything (logged); reception sees administrative kinds only
  - `log_document_open(id)`: call it before opening a file
- **Signed notes are permanent.** Corrections are addenda (`amends_note_id`). The database sets `signed_at`.
- **Documents are never changed or deleted.** Storage bucket `patient-files` is private. Uploads are allowed only to registered paths; reception can open administrative kinds only. Bucket `receipts` holds expense slips.
- **Billing**, as in EDRAM: gap-free numbers from the hidden `counters` table; issued invoices frozen; void with a reason (blocked while payments or claims exist); payments and claims only on issued invoices; totals and VAT calculated by the database. A `medical_aid` invoice needs a membership of the same patient and an ICD-10 code on every line.
- **Logs:** `audit_log` records every change. Rows from clinical tables are flagged `clinical`, and admins see those only if they're also clinicians. `access_log` records every look at clinical information. Both are readable by admins only.
- **Never deleted:** patients (archive), medical aid memberships (end-date with `valid_to`), expenses (soft delete), documents, and files.

## 5. Tech stack

React 19, Vite, TypeScript (strict), React Router (**hash router**), `@supabase/supabase-js` v2 (PKCE), TanStack Query, react-hook-form + zod, jsPDF + autotable, fflate, vite-plugin-pwa, Vitest. Fonts: Sora (text) and Fraunces (headings), as on the website. Plain CSS with custom properties.

**Brand tokens** (from vitastar.co.za): navy `#0D2364` (main action), navy-deep `#071232` (top bar, sign-in), gold `#C09A67` (accent), gold-light `#EFE6D9`, paper `#FAFAF7`, ink `#1A2238`, line `#E2DED2`. Logo: `src/assets/logo.png` (256px from the website; ask for a higher-resolution one). Icons: `node scripts/make-icons.mjs`.

**Access-log noise:** every load of `patient_clinical_record` is logged, so its query has `staleTime` 60s and no refetch on window focus. Don't add refetches casually.

**Forms:** save errors are shown from the mutation's error state; wrap `mutateAsync` in `attempt()` (src/lib/attempt.ts) so a failed save never becomes an unhandled rejection.

**Gotchas carried over from EDRAM:** jsPDF can't draw the special spaces `Intl` uses in `en-ZA` amounts (use `plainSpaces`); inputs at 16px or more; `inputmode` for amounts and phones. **MFA re-checks** are keyed on the session's `aal`, not the token: the browser refreshes the token when you return from the authenticator app, and keying on the token restarted enrolment with a new QR code (fixed in 1.0.1; `e2e/phase0.cjs` guards it). **Also:** Supabase returns the MFA QR code as an unencoded SVG data URL; `safeSvgDataUrl()` re-encodes it. **Supabase refuses `DELETE`/`UPDATE` without `WHERE`** (safeupdate), even inside functions: use `where true` to mean every row. `db_tests.sql` checks every function for it, and the fake refuses a `WHERE`-less delete (migration `0008_icd10_import_fix.sql` fixed the ICD-10 import).

## 6. Repo layout

```
src/lib/            supabase, money, dates, phone, roles, idle, greeting (+ tests)
src/features/auth/  sign-in, MFA enrol/challenge, RequireAuth, StaffContext, idle sign-out
src/features/       dashboard, patients, billing, more (later: clinical, appointments, expenses, reports, settings, staff)
src/ui/             AppShell, Logo, Icon, Sheet, EmptyState, PageHeader, Field
src/styles/         tokens.css, base.css, app.css
supabase/migrations 0001_init.sql (schema and rules), 0002_grants.sql (exact rights for `authenticated`; nothing for anon)
supabase/tests      supabase_stub.sql (fake auth/storage; NEVER run on the real project), db_tests.sql
scripts/            db-test.sh, make-icons.mjs
e2e/phase0.cjs      headless walkthrough of sign-in and MFA against a fake Supabase, saves screenshots/
e2e/phase1.cjs      patients, medical aid, documents, settings, staff, as doctor and reception (uses e2e/fakeSupabase.cjs)
e2e/phase2.cjs      visits, clinical summary, notes, addenda, ICD-10, access log, and reception's limits
e2e/phase3.cjs      ICD-10 import, price list, cash and medical aid invoices, claims, payments, PDF, void, VAT
e2e/phase4.cjs      expenses, reports, export pack and backup (opens the ZIPs and checks their contents)
e2e/phase5.cjs      diary: booking, clash warning, check-in, registering a caller, cancel/delete, week view, hours
```

## 7. Setup (developer)

Step by step, with direct links to this project's Supabase screens (`qlvpqgqogldnaminjbtu`): **[SETUP.md](SETUP.md)**. The database goes in as one paste: `supabase/setup/all-migrations.sql` (generated by `npm run build:setup-sql`; `npm run test:db` checks it's up to date and passes every check), then `supabase/setup/add-first-staff.sql` (by email). From a phone, use `supabase/setup/run-from-github.sql` instead: ~20 lines that make the database download `all-migrations.sql` (pinned to a commit) with the `http` extension and EXECUTE it in one DO block (tested: EXECUTE of the whole file passes every check). **When migrations change, update the commit hash in that file** to the commit that last changed `all-migrations.sql`.


1. **Supabase:** project `qlvpqgqogldnaminjbtu`, on the free plan for now (Pro later). Auth: Email on, **sign-ups off**, **MFA (TOTP) enabled**. Site URL is the app's address. Add each staff user under Auth → Users.
2. **Database:** run the migrations in order (`0001_init.sql`, `0002_grants.sql`, `0003_patients_and_staff.sql`, `0004_billing.sql`, `0005_records.sql`, `0006_diary.sql`, `0007_mfa_switch.sql`, `0008_icd10_import_fix.sql`) in the SQL editor. Then add staff:
   ```sql
   insert into public.staff (user_id, display_name, role, is_admin, hpcsa_no) values
     ('<doctor-user-id>', 'Dr A.H. Narotam', 'clinician', true, '<HPCSA no>'),
     ('<developer-user-id>', 'Blue Monday Studios', 'reception', true, null);
   ```
   The developer is **not** a clinician, so it can't read clinical notes. Once the practice is set up, consider removing the developer's admin flag.
   After that, admins add further staff in the app (More → Staff → Add) using the email of a login created in Supabase.
3. **GitHub:** Settings → Pages → Source: GitHub Actions; custom domain. Variables: `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`.
4. **DNS:** CNAME `admin` → `bluemondaystudios.github.io`.
5. **Lost phone:** in the Supabase dashboard, remove the user's MFA factor (Auth → Users → user → factors) and revoke their sessions. They set up the authenticator again at next sign-in.

## 8. Security and law (general guidance, not legal advice)

- **POPIA:** health information is special personal information. Providers may process it for treatment (s32). The practice is the responsible party; Supabase is an operator (s21 agreement: its DPA). Report breaches (s22). No patient data in Git, logs, analytics or error trackers.
- **HPCSA record-keeping (Booklet 9):** generally at least 6 years after the last visit; for minors, until age 21; longer in some cases. Nothing is ever deleted. **[CONFIRM with the practice]**
- The browser only has the publishable key. `noindex`, `robots.txt` with `Disallow: /`, and `no-referrer`.

## 9. Phases

- **Phase 0 (done):** repo, CI, full schema and rules with database checks (88 after phase 1), sign-in with MFA, roles, idle sign-out, app shell. ✅ Staff can install the app, sign in with an authenticator code, and see an empty Today screen.
- **Phase 1 (done):** patient register with search (name, file no., ID or phone, any order), SA ID check (fills date of birth and sex), medical aid memberships (add, edit, mark as ended; add a scheme), documents (photo or PDF; photos compressed; reception limited to administrative kinds; opening is logged), Settings (admin edits, others read-only; VAT switch; prefixes lock once used), Staff (admin adds by login email, changes roles, removes access; nobody edits their own access). Migration `0003_patients_and_staff.sql`: `patients.search_text`, `add_staff()`, `staff_list()`, `prefixes_locked()`, prefix lock trigger. ✅ Reception registers a patient with a photo of their medical aid card, and finds them by name, ID or phone in under 5 seconds.
- **Phase 2 (done):** visits (any staff member starts one; "seen by" a clinician; Today lists today's visits), clinical record page (allergy banner, summary edit, notes newest first with addenda nested), note editor (links today's visit automatically, ICD-10 picker, save draft, sign with confirmation, delete own draft, addendum shows the original), clinical documents (same upload, clinical kinds for clinicians), access log screen for admins (all, or one patient's). No database change: it uses the functions from 0001. ICD-10: `src/lib/icd10.ts` has a starter list of common GP codes; any correctly formed code can be typed. **Importing the full SA ICD-10 MIT is still to do** (needed before medical aid billing in phase 3). ✅ The doctor writes and signs a note, attaches a lab result, and the access log shows who looked.
- **Phase 3 (done):** billing. Migration `0004_billing.sql`: `icd10_codes` (the SA ICD-10 MIT, imported by an admin in Settings from the Department of Health's CSV or .xlsx; read on the device by `src/lib/mit.ts`, columns found by name: ICD10_Code, WHO_Full_Desc, Valid_ICD10_ClinicalUse, Valid_ICD10_Primary, Gender), `billing_items` (price list, admin-managed), `visit_billing_codes()` (codes from a visit's signed notes, never note text), `invoice_code_problems()`, and `issue_invoice()` now requires the practice number and valid ICD-10 codes (main code first) for medical aid invoices once the MIT is imported. App: Billing list (tiles, filters, search), invoice editor (patient or medical aid, visit link fills codes, price list, ICD-10 picker searches the imported MIT, live subtotal/VAT/total), invoice screen (claims: record, status, rejection reason; payments by scheme or patient; "patient owes" shortfall; PDF share/download; duplicate; void), patient Account section, "Bill" on each visit. PDF says INVOICE or TAX INVOICE (VAT number, subtotal, VAT) from the practice's VAT setting at issue. **Still to check with the real file:** the importer is tested against a sample laid out like the DoH layout guide, not the genuine 2021 MIT (this session's network couldn't reach health.gov.za). Import it once in Settings and confirm the counts look right (roughly 40 000+ codes).
- **Phase 4 (done):** expenses (photo-first, practice categories, VAT on the slip, soft delete; any staff member), tax-year Reports (received from patients and medical aids, invoiced, outstanding at year end, VAT charged and on slips, expenses by category), the export pack (summary, invoices, payments, claims and expenses CSVs; invoice PDFs **without ICD-10 codes** via `hideDiagnoses`; receipts), and Backup (admins only; every table, invoice PDFs, receipts, optionally patient documents; clinical summaries and signed notes only when the admin is a clinician, logged as `export_clinical`), with a 30-day reminder on Today for admins. Migration `0005_records.sql`: `backup_restricted_data()`, `record_backup()`, access_log allows `export_clinical` with no patient. Expenses are online-only (no offline queue, unlike EDRAM).
- **Phase 5 (done):** appointments diary. Migration `0006_diary.sql`: diary hours and slot length in `practice_settings`; `check_in_appointment()` (patient arrived: starts the visit and links it in one step; needs a registered patient); past or attended bookings can't be deleted (cancel or no-show instead). App: Diary tab (day view by slot with tap-to-book, week view, clinician filter), booking form (registered patient or new caller, length, type, clinician, reason, source, overlap warning), appointment sheet (Arrived, register a caller (prefilled, booking moves to the new file), WhatsApp reminder, call, change, no-show, cancel, delete if future), Today's appointments with "Mark arrived", upcoming appointments on the patient page, diary hours in Settings. Phone tabs: Today, Diary, +, Patients, More (Billing under More); the laptop rail shows all.
- **Phase 6 (confirm first):** importing from Sage, a website booking form, and chronic-patient recall reminders.

## 10. Working conventions

Same as EDRAM: work on a feature branch; open a PR and merge only when the developer asks. Before pushing: `npm test`, `npm run typecheck`, `npm run test:db` (local Postgres 16), and screenshots at 390×844 and 1366×768 (`node e2e/phase0.cjs` against `vite preview`). Send the developer screenshots of new screens. Keep secrets out of chat, the repo and logs; ask for credentials through the secure form.

## 11. Open questions for the practice

1. What's in Sage today (patients, accounts, opening balances) that needs importing?
2. How do they submit claims today, and which tariff codes do they use most?
3. Who will use the system (doctor, nurse, reception, a practice manager)?
4. When to move from the free plan to Supabase Pro (in the practice's name).
5. The file and invoice prefixes.
6. Practice number (BHF/PCNS), the doctor's HPCSA number, and bank details for invoices.
7. A higher-resolution logo.

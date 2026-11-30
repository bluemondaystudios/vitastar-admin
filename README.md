# Vitastar Records

Patient records, billing and practice records for Vitastar Medical Centre. It's an installable web app (PWA) backed by Supabase. Built by Blue Monday Studios.

The full specification and decisions are in [`CLAUDE.md`](CLAUDE.md). **Setting it up:** [`SETUP.md`](SETUP.md).

## Run it locally

```bash
npm ci
cp .env.example .env.local      # fill in the Supabase URL and publishable key
npm run dev
```

## Checks

```bash
npm run typecheck
npm test                        # unit tests (Vitest)
npm run test:db                 # database rules on a throwaway PostgreSQL 16 (uses PGHOST, PGUSER, PGPASSWORD)
```

`npm run test:db` must end with `ALL TESTS PASSED`. It uses a fake stand-in for Supabase's auth and storage, so **never** point it at the real project.

## What's protected, in plain words

- Only staff can get in, and only with their password **plus** a code from an authenticator app.
- Reception staff never see clinical notes or clinical documents; the doctor and nurses do.
- Every time someone opens a patient's clinical record or a document, it's logged.
- Signed notes, documents, patients and issued invoices can't be deleted or quietly changed.

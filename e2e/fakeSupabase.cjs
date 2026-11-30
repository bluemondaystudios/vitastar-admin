// An in-memory stand-in for the parts of Supabase the app uses (auth with MFA, PostgREST tables, RPCs, storage),
// for clicking through the UI in a headless browser without a real project. It mirrors the database rules
// closely enough for UI testing; the real rules are tested by supabase/tests/db_tests.sql. Never used by the app.

const crypto = require('node:crypto');

const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');

function createFakeSupabase({ today, as = 'doctor' }) {
  const people = {
    doctor: { id: '00000000-0000-0000-0000-00000000000d', email: 'doctor@example.com', display_name: 'Dr A.H. Narotam', role: 'clinician', is_admin: true },
    reception: { id: '00000000-0000-0000-0000-00000000000c', email: 'reception@example.com', display_name: 'Lindiwe Khumalo', role: 'reception', is_admin: false },
  };
  const me = people[as];
  const ts = '2026-11-01T08:00:00Z';
  const now = () => new Date().toISOString();
  const uuid = () => crypto.randomUUID();
  class DbError extends Error { constructor(message, status = 400, code = 'P0001') { super(message); this.status = status; this.code = code; } }

  const db = {
    practice_settings: [{
      id: 1, practice_name: 'Vitastar Medical Centre', legal_name: null, practice_no: null, registration_no: null,
      address: 'K90 Centre, Suite N5B, Cnr North Rand & Rondebult Rd, Jansen Park, Boksburg, 1459', phone: '010 500 0323', alt_phone: '081 027 2523',
      email: 'info@vitastar.co.za', bank_name: null, account_name: null, account_no: null, branch_code: null, account_type: null,
      vat_registered: false, vat_no: null, vat_rate_bp: 1500, file_prefix: 'VS-', invoice_prefix: 'INV-', payment_terms_days: 30,
      invoice_footer: 'Thank you for choosing Vitastar Medical Centre.', financial_year_start_month: 3, idle_sign_out_minutes: 15, last_backup_at: null, updated_at: ts,
    }],
    schemes: ['Affinity Health', 'Bestmed', 'Bonitas', 'Discovery Health', 'Kaelo', 'Sizwe Hosmed'].map((name) => ({ id: uuid(), name, active: true })),
    patients: [],
    medical_aid_memberships: [],
    documents: [],
    access_log: [],
    encounters: [],
    clinical_notes: [],
    patient_clinical: [],
    staff: Object.values(people).map((p) => ({ user_id: p.id, display_name: p.display_name, role: p.role, is_admin: p.is_admin, hpcsa_no: null, active: true, email: p.email })),
  };
  const logins = { 'sister@example.com': uuid() }; // a login that exists but isn't staff yet
  let fileCounter = 0;
  const storage = new Map();
  const isClinicalKind = (k) => !['id_document', 'medical_aid_card', 'consent_form', 'other_admin'].includes(k);
  const searchText = (p) => [p.first_name, p.last_name, p.preferred_name, p.file_no, p.id_number, p.passport_no,
    ...[p.phone, p.alt_phone].map((v) => (v || '').replace(/\D/g, '').replace(/^27(\d{9})$/, '0$1'))].map((v) => v ?? '').join(' ').toLowerCase();

  const defaults = {
    patients: () => ({ id: uuid(), preferred_name: null, id_number: null, passport_no: null, date_of_birth: null, sex: null, phone: null, alt_phone: null, email: null,
      address: null, language: null, next_of_kin_name: null, next_of_kin_phone: null, next_of_kin_relationship: null, admin_notes: null, archived: false, created_at: now(), updated_at: now() }),
    medical_aid_memberships: () => ({ id: uuid(), plan: null, dependant_code: null, is_main_member: true, main_member_name: null, main_member_id_number: null, main_member_phone: null, valid_from: null, valid_to: null, created_at: now(), updated_at: now() }),
    schemes: () => ({ id: uuid(), active: true }),
    encounters: () => ({ id: uuid(), seen_at: now(), kind: 'in_person', reason: null, clinician_id: null, created_at: now(), updated_at: now() }),
  };

  function beforeInsert(table, row) {
    if (table === 'patients') {
      if (row.id_number && db.patients.some((p) => p.id_number === row.id_number)) throw new DbError('duplicate key value violates unique constraint "patients_id_number_key"', 409, '23505');
      fileCounter += 1;
      row.file_no = db.practice_settings[0].file_prefix + String(fileCounter).padStart(5, '0');
    }
    if (table === 'schemes' && db.schemes.some((s) => s.name === row.name)) throw new DbError('duplicate key value violates unique constraint "schemes_name_key"', 409, '23505');
  }
  function afterWrite(table, row) {
    if (table === 'patients') row.search_text = searchText(row);
  }

  // ---- query parsing ----
  function parseFilters(params) {
    const filters = [];
    for (const [k, v] of params) {
      if (['select', 'order', 'limit', 'offset', 'columns'].includes(k)) continue;
      const dot = v.indexOf('.');
      const op = v.slice(0, dot); const val = v.slice(dot + 1);
      filters.push((row) => {
        const x = row[k];
        switch (op) {
          case 'eq': return String(x) === val;
          case 'is': return val === 'null' ? x == null : String(x) === val;
          case 'gte': return String(x) >= val;
          case 'lt': return String(x) < val;
          case 'ilike': {
            const re = new RegExp('^' + val.split('%').map((s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('.*') + '$', 'i');
            return re.test(String(x ?? ''));
          }
          default: throw new DbError(`fake: unsupported operator ${op}`);
        }
      });
    }
    return filters;
  }
  function applyOrder(rows, order) {
    if (!order) return rows;
    const keys = order.split(',').map((o) => { const [col, ...mods] = o.split('.'); return { col, desc: mods.includes('desc'), nullsFirst: mods.includes('nullsfirst') }; });
    return [...rows].sort((a, b) => {
      for (const { col, desc, nullsFirst } of keys) {
        const x = a[col], y = b[col];
        if (x == null && y == null) continue;
        if (x == null) return nullsFirst ? -1 : 1;
        if (y == null) return nullsFirst ? 1 : -1;
        if (x < y) return desc ? 1 : -1;
        if (x > y) return desc ? -1 : 1;
      }
      return 0;
    });
  }
  const pick = (row, select) => {
    if (!select) return { ...row };
    const embed = /patients\(([^)]*)\)/.exec(select);
    const cols = select.replace(/,?patients\([^)]*\)/, '').split(',').filter(Boolean);
    const out = cols.includes('*') ? { ...row } : {};
    if (!cols.includes('*')) for (const c of cols) out[c] = row[c];
    if (embed) {
      const p = db.patients.find((x) => x.id === row.patient_id);
      out.patients = p ? Object.fromEntries(embed[1].split(',').map((c) => [c, p[c]])) : null;
    }
    return out;
  };

  const clinicianOnly = () => { if (me.role !== 'clinician') throw new DbError('Not allowed: clinical information is for clinicians only'); };
  const authorName = (id) => db.staff.find((s) => s.user_id === id)?.display_name ?? null;
  let logId = 0;
  const log = (patient_id, action, detail = null) => db.access_log.push({ id: ++logId, at: now(), actor: me.id, patient_id, action, detail });

  const rpc = {
    patient_clinical_record: ({ p_patient_id }) => {
      clinicianOnly();
      log(p_patient_id, 'view_clinical_record');
      const notes = db.clinical_notes
        .filter((n) => n.patient_id === p_patient_id && (n.signed_at || n.author === me.id))
        .sort((a, b) => (a.created_at < b.created_at ? 1 : -1))
        .map((n) => ({ ...n, author_name: authorName(n.author) }));
      return { summary: db.patient_clinical.find((c) => c.patient_id === p_patient_id) ?? null, notes };
    },
    save_clinical_summary: ({ p_patient_id, p_allergies, p_chronic_conditions, p_current_medication }) => {
      clinicianOnly();
      const blank = (v) => (v && v.trim() ? v.trim() : null);
      const row = { patient_id: p_patient_id, allergies: blank(p_allergies), chronic_conditions: blank(p_chronic_conditions), current_medication: blank(p_current_medication), updated_at: now() };
      db.patient_clinical = db.patient_clinical.filter((c) => c.patient_id !== p_patient_id).concat(row);
      return null;
    },
    save_note: ({ p_note_id, p_patient_id, p_encounter_id, p_body, p_icd10_codes, p_amends_note_id }) => {
      clinicianOnly();
      if (p_note_id) {
        const n = db.clinical_notes.find((x) => x.id === p_note_id);
        if (!n || n.author !== me.id) throw new DbError('Only the author can edit a draft note');
        if (n.signed_at) throw new DbError('A signed note cannot be changed or deleted. Add an addendum instead.');
        Object.assign(n, { encounter_id: p_encounter_id, amends_note_id: p_amends_note_id, body: p_body ?? '', icd10_codes: p_icd10_codes ?? [], updated_at: now() });
        return { ...n };
      }
      const n = { id: uuid(), patient_id: p_patient_id, encounter_id: p_encounter_id, amends_note_id: p_amends_note_id ?? null, body: p_body ?? '', icd10_codes: p_icd10_codes ?? [], author: me.id, created_at: now(), updated_at: now(), signed_at: null };
      db.clinical_notes.push(n);
      return { ...n };
    },
    sign_note: ({ p_note_id }) => {
      clinicianOnly();
      const n = db.clinical_notes.find((x) => x.id === p_note_id);
      if (!n || n.author !== me.id) throw new DbError('Only the author can sign a note');
      if (n.signed_at) throw new DbError('A signed note cannot be changed or deleted. Add an addendum instead.');
      if (!n.body.trim()) throw new DbError('An empty note cannot be signed');
      n.signed_at = now();
      return { ...n };
    },
    delete_draft_note: ({ p_note_id }) => {
      clinicianOnly();
      const n = db.clinical_notes.find((x) => x.id === p_note_id);
      if (!n || n.author !== me.id) throw new DbError('Only the author can delete a draft note');
      if (n.signed_at) throw new DbError('A signed note cannot be changed or deleted. Add an addendum instead.');
      db.clinical_notes = db.clinical_notes.filter((x) => x !== n);
      return null;
    },
    whoami: () => [{ display_name: me.display_name, role: me.role, is_admin: me.is_admin, mfa_ok: true }],
    prefixes_locked: () => [{ file_prefix_locked: fileCounter > 0, invoice_prefix_locked: false }],
    staff_list: () => db.staff.map((s) => ({ ...s, email: me.is_admin ? s.email : null, is_me: s.user_id === me.id })),
    add_staff: ({ p_email, p_display_name, p_role, p_is_admin, p_hpcsa_no }) => {
      if (!me.is_admin) throw new DbError('Not allowed: only an admin can add staff');
      const email = p_email.trim().toLowerCase();
      const id = logins[email];
      if (!id) throw new DbError(`There's no login for ${p_email.trim()} yet. Create it in Supabase (Authentication → Users) first, then add them here.`);
      if (db.staff.some((s) => s.user_id === id)) throw new DbError(`${p_email.trim()} is already on the staff list`);
      const row = { user_id: id, display_name: p_display_name.trim(), role: p_role, is_admin: !!p_is_admin, hpcsa_no: p_hpcsa_no, active: true, email };
      db.staff.push(row);
      return row;
    },
    patient_documents: ({ p_patient_id }) => {
      const docs = db.documents.filter((d) => d.patient_id === p_patient_id && (me.role === 'clinician' || !isClinicalKind(d.kind)));
      if (me.role === 'clinician') log(p_patient_id, 'view_documents');
      return [...docs].sort((a, b) => (a.uploaded_at < b.uploaded_at ? 1 : -1));
    },
    add_document: (a) => {
      if (isClinicalKind(a.p_kind) && me.role !== 'clinician') throw new DbError('Not allowed: only clinicians can add clinical documents');
      const doc = { id: a.p_id, patient_id: a.p_patient_id, encounter_id: a.p_encounter_id, kind: a.p_kind, title: a.p_title, document_date: a.p_document_date,
        storage_path: `${a.p_patient_id}/${a.p_id}.${a.p_extension}`, mime_type: a.p_mime_type, size_bytes: a.p_size_bytes, uploaded_by: me.id, uploaded_at: now() };
      db.documents.push(doc);
      return doc;
    },
    log_document_open: ({ p_document_id }) => {
      const d = db.documents.find((x) => x.id === p_document_id);
      if (!d) throw new DbError('Document not found');
      log(d.patient_id, 'open_document', d.title);
      return null;
    },
  };

  function session(aal) {
    const exp = Math.floor(Date.now() / 1000) + 3600;
    const amr = aal === 'aal2' ? [{ method: 'totp', timestamp: exp - 10 }, { method: 'password', timestamp: exp - 60 }] : [{ method: 'password', timestamp: exp - 60 }];
    const jwt = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: me.id, aal, amr, exp, role: 'authenticated', session_id: 's1', aud: 'authenticated', iss: 'fake', iat: exp - 3600 })}.sig`;
    return { access_token: jwt, token_type: 'bearer', expires_in: 3600, expires_at: exp, refresh_token: 'r' + aal, user: user() };
  }
  let verified = false;
  const user = () => ({ id: me.id, email: me.email, aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {}, created_at: ts,
    factors: [{ id: 'f1', factor_type: 'totp', status: 'verified', friendly_name: 'Vitastar Records', created_at: ts, updated_at: ts }] });

  function handle({ method, url, headers, body, bodyBuffer }) {
    const u = new URL(url);
    const path = u.pathname;
    const json = (status, data) => ({ status, body: data === undefined ? '' : JSON.stringify(data) });
    try {
      // ---- Storage ----
      const signPost = /^\/storage\/v1\/object\/sign\/([^/]+)\/(.+)$/.exec(path);
      if (method === 'POST' && signPost) {
        const key = `${signPost[1]}/${decodeURIComponent(signPost[2])}`;
        if (!storage.has(key)) return json(400, { statusCode: '404', error: 'not_found', message: 'Object not found' });
        return json(200, { signedURL: `/object/sign/${signPost[1]}/${signPost[2]}?token=fake` });
      }
      if (method === 'GET' && signPost) {
        const obj = storage.get(`${signPost[1]}/${decodeURIComponent(signPost[2])}`);
        if (!obj) return json(404, { message: 'Object not found' });
        return { status: 200, body: obj.bytes, contentType: obj.contentType };
      }
      const upload = /^\/storage\/v1\/object\/([^/]+)\/(.+)$/.exec(path);
      if ((method === 'POST' || method === 'PUT') && upload) {
        const key = `${upload[1]}/${decodeURIComponent(upload[2])}`;
        if (storage.has(key)) return json(400, { statusCode: '409', error: 'Duplicate', message: 'The resource already exists' });
        if (upload[1] === 'patient-files' && !db.documents.some((d) => d.storage_path === key.slice('patient-files/'.length))) {
          return json(400, { statusCode: '403', error: 'Unauthorized', message: 'new row violates row-level security policy' });
        }
        let bytes = bodyBuffer ?? Buffer.from(body ?? '');
        let contentType = headers['content-type'] || 'application/octet-stream';
        const boundary = /multipart\/form-data;\s*boundary=(.+)$/.exec(contentType)?.[1];
        if (boundary) {
          // supabase-js sends a Blob as multipart form data: keep just the file part
          const parts = bytes.toString('latin1').split('--' + boundary);
          const file = parts.find((p) => /filename=|Content-Type:/i.test(p.slice(0, p.indexOf('\r\n\r\n'))) && !/name="cacheControl"/.test(p));
          if (file) {
            const headEnd = file.indexOf('\r\n\r\n');
            contentType = /Content-Type:\s*([^\r\n]+)/i.exec(file.slice(0, headEnd))?.[1] ?? 'application/octet-stream';
            bytes = Buffer.from(file.slice(headEnd + 4, file.length - 2), 'latin1');
          }
        }
        storage.set(key, { bytes, contentType });
        return json(200, { Key: key, Id: uuid() });
      }

      // ---- Auth (password, then TOTP code 123456) ----
      if (path === '/auth/v1/token') return json(200, session(u.searchParams.get('grant_type') === 'refresh_token' && verified ? 'aal2' : 'aal1'));
      if (path === '/auth/v1/user') return json(200, user());
      if (path === '/auth/v1/factors/f1/challenge') return json(200, { id: 'c1', type: 'totp', expires_at: Math.floor(Date.now() / 1000) + 300 });
      if (path === '/auth/v1/factors/f1/verify') {
        if (JSON.parse(body || '{}').code !== '123456') return json(422, { code: 'mfa_verification_failed', msg: 'Invalid TOTP code entered' });
        verified = true;
        return json(200, session('aal2'));
      }
      if (path === '/auth/v1/logout') return json(204);
      if (!path.startsWith('/rest/v1/')) return json(404, { message: 'fake: not found' });

      // ---- PostgREST ----
      const name = path.slice('/rest/v1/'.length);
      const single = (headers.accept || '').includes('vnd.pgrst.object');
      const finish = (rows, select) => {
        const out = rows.map((r) => pick(r, select));
        if (single) {
          if (out.length !== 1) return json(406, { code: 'PGRST116', message: 'JSON object requested, multiple (or no) rows returned' });
          return json(200, out[0]);
        }
        return json(200, out);
      };
      if (name.startsWith('rpc/')) {
        const fn = rpc[name.slice(4)];
        if (!fn) return json(404, { message: `fake: no rpc ${name}` });
        return json(200, fn(body ? JSON.parse(body) : {}));
      }
      if (!db[name]) return json(404, { message: `fake: no table ${name}` });
      const filters = parseFilters(u.searchParams);
      const select = u.searchParams.get('select');
      if (method === 'HEAD') {
        const n = db[name].filter((r) => filters.every((f) => f(r))).length;
        return { status: 200, body: '', headers: { 'content-range': `0-${Math.max(0, n - 1)}/${n}` } };
      }
      if (method === 'GET') {
        if (name === 'access_log' && !me.is_admin) return finish([], select);
        let rows = db[name].filter((r) => filters.every((f) => f(r)));
        rows = applyOrder(rows, u.searchParams.get('order'));
        const limit = u.searchParams.get('limit');
        rows = rows.slice(0, limit ? Number(limit) : undefined);
        return finish(rows, select);
      }
      if (method === 'POST') {
        const input = JSON.parse(body);
        const created = (Array.isArray(input) ? input : [input]).map((r) => {
          const row = { ...(defaults[name]?.() ?? {}), ...r };
          beforeInsert(name, row);
          afterWrite(name, row);
          db[name].push(row);
          return row;
        });
        return finish(created, select);
      }
      if (method === 'PATCH') {
        const patch = JSON.parse(body);
        if (name === 'practice_settings' && !me.is_admin) return finish([], select);
        if (name === 'staff' && !me.is_admin) return finish([], select);
        const rows = db[name].filter((r) => filters.every((f) => f(r)));
        rows.forEach((r) => {
          Object.assign(r, patch, 'updated_at' in r ? { updated_at: now() } : {});
          afterWrite(name, r);
        });
        return finish(rows, select);
      }
      return json(405, { message: 'fake: method not allowed' });
    } catch (err) {
      return json(err.status ?? 400, { message: err.message, code: err.code ?? 'P0001' });
    }
  }

  return { handle, db, storage };
}

module.exports = { createFakeSupabase };

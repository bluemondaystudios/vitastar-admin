import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { requireSupabase } from './supabase';
import { searchTerms } from './search';
import { compressPhoto } from './images';
import { extensionFor, MAX_UPLOAD_BYTES } from './documentKinds';
import type { AccessLogEntry, ClinicalNote, ClinicalRecord, DocumentKind, Encounter, Membership, Patient, PatientDocument, PracticeSettings, Scheme, StaffMember } from './types';
import type { StaffRole } from './roles';

const PATIENT_COLUMNS =
  'id,file_no,first_name,last_name,preferred_name,id_number,passport_no,date_of_birth,sex,phone,alt_phone,email,address,language,next_of_kin_name,next_of_kin_phone,next_of_kin_relationship,admin_notes,archived,created_at,updated_at';

// ---------------------------------------------------------------------------
// Patients
// ---------------------------------------------------------------------------

/** Search patients (every typed word must match), or the most recently updated ones when nothing is typed. */
export function usePatientSearch(text: string, { archived = false, limit = 50 } = {}) {
  const terms = searchTerms(text);
  return useQuery({
    queryKey: ['patients', 'search', terms, archived, limit],
    placeholderData: (prev) => prev,
    queryFn: async () => {
      let q = requireSupabase().from('patients').select(PATIENT_COLUMNS).eq('archived', archived);
      for (const t of terms) q = q.ilike('search_text', `%${t}%`);
      const { data, error } = await q.order('updated_at', { ascending: false }).limit(limit);
      if (error) throw error;
      return data as Patient[];
    },
  });
}

export function useArchivedCount() {
  return useQuery({
    queryKey: ['patients', 'archived-count'],
    queryFn: async () => {
      const { count, error } = await requireSupabase().from('patients').select('id', { count: 'exact', head: true }).eq('archived', true);
      if (error) throw error;
      return count ?? 0;
    },
  });
}

export function usePatient(id: string | undefined) {
  return useQuery({
    queryKey: ['patients', 'one', id],
    enabled: !!id,
    queryFn: async () => {
      const { data, error } = await requireSupabase().from('patients').select(PATIENT_COLUMNS).eq('id', id!).single();
      if (error) throw error;
      return data as Patient;
    },
  });
}

export type PatientInput = Omit<Patient, 'id' | 'file_no' | 'archived' | 'created_at' | 'updated_at'>;

export function useSavePatient() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, ...values }: Partial<PatientInput> & { id?: string; archived?: boolean }) => {
      const sb = requireSupabase();
      const q = id ? sb.from('patients').update(values).eq('id', id) : sb.from('patients').insert(values);
      const { data, error } = await q.select(PATIENT_COLUMNS).single();
      if (error) throw error;
      return data as Patient;
    },
    onSuccess: (p) => {
      qc.setQueryData(['patients', 'one', p.id], p);
      void qc.invalidateQueries({ queryKey: ['patients'] });
    },
  });
}

// ---------------------------------------------------------------------------
// Medical aid
// ---------------------------------------------------------------------------

export function useSchemes() {
  return useQuery({
    queryKey: ['schemes'],
    staleTime: 5 * 60_000,
    queryFn: async () => {
      const { data, error } = await requireSupabase().from('schemes').select('id,name,active').order('name');
      if (error) throw error;
      return data as Scheme[];
    },
  });
}

export function useAddScheme() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (name: string) => {
      const { data, error } = await requireSupabase().from('schemes').insert({ name: name.trim() }).select('id,name,active').single();
      if (error) throw error;
      return data as Scheme;
    },
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['schemes'] }),
  });
}

export function useMemberships(patientId: string | undefined) {
  return useQuery({
    queryKey: ['memberships', patientId],
    enabled: !!patientId,
    queryFn: async () => {
      const { data, error } = await requireSupabase()
        .from('medical_aid_memberships')
        .select('*')
        .eq('patient_id', patientId!)
        .order('valid_to', { ascending: false, nullsFirst: true })
        .order('created_at', { ascending: false });
      if (error) throw error;
      return data as Membership[];
    },
  });
}

export type MembershipInput = Omit<Membership, 'id' | 'created_at'>;

export function useSaveMembership() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, ...values }: Partial<MembershipInput> & { id?: string; patient_id: string }) => {
      const sb = requireSupabase();
      const q = id ? sb.from('medical_aid_memberships').update(values).eq('id', id) : sb.from('medical_aid_memberships').insert(values);
      const { data, error } = await q.select('*').single();
      if (error) throw error;
      return data as Membership;
    },
    onSuccess: (m) => {
      void qc.invalidateQueries({ queryKey: ['memberships', m.patient_id] });
    },
  });
}

// ---------------------------------------------------------------------------
// Documents (registered with add_document(), then uploaded to the private bucket)
// ---------------------------------------------------------------------------

export function usePatientDocuments(patientId: string | undefined) {
  return useQuery({
    queryKey: ['documents', patientId],
    enabled: !!patientId,
    queryFn: async () => {
      const { data, error } = await requireSupabase().rpc('patient_documents', { p_patient_id: patientId });
      if (error) throw error;
      return data as PatientDocument[];
    },
  });
}

export interface UploadInput {
  patientId: string;
  kind: DocumentKind;
  title: string;
  documentDate: string | null;
  file: File;
}

/** Photos are compressed to JPEG; PDFs go up as they are. */
export async function prepareUpload(file: File): Promise<{ blob: Blob; mime: string }> {
  if (file.type.startsWith('image/')) {
    const blob = await compressPhoto(file);
    return { blob, mime: 'image/jpeg' };
  }
  if (file.type === 'application/pdf') {
    if (file.size > MAX_UPLOAD_BYTES) throw new Error('That PDF is larger than 15 MB. Scan it at a lower resolution and try again.');
    return { blob: file, mime: 'application/pdf' };
  }
  throw new Error('Choose a photo or a PDF.');
}

export function useUploadDocument() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ patientId, kind, title, documentDate, file }: UploadInput) => {
      const sb = requireSupabase();
      const { blob, mime } = await prepareUpload(file);
      const id = crypto.randomUUID();
      const { data, error } = await sb.rpc('add_document', {
        p_id: id, p_patient_id: patientId, p_encounter_id: null, p_kind: kind, p_title: title,
        p_document_date: documentDate, p_extension: extensionFor(mime), p_mime_type: mime, p_size_bytes: blob.size,
      });
      if (error) throw error;
      const doc = data as PatientDocument;
      const up = await sb.storage.from('patient-files').upload(doc.storage_path, blob, { contentType: mime, upsert: false });
      if (up.error) throw new Error(`The document was registered but the file didn't upload (${up.error.message}). Use "Upload again" on it.`);
      return doc;
    },
    onSettled: (_d, _e, v) => void qc.invalidateQueries({ queryKey: ['documents', v.patientId] }),
  });
}

/** Retry the file upload for a document whose upload failed earlier. */
export async function reuploadDocument(doc: PatientDocument, file: File) {
  const { blob, mime } = await prepareUpload(file);
  if (mime !== doc.mime_type) throw new Error(`Choose a ${doc.mime_type === 'application/pdf' ? 'PDF' : 'photo'}, like the original.`);
  const { error } = await requireSupabase().storage.from('patient-files').upload(doc.storage_path, blob, { contentType: mime, upsert: false });
  if (error) throw error;
}

/** Logs the access, then returns a short-lived link to the file (null if the file never finished uploading). */
export async function openDocumentUrl(doc: PatientDocument): Promise<string | null> {
  const sb = requireSupabase();
  const log = await sb.rpc('log_document_open', { p_document_id: doc.id });
  if (log.error) throw log.error;
  const { data, error } = await sb.storage.from('patient-files').createSignedUrl(doc.storage_path, 120);
  if (error) {
    if (/not found/i.test(error.message)) return null;
    throw error;
  }
  return data.signedUrl;
}

// ---------------------------------------------------------------------------
// Settings and staff
// ---------------------------------------------------------------------------

export function useSettings() {
  return useQuery({
    queryKey: ['settings'],
    queryFn: async () => {
      const { data, error } = await requireSupabase().from('practice_settings').select('*').single();
      if (error) throw error;
      return data as PracticeSettings;
    },
  });
}

export function usePrefixLocks() {
  return useQuery({
    queryKey: ['settings', 'prefix-locks'],
    queryFn: async () => {
      const { data, error } = await requireSupabase().rpc('prefixes_locked');
      if (error) throw error;
      const row = ((data as { file_prefix_locked: boolean; invoice_prefix_locked: boolean }[] | null) ?? [])[0];
      return row ?? { file_prefix_locked: true, invoice_prefix_locked: true };
    },
  });
}

export function useSaveSettings() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (values: Partial<PracticeSettings>) => {
      const { data, error } = await requireSupabase().from('practice_settings').update(values).eq('id', 1).select('*').single();
      if (error) throw error;
      return data as PracticeSettings;
    },
    onSuccess: (s) => {
      qc.setQueryData(['settings'], s);
      void qc.invalidateQueries({ queryKey: ['idle-minutes'] });
    },
  });
}

export function useStaffList() {
  return useQuery({
    queryKey: ['staff'],
    queryFn: async () => {
      const { data, error } = await requireSupabase().rpc('staff_list');
      if (error) throw error;
      return data as StaffMember[];
    },
  });
}

export function useAddStaff() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (v: { email: string; display_name: string; role: StaffRole; is_admin: boolean; hpcsa_no: string | null }) => {
      const { error } = await requireSupabase().rpc('add_staff', {
        p_email: v.email, p_display_name: v.display_name, p_role: v.role, p_is_admin: v.is_admin, p_hpcsa_no: v.hpcsa_no,
      });
      if (error) throw error;
    },
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['staff'] }),
  });
}

export function useUpdateStaff() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ user_id, ...values }: Partial<Pick<StaffMember, 'display_name' | 'role' | 'is_admin' | 'hpcsa_no' | 'active'>> & { user_id: string }) => {
      const { data, error } = await requireSupabase().from('staff').update(values).eq('user_id', user_id).select('user_id');
      if (error) throw error;
      if (!data || data.length === 0) throw new Error("That change wasn't saved: only an admin can change staff.");
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['staff'] });
      void qc.invalidateQueries({ queryKey: ['whoami'] });
    },
  });
}

// ---------------------------------------------------------------------------
// Visits (encounters): any staff member can record one; notes hang off them
// ---------------------------------------------------------------------------

export function useEncounters(patientId: string | undefined) {
  return useQuery({
    queryKey: ['encounters', patientId],
    enabled: !!patientId,
    queryFn: async () => {
      const { data, error } = await requireSupabase().from('encounters').select('*').eq('patient_id', patientId!).order('seen_at', { ascending: false });
      if (error) throw error;
      return data as Encounter[];
    },
  });
}

/** Today's visits across all patients, for the Today screen. */
export function useTodaysEncounters(dayStartIso: string, dayEndIso: string) {
  return useQuery({
    queryKey: ['encounters', 'today', dayStartIso],
    queryFn: async () => {
      const { data, error } = await requireSupabase()
        .from('encounters')
        .select('*,patients(first_name,last_name,preferred_name,file_no)')
        .gte('seen_at', dayStartIso)
        .lt('seen_at', dayEndIso)
        .order('seen_at', { ascending: false });
      if (error) throw error;
      return data as (Encounter & { patients: Pick<Patient, 'first_name' | 'last_name' | 'preferred_name' | 'file_no'> | null })[];
    },
  });
}

export function useSaveEncounter() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, ...values }: Partial<Omit<Encounter, 'created_at'>> & { patient_id: string }) => {
      const sb = requireSupabase();
      const q = id ? sb.from('encounters').update(values).eq('id', id) : sb.from('encounters').insert(values);
      const { data, error } = await q.select('*').single();
      if (error) throw error;
      return data as Encounter;
    },
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['encounters'] }),
  });
}

// ---------------------------------------------------------------------------
// Clinical record: clinicians only, through logged database functions
// ---------------------------------------------------------------------------

/** Opening the clinical record is logged in the access log (each load). */
export function useClinicalRecord(patientId: string | undefined, enabled = true) {
  return useQuery({
    queryKey: ['clinical', patientId],
    enabled: !!patientId && enabled,
    staleTime: 60_000,
    refetchOnWindowFocus: false, // every load is an access-log entry: don't add noise
    queryFn: async () => {
      const { data, error } = await requireSupabase().rpc('patient_clinical_record', { p_patient_id: patientId });
      if (error) throw error;
      return data as ClinicalRecord;
    },
  });
}

export function useSaveClinicalSummary() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (v: { patientId: string; allergies: string; chronic_conditions: string; current_medication: string }) => {
      const { error } = await requireSupabase().rpc('save_clinical_summary', {
        p_patient_id: v.patientId, p_allergies: v.allergies, p_chronic_conditions: v.chronic_conditions, p_current_medication: v.current_medication,
      });
      if (error) throw error;
    },
    onSuccess: (_d, v) => void qc.invalidateQueries({ queryKey: ['clinical', v.patientId] }),
  });
}

export interface NoteInput {
  noteId: string | null;
  patientId: string;
  encounterId: string | null;
  body: string;
  icd10: string[];
  amendsNoteId: string | null;
}

export function useSaveNote() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (v: NoteInput & { sign?: boolean }) => {
      const sb = requireSupabase();
      const { data, error } = await sb.rpc('save_note', {
        p_note_id: v.noteId, p_patient_id: v.patientId, p_encounter_id: v.encounterId, p_body: v.body, p_icd10_codes: v.icd10, p_amends_note_id: v.amendsNoteId,
      });
      if (error) throw error;
      let note = data as ClinicalNote;
      if (v.sign) {
        const signed = await sb.rpc('sign_note', { p_note_id: note.id });
        if (signed.error) throw signed.error;
        note = signed.data as ClinicalNote;
      }
      return note;
    },
    onSuccess: (_d, v) => void qc.invalidateQueries({ queryKey: ['clinical', v.patientId] }),
  });
}

export function useDeleteDraftNote() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (v: { noteId: string; patientId: string }) => {
      const { error } = await requireSupabase().rpc('delete_draft_note', { p_note_id: v.noteId });
      if (error) throw error;
    },
    onSuccess: (_d, v) => void qc.invalidateQueries({ queryKey: ['clinical', v.patientId] }),
  });
}

// ---------------------------------------------------------------------------
// Access log (admins): who looked at clinical information
// ---------------------------------------------------------------------------

export function useAccessLog(patientId?: string, limit = 200) {
  return useQuery({
    queryKey: ['access-log', patientId ?? 'all', limit],
    queryFn: async () => {
      let q = requireSupabase().from('access_log').select('id,at,actor,patient_id,action,detail,patients(first_name,last_name,file_no)');
      if (patientId) q = q.eq('patient_id', patientId);
      const { data, error } = await q.order('at', { ascending: false }).limit(limit);
      if (error) throw error;
      return data as unknown as AccessLogEntry[];
    },
  });
}

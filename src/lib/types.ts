import type { StaffRole } from './roles';

export interface Patient {
  id: string;
  file_no: string | null;
  first_name: string;
  last_name: string;
  preferred_name: string | null;
  id_number: string | null;
  passport_no: string | null;
  date_of_birth: string | null;
  sex: 'female' | 'male' | 'other' | null;
  phone: string | null;
  alt_phone: string | null;
  email: string | null;
  address: string | null;
  language: string | null;
  next_of_kin_name: string | null;
  next_of_kin_phone: string | null;
  next_of_kin_relationship: string | null;
  admin_notes: string | null;
  archived: boolean;
  created_at: string;
  updated_at: string;
}

export interface Scheme {
  id: string;
  name: string;
  active: boolean;
}

export interface Membership {
  id: string;
  patient_id: string;
  scheme_id: string;
  plan: string | null;
  member_no: string;
  dependant_code: string | null;
  is_main_member: boolean;
  main_member_name: string | null;
  main_member_id_number: string | null;
  main_member_phone: string | null;
  valid_from: string | null;
  valid_to: string | null;
  created_at: string;
}

export type DocumentKind =
  | 'id_document' | 'medical_aid_card' | 'consent_form' | 'other_admin'
  | 'lab_result' | 'referral_letter' | 'script' | 'scanned_note' | 'imaging' | 'sick_note' | 'other_clinical';

export interface PatientDocument {
  id: string;
  patient_id: string;
  encounter_id: string | null;
  kind: DocumentKind;
  title: string;
  document_date: string | null;
  storage_path: string;
  mime_type: string;
  size_bytes: number | null;
  uploaded_by: string;
  uploaded_at: string;
}

export interface PracticeSettings {
  id: 1;
  practice_name: string;
  legal_name: string | null;
  practice_no: string | null;
  registration_no: string | null;
  address: string;
  phone: string;
  alt_phone: string | null;
  email: string;
  bank_name: string | null;
  account_name: string | null;
  account_no: string | null;
  branch_code: string | null;
  account_type: string | null;
  vat_registered: boolean;
  vat_no: string | null;
  vat_rate_bp: number;
  file_prefix: string;
  invoice_prefix: string;
  payment_terms_days: number;
  invoice_footer: string | null;
  financial_year_start_month: number;
  idle_sign_out_minutes: number;
  last_backup_at: string | null;
  updated_at: string;
}

export interface StaffMember {
  user_id: string;
  display_name: string;
  role: StaffRole;
  is_admin: boolean;
  hpcsa_no: string | null;
  active: boolean;
  email: string | null;
  is_me: boolean;
}

export type EncounterKind = 'in_person' | 'virtual' | 'telephonic';

export interface Encounter {
  id: string;
  patient_id: string;
  seen_at: string;
  kind: EncounterKind;
  reason: string | null;
  clinician_id: string | null;
  created_at: string;
}

export interface ClinicalNote {
  id: string;
  patient_id: string;
  encounter_id: string | null;
  amends_note_id: string | null;
  body: string;
  icd10_codes: string[];
  author: string;
  author_name: string | null;
  created_at: string;
  updated_at: string;
  signed_at: string | null;
}

export interface ClinicalSummary {
  patient_id: string;
  allergies: string | null;
  chronic_conditions: string | null;
  current_medication: string | null;
  updated_at: string;
}

export interface ClinicalRecord {
  summary: ClinicalSummary | null;
  notes: ClinicalNote[];
}

export interface AccessLogEntry {
  id: number;
  at: string;
  actor: string;
  patient_id: string;
  action: 'view_clinical_record' | 'view_documents' | 'open_document';
  detail: string | null;
  patients: { first_name: string; last_name: string; file_no: string | null } | null;
}

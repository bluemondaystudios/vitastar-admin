// ICD-10 codes for notes and (later) invoice lines.
// COMMON_CODES is a starter list of frequent GP codes, to speed up picking. It is NOT the full
// South African ICD-10 MIT: any correctly formed code can be typed, and the practice should check
// codes against the current MIT (medical aids reject codes that aren't specific enough).

export interface Icd10Code {
  code: string;
  label: string;
}

export const COMMON_CODES: Icd10Code[] = [
  { code: 'I10', label: 'Essential (primary) hypertension' },
  { code: 'E11.9', label: 'Type 2 diabetes mellitus without complications' },
  { code: 'E10.9', label: 'Type 1 diabetes mellitus without complications' },
  { code: 'E78.5', label: 'Hyperlipidaemia, unspecified' },
  { code: 'E03.9', label: 'Hypothyroidism, unspecified' },
  { code: 'E66.9', label: 'Obesity, unspecified' },
  { code: 'J45.9', label: 'Asthma, unspecified' },
  { code: 'J44.9', label: 'Chronic obstructive pulmonary disease, unspecified' },
  { code: 'J06.9', label: 'Acute upper respiratory infection, unspecified' },
  { code: 'J02.9', label: 'Acute pharyngitis, unspecified' },
  { code: 'J03.9', label: 'Acute tonsillitis, unspecified' },
  { code: 'J01.9', label: 'Acute sinusitis, unspecified' },
  { code: 'J20.9', label: 'Acute bronchitis, unspecified' },
  { code: 'J18.9', label: 'Pneumonia, unspecified' },
  { code: 'J30.4', label: 'Allergic rhinitis, unspecified' },
  { code: 'J11.1', label: 'Influenza with other respiratory manifestations, virus not identified' },
  { code: 'U07.1', label: 'COVID-19, virus identified' },
  { code: 'H10.9', label: 'Conjunctivitis, unspecified' },
  { code: 'H66.9', label: 'Otitis media, unspecified' },
  { code: 'N39.0', label: 'Urinary tract infection, site not specified' },
  { code: 'A09.9', label: 'Gastroenteritis and colitis of unspecified origin' },
  { code: 'K21.9', label: 'Gastro-oesophageal reflux disease without oesophagitis' },
  { code: 'K29.7', label: 'Gastritis, unspecified' },
  { code: 'K30', label: 'Dyspepsia' },
  { code: 'R10.4', label: 'Other and unspecified abdominal pain' },
  { code: 'R05', label: 'Cough' },
  { code: 'R50.9', label: 'Fever, unspecified' },
  { code: 'R51', label: 'Headache' },
  { code: 'R42', label: 'Dizziness and giddiness' },
  { code: 'G43.9', label: 'Migraine, unspecified' },
  { code: 'M54.5', label: 'Low back pain' },
  { code: 'M54.2', label: 'Cervicalgia (neck pain)' },
  { code: 'S93.4', label: 'Sprain and strain of ankle' },
  { code: 'L30.9', label: 'Dermatitis, unspecified' },
  { code: 'L02.9', label: 'Cutaneous abscess, furuncle and carbuncle, unspecified' },
  { code: 'B35.9', label: 'Dermatophytosis, unspecified' },
  { code: 'F32.9', label: 'Depressive episode, unspecified' },
  { code: 'F41.1', label: 'Generalized anxiety disorder' },
  { code: 'F51.0', label: 'Nonorganic insomnia' },
  { code: 'D64.9', label: 'Anaemia, unspecified' },
  { code: 'I25.9', label: 'Chronic ischaemic heart disease, unspecified' },
  { code: 'I50.9', label: 'Heart failure, unspecified' },
  { code: 'B20', label: 'HIV disease resulting in infectious and parasitic diseases' },
  { code: 'N94.6', label: 'Dysmenorrhoea, unspecified' },
  { code: 'Z00.0', label: 'General medical examination' },
  { code: 'Z76.0', label: 'Issue of repeat prescription' },
  { code: 'Z02.7', label: 'Issue of medical certificate' },
  { code: 'Z30.0', label: 'General counselling and advice on contraception' },
];

/** Upper-cases and tidies a typed code: "e11 9" or "e119" → "E11.9". Returns null if it isn't shaped like an ICD-10 code. */
export function normaliseCode(input: string): string | null {
  const raw = input.toUpperCase().replace(/[\s.]/g, '');
  const m = /^([A-Z]\d{2})(\d{1,2})?([+*])?$/.exec(raw);
  if (!m) return null;
  return m[1] + (m[2] ? '.' + m[2] : '') + (m[3] ?? '');
}

/** Codes from the common list matching what's typed (by code or words), best first. */
export function searchCodes(input: string, limit = 8): Icd10Code[] {
  const q = input.trim().toLowerCase();
  if (!q) return [];
  const asCode = normaliseCode(q)?.toLowerCase();
  const words = q.split(/\s+/);
  const scored = COMMON_CODES.map((c) => {
    const code = c.code.toLowerCase();
    const label = c.label.toLowerCase();
    let score = 0;
    if (asCode && code === asCode) score = 100;
    else if (code.startsWith(q.replace(/\s/g, ''))) score = 50;
    else if (words.every((w) => label.includes(w))) score = 10 + (label.startsWith(words[0]!) ? 5 : 0);
    return { c, score };
  }).filter((s) => s.score > 0);
  return scored.sort((a, b) => b.score - a.score).slice(0, limit).map((s) => s.c);
}

export function codeLabel(code: string): string | undefined {
  return COMMON_CODES.find((c) => c.code === code)?.label;
}

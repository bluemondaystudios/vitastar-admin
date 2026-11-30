import { useNavigate, useParams } from 'react-router';
import { usePatient } from '../../lib/api';
import { friendlyError } from '../../lib/supabase';
import { patientName } from '../../lib/patientDisplay';
import { PageHeader } from '../../ui/PageHeader';
import { PatientForm } from './PatientForm';

export function NewPatientPage() {
  const navigate = useNavigate();
  return (
    <div className="page">
      <PageHeader title="New patient" back="/patients" sub="The file number is given when you save." />
      <PatientForm onSaved={(p) => navigate(`/patients/${p.id}`, { replace: true })} />
    </div>
  );
}

export function EditPatientPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const q = usePatient(id);
  if (q.isError) return <p className="alert alert-error">Couldn't load this patient. {friendlyError(q.error)}</p>;
  if (!q.data) return <div className="page" aria-busy="true" />;
  return (
    <div className="page">
      <PageHeader title={`Edit ${patientName(q.data)}`} back={`/patients/${q.data.id}`} sub={q.data.file_no} />
      <PatientForm patient={q.data} onSaved={(p) => navigate(`/patients/${p.id}`, { replace: true })} />
    </div>
  );
}

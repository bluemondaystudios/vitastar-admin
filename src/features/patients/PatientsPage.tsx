import { EmptyState } from '../../ui/EmptyState';

export function PatientsPage() {
  return (
    <div className="page">
      <div className="page-head">
        <h1>Patients</h1>
      </div>
      <EmptyState icon="users" title="No patients yet">
        The patient register arrives in the next update: register patients, their medical aid, and find anyone by name,
        ID number or phone.
      </EmptyState>
    </div>
  );
}

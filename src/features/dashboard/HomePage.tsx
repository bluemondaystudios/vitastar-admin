import { Link } from 'react-router';
import { useStaff } from '../auth/StaffContext';
import { EmptyState } from '../../ui/EmptyState';
import { Icon } from '../../ui/Icon';
import { formatDate, todayISO } from '../../lib/dates';
import { greeting, greetingName } from '../../lib/greeting';
import { usePatientSearch } from '../../lib/api';
import { ageSex, patientName } from '../../lib/patientDisplay';

export function HomePage() {
  const staff = useStaff();
  const first = greetingName(staff?.display_name ?? '');
  const recent = usePatientSearch('', { limit: 5 });
  const today = todayISO();

  return (
    <div className="page">
      <div className="page-head">
        <h1>
          {greeting(new Date().getHours())}
          {first ? `, ${first}` : ''}
        </h1>
        <p className="muted">{formatDate(today)}</p>
      </div>

      <div className="row-2">
        <Link to="/patients" className="btn btn-secondary"><Icon name="users" /> Find patient</Link>
        <Link to="/patients/new" className="btn btn-primary"><Icon name="plus" /> New patient</Link>
      </div>

      <section className="section">
        <h2>Recent patients</h2>
        {recent.data && recent.data.length === 0 ? (
          <EmptyState icon="users" title="No patients yet">
            Register your first patient with <strong>New patient</strong>. Today's appointments will also show here once the diary is set up.
          </EmptyState>
        ) : null}
        {recent.data && recent.data.length > 0 ? (
          <ul className="list card">
            {recent.data.map((p) => (
              <li key={p.id}>
                <Link to={`/patients/${p.id}`} className="list-row">
                  <span className="list-main">
                    <strong>{patientName(p)}</strong>
                    <span className="muted small">{[p.file_no, ageSex(p, today)].filter(Boolean).join(' · ')}</span>
                  </span>
                  <Icon name="chevron" className="muted" />
                </Link>
              </li>
            ))}
          </ul>
        ) : null}
      </section>
    </div>
  );
}

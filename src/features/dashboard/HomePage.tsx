import { Link } from 'react-router';
import { useStaff } from '../auth/StaffContext';
import { EmptyState } from '../../ui/EmptyState';
import { Icon } from '../../ui/Icon';
import { formatDate, localDayBounds, todayISO } from '../../lib/dates';
import { greeting, greetingName } from '../../lib/greeting';
import { usePatientSearch, useTodaysEncounters } from '../../lib/api';
import { ageSex, patientName } from '../../lib/patientDisplay';

export function HomePage() {
  const staff = useStaff();
  const first = greetingName(staff?.display_name ?? '');
  const recent = usePatientSearch('', { limit: 5 });
  const day = localDayBounds();
  const visits = useTodaysEncounters(day.start, day.end);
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

      {visits.data && visits.data.length > 0 ? (
        <section className="section">
          <h2>Today's visits ({visits.data.length})</h2>
          <ul className="list card">
            {visits.data.map((v) => (
              <li key={v.id}>
                <Link to={`/patients/${v.patient_id}`} className="list-row">
                  <span className="list-main">
                    <strong>{v.patients ? patientName(v.patients) : 'Patient'}</strong>
                    <span className="muted small">{[new Date(v.seen_at).toTimeString().slice(0, 5), v.reason].filter(Boolean).join(' · ')}</span>
                  </span>
                  <Icon name="chevron" className="muted" />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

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

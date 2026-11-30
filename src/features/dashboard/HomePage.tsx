import { useStaff } from '../auth/StaffContext';
import { EmptyState } from '../../ui/EmptyState';
import { formatDate, todayISO } from '../../lib/dates';
import { greeting, greetingName } from '../../lib/greeting';


export function HomePage() {
  const staff = useStaff();
  const first = greetingName(staff?.display_name ?? '');
  return (
    <div className="page">
      <div className="page-head">
        <h1>
          {greeting(new Date().getHours())}
          {first ? `, ${first}` : ''}
        </h1>
        <p className="muted">{formatDate(todayISO())}</p>
      </div>
      <EmptyState icon="clock" title="Nothing booked for today">
        Today's appointments and recently seen patients will show here once patients and the diary are set up.
      </EmptyState>
    </div>
  );
}

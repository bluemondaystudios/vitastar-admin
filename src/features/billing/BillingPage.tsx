import { EmptyState } from '../../ui/EmptyState';

export function BillingPage() {
  return (
    <div className="page">
      <div className="page-head">
        <h1>Billing</h1>
      </div>
      <EmptyState icon="invoice" title="No invoices yet">
        Invoices for cash and medical aid patients, payments and claims tracking will show here.
      </EmptyState>
    </div>
  );
}

import { createHashRouter, Navigate } from 'react-router';
import { AppShell } from './ui/AppShell';
import { RequireAuth } from './features/auth/RequireAuth';
import { SignInPage } from './features/auth/SignInPage';
import { HomePage } from './features/dashboard/HomePage';
import { PatientsPage } from './features/patients/PatientsPage';
import { BillingPage } from './features/billing/BillingPage';
import { MorePage } from './features/more/MorePage';
import { PatientDetail } from './features/patients/PatientDetail';
import { EditPatientPage, NewPatientPage } from './features/patients/PatientEditPages';
import { SettingsPage } from './features/settings/SettingsPage';
import { StaffPage } from './features/staff/StaffPage';

// Hash routes (#/patients) because GitHub Pages can't rewrite deep links to index.html.
export const router = createHashRouter([
  { path: '/sign-in', element: <SignInPage /> },
  {
    element: (
      <RequireAuth>
        <AppShell />
      </RequireAuth>
    ),
    children: [
      { index: true, element: <HomePage /> },
      { path: 'patients', element: <PatientsPage /> },
      { path: 'patients/new', element: <NewPatientPage /> },
      { path: 'patients/:id', element: <PatientDetail /> },
      { path: 'patients/:id/edit', element: <EditPatientPage /> },
      { path: 'settings', element: <SettingsPage /> },
      { path: 'staff', element: <StaffPage /> },
      { path: 'billing', element: <BillingPage /> },
      { path: 'more', element: <MorePage /> },
      { path: '*', element: <Navigate to="/" replace /> },
    ],
  },
]);

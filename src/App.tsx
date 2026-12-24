import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppShell } from './components/layout/AppShell';
import { DashboardPage } from './pages/DashboardPage';
import { KnowledgePage } from './pages/KnowledgePage';
import { ReceptionPage } from './pages/ReceptionPage';
import { EnquiriesPage } from './pages/EnquiriesPage';
import { AppointmentsPage } from './pages/AppointmentsPage';
import { EscalationsPage } from './pages/EscalationsPage';
import { RulesPage } from './pages/RulesPage';
import { ReportsPage } from './pages/ReportsPage';
import { SettingsPage } from './pages/SettingsPage';

export function App() {
  return (
    <BrowserRouter>
      <AppShell>
        <Routes>
          <Route path="/" element={<DashboardPage />} />
          <Route path="/knowledge" element={<KnowledgePage />} />
          <Route path="/reception" element={<ReceptionPage />} />
          <Route path="/enquiries" element={<EnquiriesPage />} />
          <Route path="/appointments" element={<AppointmentsPage />} />
          <Route path="/escalations" element={<EscalationsPage />} />
          <Route path="/rules" element={<RulesPage />} />
          <Route path="/reports" element={<ReportsPage />} />
          <Route path="/settings" element={<SettingsPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </AppShell>
    </BrowserRouter>
  );
}

export default App;

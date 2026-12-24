import { useRef, useState } from 'react';
import {
  Database,
  Download,
  RefreshCcw,
  Save,
  ShieldAlert,
  Upload,
} from 'lucide-react';
import { useVoiceDeskStore } from '../store/useVoiceDeskStore';
import { PERMISSIONS_MATRIX, ROLE_META, hasPermission } from '../lib/permissions';
import { triggerDownload } from '../lib/exports';
import type { BusinessSettings, ModuleKey, RoleKey } from '../types/models';
import {
  Badge,
  Button,
  Card,
  ConfirmDialog,
  Field,
  PageHeader,
  SimBadge,
  inputClass,
} from '../components/shared/UiPrimitives';

const MATRIX_MODULES: ModuleKey[] = [
  'dashboard',
  'knowledge',
  'reception',
  'enquiries',
  'appointments',
  'escalations',
  'rules',
  'reports',
  'settings',
];

export function SettingsPage() {
  const {
    settings,
    branches,
    activeRole,
    activityLog,
    updateSettings,
    setActiveRole,
    exportDatabaseJson,
    importDatabaseJson,
    resetDemoData,
    pushToast,
  } = useVoiceDeskStore();

  const canEdit = hasPermission(activeRole, 'settings', 'edit');

  const [tab, setTab] = useState<'profile' | 'roles' | 'preferences' | 'data'>('profile');
  const [companyName, setCompanyName] = useState(settings.companyName);
  const [phone, setPhone] = useState(settings.phone);
  const [email, setEmail] = useState(settings.email);
  const [address, setAddress] = useState(settings.address);
  const [gstNumber, setGstNumber] = useState(settings.gstNumber);
  const [operatingHoursNote, setOperatingHoursNote] = useState(settings.operatingHoursNote);
  const [defaultTaxPct, setDefaultTaxPct] = useState(String(settings.defaultTaxPct));
  const [threshold, setThreshold] = useState(String(settings.autoEscalationThreshold));
  const [dateFormat, setDateFormat] = useState<BusinessSettings['dateFormat']>(settings.dateFormat);
  const [theme, setTheme] = useState<BusinessSettings['theme']>(settings.theme);

  const [resetConfirmOpen, setResetConfirmOpen] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    updateSettings({
      companyName: companyName.trim() || settings.companyName,
      phone: phone.trim(),
      email: email.trim(),
      address: address.trim(),
      gstNumber: gstNumber.trim(),
      operatingHoursNote: operatingHoursNote.trim(),
      defaultTaxPct: Math.max(0, Math.min(28, Number(defaultTaxPct) || 0)),
      autoEscalationThreshold: Math.max(10, Math.min(90, Number(threshold) || 42)),
    });
    pushToast({ title: 'Business profile saved locally', variant: 'success' });
  };

  const handleSavePreferences = () => {
    updateSettings({ dateFormat, theme });
    pushToast({ title: 'Preferences updated', variant: 'success' });
  };

  const handleBackup = () => {
    const json = exportDatabaseJson();
    const blob = new Blob([json], { type: 'application/json' });
    triggerDownload(blob, `leo-voicedesk-backup-${new Date().toISOString().slice(0, 10)}.json`);
    pushToast({ title: 'JSON backup downloaded', variant: 'success' });
  };

  const handleRestoreFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    const res = importDatabaseJson(text);
    if (!res.ok) {
      pushToast({ title: 'Restore failed', description: res.error, variant: 'error' });
    } else {
      pushToast({ title: 'Backup restored successfully', variant: 'success' });
    }
    e.target.value = '';
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title="Settings & Administration"
        description="Configure business profile, demo role permissions, operating hours, appearance, and local JSON backup/restore."
        badge={<SimBadge label="Frontend Demo Controls" />}
      />

      <div className="flex flex-wrap gap-2 border-b border-[var(--border-color)] pb-2">
        {(
          [
            ['profile', 'Business Profile'],
            ['roles', 'Roles & Permissions'],
            ['preferences', 'Appearance & Formats'],
            ['data', 'Backup, Restore & Reset'],
          ] as const
        ).map(([key, label]) => (
          <Button
            key={key}
            size="sm"
            variant={tab === key ? 'navy' : 'secondary'}
            onClick={() => setTab(key)}
          >
            {label}
          </Button>
        ))}
      </div>

      {tab === 'profile' && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          <Card className="p-5 lg:col-span-2">
            <form onSubmit={handleSaveProfile} className="space-y-3">
              <h2 className="font-display text-sm font-bold">Business Profile & Operating Policy</h2>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <Field label="Company / Clinic Name">
                  <input value={companyName} onChange={(e) => setCompanyName(e.target.value)} disabled={!canEdit} className={inputClass} />
                </Field>
                <Field label="GSTIN (Demo Config)">
                  <input value={gstNumber} onChange={(e) => setGstNumber(e.target.value)} disabled={!canEdit} className={inputClass} />
                </Field>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <Field label="Reception Phone">
                  <input value={phone} onChange={(e) => setPhone(e.target.value)} disabled={!canEdit} className={inputClass} />
                </Field>
                <Field label="Desk Email (Fictional)">
                  <input value={email} onChange={(e) => setEmail(e.target.value)} disabled={!canEdit} className={inputClass} />
                </Field>
              </div>
              <Field label="Primary Address">
                <input value={address} onChange={(e) => setAddress(e.target.value)} disabled={!canEdit} className={inputClass} />
              </Field>
              <Field label="Operating Hours Note">
                <textarea rows={2} value={operatingHoursNote} onChange={(e) => setOperatingHoursNote(e.target.value)} disabled={!canEdit} className={inputClass} />
              </Field>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <Field label="Default Tax % (Demo)">
                  <input type="number" min={0} max={28} value={defaultTaxPct} onChange={(e) => setDefaultTaxPct(e.target.value)} disabled={!canEdit} className={inputClass} />
                </Field>
                <Field label="Auto-Escalation Score Threshold" hint="Scores below this suggest human review.">
                  <input type="number" min={10} max={90} value={threshold} onChange={(e) => setThreshold(e.target.value)} disabled={!canEdit} className={inputClass} />
                </Field>
              </div>
              {canEdit && (
                <div className="pt-2">
                  <Button variant="primary" type="submit">
                    <Save className="h-4 w-4" /> Save Profile Settings
                  </Button>
                </div>
              )}
            </form>
          </Card>

          <Card className="p-5 space-y-3">
            <h2 className="font-display text-sm font-bold">Configured Branches</h2>
            <div className="space-y-2.5 text-xs">
              {branches.map((b) => (
                <div key={b.id} className="rounded-lg border border-[var(--border-color)] p-3">
                  <div className="font-semibold">{b.name}</div>
                  <div className="text-[11px] text-[var(--text-muted)]">{b.address}</div>
                  <div className="mt-1 text-[11px] text-aqua-700 dark:text-aqua-300">{b.workingDays}</div>
                </div>
              ))}
            </div>
            <div className="border-t border-[var(--border-color)] pt-3">
              <div className="mb-1.5 text-xs font-semibold">Demo Holidays</div>
              <div className="space-y-1 text-[11px] text-[var(--text-secondary)]">
                {settings.holidays.map((h) => (
                  <div key={h.date} className="flex justify-between">
                    <span>{h.name}</span>
                    <span className="font-medium">{h.date}</span>
                  </div>
                ))}
              </div>
            </div>
          </Card>
        </div>
      )}

      {tab === 'roles' && (
        <Card className="p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-sm font-bold">Simulated Role Permissions Matrix</h2>
              <p className="text-xs text-[var(--text-muted)]">
                Frontend demo visibility controls only — not production-grade authentication or security.
              </p>
            </div>
            <select
              value={activeRole}
              onChange={(e) => setActiveRole(e.target.value as RoleKey)}
              aria-label="Active demo role"
              className={inputClass + ' w-auto text-xs'}
            >
              {(Object.keys(ROLE_META) as RoleKey[]).map((r) => (
                <option key={r} value={r}>Switch active role: {ROLE_META[r].label}</option>
              ))}
            </select>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[var(--border-color)] bg-[var(--bg-subtle)] text-[11px] uppercase">
                <tr>
                  <th className="px-3 py-2">Module</th>
                  {(Object.keys(ROLE_META) as RoleKey[]).map((r) => (
                    <th key={r} className="px-3 py-2">{ROLE_META[r].label}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-color)]">
                {MATRIX_MODULES.map((mod) => (
                  <tr key={mod}>
                    <td className="px-3 py-2 font-semibold capitalize">{mod}</td>
                    {(Object.keys(ROLE_META) as RoleKey[]).map((role) => (
                      <td key={role} className="px-3 py-2">
                        <div className="flex flex-wrap gap-1">
                          {PERMISSIONS_MATRIX[role][mod].map((act) => (
                            <Badge key={act} variant="aqua">{act}</Badge>
                          ))}
                        </div>
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {tab === 'preferences' && (
        <Card className="max-w-xl p-5 space-y-4">
          <h2 className="font-display text-sm font-bold">Appearance & Regional Formats</h2>
          <Field label="Theme">
            <select value={theme} onChange={(e) => setTheme(e.target.value as 'light' | 'dark')} className={inputClass}>
              <option value="light">Light (Navy, Aqua & Crisp White)</option>
              <option value="dark">Dark (Deep Navy & Bright Aqua)</option>
            </select>
          </Field>
          <Field label="Indian Date Display Format">
            <select value={dateFormat} onChange={(e) => setDateFormat(e.target.value as BusinessSettings['dateFormat'])} className={inputClass}>
              <option value="DD/MM/YYYY">DD/MM/YYYY (e.g. 24/12/2026)</option>
              <option value="DD MMM YYYY">DD MMM YYYY (e.g. 24 Dec 2026)</option>
              <option value="YYYY-MM-DD">YYYY-MM-DD (ISO)</option>
            </select>
          </Field>
          <Button variant="primary" onClick={handleSavePreferences}>
            <Save className="h-4 w-4" /> Apply Preferences
          </Button>
        </Card>
      )}

      {tab === 'data' && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <Card className="p-5 space-y-3">
            <div className="flex items-center gap-2 font-display text-sm font-bold">
              <Database className="h-4 w-4 text-aqua-600" />
              Local Persistence Backup & Restore
            </div>
            <p className="text-xs text-[var(--text-secondary)]">
              All records live exclusively in your browser’s <code>localStorage</code>. Export a validated schema JSON backup or restore an earlier snapshot.
            </p>
            <div className="flex flex-wrap gap-2 pt-1">
              <Button variant="primary" onClick={handleBackup}>
                <Download className="h-4 w-4" /> Download JSON Backup
              </Button>
              <Button variant="secondary" onClick={() => fileInputRef.current?.click()}>
                <Upload className="h-4 w-4" /> Restore JSON Backup
              </Button>
              <input
                ref={fileInputRef}
                type="file"
                accept="application/json"
                onChange={handleRestoreFile}
                className="hidden"
              />
            </div>
          </Card>

          <Card className="border-rose-200 p-5 space-y-3 dark:border-rose-500/30">
            <div className="flex items-center gap-2 font-display text-sm font-bold text-rose-700 dark:text-rose-400">
              <ShieldAlert className="h-4 w-4" />
              Reset Demo Data
            </div>
            <p className="text-xs text-[var(--text-secondary)]">
              Restores the initial fictional Kaveri Care & Wellness dataset with all linked calls, FAQs, rules, enquiries, appointments, and escalations.
            </p>
            <Button variant="danger" onClick={() => setResetConfirmOpen(true)}>
              <RefreshCcw className="h-4 w-4" /> Reset to Initial Seed
            </Button>
          </Card>

          <Card className="p-5 lg:col-span-2">
            <h3 className="mb-2 text-xs font-bold uppercase text-[var(--text-muted)]">
              Recent Audit Entries ({activityLog.length})
            </h3>
            <div className="max-h-48 overflow-y-auto divide-y divide-[var(--border-color)] text-xs">
              {activityLog.slice(0, 10).map((a) => (
                <div key={a.id} className="flex justify-between gap-2 py-2">
                  <span>
                    <strong>{a.entityRef}</strong> · {a.action} — {a.detail}
                  </span>
                  <span className="text-[11px] text-[var(--text-muted)] whitespace-nowrap">{a.actorName}</span>
                </div>
              ))}
            </div>
          </Card>
        </div>
      )}

      <ConfirmDialog
        open={resetConfirmOpen}
        onClose={() => setResetConfirmOpen(false)}
        onConfirm={() => {
          resetDemoData();
          pushToast({ title: 'Demo dataset restored to initial seed', variant: 'info' });
        }}
        title="Reset LEO VoiceDesk Demo Data?"
        message="This replaces your local changes with the original fictional seed data across all modules."
        confirmLabel="Yes, Reset Demo"
        danger
      />
    </div>
  );
}

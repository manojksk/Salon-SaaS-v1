import React, { useEffect, useState } from 'react';
import { Building2, Download, Plus, Save, Trash2, Users } from 'lucide-react';
import {
  Appointment,
  AttendanceRecord,
  BackbarProduct,
  Center,
  Client,
  Enquiry,
  ExpenseRecord,
  Invoice,
  MakeupBooking,
  MembershipPlan,
  OfferCode,
  OutreachLog,
  PayrollRecord,
  PnlLiability,
  Product,
  PurchaseOrder,
  RosterEntry,
  Salon,
  ServiceItem,
  StaffMember,
  StockEntry,
  StockMove,
  TeamUser,
  TenantRole,
} from '../types/salon';
import { auth } from '../lib/firebase';
import { createNewTenantWorkspace } from '../lib/seedData';
import {
  deleteTeamUser,
  saveTeamUser,
  updateSalonSettings,
} from '../lib/salonActions';

interface SettingsViewProps {
  uid: string;
  salon: Salon;
  salons: Salon[];
  centers: Center[];
  staff: StaffMember[];
  teamUsers: TeamUser[];
  services: ServiceItem[];
  clients: Client[];
  appointments: Appointment[];
  products: Product[];
  invoices: Invoice[];
  memberships: MembershipPlan[];
  offerCodes: OfferCode[];
  enquiries: Enquiry[];
  outreachLogs: OutreachLog[];
  attendance: AttendanceRecord[];
  rosters: RosterEntry[];
  makeupBookings: MakeupBooking[];
  backbarProducts: BackbarProduct[];
  stockMoves: StockMove[];
  purchaseOrders: PurchaseOrder[];
  stockEntries: StockEntry[];
  expenses: ExpenseRecord[];
  payrollRecords: PayrollRecord[];
  pnlLiabilities: PnlLiability[];
  onSelectSalon: (salonId: string) => void;
  onTenantCreated: (salonId: string) => void;
  onNotify: (msg: string) => void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  uid,
  salon,
  salons,
  centers,
  staff,
  teamUsers,
  services,
  clients,
  appointments,
  products,
  invoices,
  memberships,
  offerCodes,
  enquiries,
  outreachLogs,
  attendance,
  rosters,
  makeupBookings,
  backbarProducts,
  stockMoves,
  purchaseOrders,
  stockEntries,
  expenses,
  payrollRecords,
  pnlLiabilities,
  onSelectSalon,
  onTenantCreated,
  onNotify,
}) => {
  const [name, setName] = useState(salon.name);
  const [workingMonthStartDay, setWorkingMonthStartDay] = useState(salon.workingMonthStartDay ?? 11);
  const [inactiveDaysThreshold, setInactiveDaysThreshold] = useState(salon.inactiveDaysThreshold ?? 45);
  const [birthdayWindowDays, setBirthdayWindowDays] = useState(salon.birthdayWindowDays ?? 7);
  const [feeDeductionPct, setFeeDeductionPct] = useState(salon.feeDeductionPct ?? 4.7);
  const [savingSettings, setSavingSettings] = useState(false);

  // Team User form
  const [userName, setUserName] = useState('');
  const [userEmail, setUserEmail] = useState('');
  const [userRole, setUserRole] = useState<TenantRole>('manager');
  const [linkedStaffId, setLinkedStaffId] = useState('');
  const [savingUser, setSavingUser] = useState(false);

  // New Tenant form
  const [newSalonName, setNewSalonName] = useState('');
  const [newCenterName, setNewCenterName] = useState('');
  const [newCity, setNewCity] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [creatingTenant, setCreatingTenant] = useState(false);

  const [assistantStatus, setAssistantStatus] = useState<{ configured: boolean; model?: string } | null>(
    null
  );

  useEffect(() => {
    setName(salon.name);
    setWorkingMonthStartDay(salon.workingMonthStartDay ?? 11);
    setInactiveDaysThreshold(salon.inactiveDaysThreshold ?? 45);
    setBirthdayWindowDays(salon.birthdayWindowDays ?? 7);
    setFeeDeductionPct(salon.feeDeductionPct ?? 4.7);
  }, [salon]);

  useEffect(() => {
    fetch('/api/assistant/status')
      .then((r) => r.json())
      .then((d) => setAssistantStatus(d))
      .catch(() => setAssistantStatus({ configured: false }));
  }, []);

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSettings(true);
    try {
      await updateSalonSettings(salon.id, {
        name: name.trim() || salon.name,
        workingMonthStartDay,
        inactiveDaysThreshold,
        birthdayWindowDays,
        feeDeductionPct,
      });
      onNotify('Saved salon operational settings.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to save settings.');
    } finally {
      setSavingSettings(false);
    }
  };

  const handleAddUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userName.trim() || !userEmail.trim()) return;
    setSavingUser(true);
    try {
      await saveTeamUser(uid, salon.id, {
        name: userName.trim(),
        email: userEmail.trim(),
        role: userRole,
        active: true,
        linkedStaffId,
      });
      setUserName('');
      setUserEmail('');
      setLinkedStaffId('');
      onNotify(`Added ${userName.trim()} (${userRole}) to tenant access roster.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to save user.');
    } finally {
      setSavingUser(false);
    }
  };

  const handleCreateTenant = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSalonName.trim() || !auth.currentUser) return;
    setCreatingTenant(true);
    try {
      const createdId = await createNewTenantWorkspace(auth.currentUser, {
        salonName: newSalonName.trim(),
        centerName: newCenterName.trim() || 'Flagship Branch',
        city: newCity.trim() || 'Mumbai, MH',
        address: 'Main Studio Floor',
        phone: newPhone.trim() || '+91 98200 00000',
      });
      setNewSalonName('');
      setNewCenterName('');
      setNewCity('');
      setNewPhone('');
      onTenantCreated(createdId);
      onNotify(`Created and switched to tenant "${newSalonName.trim()}".`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to create tenant.');
    } finally {
      setCreatingTenant(false);
    }
  };

  const handleDownloadBackup = async () => {
    const exportedAt = new Date().toISOString();
    const payload = {
      exportedAt,
      salon,
      centers,
      staff,
      services,
      clients,
      appointments,
      products,
      invoices,
      memberships,
      offerCodes,
      enquiries,
      outreachLogs,
      attendance,
      rosters,
      makeupBookings,
      backbarProducts,
      stockMoves,
      purchaseOrders,
      stockEntries,
      expenses,
      payrollRecords,
      pnlLiabilities,
      teamUsers,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `${salon.id}-backup-${exportedAt.slice(0, 10)}.json`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);

    try {
      await updateSalonSettings(salon.id, { lastBackupAt: exportedAt });
      onNotify('Downloaded full JSON tenant workspace backup.');
    } catch {
      onNotify('Downloaded backup JSON.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Salon Operational Parameters */}
        <form
          onSubmit={handleSaveSettings}
          className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4"
        >
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              Tenant Operational Rules
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Controls working month cycles, win-back thresholds, birthday outreach window, and fee deductions.
            </p>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
              Tenant Organization Name
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
              className="w-full h-10 px-3 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Working Month Start Day (1–28)
              </label>
              <input
                type="number"
                min={1}
                max={28}
                value={workingMonthStartDay}
                onChange={(e) => setWorkingMonthStartDay(Number(e.target.value))}
                className="w-full h-10 px-3 text-sm font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 tabular-nums"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Gross → Net Fee Deduction (%)
              </label>
              <input
                type="number"
                min={0}
                max={30}
                step="0.1"
                value={feeDeductionPct}
                onChange={(e) => setFeeDeductionPct(Number(e.target.value))}
                className="w-full h-10 px-3 text-sm font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 tabular-nums"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Inactive Win-back Days
              </label>
              <input
                type="number"
                min={7}
                max={365}
                value={inactiveDaysThreshold}
                onChange={(e) => setInactiveDaysThreshold(Number(e.target.value))}
                className="w-full h-10 px-3 text-sm font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 tabular-nums"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Birthday Lookahead Window (days)
              </label>
              <input
                type="number"
                min={0}
                max={90}
                value={birthdayWindowDays}
                onChange={(e) => setBirthdayWindowDays(Number(e.target.value))}
                className="w-full h-10 px-3 text-sm font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 tabular-nums"
              />
            </div>
          </div>

          <div className="pt-2 flex justify-end">
            <button
              type="submit"
              disabled={savingSettings}
              className="h-9 inline-flex items-center gap-1.5 px-4 text-xs font-medium rounded-lg bg-slate-900 dark:bg-teal-600 text-white hover:bg-slate-800 dark:hover:bg-teal-500 disabled:opacity-60 whitespace-nowrap"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{savingSettings ? 'Saving...' : 'Save Rules'}</span>
            </button>
          </div>
        </form>

        {/* Multi-Tenant SaaS Organizations */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
          <div className="flex items-center gap-2">
            <Building2 className="w-4 h-4 text-teal-700 dark:text-teal-400" />
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              Multi-Tenant SaaS Workspaces ({salons.length})
            </h2>
          </div>

          <div className="space-y-2 max-h-40 overflow-y-auto">
            {salons.map((s) => (
              <div
                key={s.id}
                className="flex items-center justify-between px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40"
              >
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">{s.name}</p>
                  <p className="text-[11px] font-mono text-slate-500 truncate">
                    {s.id} · {s.currency}
                  </p>
                </div>
                {s.id === salon.id ? (
                  <span className="text-[11px] font-semibold text-teal-700 dark:text-teal-400 shrink-0">
                    Active
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={() => onSelectSalon(s.id)}
                    className="text-xs font-medium text-slate-700 dark:text-slate-200 hover:underline shrink-0"
                  >
                    Switch
                  </button>
                )}
              </div>
            ))}
          </div>

          <form onSubmit={handleCreateTenant} className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2.5">
            <p className="text-xs font-semibold text-slate-800 dark:text-slate-200">
              Provision New Salon Tenant
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <input
                type="text"
                value={newSalonName}
                onChange={(e) => setNewSalonName(e.target.value)}
                placeholder="Organization Name"
                required
                className="h-9 px-3 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
              />
              <input
                type="text"
                value={newCenterName}
                onChange={(e) => setNewCenterName(e.target.value)}
                placeholder="First Branch Name"
                className="h-9 px-3 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
              />
              <input
                type="text"
                value={newCity}
                onChange={(e) => setNewCity(e.target.value)}
                placeholder="City (e.g. Pune, MH)"
                className="h-9 px-3 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
              />
              <input
                type="text"
                value={newPhone}
                onChange={(e) => setNewPhone(e.target.value)}
                placeholder="Branch Phone"
                className="h-9 px-3 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
              />
            </div>
            <button
              type="submit"
              disabled={creatingTenant}
              className="h-9 inline-flex items-center gap-1.5 px-4 text-xs font-medium rounded-lg bg-slate-900 dark:bg-teal-600 text-white hover:bg-slate-800 dark:hover:bg-teal-500 disabled:opacity-60 whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{creatingTenant ? 'Creating...' : 'Create Tenant'}</span>
            </button>
          </form>
        </div>
      </div>

      {/* Team Access & Roles */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
        <div className="flex items-center gap-2">
          <Users className="w-4 h-4 text-teal-700 dark:text-teal-400" />
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
            Team Access Roster & Role Mapping ({teamUsers.length})
          </h3>
        </div>

        <form onSubmit={handleAddUser} className="grid grid-cols-1 sm:grid-cols-5 gap-2.5">
          <input
            type="text"
            value={userName}
            onChange={(e) => setUserName(e.target.value)}
            placeholder="Full Name"
            required
            className="h-9 px-3 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
          />
          <input
            type="email"
            value={userEmail}
            onChange={(e) => setUserEmail(e.target.value)}
            placeholder="Email address"
            required
            className="h-9 px-3 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
          />
          <select
            value={userRole}
            onChange={(e) => setUserRole(e.target.value as TenantRole)}
            className="h-9 px-2.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
          >
            <option value="owner">Owner</option>
            <option value="admin">Admin</option>
            <option value="manager">Manager</option>
            <option value="staff">Staff</option>
          </select>
          <select
            value={linkedStaffId}
            onChange={(e) => setLinkedStaffId(e.target.value)}
            className="h-9 px-2.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
          >
            <option value="">No linked provider</option>
            {staff.map((s) => (
              <option key={s.id} value={s.id}>
                Link: {s.name}
              </option>
            ))}
          </select>
          <button
            type="submit"
            disabled={savingUser}
            className="h-9 px-4 text-xs font-medium rounded-lg bg-slate-900 dark:bg-teal-600 text-white hover:bg-slate-800 dark:hover:bg-teal-500 disabled:opacity-60 whitespace-nowrap"
          >
            {savingUser ? 'Adding...' : 'Add Member'}
          </button>
        </form>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
              <tr>
                <th className="py-2.5 px-4 font-semibold">Name</th>
                <th className="py-2.5 px-4 font-semibold">Email</th>
                <th className="py-2.5 px-4 font-semibold">Role</th>
                <th className="py-2.5 px-4 font-semibold">Status</th>
                <th className="py-2.5 px-4 font-semibold text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {teamUsers.map((u) => (
                <tr key={u.id}>
                  <td className="py-2.5 px-4 font-semibold text-slate-900 dark:text-white">{u.name}</td>
                  <td className="py-2.5 px-4 text-slate-600 dark:text-slate-300">{u.email}</td>
                  <td className="py-2.5 px-4 font-mono">{u.role}</td>
                  <td className="py-2.5 px-4 text-slate-600 dark:text-slate-300">
                    <button
                      type="button"
                      onClick={() =>
                        void saveTeamUser(
                          uid,
                          salon.id,
                          {
                            name: u.name,
                            email: u.email,
                            role: u.role,
                            active: !u.active,
                            linkedStaffId: u.linkedStaffId,
                          },
                          u.id
                        )
                      }
                      className="text-xs font-medium text-teal-700 dark:text-teal-400 hover:underline"
                    >
                      {u.active ? 'Active' : 'Suspended'}
                    </button>
                  </td>
                  <td className="py-2.5 px-4 text-right">
                    <button
                      type="button"
                      onClick={() => void deleteTeamUser(salon.id, u.id)}
                      aria-label={`Remove ${u.name}`}
                      className="p-1.5 text-slate-400 hover:text-rose-600"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Backup & Server Capabilities */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
            Workspace Backup & AI Analyst Server Status
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            {salon.lastBackupAt
              ? `Last backup exported on ${salon.lastBackupAt.slice(0, 10)}`
              : 'Export a complete JSON snapshot of all tenant collections at any time.'}{' '}
            · AI Analyst: {assistantStatus?.configured ? `Configured (${assistantStatus.model})` : 'Waiting for GEMINI_API_KEY secret'}
          </p>
        </div>

        <button
          type="button"
          onClick={() => void handleDownloadBackup()}
          className="h-9 inline-flex items-center gap-1.5 px-4 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
        >
          <Download className="w-3.5 h-3.5" />
          <span>Download JSON Backup</span>
        </button>
      </div>
    </div>
  );
};

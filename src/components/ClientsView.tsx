import React, { useState } from 'react';
import { Search, Plus, X, Download, MessageCircle } from 'lucide-react';
import {
  Appointment,
  Center,
  Client,
  ClientGender,
  ClientTier,
  Invoice,
  MembershipPlan,
} from '../types/salon';
import { createClient, updateClient } from '../lib/salonActions';
import {
  buildWhatsAppUrl,
  exportRowsToCsv,
  formatCurrency,
  getAgeBracket,
  getTodayISO,
  normalizePhone,
} from '../lib/format';

interface ClientsViewProps {
  uid: string;
  salonId: string;
  centers: Center[];
  selectedCenterId: string;
  clients: Client[];
  appointments: Appointment[];
  invoices: Invoice[];
  memberships: MembershipPlan[];
  onBookForClient: () => void;
  onNotify: (msg: string) => void;
}

const TIER_TEXT: Record<ClientTier, string> = {
  VIP: 'text-teal-700 dark:text-teal-400',
  Gold: 'text-amber-700 dark:text-amber-400',
  Silver: 'text-slate-700 dark:text-slate-300',
  Standard: 'text-slate-500 dark:text-slate-400',
};

export const ClientsView: React.FC<ClientsViewProps> = ({
  uid,
  salonId,
  centers,
  selectedCenterId,
  clients,
  appointments,
  invoices,
  memberships,
  onBookForClient,
  onNotify,
}) => {
  const [search, setSearch] = useState('');
  const [tierFilter, setTierFilter] = useState<'All' | ClientTier>('All');
  const [genderFilter, setGenderFilter] = useState<'All' | ClientGender>('All');

  const [selectedClient, setSelectedClient] = useState<Client | null>(null);
  const [editPhone, setEditPhone] = useState('');
  const [editGender, setEditGender] = useState<ClientGender>('Female');
  const [editDob, setEditDob] = useState('');
  const [editNotes, setEditNotes] = useState('');
  const [editTier, setEditTier] = useState<ClientTier>('Standard');
  const [editMembership, setEditMembership] = useState('');
  const [savingNotes, setSavingNotes] = useState(false);
  const [drawerError, setDrawerError] = useState<string | null>(null);

  const [showAddModal, setShowAddModal] = useState(false);
  const [newName, setNewName] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [newGender, setNewGender] = useState<ClientGender>('Female');
  const [newDob, setNewDob] = useState('');
  const [newCenterId, setNewCenterId] = useState(
    selectedCenterId !== 'all' ? selectedCenterId : centers[0]?.id || ''
  );
  const [newTier, setNewTier] = useState<ClientTier>('Standard');
  const [newNotes, setNewNotes] = useState('');
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  const filteredClients = clients.filter((c) => {
    if (tierFilter !== 'All' && c.tier !== tierFilter) return false;
    const g = c.gender || 'Female';
    if (genderFilter !== 'All' && g !== genderFilter) return false;
    const q = search.toLowerCase();
    const qPhone = normalizePhone(search);
    return (
      c.fullName.toLowerCase().includes(q) ||
      c.email.toLowerCase().includes(q) ||
      c.phone.toLowerCase().includes(q) ||
      (qPhone.length > 0 && normalizePhone(c.phone).includes(qPhone)) ||
      c.notes.toLowerCase().includes(q)
    );
  });

  const openProfile = (client: Client) => {
    setSelectedClient(client);
    setEditPhone(client.phone);
    setEditGender(client.gender || 'Female');
    setEditDob(client.dob || '');
    setEditNotes(client.notes);
    setEditTier(client.tier);
    setEditMembership(client.membershipName);
    setDrawerError(null);
  };

  const handleSaveProfile = async () => {
    if (!selectedClient) return;
    setSavingNotes(true);
    setDrawerError(null);
    try {
      await updateClient(
        salonId,
        selectedClient.id,
        {
          centerId: selectedClient.centerId,
          fullName: selectedClient.fullName,
          email: selectedClient.email,
          phone: editPhone.trim(),
          gender: editGender,
          dob: editDob,
          tier: editTier,
          membershipName: editMembership,
          loyaltyPoints: selectedClient.loyaltyPoints,
          totalSpend: selectedClient.totalSpend,
          visitCount: selectedClient.visitCount,
          notes: editNotes.trim(),
          lastVisitDate: selectedClient.lastVisitDate,
        },
        clients
      );
      setSelectedClient({
        ...selectedClient,
        phone: editPhone.trim(),
        gender: editGender,
        dob: editDob,
        notes: editNotes.trim(),
        tier: editTier,
        membershipName: editMembership,
      });
      onNotify(`Saved profile for ${selectedClient.fullName}.`);
    } catch (err) {
      setDrawerError(err instanceof Error ? err.message : 'Unable to save customer profile.');
    } finally {
      setSavingNotes(false);
    }
  };

  const handleCreateClient = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim() || !newCenterId) return;
    setCreating(true);
    setCreateError(null);
    try {
      const today = getTodayISO();
      await createClient(
        uid,
        salonId,
        {
          centerId: newCenterId,
          fullName: newName.trim(),
          email: newEmail.trim(),
          phone: newPhone.trim(),
          gender: newGender,
          dob: newDob,
          createdDate: today,
          tier: newTier,
          membershipName: '',
          loyaltyPoints: 0,
          totalSpend: 0,
          visitCount: 0,
          notes: newNotes.trim(),
          lastVisitDate: today,
        },
        clients
      );
      onNotify(`Added customer ${newName.trim()} to CRM.`);
      setNewName('');
      setNewEmail('');
      setNewPhone('');
      setNewDob('');
      setNewNotes('');
      setShowAddModal(false);
    } catch (err) {
      setCreateError(err instanceof Error ? err.message : 'Unable to create customer.');
    } finally {
      setCreating(false);
    }
  };

  const clientAppointments = selectedClient
    ? appointments.filter((a) => a.clientId === selectedClient.id)
    : [];
  const clientInvoices = selectedClient
    ? invoices.filter((i) => i.clientId === selectedClient.id)
    : [];

  return (
    <div className="space-y-6">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-5 py-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3 flex-1">
          <div className="relative min-w-[200px] max-w-xs flex-1">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, phone (spaces ignored), formula..."
              className="w-full h-9 pl-8 pr-3 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
            />
          </div>

          <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
            {(['All', 'Female', 'Male', 'Other'] as const).map((g) => (
              <button
                key={g}
                type="button"
                onClick={() => setGenderFilter(g)}
                className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  genderFilter === g
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                {g}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
            {(['All', 'VIP', 'Gold', 'Silver', 'Standard'] as const).map((tier) => (
              <button
                key={tier}
                type="button"
                onClick={() => setTierFilter(tier)}
                className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  tierFilter === tier
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                {tier}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() =>
              exportRowsToCsv(
                'atelier-customers.csv',
                ['Name', 'Gender', 'DOB', 'Phone', 'Email', 'Tier', 'Membership', 'Visits', 'Spend'],
                filteredClients.map((c) => [
                  c.fullName,
                  c.gender || 'Female',
                  c.dob || '',
                  c.phone,
                  c.email,
                  c.tier,
                  c.membershipName || 'None',
                  c.visitCount,
                  c.totalSpend.toFixed(2),
                ])
              )
            }
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setCreateError(null);
              setShowAddModal(true);
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-slate-900 dark:bg-teal-600 rounded-lg hover:bg-slate-800 dark:hover:bg-teal-500 whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Customer</span>
          </button>
        </div>
      </div>

      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        {filteredClients.length === 0 ? (
          <div className="p-12 text-center">
            <p className="text-sm text-slate-600 dark:text-slate-400">
              No customer profiles match your current filter.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-500 dark:text-slate-400 bg-slate-50/70 dark:bg-slate-800/40">
                  <th className="py-3 px-6">Customer</th>
                  <th className="py-3 px-4">Gender</th>
                  <th className="py-3 px-4">Contact</th>
                  <th className="py-3 px-4">Age / DOB</th>
                  <th className="py-3 px-4">Tier</th>
                  <th className="py-3 px-4 text-right">Visits</th>
                  <th className="py-3 px-4 text-right">Spend</th>
                  <th className="py-3 px-6 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-sm">
                {filteredClients.map((client) => (
                  <tr
                    key={client.id}
                    onClick={() => openProfile(client)}
                    className="hover:bg-slate-50 dark:hover:bg-slate-800/40 cursor-pointer transition-colors"
                  >
                    <td className="py-3.5 px-6">
                      <p className="font-medium text-slate-900 dark:text-white">
                        {client.fullName}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 truncate max-w-[220px]">
                        {client.notes || 'No formula notes'}
                      </p>
                    </td>
                    <td className="py-3.5 px-4 text-xs text-slate-600 dark:text-slate-300 whitespace-nowrap">
                      {client.gender || 'Female'}
                    </td>
                    <td className="py-3.5 px-4 text-xs text-slate-600 dark:text-slate-300">
                      <p className="font-mono tabular-nums">{client.phone || '—'}</p>
                      <p className="text-slate-500 dark:text-slate-400">{client.email || '—'}</p>
                    </td>
                    <td className="py-3.5 px-4 text-xs text-slate-600 dark:text-slate-300 tabular-nums whitespace-nowrap">
                      {getAgeBracket(client.dob)} · {client.dob || 'No DOB'}
                    </td>
                    <td className={`py-3.5 px-4 text-xs font-semibold whitespace-nowrap ${TIER_TEXT[client.tier]}`}>
                      {client.tier}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono text-xs tabular-nums">
                      {client.visitCount}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono text-xs font-semibold tabular-nums">
                      {formatCurrency(client.totalSpend)}
                    </td>
                    <td className="py-3.5 px-6 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-3">
                        {client.phone && (
                          <a
                            href={buildWhatsAppUrl(client.phone, `Hi ${client.fullName}, greetings from our studio!`)}
                            target="_blank"
                            rel="noreferrer"
                            onClick={(e) => e.stopPropagation()}
                            className="inline-flex items-center gap-1 text-xs text-emerald-700 dark:text-emerald-400 hover:underline"
                          >
                            <MessageCircle className="w-3.5 h-3.5" />
                            <span>WA</span>
                          </a>
                        )}
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            openProfile(client);
                          }}
                          className="text-xs font-medium text-teal-700 dark:text-teal-400 hover:underline"
                        >
                          Inspect
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Client Profile Drawer */}
      {selectedClient && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <div className="fixed inset-0 bg-slate-950/35" onClick={() => setSelectedClient(null)} />
          <div className="relative z-10 w-full max-w-lg bg-white dark:bg-slate-900 border-l border-slate-200 dark:border-slate-800 h-full flex flex-col">
            <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <div>
                <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                  {selectedClient.fullName}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {selectedClient.gender || 'Female'} · {selectedClient.phone}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedClient(null)}
                className="p-1.5 rounded-md text-slate-500 hover:text-slate-900 dark:hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-6">
              {drawerError && (
                <div className="p-3 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-300">
                  {drawerError}
                </div>
              )}

              <div className="grid grid-cols-3 gap-4 pb-5 border-b border-slate-200 dark:border-slate-800 tabular-nums">
                <div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">Total Spend</p>
                  <p className="mt-1 font-mono text-base font-semibold">
                    {formatCurrency(selectedClient.totalSpend)}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">Visits</p>
                  <p className="mt-1 font-mono text-base font-semibold">{selectedClient.visitCount}</p>
                </div>
                <div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">Loyalty Pts</p>
                  <p className="mt-1 font-mono text-base font-semibold">
                    {selectedClient.loyaltyPoints.toLocaleString()}
                  </p>
                </div>
              </div>

              <div className="space-y-4">
                <div className="grid grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs text-slate-500 mb-1">Phone</label>
                    <input
                      type="text"
                      value={editPhone}
                      onChange={(e) => setEditPhone(e.target.value)}
                      className="w-full h-9 px-2.5 text-xs font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-slate-500 mb-1">Gender</label>
                    <select
                      value={editGender}
                      onChange={(e) => setEditGender(e.target.value as ClientGender)}
                      className="w-full h-9 px-2.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                    >
                      <option value="Female">Female</option>
                      <option value="Male">Male</option>
                      <option value="Other">Other</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs text-slate-500 mb-1">DOB</label>
                    <input
                      type="date"
                      value={editDob}
                      onChange={(e) => setEditDob(e.target.value)}
                      className="w-full h-9 px-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs text-slate-500 mb-1">Tier</label>
                    <select
                      value={editTier}
                      onChange={(e) => setEditTier(e.target.value as ClientTier)}
                      className="w-full h-9 px-2.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                    >
                      <option value="Standard">Standard</option>
                      <option value="Silver">Silver</option>
                      <option value="Gold">Gold</option>
                      <option value="VIP">VIP</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs text-slate-500 mb-1">Membership Plan</label>
                    <select
                      value={editMembership}
                      onChange={(e) => setEditMembership(e.target.value)}
                      className="w-full h-9 px-2.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                    >
                      <option value="">None</option>
                      {memberships.map((m) => (
                        <option key={m.id} value={m.name}>
                          {m.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-xs text-slate-500 mb-1">
                    Formula & Preferences
                  </label>
                  <textarea
                    rows={3}
                    value={editNotes}
                    onChange={(e) => setEditNotes(e.target.value)}
                    maxLength={600}
                    className="w-full p-3 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                  />
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    disabled={savingNotes}
                    onClick={handleSaveProfile}
                    className="px-4 py-2 text-xs font-medium text-white bg-slate-900 dark:bg-teal-600 rounded-lg"
                  >
                    {savingNotes ? 'Saving...' : 'Save Guest Profile'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedClient(null);
                      onBookForClient();
                    }}
                    className="px-4 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700"
                  >
                    Book New Visit
                  </button>
                </div>
              </div>

              <div className="pt-5 border-t border-slate-200 dark:border-slate-800 space-y-2">
                <h4 className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  History ({clientAppointments.length} visits · {clientInvoices.length} bills)
                </h4>
                <div className="divide-y divide-slate-200 dark:divide-slate-800">
                  {clientAppointments.map((a) => (
                    <div key={a.id} className="py-2 flex items-center justify-between text-xs">
                      <div>
                        <p className="font-medium">{a.serviceName}</p>
                        <p className="text-slate-500">
                          {a.date} · {a.staffName} · {a.status}
                        </p>
                      </div>
                      <span className="font-mono tabular-nums">{formatCurrency(a.price)}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Add Customer Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="fixed inset-0 bg-slate-950/40" onClick={() => setShowAddModal(false)} />
          <div className="relative z-10 w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-lg overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h2 className="font-display text-base font-semibold">New Customer Profile</h2>
              <button type="button" onClick={() => setShowAddModal(false)} className="p-1.5">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleCreateClient} className="p-6 space-y-4">
              {createError && (
                <div className="p-3 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-300">
                  {createError}
                </div>
              )}
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Full Name
                </label>
                <input
                  type="text"
                  required
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  maxLength={120}
                  placeholder="Riya Deshmukh"
                  className="w-full h-10 px-3 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Phone (Unique)
                  </label>
                  <input
                    type="text"
                    required
                    value={newPhone}
                    onChange={(e) => setNewPhone(e.target.value)}
                    maxLength={40}
                    placeholder="+91 98201 00000"
                    className="w-full h-10 px-3 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Gender
                  </label>
                  <select
                    value={newGender}
                    onChange={(e) => setNewGender(e.target.value as ClientGender)}
                    className="w-full h-10 px-3 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                  >
                    <option value="Female">Female</option>
                    <option value="Male">Male</option>
                    <option value="Other">Other</option>
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Date of Birth
                  </label>
                  <input
                    type="date"
                    value={newDob}
                    onChange={(e) => setNewDob(e.target.value)}
                    className="w-full h-10 px-3 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Email
                  </label>
                  <input
                    type="email"
                    value={newEmail}
                    onChange={(e) => setNewEmail(e.target.value)}
                    maxLength={200}
                    className="w-full h-10 px-3 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Branch
                  </label>
                  <select
                    value={newCenterId}
                    onChange={(e) => setNewCenterId(e.target.value)}
                    className="w-full h-10 px-3 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                  >
                    {centers.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Tier
                  </label>
                  <select
                    value={newTier}
                    onChange={(e) => setNewTier(e.target.value as ClientTier)}
                    className="w-full h-10 px-3 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                  >
                    <option value="Standard">Standard</option>
                    <option value="Silver">Silver</option>
                    <option value="Gold">Gold</option>
                    <option value="VIP">VIP</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Formula & Notes
                </label>
                <textarea
                  rows={2}
                  value={newNotes}
                  onChange={(e) => setNewNotes(e.target.value)}
                  maxLength={600}
                  className="w-full p-3 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                />
              </div>
              <div className="pt-2 flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="px-4 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creating}
                  className="px-4 py-2 text-xs font-medium text-white bg-slate-900 dark:bg-teal-600 rounded-lg"
                >
                  {creating ? 'Saving...' : 'Save Customer'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

import React, { useEffect, useState } from 'react';
import { Plus, X, MessageCircle, ArrowUpRight, Trash2 } from 'lucide-react';
import {
  Appointment,
  Center,
  Client,
  Enquiry,
  EnquiryStatus,
  Invoice,
  OutreachLog,
  Salon,
} from '../types/salon';
import {
  createOutreachLog,
  deleteEnquiry,
  saveEnquiry,
} from '../lib/salonActions';
import { buildWhatsAppUrl, daysBetweenISO, getTodayISO } from '../lib/format';

interface EnquiriesOutreachViewProps {
  uid: string;
  salon: Salon;
  centers: Center[];
  selectedCenterId: string;
  enquiries: Enquiry[];
  appointments: Appointment[];
  invoices: Invoice[];
  clients: Client[];
  outreachLogs: OutreachLog[];
  initialTab: 'enquiries' | 'outreach';
  onOpenNewAppointment: () => void;
  onNotify: (msg: string) => void;
}

const ENQUIRY_STATUSES: EnquiryStatus[] = ['New', 'Follow-up', 'Booked', 'Converted', 'Lost'];
const SOURCES = ['Instagram', 'Google Maps', 'WhatsApp', 'Walk-in', 'Referral', 'Phone'];

function isBirthdaySoon(dob: string | undefined, todayIso: string, windowDays: number): boolean {
  if (!dob || !/^\d{4}-\d{2}-\d{2}$/.test(dob)) return false;
  const [, bm, bd] = dob.split('-').map(Number);
  const [ty, tm, td] = todayIso.split('-').map(Number);
  const todayDt = new Date(ty, tm - 1, td);
  let target = new Date(ty, bm - 1, bd);
  if (target.getTime() < todayDt.getTime()) target = new Date(ty + 1, bm - 1, bd);
  const diff = Math.round((target.getTime() - todayDt.getTime()) / (1000 * 60 * 60 * 24));
  return diff >= 0 && diff <= windowDays;
}

export const EnquiriesOutreachView: React.FC<EnquiriesOutreachViewProps> = ({
  uid,
  salon,
  centers,
  selectedCenterId,
  enquiries,
  clients,
  outreachLogs,
  initialTab,
  onOpenNewAppointment,
  onNotify,
}) => {
  const [tab, setTab] = useState<'enquiries' | 'outreach'>(initialTab);
  const [statusFilter, setStatusFilter] = useState<'All' | EnquiryStatus>('All');
  const today = getTodayISO();

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  // Enquiry modal
  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState<Enquiry | null>(null);
  const [centerId, setCenterId] = useState(
    selectedCenterId !== 'all' ? selectedCenterId : centers[0]?.id || ''
  );
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [source, setSource] = useState('Instagram');
  const [serviceInterest, setServiceInterest] = useState('');
  const [status, setStatus] = useState<EnquiryStatus>('New');
  const [followUpDate, setFollowUpDate] = useState(today);
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  // Outreach templates
  const [birthdayTemplate, setBirthdayTemplate] = useState(
    `Happy Birthday {{name}}! Celebrate with 15% off any ritual at ${salon.name} this week.`
  );
  const [winbackTemplate, setWinbackTemplate] = useState(
    `Hi {{name}}, we miss seeing you at ${salon.name}! Book a touch-up or hair spa this week for a complimentary gloss.`
  );

  const openCreate = () => {
    setEditing(null);
    setCenterId(selectedCenterId !== 'all' ? selectedCenterId : centers[0]?.id || '');
    setName('');
    setPhone('');
    setSource('Instagram');
    setServiceInterest('');
    setStatus('New');
    setFollowUpDate(today);
    setNotes('');
    setShowModal(true);
  };

  const openEdit = (eq: Enquiry) => {
    setEditing(eq);
    setCenterId(eq.centerId);
    setName(eq.name);
    setPhone(eq.phone);
    setSource(eq.source);
    setServiceInterest(eq.serviceInterest || '');
    setStatus(eq.status);
    setFollowUpDate(eq.followUpDate);
    setNotes(eq.notes);
    setShowModal(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !phone.trim() || !centerId) return;
    setSaving(true);
    try {
      await saveEnquiry(
        uid,
        salon.id,
        {
          centerId,
          name: name.trim(),
          phone: phone.trim(),
          source,
          serviceInterest: serviceInterest.trim(),
          status,
          followUpDate,
          notes: notes.trim(),
          appointmentId: editing?.appointmentId || '',
          createdDate: editing?.createdDate || today,
        },
        editing?.id
      );
      onNotify(`${editing ? 'Updated' : 'Logged'} enquiry for ${name.trim()}.`);
      setShowModal(false);
    } finally {
      setSaving(false);
    }
  };

  const handleLogOutreach = async (
    client: Client,
    campaignType: 'birthday' | 'winback',
    template: string
  ) => {
    const msg = template.replace(/\{\{name\}\}/g, client.fullName);
    await createOutreachLog(uid, salon.id, {
      centerId: client.centerId,
      clientId: client.id,
      clientName: client.fullName,
      phone: client.phone,
      campaignType,
      message: msg,
      sentDate: today,
    });
    onNotify(`Logged ${campaignType} message for ${client.fullName}.`);
  };

  const filteredEnquiries = enquiries.filter(
    (e) => statusFilter === 'All' || e.status === statusFilter
  );

  const funnelCounts = {
    total: enquiries.length,
    booked: enquiries.filter((e) => e.status === 'Booked' || e.status === 'Converted').length,
    converted: enquiries.filter((e) => e.status === 'Converted').length,
    dueToday: enquiries.filter(
      (e) => (e.status === 'New' || e.status === 'Follow-up') && e.followUpDate <= today
    ).length,
  };

  const birthdayWindow = salon.birthdayWindowDays ?? 7;
  const inactiveDays = salon.inactiveDaysThreshold ?? 45;
  const birthdayGuests = clients.filter((c) => isBirthdaySoon(c.dob, today, birthdayWindow));
  const inactiveGuests = clients.filter(
    (c) => c.lastVisitDate && daysBetweenISO(c.lastVisitDate, today) >= inactiveDays
  );

  return (
    <div className="space-y-6">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-5 py-3.5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
          <button
            type="button"
            onClick={() => setTab('enquiries')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              tab === 'enquiries'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            Enquiries & Funnel ({enquiries.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('outreach')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              tab === 'outreach'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            Birthday & Win-back Outreach
          </button>
        </div>

        {tab === 'enquiries' && (
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-slate-900 dark:bg-teal-600 rounded-lg hover:bg-slate-800 dark:hover:bg-teal-500 whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>New Enquiry</span>
          </button>
        )}
      </div>

      {tab === 'enquiries' ? (
        <>
          {/* Conversion Funnel Summary */}
          <section className="grid grid-cols-2 lg:grid-cols-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl divide-y lg:divide-y-0 lg:divide-x divide-slate-200 dark:divide-slate-800 tabular-nums">
            <div className="p-5">
              <p className="text-xs text-slate-500 dark:text-slate-400">Total Leads</p>
              <p className="mt-1 font-mono text-2xl font-semibold">{funnelCounts.total}</p>
            </div>
            <div className="p-5">
              <p className="text-xs text-slate-500 dark:text-slate-400">Booked / Converted</p>
              <p className="mt-1 font-mono text-2xl font-semibold text-teal-700 dark:text-teal-400">
                {funnelCounts.booked}
              </p>
            </div>
            <div className="p-5">
              <p className="text-xs text-slate-500 dark:text-slate-400">Billed Conversion %</p>
              <p className="mt-1 font-mono text-2xl font-semibold text-emerald-700 dark:text-emerald-400">
                {funnelCounts.total > 0
                  ? Math.round((funnelCounts.converted / funnelCounts.total) * 100)
                  : 0}
                %
              </p>
            </div>
            <div className="p-5">
              <p className="text-xs text-slate-500 dark:text-slate-400">Follow-ups Due</p>
              <p className="mt-1 font-mono text-2xl font-semibold text-amber-700 dark:text-amber-400">
                {funnelCounts.dueToday}
              </p>
            </div>
          </section>

          <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            <div className="px-6 py-3.5 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center gap-1.5">
              {(['All', ...ENQUIRY_STATUSES] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(st)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap ${
                    statusFilter === st
                      ? 'bg-slate-900 text-white dark:bg-teal-600'
                      : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-500 dark:text-slate-400 bg-slate-50/70 dark:bg-slate-800/40">
                    <th className="py-3 px-6">Lead</th>
                    <th className="py-3 px-4">Source & Interest</th>
                    <th className="py-3 px-4">Follow-up</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4">Notes</th>
                    <th className="py-3 px-6 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-xs">
                  {filteredEnquiries.map((eq) => (
                    <tr key={eq.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <td className="py-3 px-6 whitespace-nowrap">
                        <p className="font-medium text-slate-900 dark:text-white">{eq.name}</p>
                        <p className="font-mono text-slate-500">{eq.phone}</p>
                      </td>
                      <td className="py-3 px-4">
                        <p className="font-medium">{eq.source}</p>
                        <p className="text-slate-500">{eq.serviceInterest || 'General'}</p>
                      </td>
                      <td className="py-3 px-4 font-mono tabular-nums whitespace-nowrap">
                        {eq.followUpDate}
                      </td>
                      <td className="py-3 px-4 font-semibold whitespace-nowrap">{eq.status}</td>
                      <td className="py-3 px-4 max-w-xs truncate text-slate-500">{eq.notes}</td>
                      <td className="py-3 px-6 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-3">
                          <a
                            href={buildWhatsAppUrl(
                              eq.phone,
                              `Hi ${eq.name}, following up on your enquiry for ${eq.serviceInterest || 'salon services'} at ${salon.name}.`
                            )}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400 hover:underline"
                          >
                            <MessageCircle className="w-3.5 h-3.5" />
                            <span>WA</span>
                          </a>
                          <button
                            type="button"
                            onClick={async () => {
                              await saveEnquiry(
                                uid,
                                salon.id,
                                { ...eq, status: 'Booked' },
                                eq.id
                              );
                              onOpenNewAppointment();
                            }}
                            className="inline-flex items-center gap-1 text-teal-700 dark:text-teal-400 hover:underline"
                          >
                            <span>Book</span>
                            <ArrowUpRight className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => openEdit(eq)}
                            className="text-slate-600 dark:text-slate-300 hover:underline"
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              await deleteEnquiry(salon.id, eq.id);
                              onNotify(`Deleted enquiry for ${eq.name}.`);
                            }}
                            className="text-slate-400 hover:text-rose-700"
                            aria-label={`Delete enquiry ${eq.name}`}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      ) : (
        <div className="space-y-6">
          {/* Templates */}
          <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
              <div>
                <h3 className="font-display text-sm font-semibold">
                  Upcoming Birthdays ({birthdayGuests.length} within {birthdayWindow}d)
                </h3>
                <textarea
                  rows={2}
                  value={birthdayTemplate}
                  onChange={(e) => setBirthdayTemplate(e.target.value)}
                  className="mt-2 w-full p-2.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </div>
              <div className="divide-y divide-slate-200 dark:divide-slate-800">
                {birthdayGuests.length === 0 ? (
                  <p className="py-4 text-xs text-slate-500">No upcoming birthdays in window.</p>
                ) : (
                  birthdayGuests.map((c) => (
                    <div key={c.id} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                      <div>
                        <p className="font-medium">{c.fullName}</p>
                        <p className="text-slate-500 font-mono">
                          DOB {c.dob} · {c.phone}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <a
                          href={buildWhatsAppUrl(c.phone, birthdayTemplate.replace(/\{\{name\}\}/g, c.fullName))}
                          target="_blank"
                          rel="noreferrer"
                          className="px-2.5 py-1 rounded border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-400"
                        >
                          WhatsApp
                        </a>
                        <button
                          type="button"
                          onClick={() => handleLogOutreach(c, 'birthday', birthdayTemplate)}
                          className="px-2.5 py-1 rounded bg-slate-900 dark:bg-teal-600 text-white"
                        >
                          Log Sent
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
              <div>
                <h3 className="font-display text-sm font-semibold">
                  Inactive Win-back ({inactiveGuests.length} guests &ge; {inactiveDays}d)
                </h3>
                <textarea
                  rows={2}
                  value={winbackTemplate}
                  onChange={(e) => setWinbackTemplate(e.target.value)}
                  className="mt-2 w-full p-2.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </div>
              <div className="divide-y divide-slate-200 dark:divide-slate-800">
                {inactiveGuests.length === 0 ? (
                  <p className="py-4 text-xs text-slate-500">No inactive guests beyond threshold.</p>
                ) : (
                  inactiveGuests.map((c) => (
                    <div key={c.id} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                      <div>
                        <p className="font-medium">{c.fullName}</p>
                        <p className="text-slate-500 font-mono">
                          Last visit {c.lastVisitDate} ({daysBetweenISO(c.lastVisitDate, today)}d) · {c.phone}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <a
                          href={buildWhatsAppUrl(c.phone, winbackTemplate.replace(/\{\{name\}\}/g, c.fullName))}
                          target="_blank"
                          rel="noreferrer"
                          className="px-2.5 py-1 rounded border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-400"
                        >
                          WhatsApp
                        </a>
                        <button
                          type="button"
                          onClick={() => handleLogOutreach(c, 'winback', winbackTemplate)}
                          className="px-2.5 py-1 rounded bg-slate-900 dark:bg-teal-600 text-white"
                        >
                          Log Sent
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </section>

          <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800">
              <h3 className="font-display text-sm font-semibold">
                Sent Outreach Log ({outreachLogs.length})
              </h3>
            </div>
            <div className="divide-y divide-slate-200 dark:divide-slate-800 text-xs">
              {outreachLogs.slice(0, 15).map((log) => (
                <div key={log.id} className="px-6 py-3 flex items-center justify-between gap-4">
                  <div className="min-w-0">
                    <p className="font-medium">
                      {log.clientName} · <span className="capitalize text-teal-700 dark:text-teal-400">{log.campaignType}</span>
                    </p>
                    <p className="text-slate-500 truncate">{log.message}</p>
                  </div>
                  <span className="font-mono text-slate-500 shrink-0">{log.sentDate}</span>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="fixed inset-0 bg-slate-950/40" onClick={() => setShowModal(false)} />
          <div className="relative z-10 w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-lg overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h2 className="font-display text-base font-semibold">
                {editing ? 'Edit Enquiry' : 'New Lead Enquiry'}
              </h2>
              <button type="button" onClick={() => setShowModal(false)} className="p-1.5">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSave} className="p-6 space-y-4 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-500 mb-1">Lead Name</label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                  />
                </div>
                <div>
                  <label className="block text-slate-500 mb-1">Phone</label>
                  <input
                    type="text"
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                  />
                </div>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-slate-500 mb-1">Source</label>
                  <select
                    value={source}
                    onChange={(e) => setSource(e.target.value)}
                    className="w-full h-9 px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                  >
                    {SOURCES.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-slate-500 mb-1">Status</label>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value as EnquiryStatus)}
                    className="w-full h-9 px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                  >
                    {ENQUIRY_STATUSES.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-slate-500 mb-1">Follow-up</label>
                  <input
                    type="date"
                    value={followUpDate}
                    onChange={(e) => setFollowUpDate(e.target.value)}
                    className="w-full h-9 px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                  />
                </div>
              </div>
              <div>
                <label className="block text-slate-500 mb-1">Service Interest</label>
                <input
                  type="text"
                  value={serviceInterest}
                  onChange={(e) => setServiceInterest(e.target.value)}
                  placeholder="Bridal HD Makeup / Keratin Smooth..."
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                />
              </div>
              <div>
                <label className="block text-slate-500 mb-1">Notes</label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full p-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                />
              </div>
              <div className="pt-2 flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 font-medium text-white bg-slate-900 dark:bg-teal-600 rounded-lg"
                >
                  {saving ? 'Saving...' : 'Save Enquiry'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

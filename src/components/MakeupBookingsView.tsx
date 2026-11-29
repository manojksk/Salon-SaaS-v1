import React, { useEffect, useState } from 'react';
import { Plus, X, Star, ExternalLink, Trash2 } from 'lucide-react';
import {
  Center,
  MakeupBooking,
  MakeupPackageType,
  MakeupPayment,
  MakeupStage,
  StaffMember,
} from '../types/salon';
import { normalizeMakeup } from '../lib/analyticsEngine';
import {
  deleteMakeupBooking,
  getNextSequentialCode,
  saveMakeupBooking,
} from '../lib/salonActions';
import { formatCurrency, getTodayISO } from '../lib/format';

interface MakeupBookingsViewProps {
  uid: string;
  salonId: string;
  centers: Center[];
  selectedCenterId: string;
  staff: StaffMember[];
  makeupBookings: MakeupBooking[];
  focusedBookingId?: string | null;
  onClearFocus?: () => void;
  onNotify: (msg: string) => void;
}

const STAGES: MakeupStage[] = [
  'Enquiry',
  'Confirmed',
  'Trial done',
  'Event done',
  'Balance collected',
  'Closed',
];

export const MakeupBookingsView: React.FC<MakeupBookingsViewProps> = ({
  uid,
  salonId,
  centers,
  selectedCenterId,
  staff,
  makeupBookings,
  focusedBookingId,
  onClearFocus,
  onNotify,
}) => {
  const [stageFilter, setStageFilter] = useState<'All' | MakeupStage>('All');
  const [drawerBooking, setDrawerBooking] = useState<MakeupBooking | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Editable drawer state
  const [clientName, setClientName] = useState('');
  const [clientPhone, setClientPhone] = useState('');
  const [centerId, setCenterId] = useState('');
  const [packageType, setPackageType] = useState<MakeupPackageType>('Bride');
  const [packagePrice, setPackagePrice] = useState(35000);
  const [packageFeatures, setPackageFeatures] = useState('');
  const [servicesIncluded, setServicesIncluded] = useState('');
  const [location, setLocation] = useState('');
  const [eventDate, setEventDate] = useState('');
  const [eventTime, setEventTime] = useState('07:30 AM');
  const [trialDate, setTrialDate] = useState('');
  const [staffId, setStaffId] = useState('');
  const [stage, setStage] = useState<MakeupStage>('Enquiry');
  const [payments, setPayments] = useState<MakeupPayment[]>([]);
  const [driveLink, setDriveLink] = useState('');
  const [rating, setRating] = useState(0);
  const [review, setReview] = useState('');
  const [notes, setNotes] = useState('');

  // New payment sub-form
  const [payAmount, setPayAmount] = useState(5000);
  const [payDate, setPayDate] = useState(getTodayISO());
  const [payMode, setPayMode] = useState<'Cash' | 'UPI' | 'Card' | 'Bank'>('UPI');
  const [payCollectedBy, setPayCollectedBy] = useState('Front Desk');
  const [payNotes, setPayNotes] = useState('');

  const openEditor = (bk?: MakeupBooking) => {
    setErrorMsg(null);
    if (bk) {
      const norm = normalizeMakeup(bk);
      setDrawerBooking(bk);
      setClientName(bk.clientName);
      setClientPhone(bk.clientPhone || '');
      setCenterId(bk.centerId);
      setPackageType(bk.packageType);
      setPackagePrice(bk.packagePrice);
      setPackageFeatures(bk.packageFeatures || '');
      setServicesIncluded(bk.servicesIncluded || '');
      setLocation(bk.location || '');
      setEventDate(bk.eventDate || '');
      setEventTime(bk.eventTime || '');
      setTrialDate(bk.trialDate || '');
      setStaffId(bk.staffId || staff[0]?.id || '');
      setStage(bk.stage);
      setPayments(norm.normalizedPayments);
      setDriveLink(bk.driveLink || '');
      setRating(bk.rating || 0);
      setReview(bk.review || '');
      setNotes(bk.notes || '');
    } else {
      setDrawerBooking({
        id: '',
        ownerUid: uid,
        salonId,
        centerId: selectedCenterId !== 'all' ? selectedCenterId : centers[0]?.id || '',
        bookingCode: getNextSequentialCode(
          makeupBookings.map((m) => m.bookingCode),
          'MK',
          4
        ),
        clientName: '',
        packageType: 'Bride',
        packagePrice: 35000,
        stage: 'Enquiry',
        payments: [],
      });
      setClientName('');
      setClientPhone('');
      setCenterId(selectedCenterId !== 'all' ? selectedCenterId : centers[0]?.id || '');
      setPackageType('Bride');
      setPackagePrice(35000);
      setPackageFeatures('');
      setServicesIncluded('');
      setLocation('');
      setEventDate(getTodayISO());
      setEventTime('08:00 AM');
      setTrialDate('');
      setStaffId(staff[0]?.id || '');
      setStage('Enquiry');
      setPayments([]);
      setDriveLink('');
      setRating(0);
      setReview('');
      setNotes('');
    }
  };

  useEffect(() => {
    if (focusedBookingId) {
      const target = makeupBookings.find((b) => b.id === focusedBookingId);
      if (target) openEditor(target);
      onClearFocus?.();
    }
  }, [focusedBookingId, makeupBookings]);

  const normalizedList = makeupBookings.map(normalizeMakeup);
  const filtered = normalizedList.filter((m) => stageFilter === 'All' || m.stage === stageFilter);

  const handleAddPayment = () => {
    if (payAmount <= 0) return;
    setPayments((prev) => [
      ...prev,
      {
        id: `pay_${Date.now()}`,
        date: payDate,
        amount: Number(payAmount),
        mode: payMode,
        collectedBy: payCollectedBy.trim() || 'Front Desk',
        notes: payNotes.trim(),
      },
    ]);
    setPayNotes('');
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!drawerBooking || !clientName.trim()) return;
    setSaving(true);
    setErrorMsg(null);
    const artist = staff.find((s) => s.id === staffId);
    try {
      await saveMakeupBooking(
        uid,
        salonId,
        {
          centerId,
          bookingCode: drawerBooking.bookingCode,
          clientName: clientName.trim(),
          clientPhone: clientPhone.trim(),
          packageType,
          packagePrice: Number(packagePrice),
          packageFeatures: packageFeatures.trim(),
          servicesIncluded: servicesIncluded.trim(),
          location: location.trim(),
          eventDate,
          eventTime: eventTime.trim(),
          trialDate,
          staffId,
          staffName: artist?.name || '',
          stage,
          payments,
          driveLink: driveLink.trim(),
          rating: Number(rating || 0),
          review: review.trim(),
          notes: notes.trim(),
        },
        drawerBooking.id || undefined
      );
      onNotify(`Saved ${drawerBooking.bookingCode} (${clientName.trim()}).`);
      setDrawerBooking(null);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to save makeup booking.');
    } finally {
      setSaving(false);
    }
  };

  const draftPaid = payments.reduce((s, p) => s + Number(p.amount || 0), 0);
  const draftBalance = Math.max(0, Number(packagePrice || 0) - draftPaid);

  return (
    <div className="space-y-6">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-5 py-3.5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
          {(['All', ...STAGES] as const).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStageFilter(st)}
              className={`px-2.5 py-1.5 text-xs font-medium rounded-md whitespace-nowrap ${
                stageFilter === st
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              {st}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => openEditor()}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-slate-900 dark:bg-teal-600 rounded-lg hover:bg-slate-800 dark:hover:bg-teal-500 whitespace-nowrap"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>New Makeup Booking</span>
        </button>
      </div>

      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="px-6 py-3.5 border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
          Makeup & bridal contracts are tracked separately from salon sales and excluded from Salon P&amp;L.
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-500 dark:text-slate-400 bg-slate-50/70 dark:bg-slate-800/40">
                <th className="py-3 px-6">Code</th>
                <th className="py-3 px-4">Client & Event</th>
                <th className="py-3 px-4">Package & Artist</th>
                <th className="py-3 px-4">Stage</th>
                <th className="py-3 px-4 text-right">Package</th>
                <th className="py-3 px-4 text-right">Paid</th>
                <th className="py-3 px-4 text-right">Balance Due</th>
                <th className="py-3 px-6 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-xs tabular-nums">
              {filtered.map((mk) => (
                <tr
                  key={mk.id}
                  onClick={() => openEditor(mk)}
                  className="hover:bg-slate-50 dark:hover:bg-slate-800/40 cursor-pointer"
                >
                  <td className="py-3.5 px-6 font-mono font-semibold whitespace-nowrap">
                    {mk.bookingCode}
                  </td>
                  <td className="py-3.5 px-4">
                    <p className="font-medium text-slate-900 dark:text-white">{mk.clientName}</p>
                    <p className="text-slate-500">
                      {mk.eventDate || 'TBD'} {mk.eventTime ? `· ${mk.eventTime}` : ''} · {mk.location || 'Studio'}
                    </p>
                  </td>
                  <td className="py-3.5 px-4">
                    <p className="font-medium">{mk.packageType}</p>
                    <p className="text-slate-500">{mk.staffName || 'Unassigned'}</p>
                  </td>
                  <td className="py-3.5 px-4 font-semibold whitespace-nowrap">{mk.stage}</td>
                  <td className="py-3.5 px-4 text-right font-mono">{formatCurrency(mk.packagePrice)}</td>
                  <td className="py-3.5 px-4 text-right font-mono text-emerald-700 dark:text-emerald-400">
                    {formatCurrency(mk.paidTotal)}
                  </td>
                  <td className="py-3.5 px-4 text-right font-mono font-semibold text-amber-700 dark:text-amber-400">
                    {formatCurrency(mk.balanceDue)}
                  </td>
                  <td className="py-3.5 px-6 text-right whitespace-nowrap">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        openEditor(mk);
                      }}
                      className="text-teal-700 dark:text-teal-400 font-medium hover:underline"
                    >
                      Manage
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {drawerBooking && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <div className="fixed inset-0 bg-slate-950/40" onClick={() => setDrawerBooking(null)} />
          <div className="relative z-10 w-full max-w-xl bg-white dark:bg-slate-900 border-l border-slate-200 dark:border-slate-800 h-full flex flex-col">
            <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <div>
                <p className="text-xs font-mono text-teal-700 dark:text-teal-400">
                  {drawerBooking.bookingCode}
                </p>
                <h2 className="font-display text-base font-semibold">
                  {drawerBooking.id ? 'Manage Makeup Booking' : 'New Makeup Booking'}
                </h2>
              </div>
              <button type="button" onClick={() => setDrawerBooking(null)} className="p-1.5">
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSave} className="flex-1 overflow-y-auto p-6 space-y-5 text-xs">
              {errorMsg && (
                <div className="p-3 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300">
                  {errorMsg}
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-500 mb-1">Client Name</label>
                  <input
                    type="text"
                    required
                    value={clientName}
                    onChange={(e) => setClientName(e.target.value)}
                    className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                  />
                </div>
                <div>
                  <label className="block text-slate-500 mb-1">Phone</label>
                  <input
                    type="text"
                    value={clientPhone}
                    onChange={(e) => setClientPhone(e.target.value)}
                    className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-slate-500 mb-1">Package Type</label>
                  <select
                    value={packageType}
                    onChange={(e) => setPackageType(e.target.value as MakeupPackageType)}
                    className="w-full h-9 px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                  >
                    <option value="Bride">Bride</option>
                    <option value="Groom">Groom</option>
                    <option value="Party">Party</option>
                  </select>
                </div>
                <div>
                  <label className="block text-slate-500 mb-1">Package Price (₹)</label>
                  <input
                    type="number"
                    min={0}
                    value={packagePrice}
                    onChange={(e) => setPackagePrice(Number(e.target.value))}
                    className="w-full h-9 px-2 font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                  />
                </div>
                <div>
                  <label className="block text-slate-500 mb-1">Workflow Stage</label>
                  <select
                    value={stage}
                    onChange={(e) => setStage(e.target.value as MakeupStage)}
                    className="w-full h-9 px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                  >
                    {STAGES.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-slate-500 mb-1">Event Date</label>
                  <input
                    type="date"
                    value={eventDate}
                    onChange={(e) => setEventDate(e.target.value)}
                    className="w-full h-9 px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                  />
                </div>
                <div>
                  <label className="block text-slate-500 mb-1">Event Time</label>
                  <input
                    type="text"
                    value={eventTime}
                    onChange={(e) => setEventTime(e.target.value)}
                    className="w-full h-9 px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                  />
                </div>
                <div>
                  <label className="block text-slate-500 mb-1">Trial Date</label>
                  <input
                    type="date"
                    value={trialDate}
                    onChange={(e) => setTrialDate(e.target.value)}
                    className="w-full h-9 px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-500 mb-1">Lead Artist</label>
                  <select
                    value={staffId}
                    onChange={(e) => setStaffId(e.target.value)}
                    className="w-full h-9 px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                  >
                    {staff.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-slate-500 mb-1">Venue / Location</label>
                  <input
                    type="text"
                    value={location}
                    onChange={(e) => setLocation(e.target.value)}
                    className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                  />
                </div>
              </div>

              {/* Payment Ledger */}
              <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 space-y-3">
                <div className="flex items-center justify-between font-semibold">
                  <span>Payment Ledger</span>
                  <span className="font-mono tabular-nums">
                    Paid {formatCurrency(draftPaid)} · Due {formatCurrency(draftBalance)}
                  </span>
                </div>

                {payments.map((p) => (
                  <div
                    key={p.id}
                    className="flex items-center justify-between gap-2 bg-white dark:bg-slate-900 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800"
                  >
                    <div>
                      <p className="font-mono font-semibold">{formatCurrency(p.amount)} · {p.mode}</p>
                      <p className="text-[11px] text-slate-500">
                        {p.date} · {p.collectedBy} {p.notes ? `· ${p.notes}` : ''}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setPayments((prev) => prev.filter((x) => x.id !== p.id))}
                      className="text-slate-400 hover:text-rose-600"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}

                <div className="grid grid-cols-5 gap-2 pt-2 border-t border-slate-200 dark:border-slate-700">
                  <input
                    type="number"
                    min={1}
                    value={payAmount}
                    onChange={(e) => setPayAmount(Number(e.target.value))}
                    placeholder="Amount ₹"
                    className="h-8 px-2 font-mono rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                  />
                  <select
                    value={payMode}
                    onChange={(e) => setPayMode(e.target.value as 'Cash' | 'UPI' | 'Card' | 'Bank')}
                    className="h-8 px-1.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                  >
                    <option value="UPI">UPI</option>
                    <option value="Cash">Cash</option>
                    <option value="Card">Card</option>
                    <option value="Bank">Bank</option>
                  </select>
                  <input
                    type="date"
                    value={payDate}
                    onChange={(e) => setPayDate(e.target.value)}
                    className="h-8 px-1.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                  />
                  <input
                    type="text"
                    value={payCollectedBy}
                    onChange={(e) => setPayCollectedBy(e.target.value)}
                    placeholder="Collected by"
                    className="h-8 px-2 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                  />
                  <button
                    type="button"
                    onClick={handleAddPayment}
                    className="h-8 px-2 font-medium text-white bg-slate-900 dark:bg-teal-600 rounded"
                  >
                    + Add Pay
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-slate-500 mb-1">Package Features & Services</label>
                <textarea
                  rows={2}
                  value={packageFeatures}
                  onChange={(e) => setPackageFeatures(e.target.value)}
                  className="w-full p-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-500 mb-1">Google Drive Link</label>
                  <div className="flex gap-1.5">
                    <input
                      type="url"
                      value={driveLink}
                      onChange={(e) => setDriveLink(e.target.value)}
                      placeholder="https://drive.google.com/..."
                      className="w-full h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                    />
                    {driveLink && (
                      <a
                        href={driveLink}
                        target="_blank"
                        rel="noreferrer"
                        className="h-9 px-2.5 flex items-center rounded-lg border border-slate-200 dark:border-slate-700"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    )}
                  </div>
                </div>

                <div>
                  <label className="block text-slate-500 mb-1">Client Rating (Required to Close)</label>
                  <div className="flex items-center gap-1.5 h-9">
                    {[1, 2, 3, 4, 5].map((star) => (
                      <button
                        key={star}
                        type="button"
                        onClick={() => setRating(star)}
                        className={`p-1 ${
                          star <= rating ? 'text-amber-500' : 'text-slate-300 dark:text-slate-700'
                        }`}
                      >
                        <Star className="w-4 h-4 fill-current" />
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-slate-500 mb-1">Client Review & Notes</label>
                <textarea
                  rows={2}
                  value={review}
                  onChange={(e) => setReview(e.target.value)}
                  placeholder="Client feedback..."
                  className="w-full p-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                />
              </div>

              <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between">
                {drawerBooking.id ? (
                  <button
                    type="button"
                    onClick={async () => {
                      await deleteMakeupBooking(salonId, drawerBooking.id);
                      setDrawerBooking(null);
                      onNotify(`Deleted ${drawerBooking.bookingCode}.`);
                    }}
                    className="text-rose-700 dark:text-rose-400 hover:underline"
                  >
                    Delete Booking
                  </button>
                ) : (
                  <span />
                )}
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => setDrawerBooking(null)}
                    className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="px-4 py-2 font-medium text-white bg-slate-900 dark:bg-teal-600 rounded-lg"
                  >
                    {saving ? 'Saving...' : 'Save Booking'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

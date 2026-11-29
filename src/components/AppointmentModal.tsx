import React, { useState, useEffect } from 'react';
import { X } from 'lucide-react';
import { AppointmentStatus, Center, Client, ServiceItem, StaffMember } from '../types/salon';
import { createAppointment } from '../lib/salonActions';
import { formatCurrency, formatMinutesToTime, getTodayISO } from '../lib/format';

interface AppointmentModalProps {
  isOpen: boolean;
  onClose: () => void;
  uid: string;
  salonId: string;
  centers: Center[];
  staff: StaffMember[];
  services: ServiceItem[];
  clients: Client[];
  defaultCenterId: string;
  prefillDate?: string;
  prefillStaffId?: string;
  prefillStartMinutes?: number;
  onCreated?: (message: string) => void;
}

const TIME_SLOTS = Array.from({ length: 45 }, (_, i) => 540 + i * 15);
const SOURCES = ['Walk-in', 'WhatsApp', 'Phone', 'Instagram', 'Google Maps', 'Membership', 'Enquiry'];

export const AppointmentModal: React.FC<AppointmentModalProps> = ({
  isOpen,
  onClose,
  uid,
  salonId,
  centers,
  staff,
  services,
  clients,
  defaultCenterId,
  prefillDate,
  prefillStaffId,
  prefillStartMinutes,
  onCreated,
}) => {
  const activeServices = services.filter((s) => s.active);
  const resolvedDefaultCenter =
    defaultCenterId !== 'all' ? defaultCenterId : centers[0]?.id || '';

  const [centerId, setCenterId] = useState(resolvedDefaultCenter);
  const [clientId, setClientId] = useState(clients[0]?.id || '');
  const [staffId, setStaffId] = useState(prefillStaffId || staff[0]?.id || '');
  const [serviceId, setServiceId] = useState(activeServices[0]?.id || '');
  const [date, setDate] = useState(prefillDate || getTodayISO());
  const [startMinutes, setStartMinutes] = useState(prefillStartMinutes || 600);
  const [source, setSource] = useState('Walk-in');
  const [roomOrChair, setRoomOrChair] = useState('Chair 01');
  const [status, setStatus] = useState<AppointmentStatus>('confirmed');
  const [customDuration, setCustomDuration] = useState<number>(activeServices[0]?.durationMinutes || 60);
  const [customPrice, setCustomPrice] = useState<number>(activeServices[0]?.price || 0);
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    const cId = defaultCenterId !== 'all' ? defaultCenterId : centers[0]?.id || '';
    setCenterId(cId);
    if (prefillDate) setDate(prefillDate);
    if (prefillStartMinutes) setStartMinutes(prefillStartMinutes);
    if (prefillStaffId) {
      setStaffId(prefillStaffId);
      const stf = staff.find((s) => s.id === prefillStaffId);
      if (stf) setCenterId(stf.centerId);
    } else {
      const centerStaff = staff.filter((s) => s.centerId === cId && s.status === 'active');
      if (centerStaff[0]) setStaffId(centerStaff[0].id);
    }
    if (!clientId && clients[0]) setClientId(clients[0].id);
    const initialSrv = activeServices.find((s) => s.id === serviceId) || activeServices[0];
    if (initialSrv) {
      if (!serviceId) setServiceId(initialSrv.id);
      setCustomDuration(initialSrv.durationMinutes);
      setCustomPrice(initialSrv.price);
    }
    setError(null);
  }, [isOpen, defaultCenterId, prefillDate, prefillStaffId, prefillStartMinutes]);

  if (!isOpen) return null;

  const centerStaff = staff.filter((s) => s.centerId === centerId);
  const selectedService = activeServices.find((s) => s.id === serviceId) || activeServices[0];
  const selectedClient = clients.find((c) => c.id === clientId);
  const selectedStaff = staff.find((s) => s.id === staffId) || centerStaff[0];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedClient || !selectedStaff || !selectedService || !centerId) {
      setError('Please select a branch, customer, provider, and service.');
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      await createAppointment(uid, salonId, {
        centerId,
        clientId: selectedClient.id,
        clientName: selectedClient.fullName,
        staffId: selectedStaff.id,
        staffName: selectedStaff.name,
        serviceId: selectedService.id,
        serviceName: selectedService.name,
        category: selectedService.category,
        date,
        startMinutes,
        durationMinutes: Math.max(10, Math.round(customDuration) || selectedService.durationMinutes),
        price: Math.max(0, Number(customPrice) || 0),
        status,
        source,
        roomOrChair: roomOrChair.trim() || 'Chair 01',
        notes: notes.trim(),
      });
      onCreated?.(`Booked ${selectedService.name} for ${selectedClient.fullName}.`);
      setNotes('');
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save appointment.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="fixed inset-0 bg-slate-950/40" onClick={onClose} aria-hidden="true" />
      <div className="relative z-10 w-full max-w-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-lg overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
            Book Appointment
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-1.5 rounded-md text-slate-500 hover:text-slate-900 dark:hover:text-white"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4 max-h-[82vh] overflow-y-auto">
          {error && (
            <div className="p-3 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 text-xs text-rose-800 dark:text-rose-200">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Location
              </label>
              <select
                value={centerId}
                onChange={(e) => {
                  const newCtr = e.target.value;
                  setCenterId(newCtr);
                  const firstInCtr = staff.find((s) => s.centerId === newCtr);
                  if (firstInCtr) setStaffId(firstInCtr.id);
                }}
                className="w-full h-10 px-3 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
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
                Customer
              </label>
              <select
                value={clientId}
                onChange={(e) => setClientId(e.target.value)}
                className="w-full h-10 px-3 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
              >
                {clients.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.fullName} ({c.phone})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Provider
              </label>
              <select
                value={staffId}
                onChange={(e) => setStaffId(e.target.value)}
                className="w-full h-10 px-3 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
              >
                {(centerStaff.length > 0 ? centerStaff : staff).map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} · {s.roleTitle}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Service
              </label>
              <select
                value={serviceId}
                onChange={(e) => {
                  const nextId = e.target.value;
                  setServiceId(nextId);
                  const srv = activeServices.find((s) => s.id === nextId);
                  if (srv) {
                    setCustomDuration(srv.durationMinutes);
                    setCustomPrice(srv.price);
                  }
                }}
                className="w-full h-10 px-3 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
              >
                {activeServices.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({s.durationMinutes}m · {formatCurrency(s.price)})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Date
              </label>
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                required
                className="w-full h-10 px-3 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 tabular-nums"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Start Time
              </label>
              <select
                value={startMinutes}
                onChange={(e) => setStartMinutes(Number(e.target.value))}
                className="w-full h-10 px-3 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 tabular-nums"
              >
                {TIME_SLOTS.map((m) => (
                  <option key={m} value={m}>
                    {formatMinutesToTime(m)}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Source
              </label>
              <select
                value={source}
                onChange={(e) => setSource(e.target.value)}
                className="w-full h-10 px-3 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
              >
                {SOURCES.map((src) => (
                  <option key={src} value={src}>
                    {src}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Status
              </label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as AppointmentStatus)}
                className="w-full h-10 px-2.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
              >
                <option value="booked">Booked</option>
                <option value="confirmed">Confirmed</option>
                <option value="checked_in">Checked In</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Chair / Suite
              </label>
              <input
                type="text"
                value={roomOrChair}
                onChange={(e) => setRoomOrChair(e.target.value)}
                placeholder="Chair 01"
                maxLength={60}
                className="w-full h-10 px-2.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Duration (m)
              </label>
              <input
                type="number"
                min={10}
                step={5}
                value={customDuration}
                onChange={(e) => setCustomDuration(Number(e.target.value))}
                className="w-full h-10 px-2.5 text-xs font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Price (₹)
              </label>
              <input
                type="number"
                min={0}
                step="1"
                value={customPrice}
                onChange={(e) => setCustomPrice(Number(e.target.value))}
                className="w-full h-10 px-2.5 text-xs font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 tabular-nums"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
              Notes & Preferences
            </label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              maxLength={500}
              placeholder="Formula reminders, add-on requests..."
              className="w-full p-3 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
            />
          </div>

          <div className="pt-2 flex items-center justify-end gap-3 border-t border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-slate-700 dark:text-slate-300 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors whitespace-nowrap shrink-0"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 text-sm font-medium text-white bg-slate-900 dark:bg-teal-600 rounded-lg hover:bg-slate-800 dark:hover:bg-teal-500 transition-colors disabled:opacity-60 whitespace-nowrap shrink-0"
            >
              {submitting ? 'Booking...' : 'Confirm Booking'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

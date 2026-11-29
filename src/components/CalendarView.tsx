import React, { useState } from 'react';
import { ChevronLeft, ChevronRight, X, Clock, User, Scissors, CreditCard, MessageCircle } from 'lucide-react';
import { Appointment, AppointmentStatus, Client, ServiceItem, StaffMember } from '../types/salon';
import {
  addDaysISO,
  buildWhatsAppUrl,
  formatCurrency,
  formatDateDisplay,
  formatHour,
  formatMinutesToTime,
  getInitials,
  getTodayISO,
} from '../lib/format';
import {
  deleteAppointment,
  updateAppointmentDetails,
  updateAppointmentStatus,
} from '../lib/salonActions';

interface CalendarViewProps {
  salonId: string;
  staff: StaffMember[];
  services: ServiceItem[];
  clients: Client[];
  appointments: Appointment[];
  selectedDate: string;
  onChangeDate: (iso: string) => void;
  onBookSlot: (staffId: string, startMinutes: number) => void;
  onCheckoutAppointment: (appointment: Appointment) => void;
  onNotify: (msg: string) => void;
}

const START_HOUR = 9;
const END_HOUR = 21;
const SLOT_MINUTES = 30;
const ROW_HEIGHT = 46;
const TOTAL_SLOTS = ((END_HOUR - START_HOUR) * 60) / SLOT_MINUTES;

const STATUS_STYLE: Record<AppointmentStatus, string> = {
  booked: 'bg-sky-50 dark:bg-sky-950/60 border-sky-300 dark:border-sky-700 text-sky-950 dark:text-sky-100',
  confirmed: 'bg-violet-50 dark:bg-violet-950/60 border-violet-300 dark:border-violet-700 text-violet-950 dark:text-violet-100',
  checked_in: 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-300 dark:border-emerald-700 text-emerald-950 dark:text-emerald-100',
  in_service: 'bg-amber-50 dark:bg-amber-950/60 border-amber-300 dark:border-amber-700 text-amber-950 dark:text-amber-100',
  completed: 'bg-slate-100 dark:bg-slate-800/80 border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300',
  cancelled: 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200 opacity-75',
  no_show: 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200 opacity-75',
};

const STATUS_TEXT: Record<AppointmentStatus, string> = {
  booked: 'Booked',
  confirmed: 'Confirmed',
  checked_in: 'Checked In',
  in_service: 'In Service',
  completed: 'Completed',
  cancelled: 'Cancelled',
  no_show: 'No Show',
};

const SOURCES = ['Walk-in', 'WhatsApp', 'Instagram', 'Google Maps', 'Membership', 'Phone', 'Referral'];

export const CalendarView: React.FC<CalendarViewProps> = ({
  salonId,
  staff,
  services,
  clients,
  appointments,
  selectedDate,
  onChangeDate,
  onBookSlot,
  onCheckoutAppointment,
  onNotify,
}) => {
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'completed'>('active');
  const [activeAppointment, setActiveAppointment] = useState<Appointment | null>(null);
  const [rescheduleStaffId, setRescheduleStaffId] = useState('');
  const [rescheduleServiceId, setRescheduleServiceId] = useState('');
  const [rescheduleMinutes, setRescheduleMinutes] = useState(600);
  const [rescheduleDuration, setRescheduleDuration] = useState(60);
  const [reschedulePrice, setReschedulePrice] = useState(0);
  const [rescheduleSource, setRescheduleSource] = useState('Walk-in');
  const [rescheduleNotes, setRescheduleNotes] = useState('');
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [failedAvatars, setFailedAvatars] = useState<Record<string, boolean>>({});

  const visibleStaff = staff.filter((s) => s.status !== 'off_duty');
  const allForDate = appointments.filter((a) => a.date === selectedDate);
  const dayAppointments = allForDate.filter((a) => {
    if (statusFilter === 'active') return a.status !== 'cancelled' && a.status !== 'no_show';
    if (statusFilter === 'completed') return a.status === 'completed';
    return true;
  });

  const cancelledCount = allForDate.filter((a) => a.status === 'cancelled').length;
  const noShowCount = allForDate.filter((a) => a.status === 'no_show').length;
  const completedCount = allForDate.filter((a) => a.status === 'completed').length;

  const openInspector = (apt: Appointment) => {
    setActiveAppointment(apt);
    setRescheduleStaffId(apt.staffId);
    setRescheduleServiceId(apt.serviceId);
    setRescheduleMinutes(apt.startMinutes);
    setRescheduleDuration(apt.durationMinutes);
    setReschedulePrice(apt.price);
    setRescheduleSource(apt.source || 'Walk-in');
    setRescheduleNotes(apt.notes);
    setConfirmDelete(false);
  };

  const handleStatusChange = async (nextStatus: AppointmentStatus) => {
    if (!activeAppointment) return;
    setBusy(true);
    try {
      await updateAppointmentStatus(salonId, activeAppointment.id, nextStatus);
      setActiveAppointment({ ...activeAppointment, status: nextStatus });
      onNotify(`Appointment updated to ${STATUS_TEXT[nextStatus]}.`);
    } finally {
      setBusy(false);
    }
  };

  const handleServiceChange = (nextServiceId: string) => {
    setRescheduleServiceId(nextServiceId);
    const selectedSrv = services.find((s) => s.id === nextServiceId);
    if (selectedSrv) {
      setRescheduleDuration(selectedSrv.durationMinutes);
      setReschedulePrice(selectedSrv.price);
    }
  };

  const handleSaveScheduleEdit = async () => {
    if (!activeAppointment) return;
    const targetStaff = staff.find((s) => s.id === rescheduleStaffId);
    if (!targetStaff) return;
    const targetService = services.find((s) => s.id === rescheduleServiceId);
    const nextServiceId = targetService ? targetService.id : activeAppointment.serviceId;
    const nextServiceName = targetService ? targetService.name : activeAppointment.serviceName;
    const nextCategory = targetService ? targetService.category : activeAppointment.category;
    const nextDuration = Math.max(15, Math.round(rescheduleDuration) || activeAppointment.durationMinutes);
    const nextPrice = Math.max(0, Number(reschedulePrice) || 0);

    setBusy(true);
    try {
      await updateAppointmentDetails(salonId, activeAppointment.id, {
        date: activeAppointment.date,
        startMinutes: rescheduleMinutes,
        durationMinutes: nextDuration,
        staffId: targetStaff.id,
        staffName: targetStaff.name,
        serviceId: nextServiceId,
        serviceName: nextServiceName,
        category: nextCategory,
        price: nextPrice,
        source: rescheduleSource,
        roomOrChair: activeAppointment.roomOrChair,
        notes: rescheduleNotes.trim(),
        status: activeAppointment.status,
      });
      setActiveAppointment({
        ...activeAppointment,
        staffId: targetStaff.id,
        staffName: targetStaff.name,
        serviceId: nextServiceId,
        serviceName: nextServiceName,
        category: nextCategory,
        durationMinutes: nextDuration,
        price: nextPrice,
        source: rescheduleSource,
        startMinutes: rescheduleMinutes,
        notes: rescheduleNotes.trim(),
      });
      onNotify(
        `Updated ${activeAppointment.clientName}: ${nextServiceName} at ${formatMinutesToTime(rescheduleMinutes)}.`
      );
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async () => {
    if (!activeAppointment) return;
    setBusy(true);
    try {
      await deleteAppointment(salonId, activeAppointment.id);
      onNotify(`Removed appointment for ${activeAppointment.clientName}.`);
      setActiveAppointment(null);
    } finally {
      setBusy(false);
    }
  };

  const isTerminal =
    activeAppointment?.status === 'completed' ||
    activeAppointment?.status === 'cancelled' ||
    activeAppointment?.status === 'no_show';

  const inspectedClient = activeAppointment
    ? clients.find((c) => c.id === activeAppointment.clientId)
    : undefined;

  return (
    <div className="space-y-5">
      {/* Calendar Controls Bar & Color Key */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-xl px-5 py-3.5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => onChangeDate(addDaysISO(selectedDate, -1))}
              aria-label="Previous day"
              className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-violet-50 dark:hover:bg-slate-800 transition-colors"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => onChangeDate(getTodayISO())}
              className="px-3 py-1.5 text-xs font-semibold rounded-lg border border-violet-200 dark:border-violet-800 bg-violet-50 dark:bg-violet-950/40 text-violet-700 dark:text-violet-300 hover:bg-violet-100 transition-colors whitespace-nowrap"
            >
              Today
            </button>
            <button
              type="button"
              onClick={() => onChangeDate(addDaysISO(selectedDate, 1))}
              aria-label="Next day"
              className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-violet-50 dark:hover:bg-slate-800 transition-colors"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
            <input
              type="date"
              value={selectedDate}
              onChange={(e) => e.target.value && onChangeDate(e.target.value)}
              aria-label="Select date"
              className="ml-1 h-9 px-3 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 tabular-nums"
            />
            <span className="hidden md:inline ml-2 text-sm font-semibold text-slate-800 dark:text-slate-200">
              {formatDateDisplay(selectedDate)}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-4">
            <div className="hidden sm:flex items-center gap-3 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              <span>Total {allForDate.length}</span>
              <span>·</span>
              <span className="text-emerald-700 dark:text-emerald-400 font-semibold">Done {completedCount}</span>
              <span>·</span>
              <span className="text-rose-700 dark:text-rose-400 font-semibold">
                Cancelled {cancelledCount} · No-show {noShowCount}
              </span>
            </div>

            <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
              {(
                [
                  { id: 'active', label: 'Active Book' },
                  { id: 'completed', label: 'Completed' },
                  { id: 'all', label: 'All Statuses' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setStatusFilter(tab.id)}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    statusFilter === tab.id
                      ? 'bg-violet-600 text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="pt-2.5 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 text-[11px] text-slate-600 dark:text-slate-400">
          <div className="flex flex-wrap items-center gap-4">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-sm bg-sky-500 inline-block" />
              Booked
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-sm bg-violet-600 inline-block" />
              Confirmed
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-sm bg-emerald-500 inline-block" />
              Checked In
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-sm bg-amber-500 inline-block" />
              In Service
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-sm bg-slate-400 inline-block" />
              Completed
            </span>
          </div>
          <span className="text-violet-700 dark:text-violet-400 font-medium">
            Tip: Click any open time slot to book, or click a card to check in & bill
          </span>
        </div>
      </div>

      {/* Resource Time Grid */}
      {visibleStaff.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-12 text-center">
          <p className="text-sm text-slate-600 dark:text-slate-400">
            No active providers scheduled for the selected center.
          </p>
        </div>
      ) : (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <div className="min-w-[760px]">
              {/* Staff Column Headers */}
              <div
                className="grid border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-800/40"
                style={{
                  gridTemplateColumns: `84px repeat(${visibleStaff.length}, minmax(180px, 1fr))`,
                }}
              >
                <div className="p-3 border-r border-slate-200 dark:border-slate-800 flex items-center justify-center text-xs font-medium text-slate-500 dark:text-slate-400">
                  Time
                </div>
                {visibleStaff.map((member) => {
                  const memberBookings = dayAppointments.filter(
                    (a) => a.staffId === member.id && a.status !== 'cancelled'
                  );
                  return (
                    <div
                      key={member.id}
                      className="p-3 border-r last:border-r-0 border-slate-200 dark:border-slate-800 flex items-center gap-3"
                    >
                      <div className="w-9 h-9 rounded-full overflow-hidden bg-slate-200 dark:bg-slate-700 shrink-0 flex items-center justify-center text-xs font-semibold text-slate-700 dark:text-slate-200">
                        {member.avatarUrl && !failedAvatars[member.id] ? (
                          <img
                            src={member.avatarUrl}
                            alt={member.name}
                            referrerPolicy="no-referrer"
                            onError={() =>
                              setFailedAvatars((prev) => ({ ...prev, [member.id]: true }))
                            }
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <span>{getInitials(member.name)}</span>
                        )}
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                          {member.name}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400 truncate tabular-nums">
                          {member.roleTitle} · {memberBookings.length} appts
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Grid Body */}
              <div
                className="grid relative"
                style={{
                  gridTemplateColumns: `84px repeat(${visibleStaff.length}, minmax(180px, 1fr))`,
                }}
              >
                <div className="border-r border-slate-200 dark:border-slate-800">
                  {Array.from({ length: TOTAL_SLOTS }, (_, idx) => {
                    const mins = START_HOUR * 60 + idx * SLOT_MINUTES;
                    const isHour = mins % 60 === 0;
                    return (
                      <div
                        key={mins}
                        style={{ height: `${ROW_HEIGHT}px` }}
                        className={`px-2 flex items-start justify-end pt-1 text-[11px] font-mono tabular-nums ${
                          isHour
                            ? 'text-slate-600 dark:text-slate-300 border-b border-slate-200 dark:border-slate-800'
                            : 'text-slate-400 dark:text-slate-500 border-b border-slate-100 dark:border-slate-800/60'
                        }`}
                      >
                        {isHour ? formatHour(Math.floor(mins / 60)) : ''}
                      </div>
                    );
                  })}
                </div>

                {visibleStaff.map((member) => {
                  const memberAppts = dayAppointments.filter((a) => a.staffId === member.id);
                  return (
                    <div
                      key={member.id}
                      className="relative border-r last:border-r-0 border-slate-200 dark:border-slate-800"
                    >
                      {Array.from({ length: TOTAL_SLOTS }, (_, idx) => {
                        const mins = START_HOUR * 60 + idx * SLOT_MINUTES;
                        const isHour = mins % 60 === 0;
                        const outsideShift =
                          mins < member.shiftStartHour * 60 || mins >= member.shiftEndHour * 60;
                        return (
                          <button
                            key={mins}
                            type="button"
                            onClick={() => onBookSlot(member.id, mins)}
                            title={`Book ${member.name} at ${formatMinutesToTime(mins)}`}
                            style={{ height: `${ROW_HEIGHT}px` }}
                            className={`group w-full flex items-center px-2.5 text-left transition-colors ${
                              isHour
                                ? 'border-b border-slate-200 dark:border-slate-800'
                                : 'border-b border-slate-100 dark:border-slate-800/60'
                            } ${
                              outsideShift
                                ? 'bg-slate-50/80 dark:bg-slate-950/40 hover:bg-slate-100 dark:hover:bg-slate-800/60'
                                : 'hover:bg-violet-50/70 dark:hover:bg-violet-950/30'
                            }`}
                          >
                            <span className="opacity-0 group-hover:opacity-100 text-[11px] font-semibold text-violet-700 dark:text-violet-300 transition-opacity">
                              + Book {formatMinutesToTime(mins)}
                            </span>
                          </button>
                        );
                      })}

                      {memberAppts.map((apt) => {
                        const offsetMins = Math.max(0, apt.startMinutes - START_HOUR * 60);
                        const topPx = (offsetMins / SLOT_MINUTES) * ROW_HEIGHT + 2;
                        const heightPx = Math.max(
                          34,
                          (apt.durationMinutes / SLOT_MINUTES) * ROW_HEIGHT - 4
                        );
                        return (
                          <button
                            key={apt.id}
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              openInspector(apt);
                            }}
                            style={{ top: `${topPx}px`, height: `${heightPx}px` }}
                            className={`absolute inset-x-1.5 rounded-lg border px-2.5 py-1.5 text-left overflow-hidden shadow-xs transition-transform hover:scale-[1.01] focus:outline-none focus:ring-2 focus:ring-violet-600 ${STATUS_STYLE[apt.status]}`}
                          >
                            <div className="flex items-center justify-between gap-1 text-[11px] font-mono tabular-nums opacity-85">
                              <span>{formatMinutesToTime(apt.startMinutes)}</span>
                              <span className="font-sans font-semibold">
                                {STATUS_TEXT[apt.status]}
                              </span>
                            </div>
                            <p className="mt-0.5 text-xs font-semibold truncate">
                              {apt.clientName}
                            </p>
                            {heightPx >= 56 && (
                              <p className="text-[11px] opacity-80 truncate">
                                {apt.serviceName} · {apt.source || 'Walk-in'}
                              </p>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Appointment Inspector Drawer */}
      {activeAppointment && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <div
            className="fixed inset-0 bg-slate-950/35"
            onClick={() => setActiveAppointment(null)}
            aria-hidden="true"
          />
          <div className="relative z-10 w-full max-w-md bg-white dark:bg-slate-900 border-l border-slate-200 dark:border-slate-800 h-full flex flex-col">
            <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <div>
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  Appointment Ticket · {activeAppointment.source || 'Walk-in'}
                </p>
                <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                  {activeAppointment.clientName}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setActiveAppointment(null)}
                aria-label="Close inspector"
                className="p-1.5 rounded-md text-slate-500 hover:text-slate-900 dark:hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-6">
              <div className="space-y-3 text-sm">
                <div className="flex items-center justify-between">
                  <span className="text-slate-500 dark:text-slate-400">Current Status</span>
                  <span className="font-semibold text-slate-900 dark:text-white">
                    {STATUS_TEXT[activeAppointment.status]}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                    <Scissors className="w-3.5 h-3.5" />
                    Service
                  </span>
                  <span className="font-medium text-slate-900 dark:text-slate-100 text-right">
                    {activeAppointment.serviceName}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5" />
                    Duration & Price
                  </span>
                  <span className="font-mono text-slate-900 dark:text-slate-100 tabular-nums">
                    {activeAppointment.durationMinutes} min · {formatCurrency(activeAppointment.price)}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                    <User className="w-3.5 h-3.5" />
                    Suite / Chair
                  </span>
                  <span className="text-slate-900 dark:text-slate-100">
                    {activeAppointment.roomOrChair}
                  </span>
                </div>

                {inspectedClient?.phone && (
                  <div className="pt-2">
                    <a
                      href={buildWhatsAppUrl(
                        inspectedClient.phone,
                        `Hi ${activeAppointment.clientName}, reminder for your ${activeAppointment.serviceName} with ${activeAppointment.staffName} on ${activeAppointment.date} at ${formatMinutesToTime(activeAppointment.startMinutes)}.`
                      )}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/30"
                    >
                      <MessageCircle className="w-3.5 h-3.5" />
                      <span>Send WhatsApp Reminder</span>
                    </a>
                  </div>
                )}
              </div>

              {!isTerminal && (
                <div className="pt-5 border-t border-slate-200 dark:border-slate-800 space-y-3">
                  <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                    Front Desk Workflow (1 → 2 → 3)
                  </p>
                  <div className="grid grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      disabled={busy || activeAppointment.status === 'checked_in'}
                      onClick={() => handleStatusChange('checked_in')}
                      className="px-3 py-2 text-xs font-semibold rounded-lg border border-sky-300 dark:border-sky-800 bg-sky-50 dark:bg-sky-950/40 text-sky-800 dark:text-sky-200 hover:bg-sky-100 disabled:opacity-45"
                    >
                      1. Check In Guest
                    </button>
                    <button
                      type="button"
                      disabled={busy || activeAppointment.status === 'in_service'}
                      onClick={() => handleStatusChange('in_service')}
                      className="px-3 py-2 text-xs font-semibold rounded-lg border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-200 hover:bg-amber-100 disabled:opacity-45"
                    >
                      2. Start Service
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => {
                        onCheckoutAppointment(activeAppointment);
                        setActiveAppointment(null);
                      }}
                      className="col-span-2 inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold rounded-lg bg-gradient-to-r from-emerald-600 to-teal-600 text-white hover:from-emerald-700 hover:to-teal-700 shadow-sm shadow-emerald-600/25"
                    >
                      <CreditCard className="w-3.5 h-3.5" />
                      <span>3. Proceed to POS Checkout</span>
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleStatusChange('cancelled')}
                      className="px-3 py-2 text-xs font-medium rounded-lg border border-rose-200 dark:border-rose-900 text-rose-700 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                    >
                      Cancel Booking
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleStatusChange('no_show')}
                      className="px-3 py-2 text-xs font-medium rounded-lg border border-rose-200 dark:border-rose-900 text-rose-700 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                    >
                      Mark No Show
                    </button>
                  </div>
                </div>
              )}

              {!isTerminal && (
                <div className="pt-5 border-t border-slate-200 dark:border-slate-800 space-y-3">
                  <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    Edit Service, Time, Source & Notes
                  </p>
                  <div>
                    <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">
                      Service
                    </label>
                    <select
                      value={rescheduleServiceId}
                      onChange={(e) => handleServiceChange(e.target.value)}
                      className="w-full h-9 px-3 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                    >
                      {services
                        .filter((s) => s.active || s.id === rescheduleServiceId)
                        .map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.name} ({s.durationMinutes}m · {formatCurrency(s.price)})
                          </option>
                        ))}
                    </select>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">
                        Duration (min)
                      </label>
                      <input
                        type="number"
                        min={15}
                        step={5}
                        value={rescheduleDuration}
                        onChange={(e) => setRescheduleDuration(Number(e.target.value))}
                        className="w-full h-9 px-3 text-sm font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">
                        Price (₹)
                      </label>
                      <input
                        type="number"
                        min={0}
                        step="1"
                        value={reschedulePrice}
                        onChange={(e) => setReschedulePrice(Number(e.target.value))}
                        className="w-full h-9 px-3 text-sm font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 tabular-nums"
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">
                        Provider
                      </label>
                      <select
                        value={rescheduleStaffId}
                        onChange={(e) => setRescheduleStaffId(e.target.value)}
                        className="w-full h-9 px-3 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                      >
                        {staff.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">
                        Booking Source
                      </label>
                      <select
                        value={rescheduleSource}
                        onChange={(e) => setRescheduleSource(e.target.value)}
                        className="w-full h-9 px-3 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                      >
                        {SOURCES.map((src) => (
                          <option key={src} value={src}>
                            {src}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">
                      Start Time
                    </label>
                    <select
                      value={rescheduleMinutes}
                      onChange={(e) => setRescheduleMinutes(Number(e.target.value))}
                      className="w-full h-9 px-3 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 tabular-nums"
                    >
                      {Array.from({ length: 45 }, (_, i) => 540 + i * 15).map((m) => (
                        <option key={m} value={m}>
                          {formatMinutesToTime(m)}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">
                      Notes
                    </label>
                    <textarea
                      rows={2}
                      value={rescheduleNotes}
                      onChange={(e) => setRescheduleNotes(e.target.value)}
                      className="w-full p-2.5 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                    />
                  </div>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleSaveScheduleEdit}
                    className="w-full py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white hover:bg-slate-100 dark:hover:bg-slate-700"
                  >
                    {busy ? 'Saving...' : 'Save Changes'}
                  </button>
                </div>
              )}

              <div className="pt-5 border-t border-slate-200 dark:border-slate-800">
                {!confirmDelete ? (
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(true)}
                    className="text-xs font-medium text-rose-700 dark:text-rose-400 hover:underline"
                  >
                    Delete appointment record
                  </button>
                ) : (
                  <div className="flex items-center justify-between gap-2 p-3 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900">
                    <span className="text-xs text-rose-800 dark:text-rose-200">
                      Permanently remove?
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setConfirmDelete(false)}
                        className="px-2.5 py-1 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
                      >
                        Keep
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={handleDelete}
                        className="px-2.5 py-1 text-xs font-medium rounded bg-rose-700 text-white hover:bg-rose-800"
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

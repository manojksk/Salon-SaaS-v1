import React, { useState } from 'react';
import { Plus, X, Pencil } from 'lucide-react';
import {
  AttendanceRecord,
  AttendanceStatus,
  Center,
  Invoice,
  RosterEntry,
  StaffMember,
  StaffStatus,
} from '../types/salon';
import {
  createStaffMember,
  updateStaffMember,
  updateStaffStatus,
  upsertAttendanceRecord,
  upsertRosterEntry,
} from '../lib/salonActions';
import { formatCurrency, formatHour, getInitials, getTodayISO } from '../lib/format';

interface StaffViewProps {
  uid: string;
  salonId: string;
  centers: Center[];
  selectedCenterId: string;
  staff: StaffMember[];
  invoices: Invoice[];
  attendance: AttendanceRecord[];
  rosters: RosterEntry[];
  onNotify: (msg: string) => void;
}

const ATTENDANCE_STATUSES: AttendanceStatus[] = ['Present', 'Absent', 'Half day', 'Leave', 'Off'];

export const StaffView: React.FC<StaffViewProps> = ({
  uid,
  salonId,
  centers,
  selectedCenterId,
  staff,
  invoices,
  attendance,
  rosters,
  onNotify,
}) => {
  const [subTab, setSubTab] = useState<'providers' | 'attendance'>('providers');
  const [attendanceDate, setAttendanceDate] = useState(getTodayISO());

  const [showModal, setShowModal] = useState(false);
  const [editingStaff, setEditingStaff] = useState<StaffMember | null>(null);
  const [name, setName] = useState('');
  const [roleTitle, setRoleTitle] = useState('');
  const [specialty, setSpecialty] = useState('');
  const [phone, setPhone] = useState('');
  const [centerId, setCenterId] = useState(
    selectedCenterId !== 'all' ? selectedCenterId : centers[0]?.id || ''
  );
  const [commissionRate, setCommissionRate] = useState(40);
  const [incentivePct, setIncentivePct] = useState(8);
  const [hourlyRate, setHourlyRate] = useState(300);
  const [monthlyTarget, setMonthlyTarget] = useState(180000);
  const [weekdayDailyTarget, setWeekdayDailyTarget] = useState(6000);
  const [weekendDailyTarget, setWeekendDailyTarget] = useState(9500);
  const [dailyTarget, setDailyTarget] = useState(6000);
  const [shiftStartHour, setShiftStartHour] = useState(10);
  const [shiftEndHour, setShiftEndHour] = useState(19);
  const [submitting, setSubmitting] = useState(false);
  const [failedAvatars, setFailedAvatars] = useState<Record<string, boolean>>({});

  const paidInvoices = invoices.filter((i) => i.status === 'paid');

  const openCreateModal = () => {
    setEditingStaff(null);
    setName('');
    setRoleTitle('');
    setSpecialty('');
    setPhone('');
    setCenterId(selectedCenterId !== 'all' ? selectedCenterId : centers[0]?.id || '');
    setCommissionRate(40);
    setIncentivePct(8);
    setHourlyRate(300);
    setMonthlyTarget(180000);
    setWeekdayDailyTarget(6000);
    setWeekendDailyTarget(9500);
    setDailyTarget(6000);
    setShiftStartHour(10);
    setShiftEndHour(19);
    setShowModal(true);
  };

  const openEditModal = (member: StaffMember) => {
    setEditingStaff(member);
    setName(member.name);
    setRoleTitle(member.roleTitle);
    setSpecialty(member.specialty);
    setPhone(member.phone || '');
    setCenterId(member.centerId);
    setCommissionRate(member.commissionRate);
    setIncentivePct(member.incentivePct ?? 8);
    setHourlyRate(member.hourlyRate);
    setMonthlyTarget(member.monthlyTarget ?? 0);
    setWeekdayDailyTarget(member.weekdayDailyTarget ?? member.dailyTarget ?? 0);
    setWeekendDailyTarget(member.weekendDailyTarget ?? member.dailyTarget ?? 0);
    setDailyTarget(member.dailyTarget ?? member.weekdayDailyTarget ?? 0);
    setShiftStartHour(member.shiftStartHour);
    setShiftEndHour(member.shiftEndHour);
    setShowModal(true);
  };

  const staffWithStats = staff.map((member) => {
    const memberInvoices = paidInvoices.filter((i) => i.staffId === member.id);
    const totalSales = memberInvoices.reduce(
      (s, i) => s + i.serviceTotal + i.retailTotal + (i.productAmount || 0) - i.discount,
      0
    );
    return {
      member,
      tickets: memberInvoices.length,
      totalSales,
    };
  });

  const handleSaveStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !roleTitle.trim() || !centerId) return;
    setSubmitting(true);
    try {
      const payload = {
        centerId,
        name: name.trim(),
        roleTitle: roleTitle.trim(),
        specialty: specialty.trim() || 'Full-Service Styling',
        phone: phone.trim(),
        avatarUrl: editingStaff?.avatarUrl || '',
        commissionRate: Number(commissionRate),
        hourlyRate: Number(hourlyRate),
        monthlyTarget: Number(monthlyTarget),
        weekdayDailyTarget: Number(weekdayDailyTarget),
        weekendDailyTarget: Number(weekendDailyTarget),
        dailyTarget: Number(dailyTarget),
        incentivePct: Number(incentivePct),
        status: editingStaff?.status || ('active' as StaffStatus),
        shiftStartHour: Number(shiftStartHour),
        shiftEndHour: Number(shiftEndHour),
      };
      if (editingStaff) {
        await updateStaffMember(salonId, editingStaff.id, payload);
        onNotify(`Updated provider ${name.trim()}.`);
      } else {
        await createStaffMember(uid, salonId, payload);
        onNotify(`Added ${name.trim()} to team.`);
      }
      setShowModal(false);
    } finally {
      setSubmitting(false);
    }
  };

  const handleSaveAttendance = async (
    member: StaffMember,
    status: AttendanceStatus,
    hoursWorked: number
  ) => {
    const existing = attendance.find((a) => a.staffId === member.id && a.date === attendanceDate);
    await upsertAttendanceRecord(
      uid,
      salonId,
      {
        centerId: member.centerId,
        staffId: member.id,
        staffName: member.name,
        date: attendanceDate,
        status,
        hoursWorked,
      },
      existing?.id
    );
    onNotify(`Marked ${member.name} as ${status} on ${attendanceDate}.`);
  };

  const handleSaveRoster = async (
    member: StaffMember,
    startH: number,
    endH: number,
    isOff: boolean
  ) => {
    const existing = rosters.find((r) => r.staffId === member.id && r.date === attendanceDate);
    await upsertRosterEntry(
      uid,
      salonId,
      {
        centerId: member.centerId,
        staffId: member.id,
        date: attendanceDate,
        shiftStartHour: startH,
        shiftEndHour: endH,
        isOff,
      },
      existing?.id
    );
    onNotify(`Updated roster shift for ${member.name} on ${attendanceDate}.`);
  };

  return (
    <div className="space-y-6">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-5 py-3.5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
          <button
            type="button"
            onClick={() => setSubTab('providers')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              subTab === 'providers'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            Team & Targets ({staff.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('attendance')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              subTab === 'attendance'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            Attendance & Shift Roster
          </button>
        </div>

        <button
          type="button"
          onClick={openCreateModal}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-slate-900 dark:bg-teal-600 rounded-lg hover:bg-slate-800 dark:hover:bg-teal-500 whitespace-nowrap"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Add Staff</span>
        </button>
      </div>

      {subTab === 'providers' ? (
        <section className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {staffWithStats.map(({ member, tickets, totalSales }) => {
            const centerName = centers.find((c) => c.id === member.centerId)?.name || 'Branch';
            return (
              <div
                key={member.id}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col justify-between gap-4"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-11 h-11 rounded-full overflow-hidden bg-slate-200 dark:bg-slate-800 shrink-0 flex items-center justify-center text-xs font-semibold">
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
                      <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white truncate">
                        {member.name}
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                        {member.roleTitle} · {centerName}
                      </p>
                      {member.phone && (
                        <p className="text-[11px] font-mono text-slate-500">{member.phone}</p>
                      )}
                    </div>
                  </div>

                  <select
                    value={member.status}
                    onChange={async (e) => {
                      const next = e.target.value as StaffStatus;
                      await updateStaffStatus(salonId, member.id, next);
                      onNotify(`Updated ${member.name} to ${next.replace('_', ' ')}.`);
                    }}
                    className="h-8 px-2 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  >
                    <option value="active">Active</option>
                    <option value="on_leave">On Leave</option>
                    <option value="off_duty">Off Duty</option>
                  </select>
                </div>

                <div className="pt-3 border-t border-slate-200 dark:border-slate-800 grid grid-cols-3 gap-2 text-xs tabular-nums">
                  <div>
                    <p className="text-slate-500 dark:text-slate-400">Mon–Fri Tgt</p>
                    <p className="font-mono font-semibold">
                      {formatCurrency(member.weekdayDailyTarget ?? member.dailyTarget ?? 0)}
                    </p>
                  </div>
                  <div>
                    <p className="text-slate-500 dark:text-slate-400">Sat–Sun Tgt</p>
                    <p className="font-mono font-semibold">
                      {formatCurrency(member.weekendDailyTarget ?? member.dailyTarget ?? 0)}
                    </p>
                  </div>
                  <div>
                    <p className="text-slate-500 dark:text-slate-400">Incentive</p>
                    <p className="font-mono font-semibold text-teal-700 dark:text-teal-400">
                      {member.incentivePct ?? 8}% · ₹{member.hourlyRate}/h
                    </p>
                  </div>
                </div>

                <div className="flex items-center justify-between pt-2 border-t border-slate-200 dark:border-slate-800 text-xs tabular-nums">
                  <span className="text-slate-500 dark:text-slate-400">
                    {tickets} bills · {formatCurrency(totalSales)} · {formatHour(member.shiftStartHour)}–{formatHour(member.shiftEndHour)}
                  </span>
                  <button
                    type="button"
                    onClick={() => openEditModal(member)}
                    className="inline-flex items-center gap-1 font-medium text-teal-700 dark:text-teal-400 hover:underline"
                  >
                    <Pencil className="w-3 h-3" />
                    <span>Edit</span>
                  </button>
                </div>
              </div>
            );
          })}
        </section>
      ) : (
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="font-display text-base font-semibold">
                Daily Attendance & Shift Roster
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Attendance hours & roster shifts automatically feed overtime pay on OT & Incentives.
              </p>
            </div>
            <input
              type="date"
              value={attendanceDate}
              onChange={(e) => setAttendanceDate(e.target.value)}
              className="h-9 px-3 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 tabular-nums"
            />
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-500 dark:text-slate-400 bg-slate-50/70 dark:bg-slate-800/40">
                  <th className="py-3 px-6">Staff Member</th>
                  <th className="py-3 px-4">Attendance Status</th>
                  <th className="py-3 px-4">Hours Worked</th>
                  <th className="py-3 px-4">Roster Shift Start–End</th>
                  <th className="py-3 px-6 text-right">Weekly Off</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-xs tabular-nums">
                {staff.map((member) => {
                  const att = attendance.find(
                    (a) => a.staffId === member.id && a.date === attendanceDate
                  );
                  const ros = rosters.find(
                    (r) => r.staffId === member.id && r.date === attendanceDate
                  );
                  const startH = ros ? ros.shiftStartHour : member.shiftStartHour;
                  const endH = ros ? ros.shiftEndHour : member.shiftEndHour;
                  const stdHours = Math.max(1, endH - startH);
                  const currentStatus = att?.status || 'Present';
                  const hoursWorked = att?.hoursWorked ?? stdHours;

                  return (
                    <tr key={member.id}>
                      <td className="py-3 px-6 font-medium text-slate-900 dark:text-white whitespace-nowrap">
                        {member.name}
                        <span className="block text-[11px] font-normal text-slate-500">
                          {member.roleTitle}
                        </span>
                      </td>
                      <td className="py-3 px-4">
                        <select
                          value={currentStatus}
                          onChange={(e) =>
                            handleSaveAttendance(
                              member,
                              e.target.value as AttendanceStatus,
                              hoursWorked
                            )
                          }
                          className="h-8 px-2 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                        >
                          {ATTENDANCE_STATUSES.map((st) => (
                            <option key={st} value={st}>
                              {st}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="py-3 px-4">
                        <input
                          type="number"
                          min={0}
                          max={24}
                          step="0.5"
                          defaultValue={hoursWorked}
                          onBlur={(e) =>
                            handleSaveAttendance(
                              member,
                              currentStatus,
                              Math.max(0, Number(e.target.value) || 0)
                            )
                          }
                          className="w-20 h-8 px-2 font-mono rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                        />
                      </td>
                      <td className="py-3 px-4">
                        <div className="inline-flex items-center gap-1.5">
                          <input
                            type="number"
                            min={6}
                            max={18}
                            value={startH}
                            onChange={(e) =>
                              handleSaveRoster(
                                member,
                                Number(e.target.value),
                                endH,
                                ros?.isOff || false
                              )
                            }
                            className="w-16 h-8 px-2 font-mono rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                          />
                          <span>to</span>
                          <input
                            type="number"
                            min={10}
                            max={23}
                            value={endH}
                            onChange={(e) =>
                              handleSaveRoster(
                                member,
                                startH,
                                Number(e.target.value),
                                ros?.isOff || false
                              )
                            }
                            className="w-16 h-8 px-2 font-mono rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                          />
                        </div>
                      </td>
                      <td className="py-3 px-6 text-right">
                        <input
                          type="checkbox"
                          checked={ros?.isOff || false}
                          onChange={(e) =>
                            handleSaveRoster(member, startH, endH, e.target.checked)
                          }
                          aria-label={`Weekly off for ${member.name}`}
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="fixed inset-0 bg-slate-950/40" onClick={() => setShowModal(false)} />
          <div className="relative z-10 w-full max-w-lg max-h-[90vh] overflow-y-auto bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-lg">
            <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h2 className="font-display text-base font-semibold">
                {editingStaff ? 'Edit Staff & Targets' : 'Add Service Provider'}
              </h2>
              <button type="button" onClick={() => setShowModal(false)} className="p-1.5">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveStaff} className="p-6 space-y-4 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Full Name
                  </label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="w-full h-9 px-3 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Phone
                  </label>
                  <input
                    type="text"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+91 98201 00000"
                    className="w-full h-9 px-3 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Title
                  </label>
                  <input
                    type="text"
                    required
                    value={roleTitle}
                    onChange={(e) => setRoleTitle(e.target.value)}
                    className="w-full h-9 px-3 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Branch
                  </label>
                  <select
                    value={centerId}
                    onChange={(e) => setCenterId(e.target.value)}
                    className="w-full h-9 px-3 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                  >
                    {centers.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label className="block font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Specialty
                </label>
                <input
                  type="text"
                  value={specialty}
                  onChange={(e) => setSpecialty(e.target.value)}
                  className="w-full h-9 px-3 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                />
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <div>
                  <label className="block text-[11px] text-slate-500 mb-1">Mon–Fri Target (₹)</label>
                  <input
                    type="number"
                    min={0}
                    value={weekdayDailyTarget}
                    onChange={(e) => setWeekdayDailyTarget(Number(e.target.value))}
                    className="w-full h-9 px-2 font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-500 mb-1">Sat–Sun Target (₹)</label>
                  <input
                    type="number"
                    min={0}
                    value={weekendDailyTarget}
                    onChange={(e) => setWeekendDailyTarget(Number(e.target.value))}
                    className="w-full h-9 px-2 font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-500 mb-1">Fallback Daily (₹)</label>
                  <input
                    type="number"
                    min={0}
                    value={dailyTarget}
                    onChange={(e) => setDailyTarget(Number(e.target.value))}
                    className="w-full h-9 px-2 font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-500 mb-1">Monthly Target (₹)</label>
                  <input
                    type="number"
                    min={0}
                    value={monthlyTarget}
                    onChange={(e) => setMonthlyTarget(Number(e.target.value))}
                    className="w-full h-9 px-2 font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 tabular-nums"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <div>
                  <label className="block text-[11px] text-slate-500 mb-1">Incentive (%)</label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    step="0.5"
                    value={incentivePct}
                    onChange={(e) => setIncentivePct(Number(e.target.value))}
                    className="w-full h-9 px-2 font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-500 mb-1">OT Rate (₹/hr)</label>
                  <input
                    type="number"
                    min={0}
                    value={hourlyRate}
                    onChange={(e) => setHourlyRate(Number(e.target.value))}
                    className="w-full h-9 px-2 font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-500 mb-1">Shift Start Hr</label>
                  <input
                    type="number"
                    min={6}
                    max={16}
                    value={shiftStartHour}
                    onChange={(e) => setShiftStartHour(Number(e.target.value))}
                    className="w-full h-9 px-2 font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-500 mb-1">Shift End Hr</label>
                  <input
                    type="number"
                    min={12}
                    max={23}
                    value={shiftEndHour}
                    onChange={(e) => setShiftEndHour(Number(e.target.value))}
                    className="w-full h-9 px-2 font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 tabular-nums"
                  />
                </div>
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
                  disabled={submitting}
                  className="px-4 py-2 font-medium text-white bg-slate-900 dark:bg-teal-600 rounded-lg"
                >
                  {submitting ? 'Saving...' : 'Save Provider'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

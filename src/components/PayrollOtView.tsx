import React, { useMemo, useState } from 'react';
import { CheckCircle2, Clock, Download, Save } from 'lucide-react';
import {
  AttendanceRecord,
  Invoice,
  PayrollRecord,
  RosterEntry,
  Salon,
  ServiceItem,
  StaffMember,
} from '../types/salon';
import { computeStaffDailyMetrics } from '../lib/analyticsEngine';
import { upsertPayrollRecord } from '../lib/salonActions';
import {
  addDaysISO,
  exportRowsToCsv,
  formatCurrency,
  formatDateDisplay,
  getTodayISO,
} from '../lib/format';

interface PayrollOtViewProps {
  uid: string;
  salon: Salon;
  staff: StaffMember[];
  services: ServiceItem[];
  invoices: Invoice[];
  attendance: AttendanceRecord[];
  rosters: RosterEntry[];
  payrollRecords: PayrollRecord[];
  onNotify: (msg: string) => void;
}

export const PayrollOtView: React.FC<PayrollOtViewProps> = ({
  uid,
  salon,
  staff,
  services,
  invoices,
  attendance,
  rosters,
  payrollRecords,
  onNotify,
}) => {
  const [selectedDate, setSelectedDate] = useState<string>(getTodayISO());
  const [historyFilterDate, setHistoryFilterDate] = useState<string>('');
  const [saving, setSaving] = useState(false);

  const feePct = salon.feeDeductionPct ?? 4.7;

  const dailyRows = useMemo(
    () =>
      computeStaffDailyMetrics({
        staff,
        services,
        invoices,
        attendance,
        rosters,
        dateIso: selectedDate,
        feeDeductionPct: feePct,
      }),
    [staff, services, invoices, attendance, rosters, selectedDate, feePct]
  );

  const totals = useMemo(() => {
    return dailyRows.reduce(
      (acc, r) => ({
        grossSales: acc.grossSales + r.grossSales,
        netSales: acc.netSales + r.netSales,
        gst: acc.gst + r.gst,
        normalIncentive: acc.normalIncentive + r.normalIncentive,
        comboIncentive: acc.comboIncentive + r.comboIncentive,
        otHours: acc.otHours + r.otHours,
        otPay: acc.otPay + r.otPay,
        totalPayout: acc.totalPayout + r.totalPayout,
        targetsMet: acc.targetsMet + (r.metTarget && r.netSales > 0 ? 1 : 0),
      }),
      {
        grossSales: 0,
        netSales: 0,
        gst: 0,
        normalIncentive: 0,
        comboIncentive: 0,
        otHours: 0,
        otPay: 0,
        totalPayout: 0,
        targetsMet: 0,
      }
    );
  }, [dailyRows]);

  const savedForDateMap = useMemo(() => {
    const map = new Map<string, PayrollRecord>();
    for (const pr of payrollRecords) {
      if (pr.date === selectedDate) {
        map.set(pr.staffId, pr);
      }
    }
    return map;
  }, [payrollRecords, selectedDate]);

  const filteredHistory = useMemo(() => {
    return [...payrollRecords]
      .filter((pr) => !historyFilterDate || pr.date === historyFilterDate)
      .sort((a, b) => b.date.localeCompare(a.date) || a.staffName.localeCompare(b.staffName));
  }, [payrollRecords, historyFilterDate]);

  const handleSaveDailyPayroll = async () => {
    if (dailyRows.length === 0) return;
    setSaving(true);
    try {
      for (const row of dailyRows) {
        const existing = savedForDateMap.get(row.staff.id);
        await upsertPayrollRecord(
          uid,
          salon.id,
          {
            centerId: row.staff.centerId,
            staffId: row.staff.id,
            staffName: row.staff.name,
            date: selectedDate,
            grossSales: row.grossSales,
            netSales: row.netSales,
            targetApplied: row.targetApplied,
            normalIncentive: row.normalIncentive,
            comboIncentive: row.comboIncentive,
            otHours: row.otHours,
            otPay: row.otPay,
            totalPayout: row.totalPayout,
          },
          existing?.id
        );
      }
      onNotify(`Saved daily payroll & incentives for ${formatDateDisplay(selectedDate)}.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to save daily payroll.');
    } finally {
      setSaving(false);
    }
  };

  const handleExportHistory = () => {
    exportRowsToCsv(
      `payroll-ot-${historyFilterDate || 'all'}.csv`,
      [
        'Date',
        'Staff',
        'Gross Sales (INR)',
        'Net Sales (INR)',
        'Target Applied (INR)',
        'Normal Incentive (INR)',
        'Combo Incentive (INR)',
        'OT Hours',
        'OT Pay (INR)',
        'Total Payout (INR)',
      ],
      filteredHistory.map((r) => [
        r.date,
        r.staffName,
        r.grossSales,
        r.netSales,
        r.targetApplied ?? 0,
        r.normalIncentive,
        r.comboIncentive,
        r.otHours,
        r.otPay,
        r.totalPayout,
      ])
    );
    onNotify('Exported payroll CSV.');
  };

  return (
    <div className="space-y-6">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
            Daily OT & Incentive Sheet
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Net sales deduct {feePct}% fee before target checks · Normal % incentive unlocks when daily target is met; Combo fixed ₹ incentive applies when target is missed.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setSelectedDate(addDaysISO(selectedDate, -1))}
            className="h-9 px-3 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 whitespace-nowrap shrink-0"
          >
            Prev Day
          </button>
          <input
            type="date"
            value={selectedDate}
            onChange={(e) => setSelectedDate(e.target.value)}
            className="h-9 px-3 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 tabular-nums"
          />
          <button
            type="button"
            onClick={() => setSelectedDate(getTodayISO())}
            className="h-9 px-3 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 whitespace-nowrap shrink-0"
          >
            Today
          </button>
          <button
            type="button"
            onClick={handleSaveDailyPayroll}
            disabled={saving || dailyRows.length === 0}
            className="h-9 inline-flex items-center gap-1.5 px-4 text-xs font-medium rounded-lg bg-slate-900 dark:bg-teal-600 text-white hover:bg-slate-800 dark:hover:bg-teal-500 disabled:opacity-60 whitespace-nowrap shrink-0"
          >
            <Save className="w-3.5 h-3.5" />
            <span>{saving ? 'Saving...' : 'Save Daily Payroll'}</span>
          </button>
        </div>
      </div>

      {/* KPI Summary */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Net Sales ({selectedDate})</p>
          <p className="mt-1 font-display text-xl font-bold text-slate-900 dark:text-white tabular-nums">
            {formatCurrency(totals.netSales)}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
            Gross {formatCurrency(totals.grossSales)} · GST {formatCurrency(totals.gst)}
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Targets Achieved</p>
          <p className="mt-1 font-display text-xl font-bold text-slate-900 dark:text-white tabular-nums">
            {totals.targetsMet} / {dailyRows.length}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
            {dailyRows[0]?.isWeekend ? 'Weekend Target Scale' : 'Weekday Target Scale'}
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Normal Incentives</p>
          <p className="mt-1 font-display text-xl font-bold text-teal-700 dark:text-teal-400 tabular-nums">
            {formatCurrency(totals.normalIncentive)}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">Unlocked at 100% target</p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Combo & OT Pay</p>
          <p className="mt-1 font-display text-xl font-bold text-slate-900 dark:text-white tabular-nums">
            {formatCurrency(totals.comboIncentive + totals.otPay)}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
            Combo {formatCurrency(totals.comboIncentive)} · {totals.otHours.toFixed(1)}h OT
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 col-span-2 lg:col-span-1">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Total Payout Due</p>
          <p className="mt-1 font-display text-xl font-bold text-slate-900 dark:text-white tabular-nums">
            {formatCurrency(totals.totalPayout)}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
            {savedForDateMap.size > 0 ? `${savedForDateMap.size} records saved` : 'Not saved yet'}
          </p>
        </div>
      </div>

      {/* Live Daily Sheet */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
            Provider Breakdown — {formatDateDisplay(selectedDate)}
          </h3>
          <span className="text-xs text-slate-500 dark:text-slate-400">
            {dailyRows[0]?.isWeekend ? 'Sat/Sun Target Rate' : 'Mon–Fri Target Rate'}
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
              <tr>
                <th className="py-3 px-4 font-semibold">Provider</th>
                <th className="py-3 px-4 font-semibold text-right">Target Applied</th>
                <th className="py-3 px-4 font-semibold text-right">Net Sales / Gross & GST</th>
                <th className="py-3 px-4 font-semibold">Target Status</th>
                <th className="py-3 px-4 font-semibold text-right">Normal Inc.</th>
                <th className="py-3 px-4 font-semibold text-right">Combo Inc.</th>
                <th className="py-3 px-4 font-semibold text-right">OT Hours & Pay</th>
                <th className="py-3 px-4 font-semibold text-right">Total Payout</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {dailyRows.map((row) => {
                const isSaved = savedForDateMap.has(row.staff.id);
                return (
                  <tr key={row.staff.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                    <td className="py-3 px-4">
                      <p className="font-semibold text-slate-900 dark:text-white">{row.staff.name}</p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        {row.staff.roleTitle} · {row.serviceCount} srv
                      </p>
                    </td>
                    <td className="py-3 px-4 text-right tabular-nums text-slate-700 dark:text-slate-300">
                      <p className="font-medium">{formatCurrency(row.targetApplied)}</p>
                      <p className="text-[11px] text-slate-400">
                        {row.isWeekend ? 'Weekend' : 'Weekday'} · {row.staff.incentivePct ?? 8}%
                      </p>
                    </td>
                    <td className="py-3 px-4 text-right tabular-nums">
                      <p className="font-semibold text-slate-900 dark:text-white">
                        {formatCurrency(row.netSales)}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        Gross {formatCurrency(row.grossSales)} · GST {formatCurrency(row.gst)}
                      </p>
                    </td>
                    <td className="py-3 px-4">
                      {row.netSales === 0 ? (
                        <span className="text-slate-400">No sales</span>
                      ) : row.metTarget ? (
                        <span className="inline-flex items-center gap-1 font-medium text-emerald-700 dark:text-emerald-400">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Target Met
                        </span>
                      ) : (
                        <span className="font-medium text-amber-700 dark:text-amber-400">
                          Missed ({formatCurrency(Math.max(0, row.targetApplied - row.netSales))} short)
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-900 dark:text-slate-100">
                      {formatCurrency(row.normalIncentive)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums">
                      <p className="text-slate-900 dark:text-slate-100">{formatCurrency(row.comboIncentive)}</p>
                      {row.metTarget && row.comboPotential > 0 && (
                        <p className="text-[10px] text-slate-400">
                          {formatCurrency(row.comboPotential)} waived
                        </p>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right tabular-nums">
                      <p className="font-medium text-slate-900 dark:text-slate-100">
                        {formatCurrency(row.otPay)}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 inline-flex items-center gap-1">
                        <Clock className="w-3 h-3" />
                        {row.otHours.toFixed(1)}h @ {formatCurrency(row.staff.hourlyRate)}/h
                      </p>
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums">
                      <p className="font-bold text-slate-900 dark:text-white">
                        {formatCurrency(row.totalPayout)}
                      </p>
                      {isSaved && (
                        <p className="text-[10px] text-teal-700 dark:text-teal-400">Saved</p>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Saved Payroll Ledger */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
            Saved Payroll Ledger ({filteredHistory.length})
          </h3>
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="date"
              value={historyFilterDate}
              onChange={(e) => setHistoryFilterDate(e.target.value)}
              aria-label="Filter saved payroll by date"
              className="h-8 px-2.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 tabular-nums"
            />
            {historyFilterDate && (
              <button
                type="button"
                onClick={() => setHistoryFilterDate('')}
                className="text-xs text-teal-700 dark:text-teal-400 hover:underline whitespace-nowrap"
              >
                Clear
              </button>
            )}
            <button
              type="button"
              onClick={handleExportHistory}
              className="h-8 inline-flex items-center gap-1.5 px-3 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export CSV</span>
            </button>
          </div>
        </div>

        {filteredHistory.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500 dark:text-slate-400">
            No saved payroll records yet. Click “Save Daily Payroll” above to lock a day’s payout sheet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="py-2.5 px-4 font-semibold">Date</th>
                  <th className="py-2.5 px-4 font-semibold">Staff</th>
                  <th className="py-2.5 px-4 font-semibold text-right">Target</th>
                  <th className="py-2.5 px-4 font-semibold text-right">Net / Gross</th>
                  <th className="py-2.5 px-4 font-semibold text-right">Normal Inc.</th>
                  <th className="py-2.5 px-4 font-semibold text-right">Combo Inc.</th>
                  <th className="py-2.5 px-4 font-semibold text-right">OT</th>
                  <th className="py-2.5 px-4 font-semibold text-right">Total Payout</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {filteredHistory.map((pr) => (
                  <tr key={pr.id}>
                    <td className="py-2.5 px-4 font-mono tabular-nums text-slate-600 dark:text-slate-400">
                      {pr.date}
                    </td>
                    <td className="py-2.5 px-4 font-medium text-slate-900 dark:text-white">
                      {pr.staffName}
                    </td>
                    <td className="py-2.5 px-4 text-right tabular-nums text-slate-600 dark:text-slate-400">
                      {formatCurrency(pr.targetApplied || 0)}
                    </td>
                    <td className="py-2.5 px-4 text-right tabular-nums">
                      <span className="font-semibold text-slate-900 dark:text-white">
                        {formatCurrency(pr.netSales)}
                      </span>
                      <span className="block text-[10px] text-slate-400">
                        Gross {formatCurrency(pr.grossSales)}
                      </span>
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums">
                      {formatCurrency(pr.normalIncentive)}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums">
                      {formatCurrency(pr.comboIncentive)}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums">
                      {pr.otHours}h · {formatCurrency(pr.otPay)}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono font-semibold tabular-nums text-teal-700 dark:text-teal-400">
                      {formatCurrency(pr.totalPayout)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};

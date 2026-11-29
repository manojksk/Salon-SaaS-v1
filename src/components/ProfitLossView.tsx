import React, { useEffect, useMemo, useState } from 'react';
import { Lock, Plus, Save, Trash2 } from 'lucide-react';
import {
  Center,
  ExpenseRecord,
  Invoice,
  LiabilityItem,
  MakeupBooking,
  PayrollRecord,
  PnlLiability,
  Product,
  Salon,
  StockEntry,
  TenantRole,
} from '../types/salon';
import { auth } from '../lib/firebase';
import {
  computeBillMetrics,
  computeRetailMarginForRange,
  normalizeMakeup,
} from '../lib/analyticsEngine';
import { savePnlLiability } from '../lib/salonActions';
import {
  formatCurrency,
  getCalendarMonthRange,
  getCycleDateRange,
} from '../lib/format';

interface ProfitLossViewProps {
  uid: string;
  salon: Salon;
  activeRole: TenantRole;
  centers: Center[];
  selectedCenterId: string;
  products: Product[];
  stockEntries: StockEntry[];
  invoices: Invoice[];
  expenses: ExpenseRecord[];
  payrollRecords: PayrollRecord[];
  makeupBookings: MakeupBooking[];
  pnlLiabilities: PnlLiability[];
  onInspectMakeup: (bookingId: string) => void;
  onNotify: (msg: string) => void;
}

export const ProfitLossView: React.FC<ProfitLossViewProps> = ({
  uid,
  salon,
  activeRole,
  products,
  stockEntries,
  invoices,
  expenses,
  payrollRecords,
  makeupBookings,
  pnlLiabilities,
  onInspectMakeup,
  onNotify,
}) => {
  const isAuthorizedRole = activeRole === 'owner' || activeRole === 'admin';
  const cycleStart = salon.workingMonthStartDay ?? 11;
  const initialCycle = useMemo(() => getCycleDateRange(cycleStart, 0), [cycleStart]);

  const [fromDate, setFromDate] = useState(initialCycle.from);
  const [toDate, setToDate] = useState(initialCycle.to);
  const [serverVerified, setServerVerified] = useState<boolean>(true);
  const [verifyError, setVerifyError] = useState<string | null>(null);

  // Server-side guard verification
  useEffect(() => {
    let active = true;
    async function verifyAccess() {
      if (!isAuthorizedRole) {
        setServerVerified(false);
        return;
      }
      try {
        const token = await auth.currentUser?.getIdToken();
        if (!token) return;
        const resp = await fetch('/api/pnl/verify', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ role: activeRole }),
        });
        if (!active) return;
        if (!resp.ok) {
          const data = (await resp.json().catch(() => ({}))) as { error?: string };
          setServerVerified(false);
          setVerifyError(data.error || 'Restricted to Admin/Owner roles.');
        } else {
          setServerVerified(true);
          setVerifyError(null);
        }
      } catch {
        // Fallback smoothly to client role check if offline
        if (active) setServerVerified(isAuthorizedRole);
      }
    }
    void verifyAccess();
    return () => {
      active = false;
    };
  }, [activeRole, isAuthorizedRole]);

  const rangeKey = `${fromDate}_${toDate}`;
  const storedLiability = useMemo(
    () => pnlLiabilities.find((l) => l.id === rangeKey || (l.fromDate === fromDate && l.toDate === toDate)),
    [pnlLiabilities, rangeKey, fromDate, toDate]
  );

  const [liabilityRows, setLiabilityRows] = useState<LiabilityItem[]>([
    { label: 'Studio Rent', amount: 0 },
    { label: 'Fixed Salaries', amount: 0 },
  ]);
  const [savingLiab, setSavingLiab] = useState(false);

  useEffect(() => {
    if (storedLiability) {
      setLiabilityRows(
        storedLiability.items.length > 0
          ? storedLiability.items
          : [{ label: 'Studio Rent', amount: 0 }]
      );
    } else {
      setLiabilityRows([
        { label: 'Studio Rent', amount: 0 },
        { label: 'Base Fixed Salaries', amount: 0 },
      ]);
    }
  }, [storedLiability, rangeKey]);

  const feePct = salon.feeDeductionPct ?? 4.7;

  const financials = useMemo(() => {
    const validBills = invoices.filter(
      (i) => i.status !== 'refunded' && i.issuedDate >= fromDate && i.issuedDate <= toDate
    );

    let serviceGross = 0;
    let productAmountGross = 0;
    let discountTotal = 0;
    let netSalesTotal = 0;

    for (const inv of validBills) {
      const m = computeBillMetrics(inv, feePct);
      serviceGross += m.serviceRevenue;
      productAmountGross += m.productAmountRevenue;
      discountTotal += m.discount;
      netSalesTotal += m.netSales;
    }

    const retail = computeRetailMarginForRange({
      invoices: validBills,
      products,
      stockEntries,
      fromDate,
      toDate,
    });

    // Operating P&L Income = Service + Product Amount (less discounts on services) + Retail Margin ONLY
    const serviceAndProductRevenue = Math.max(0, serviceGross + productAmountGross - discountTotal);
    const totalOperatingIncome = Number((serviceAndProductRevenue + retail.retailMargin).toFixed(2));

    const expensesTotal = expenses
      .filter((e) => e.date >= fromDate && e.date <= toDate)
      .reduce((s, e) => s + Number(e.amount || 0), 0);

    const payrollTotal = payrollRecords
      .filter((p) => p.date >= fromDate && p.date <= toDate)
      .reduce((s, p) => s + Number(p.totalPayout || 0), 0);

    const liabilitiesTotal = liabilityRows.reduce((s, l) => s + (Number(l.amount) || 0), 0);
    const totalOutflows = Number((expensesTotal + payrollTotal + liabilitiesTotal).toFixed(2));
    const netOperatingProfit = Number((totalOperatingIncome - totalOutflows).toFixed(2));

    return {
      billCount: validBills.length,
      serviceAndProductRevenue,
      netSalesTotal,
      retail,
      totalOperatingIncome,
      expensesTotal,
      payrollTotal,
      liabilitiesTotal,
      totalOutflows,
      netOperatingProfit,
    };
  }, [
    invoices,
    products,
    stockEntries,
    expenses,
    payrollRecords,
    liabilityRows,
    fromDate,
    toDate,
    feePct,
  ]);

  const makeupPaymentsInRange = useMemo(() => {
    const rows: {
      bookingId: string;
      bookingCode: string;
      clientName: string;
      stage: string;
      paymentDate: string;
      mode: string;
      collectedBy: string;
      amount: number;
    }[] = [];
    for (const raw of makeupBookings) {
      const mk = normalizeMakeup(raw);
      for (const p of mk.normalizedPayments) {
        const dt = p.date || mk.eventDate || '';
        if (dt >= fromDate && dt <= toDate) {
          rows.push({
            bookingId: mk.id,
            bookingCode: mk.bookingCode,
            clientName: mk.clientName,
            stage: mk.stage,
            paymentDate: dt,
            mode: p.mode,
            collectedBy: p.collectedBy,
            amount: Number(p.amount || 0),
          });
        }
      }
    }
    return rows.sort((a, b) => b.paymentDate.localeCompare(a.paymentDate));
  }, [makeupBookings, fromDate, toDate]);

  const makeupTotalCollected = useMemo(
    () => makeupPaymentsInRange.reduce((s, r) => s + r.amount, 0),
    [makeupPaymentsInRange]
  );

  if (!isAuthorizedRole || !serverVerified) {
    return (
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center max-w-lg mx-auto my-8">
        <Lock className="w-8 h-8 text-amber-600 dark:text-amber-400 mx-auto mb-3" />
        <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
          Admin / Owner Access Required
        </h2>
        <p className="mt-2 text-xs text-slate-600 dark:text-slate-400">
          {verifyError ||
            'Profit & Loss statements, margin figures, and fixed liabilities are restricted to Owner and Admin role views.'}
        </p>
      </div>
    );
  }

  const handleSaveLiabilities = async () => {
    setSavingLiab(true);
    try {
      const cleanItems = liabilityRows
        .filter((r) => r.label.trim().length > 0)
        .map((r) => ({ label: r.label.trim().slice(0, 80), amount: Number(r.amount || 0) }));
      const totalAmount = cleanItems.reduce((s, r) => s + r.amount, 0);
      await savePnlLiability(
        uid,
        salon.id,
        {
          fromDate,
          toDate,
          items: cleanItems,
          totalAmount,
        },
        Boolean(storedLiability)
      );
      onNotify(`Saved fixed liabilities for ${fromDate} to ${toDate}.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to save liabilities.');
    } finally {
      setSavingLiab(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Period Selector */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
            Operating Profit & Loss (Admin Only)
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Retail contributes landing-cost margin only · Makeup studio collections appear in a dedicated table below and do not inflate salon operating income.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              const c = getCycleDateRange(cycleStart, 0);
              setFromDate(c.from);
              setToDate(c.to);
            }}
            className="h-9 px-2.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
          >
            Current Cycle
          </button>
          <button
            type="button"
            onClick={() => {
              const c = getCycleDateRange(cycleStart, -1);
              setFromDate(c.from);
              setToDate(c.to);
            }}
            className="h-9 px-2.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
          >
            Previous Cycle
          </button>
          <button
            type="button"
            onClick={() => {
              const m = getCalendarMonthRange(0);
              setFromDate(m.from);
              setToDate(m.to);
            }}
            className="h-9 px-2.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
          >
            Calendar Month
          </button>
          <input
            type="date"
            value={fromDate}
            onChange={(e) => setFromDate(e.target.value)}
            className="h-9 px-2.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 tabular-nums"
          />
          <span className="text-xs text-slate-400">to</span>
          <input
            type="date"
            value={toDate}
            onChange={(e) => setToDate(e.target.value)}
            className="h-9 px-2.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 tabular-nums"
          />
        </div>
      </div>

      {/* Headline P&L Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <p className="text-xs text-slate-500 dark:text-slate-400">Operating Income (Margin-Adjusted)</p>
          <p className="mt-1 font-display text-xl font-bold text-slate-900 dark:text-white tabular-nums">
            {formatCurrency(financials.totalOperatingIncome)}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500 tabular-nums">
            Srv + Prod {formatCurrency(financials.serviceAndProductRevenue)} · Retail Margin {formatCurrency(financials.retail.retailMargin)}
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <p className="text-xs text-slate-500 dark:text-slate-400">Retail Margin (Rev − Landing COGS)</p>
          <p className="mt-1 font-display text-xl font-bold text-teal-700 dark:text-teal-400 tabular-nums">
            {formatCurrency(financials.retail.retailMargin)}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500 tabular-nums">
            Sales {formatCurrency(financials.retail.retailRevenue)} − COGS {formatCurrency(financials.retail.retailCostOfGoods)}
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <p className="text-xs text-slate-500 dark:text-slate-400">Total Outflows</p>
          <p className="mt-1 font-display text-xl font-bold text-rose-700 dark:text-rose-400 tabular-nums">
            {formatCurrency(financials.totalOutflows)}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500 tabular-nums">
            Exp {formatCurrency(financials.expensesTotal)} · Pay {formatCurrency(financials.payrollTotal)} · Liab {formatCurrency(financials.liabilitiesTotal)}
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <p className="text-xs text-slate-500 dark:text-slate-400">Net Operating Profit</p>
          <p
            className={`mt-1 font-display text-xl font-bold tabular-nums ${
              financials.netOperatingProfit >= 0
                ? 'text-emerald-700 dark:text-emerald-400'
                : 'text-rose-700 dark:text-rose-400'
            }`}
          >
            {formatCurrency(financials.netOperatingProfit)}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500">
            Excludes {formatCurrency(makeupTotalCollected)} makeup receipts
          </p>
        </div>
      </div>

      {/* Breakdown & Editable Liabilities */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
            Statement Summary ({fromDate} to {toDate})
          </h3>
          <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
            <div className="py-2.5 flex justify-between">
              <span className="text-slate-600 dark:text-slate-300">Services & Back-bar Product Charges</span>
              <span className="font-mono font-semibold tabular-nums">
                {formatCurrency(financials.serviceAndProductRevenue)}
              </span>
            </div>
            <div className="py-2.5 flex justify-between">
              <span className="text-slate-600 dark:text-slate-300">
                Retail Product Profit Margin ({financials.retail.unitsSold} units)
              </span>
              <span className="font-mono font-semibold tabular-nums text-teal-700 dark:text-teal-400">
                {formatCurrency(financials.retail.retailMargin)}
              </span>
            </div>
            <div className="py-2.5 flex justify-between font-semibold text-slate-900 dark:text-white">
              <span>Total Operating Income</span>
              <span className="font-mono tabular-nums">{formatCurrency(financials.totalOperatingIncome)}</span>
            </div>
            <div className="py-2.5 flex justify-between text-rose-700 dark:text-rose-400">
              <span>Logged Operating Expenses</span>
              <span className="font-mono tabular-nums">− {formatCurrency(financials.expensesTotal)}</span>
            </div>
            <div className="py-2.5 flex justify-between text-rose-700 dark:text-rose-400">
              <span>Saved Daily Payroll & Incentives</span>
              <span className="font-mono tabular-nums">− {formatCurrency(financials.payrollTotal)}</span>
            </div>
            <div className="py-2.5 flex justify-between text-rose-700 dark:text-rose-400">
              <span>Fixed Liabilities (Rent, Base Salaries, etc.)</span>
              <span className="font-mono tabular-nums">− {formatCurrency(financials.liabilitiesTotal)}</span>
            </div>
            <div className="pt-3 flex justify-between text-sm font-bold text-slate-900 dark:text-white">
              <span>Net Operating Profit</span>
              <span className="font-mono tabular-nums">{formatCurrency(financials.netOperatingProfit)}</span>
            </div>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                Editable Fixed Liabilities ({fromDate} to {toDate})
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Rent, fixed base salaries, EMIs, and retainers for this period.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setLiabilityRows((prev) => [...prev, { label: '', amount: 0 }])}
              className="h-8 inline-flex items-center gap-1 px-2.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Row</span>
            </button>
          </div>

          <div className="space-y-2.5">
            {liabilityRows.map((row, idx) => (
              <div key={idx} className="flex items-center gap-2">
                <input
                  type="text"
                  value={row.label}
                  onChange={(e) =>
                    setLiabilityRows((prev) =>
                      prev.map((item, i) => (i === idx ? { ...item, label: e.target.value } : item))
                    )
                  }
                  placeholder="Liability label (e.g. Studio Rent)"
                  className="flex-1 h-9 px-3 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                />
                <input
                  type="number"
                  min={0}
                  step="1"
                  value={row.amount}
                  onChange={(e) =>
                    setLiabilityRows((prev) =>
                      prev.map((item, i) =>
                        i === idx ? { ...item, amount: Number(e.target.value) } : item
                      )
                    )
                  }
                  className="w-32 h-9 px-3 text-xs font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 tabular-nums"
                />
                <button
                  type="button"
                  onClick={() => setLiabilityRows((prev) => prev.filter((_, i) => i !== idx))}
                  aria-label="Remove row"
                  className="p-2 rounded-lg text-slate-400 hover:text-rose-600"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>

          <div className="pt-2 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-700 dark:text-slate-200 tabular-nums">
              Total Liabilities: {formatCurrency(financials.liabilitiesTotal)}
            </span>
            <button
              type="button"
              onClick={handleSaveLiabilities}
              disabled={savingLiab}
              className="h-9 inline-flex items-center gap-1.5 px-4 text-xs font-medium rounded-lg bg-slate-900 dark:bg-teal-600 text-white hover:bg-slate-800 dark:hover:bg-teal-500 disabled:opacity-60 whitespace-nowrap"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{savingLiab ? 'Saving...' : 'Save Liabilities'}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Separate Makeup Payments Received Table */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              Makeup Payments Received (Excluded from Salon Operating P&L)
            </h3>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Click any booking row to inspect the full makeup studio record.
            </p>
          </div>
          <span className="text-xs font-mono font-semibold text-slate-900 dark:text-white tabular-nums">
            Period Total: {formatCurrency(makeupTotalCollected)}
          </span>
        </div>

        {makeupPaymentsInRange.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500">
            No makeup payments recorded between {fromDate} and {toDate}.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="py-2.5 px-4 font-semibold">Booking Code</th>
                  <th className="py-2.5 px-4 font-semibold">Client</th>
                  <th className="py-2.5 px-4 font-semibold">Stage</th>
                  <th className="py-2.5 px-4 font-semibold">Payment Date</th>
                  <th className="py-2.5 px-4 font-semibold">Mode & Collected By</th>
                  <th className="py-2.5 px-4 font-semibold text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {makeupPaymentsInRange.map((row, i) => (
                  <tr
                    key={`${row.bookingId}-${i}`}
                    onClick={() => onInspectMakeup(row.bookingId)}
                    className="cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors"
                  >
                    <td className="py-2.5 px-4 font-mono font-semibold text-teal-700 dark:text-teal-400">
                      {row.bookingCode}
                    </td>
                    <td className="py-2.5 px-4 font-medium text-slate-900 dark:text-white">
                      {row.clientName}
                    </td>
                    <td className="py-2.5 px-4 text-slate-600 dark:text-slate-300">{row.stage}</td>
                    <td className="py-2.5 px-4 font-mono tabular-nums text-slate-600 dark:text-slate-300">
                      {row.paymentDate}
                    </td>
                    <td className="py-2.5 px-4 text-slate-600 dark:text-slate-300">
                      {row.mode} · {row.collectedBy}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono font-semibold tabular-nums text-slate-900 dark:text-white">
                      {formatCurrency(row.amount)}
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

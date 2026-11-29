import React, { useMemo, useState } from 'react';
import { Download } from 'lucide-react';
import {
  Appointment,
  AttendanceRecord,
  Center,
  Client,
  Enquiry,
  ExpenseRecord,
  Invoice,
  OfferCode,
  RosterEntry,
  Salon,
  ServiceItem,
  StaffMember,
} from '../types/salon';
import {
  computeBillMetrics,
  computeBusinessSummaryReport,
  computeStaffAggregateReport,
  getAgeGroupLabel,
  type WorkspaceSnapshot,
} from '../lib/analyticsEngine';
import {
  addDaysISO,
  exportRowsToCsv,
  formatCurrency,
  getCalendarMonthRange,
  getCycleDateRange,
  getTodayISO,
} from '../lib/format';

interface ReportsViewProps {
  salon: Salon;
  centers: Center[];
  selectedCenterId: string;
  staff: StaffMember[];
  services: ServiceItem[];
  clients: Client[];
  appointments: Appointment[];
  invoices: Invoice[];
  offerCodes: OfferCode[];
  enquiries: Enquiry[];
  attendance: AttendanceRecord[];
  rosters: RosterEntry[];
  expenses: ExpenseRecord[];
}

type ReportTab =
  | 'business'
  | 'staff'
  | 'service_provider'
  | 'premium'
  | 'offers'
  | 'age'
  | 'funnel'
  | 'noshow';

const TABS: { id: ReportTab; label: string }[] = [
  { id: 'business', label: 'Business Summary' },
  { id: 'staff', label: 'Staff Performance' },
  { id: 'service_provider', label: 'Service-Provider' },
  { id: 'premium', label: 'Premium Services by Staff' },
  { id: 'offers', label: 'Offer-Code Performance' },
  { id: 'age', label: 'Age-Bracket Summary' },
  { id: 'funnel', label: 'Enquiry/Appointment Funnel' },
  { id: 'noshow', label: 'No-Show Analytics' },
];

export const ReportsView: React.FC<ReportsViewProps> = ({
  salon,
  centers,
  selectedCenterId,
  staff,
  services,
  clients,
  appointments,
  invoices,
  offerCodes,
  enquiries,
  attendance,
  rosters,
  expenses,
}) => {
  const initialCycle = useMemo(
    () => getCycleDateRange(salon.workingMonthStartDay ?? 11, 0),
    [salon.workingMonthStartDay]
  );

  const [fromDate, setFromDate] = useState(initialCycle.from);
  const [toDate, setToDate] = useState(initialCycle.to);
  const [activeTab, setActiveTab] = useState<ReportTab>('business');

  const feePct = salon.feeDeductionPct ?? 4.7;

  const snapshot: WorkspaceSnapshot = useMemo(
    () => ({
      salon,
      staff,
      services,
      clients,
      appointments,
      products: [],
      invoices,
      offerCodes,
      enquiries,
      attendance,
      rosters,
      makeupBookings: [],
      backbarProducts: [],
      stockMoves: [],
      stockEntries: [],
      expenses,
      payrollRecords: [],
      pnlLiabilities: [],
    }),
    [
      salon,
      staff,
      services,
      clients,
      appointments,
      invoices,
      offerCodes,
      enquiries,
      attendance,
      rosters,
      expenses,
    ]
  );

  const businessSummary = useMemo(
    () => computeBusinessSummaryReport(snapshot, fromDate, toDate),
    [snapshot, fromDate, toDate]
  );

  const staffReport = useMemo(
    () =>
      computeStaffAggregateReport({
        staff,
        services,
        invoices,
        attendance,
        rosters,
        fromDate,
        toDate,
        feeDeductionPct: feePct,
      }),
    [staff, services, invoices, attendance, rosters, fromDate, toDate, feePct]
  );

  const serviceProviderRows = useMemo(() => {
    const map = new Map<
      string,
      { serviceName: string; staffName: string; tier: string; qty: number; revenue: number }
    >();
    const serviceMap = new Map(services.map((s) => [s.id, s]));

    for (const inv of invoices) {
      if (inv.status === 'refunded' || inv.issuedDate < fromDate || inv.issuedDate > toDate) continue;
      if (Array.isArray(inv.lineItems) && inv.lineItems.length > 0) {
        for (const li of inv.lineItems) {
          if (li.kind !== 'service') continue;
          const key = `${li.name}__${li.staffName}`;
          const existing = map.get(key) || {
            serviceName: li.name,
            staffName: li.staffName,
            tier: li.serviceTier || serviceMap.get(li.itemId)?.serviceTier || 'Regular',
            qty: 0,
            revenue: 0,
          };
          existing.qty += Number(li.qty || 1);
          existing.revenue = Number((existing.revenue + Number(li.unitPrice || 0) * Number(li.qty || 1)).toFixed(2));
          map.set(key, existing);
        }
      }
    }
    return Array.from(map.values()).sort((a, b) => b.revenue - a.revenue);
  }, [invoices, services, fromDate, toDate]);

  const offerCodeRows = useMemo(() => {
    const validBills = invoices.filter(
      (i) => i.status !== 'refunded' && i.issuedDate >= fromDate && i.issuedDate <= toDate
    );
    return offerCodes.map((oc) => {
      const matched = validBills.filter(
        (b) => (b.offerCode || '').toUpperCase() === oc.code.toUpperCase()
      );
      const grossRev = matched.reduce((s, b) => s + computeBillMetrics(b, feePct).grossSales, 0);
      const discGiven = matched.reduce((s, b) => s + Number(b.discount || 0), 0);
      return {
        ...oc,
        matchedBills: matched.length,
        grossRevenue: Number(grossRev.toFixed(2)),
        discountGiven: Number(discGiven.toFixed(2)),
      };
    });
  }, [offerCodes, invoices, fromDate, toDate, feePct]);

  const ageRows = useMemo(() => {
    const order = ['Under 25', '25–34', '35–44', '45+', 'Unknown'];
    const map = new Map<string, { bracket: string; clients: number; visits: number; spend: number }>();
    for (const label of order) {
      map.set(label, { bracket: label, clients: 0, visits: 0, spend: 0 });
    }
    for (const c of clients) {
      const label = getAgeGroupLabel(c.dob);
      const entry = map.get(label)!;
      entry.clients += 1;
      entry.visits += Number(c.visitCount || 0);
      entry.spend = Number((entry.spend + Number(c.totalSpend || 0)).toFixed(2));
    }
    return order.map((k) => map.get(k)!);
  }, [clients]);

  const funnelData = useMemo(() => {
    const inRangeEnq = enquiries.filter((e) => {
      const refDate = e.createdDate || e.followUpDate;
      return !refDate || (refDate >= fromDate && refDate <= toDate);
    });
    const inRangeApts = appointments.filter((a) => a.date >= fromDate && a.date <= toDate);
    const sourceMap = new Map<string, number>();
    for (const a of inRangeApts) {
      const src = a.source || 'Walk-in';
      sourceMap.set(src, (sourceMap.get(src) || 0) + 1);
    }
    return {
      totalEnquiries: inRangeEnq.length,
      newOrFollowUp: inRangeEnq.filter((e) => e.status === 'New' || e.status === 'Follow-up').length,
      booked: inRangeEnq.filter((e) => e.status === 'Booked').length,
      converted: inRangeEnq.filter((e) => e.status === 'Converted').length,
      lost: inRangeEnq.filter((e) => e.status === 'Lost').length,
      conversionRate:
        inRangeEnq.length > 0
          ? Math.round(
              (inRangeEnq.filter((e) => e.status === 'Converted' || e.status === 'Booked').length /
                inRangeEnq.length) *
                100
            )
          : 0,
      sources: Array.from(sourceMap.entries()).sort((a, b) => b[1] - a[1]),
    };
  }, [enquiries, appointments, fromDate, toDate]);

  const noShowData = useMemo(() => {
    const inRange = appointments.filter((a) => a.date >= fromDate && a.date <= toDate);
    const completed = inRange.filter((a) => a.status === 'completed');
    const cancelled = inRange.filter((a) => a.status === 'cancelled');
    const noShows = inRange.filter((a) => a.status === 'no_show');
    const active = inRange.filter((a) => !['completed', 'cancelled', 'no_show'].includes(a.status));
    const lostValue = [...cancelled, ...noShows].reduce((s, a) => s + Number(a.price || 0), 0);

    return {
      total: inRange.length,
      completedCount: completed.length,
      cancelledCount: cancelled.length,
      noShowCount: noShows.length,
      activeCount: active.length,
      lostValue,
      exceptionList: [...noShows, ...cancelled].sort((a, b) => b.date.localeCompare(a.date)),
    };
  }, [appointments, fromDate, toDate]);

  const handleExportCurrentTab = () => {
    if (activeTab === 'business') {
      exportRowsToCsv(
        `business-summary-${fromDate}-to-${toDate}.csv`,
        ['Metric', 'Value'],
        [
          ['Bills Count', businessSummary.billCount],
          ['Gross Sales (INR)', businessSummary.grossSales],
          ['Net Sales (INR)', businessSummary.netSales],
          ['GST Collected (INR)', businessSummary.gstTotal],
          ['Service Revenue (INR)', businessSummary.serviceRevenue],
          ['Product Amount (INR)', businessSummary.productAmountRevenue],
          ['Retail Revenue (INR)', businessSummary.retailRevenue],
          ['Discounts (INR)', businessSummary.discountTotal],
          ['Expenses (INR)', businessSummary.expensesTotal],
          ['Average Ticket (INR)', businessSummary.averageTicket],
        ]
      );
    } else if (activeTab === 'staff' || activeTab === 'premium') {
      exportRowsToCsv(
        `staff-report-${fromDate}-to-${toDate}.csv`,
        [
          'Staff',
          'Role',
          'Services',
          'Premium',
          'Combo',
          'Gross Sales',
          'Net Sales',
          'GST',
          'Days Target Met',
          'Normal Incentive',
          'Combo Incentive',
          'OT Pay',
        ],
        staffReport.map((r) => [
          r.staffName,
          r.roleTitle,
          r.serviceCount,
          r.premiumCount,
          r.comboCount,
          r.grossSales,
          r.netSales,
          r.gst,
          r.daysTargetMet,
          r.normalIncentive,
          r.comboIncentive,
          r.otPay,
        ])
      );
    } else if (activeTab === 'service_provider') {
      exportRowsToCsv(
        `service-provider-${fromDate}-to-${toDate}.csv`,
        ['Service', 'Provider', 'Tier', 'Qty', 'Gross Revenue'],
        serviceProviderRows.map((r) => [r.serviceName, r.staffName, r.tier, r.qty, r.revenue])
      );
    } else if (activeTab === 'offers') {
      exportRowsToCsv(
        `offer-codes-${fromDate}-to-${toDate}.csv`,
        ['Code', 'Rule', 'Bills in Range', 'Discount Given', 'Gross Revenue Generated'],
        offerCodeRows.map((o) => [
          o.code,
          o.discountType === 'percent' ? `${o.discountValue}%` : `₹${o.discountValue}`,
          o.matchedBills,
          o.discountGiven,
          o.grossRevenue,
        ])
      );
    } else if (activeTab === 'age') {
      exportRowsToCsv(
        `age-brackets.csv`,
        ['Age Bracket', 'Clients', 'Total Visits', 'Total Spend'],
        ageRows.map((r) => [r.bracket, r.clients, r.visits, r.spend])
      );
    } else if (activeTab === 'funnel') {
      exportRowsToCsv(
        `funnel-${fromDate}-to-${toDate}.csv`,
        ['Stage', 'Count'],
        [
          ['Total Enquiries', funnelData.totalEnquiries],
          ['New / Follow-up', funnelData.newOrFollowUp],
          ['Booked', funnelData.booked],
          ['Converted', funnelData.converted],
          ['Lost', funnelData.lost],
        ]
      );
    } else {
      exportRowsToCsv(
        `no-show-cancelled-${fromDate}-to-${toDate}.csv`,
        ['Date', 'Client', 'Provider', 'Service', 'Status', 'Source', 'Value'],
        noShowData.exceptionList.map((a) => [
          a.date,
          a.clientName,
          a.staffName,
          a.serviceName,
          a.status,
          a.source || 'Walk-in',
          a.price,
        ])
      );
    }
  };

  const centerScopeName =
    selectedCenterId === 'all'
      ? 'All Branches'
      : centers.find((c) => c.id === selectedCenterId)?.name || 'Branch';

  return (
    <div className="space-y-6">
      {/* Controls & Date Range */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
            Analytics Suite · {centerScopeName}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Cycle day {salon.workingMonthStartDay ?? 11} · {feePct}% fee deduction applied to net sales
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              const t = getTodayISO();
              setFromDate(t);
              setToDate(t);
            }}
            className="h-9 px-2.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
          >
            Today
          </button>
          <button
            type="button"
            onClick={() => {
              const t = getTodayISO();
              setFromDate(addDaysISO(t, -6));
              setToDate(t);
            }}
            className="h-9 px-2.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
          >
            7 Days
          </button>
          <button
            type="button"
            onClick={() => {
              const c = getCycleDateRange(salon.workingMonthStartDay ?? 11, 0);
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
              const m = getCalendarMonthRange(0);
              setFromDate(m.from);
              setToDate(m.to);
            }}
            className="h-9 px-2.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
          >
            This Month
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

          <button
            type="button"
            onClick={handleExportCurrentTab}
            className="h-9 inline-flex items-center gap-1.5 px-3 text-xs font-medium rounded-lg bg-slate-900 dark:bg-teal-600 text-white hover:bg-slate-800 dark:hover:bg-teal-500 whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export CSV</span>
          </button>
        </div>
      </div>

      {/* 8-Tab Switcher */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setActiveTab(t.id)}
            className={`px-3.5 py-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
              activeTab === t.id
                ? 'bg-slate-900 text-white dark:bg-teal-600 dark:text-white'
                : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Tab Content */}
      {activeTab === 'business' && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
              <p className="text-xs text-slate-500 dark:text-slate-400">Net Sales (After {feePct}% fee)</p>
              <p className="mt-1 font-display text-xl font-bold text-slate-900 dark:text-white tabular-nums">
                {formatCurrency(businessSummary.netSales)}
              </p>
              <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                Gross {formatCurrency(businessSummary.grossSales)} · GST {formatCurrency(businessSummary.gstTotal)}
              </p>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
              <p className="text-xs text-slate-500 dark:text-slate-400">Bills & Average Ticket</p>
              <p className="mt-1 font-display text-xl font-bold text-slate-900 dark:text-white tabular-nums">
                {businessSummary.billCount} bills
              </p>
              <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                Avg {formatCurrency(businessSummary.averageTicket)}
              </p>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
              <p className="text-xs text-slate-500 dark:text-slate-400">Service + Product + Retail</p>
              <p className="mt-1 font-display text-xl font-bold text-slate-900 dark:text-white tabular-nums">
                {formatCurrency(
                  businessSummary.serviceRevenue +
                    businessSummary.productAmountRevenue +
                    businessSummary.retailRevenue
                )}
              </p>
              <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                Srv {formatCurrency(businessSummary.serviceRevenue)} · Ret {formatCurrency(businessSummary.retailRevenue)}
              </p>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
              <p className="text-xs text-slate-500 dark:text-slate-400">Discounts & Logged Expenses</p>
              <p className="mt-1 font-display text-xl font-bold text-slate-900 dark:text-white tabular-nums">
                {formatCurrency(businessSummary.expensesTotal)}
              </p>
              <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                Discounts given: {formatCurrency(businessSummary.discountTotal)}
              </p>
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-4">
              Tender Collection Breakdown (Including GST)
            </h3>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {Object.entries(businessSummary.paymentMix).length === 0 ? (
                <p className="text-xs text-slate-500 col-span-full">No paid invoices in selected date range.</p>
              ) : (
                Object.entries(businessSummary.paymentMix).map(([mode, amt]) => (
                  <div
                    key={mode}
                    className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40"
                  >
                    <p className="text-xs text-slate-500 dark:text-slate-400">{mode}</p>
                    <p className="mt-1 font-mono text-sm font-semibold text-slate-900 dark:text-white tabular-nums">
                      {formatCurrency(amt)}
                    </p>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {activeTab === 'staff' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="py-3 px-4 font-semibold">Provider</th>
                  <th className="py-3 px-4 font-semibold text-right">Services</th>
                  <th className="py-3 px-4 font-semibold text-right">Days Target Met</th>
                  <th className="py-3 px-4 font-semibold text-right">Net Sales / Gross & GST</th>
                  <th className="py-3 px-4 font-semibold text-right">Normal Inc.</th>
                  <th className="py-3 px-4 font-semibold text-right">Combo Inc.</th>
                  <th className="py-3 px-4 font-semibold text-right">OT Pay</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {staffReport.map((r) => (
                  <tr key={r.staffId}>
                    <td className="py-3 px-4">
                      <p className="font-semibold text-slate-900 dark:text-white">{r.staffName}</p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">{r.roleTitle}</p>
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums">{r.serviceCount}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums">
                      {r.daysTargetMet} / {r.daysActive}
                    </td>
                    <td className="py-3 px-4 text-right tabular-nums">
                      <p className="font-semibold text-slate-900 dark:text-white">{formatCurrency(r.netSales)}</p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        Gross {formatCurrency(r.grossSales)} · GST {formatCurrency(r.gst)}
                      </p>
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums">{formatCurrency(r.normalIncentive)}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums">{formatCurrency(r.comboIncentive)}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums">{formatCurrency(r.otPay)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {activeTab === 'service_provider' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          {serviceProviderRows.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500">
              No itemized services recorded in this date range.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
                  <tr>
                    <th className="py-3 px-4 font-semibold">Service</th>
                    <th className="py-3 px-4 font-semibold">Tier</th>
                    <th className="py-3 px-4 font-semibold">Provider</th>
                    <th className="py-3 px-4 font-semibold text-right">Qty</th>
                    <th className="py-3 px-4 font-semibold text-right">Gross Service Revenue</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {serviceProviderRows.map((row, idx) => (
                    <tr key={`${row.serviceName}-${row.staffName}-${idx}`}>
                      <td className="py-3 px-4 font-medium text-slate-900 dark:text-white">{row.serviceName}</td>
                      <td className="py-3 px-4 text-slate-600 dark:text-slate-300">{row.tier}</td>
                      <td className="py-3 px-4 text-slate-700 dark:text-slate-200">{row.staffName}</td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums">{row.qty}</td>
                      <td className="py-3 px-4 text-right font-mono font-semibold tabular-nums text-slate-900 dark:text-white">
                        {formatCurrency(row.revenue)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {activeTab === 'premium' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="py-3 px-4 font-semibold">Provider</th>
                  <th className="py-3 px-4 font-semibold text-right">Premium Services</th>
                  <th className="py-3 px-4 font-semibold text-right">Combo Services</th>
                  <th className="py-3 px-4 font-semibold text-right">Total Services</th>
                  <th className="py-3 px-4 font-semibold text-right">Premium + Combo Share</th>
                  <th className="py-3 px-4 font-semibold text-right">Net Sales</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {[...staffReport]
                  .sort((a, b) => b.premiumCount + b.comboCount - (a.premiumCount + a.comboCount))
                  .map((r) => {
                    const share =
                      r.serviceCount > 0
                        ? Math.round(((r.premiumCount + r.comboCount) / r.serviceCount) * 100)
                        : 0;
                    return (
                      <tr key={r.staffId}>
                        <td className="py-3 px-4 font-semibold text-slate-900 dark:text-white">
                          {r.staffName}
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums text-teal-700 dark:text-teal-400">
                          {r.premiumCount}
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums text-amber-700 dark:text-amber-400">
                          {r.comboCount}
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums">{r.serviceCount}</td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums">{share}%</td>
                        <td className="py-3 px-4 text-right font-mono font-semibold tabular-nums">
                          {formatCurrency(r.netSales)}
                        </td>
                      </tr>
                    );
                  })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {activeTab === 'offers' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="py-3 px-4 font-semibold">Offer Code</th>
                  <th className="py-3 px-4 font-semibold">Discount Rule</th>
                  <th className="py-3 px-4 font-semibold">Status</th>
                  <th className="py-3 px-4 font-semibold text-right">Bills in Range</th>
                  <th className="py-3 px-4 font-semibold text-right">Discount Given</th>
                  <th className="py-3 px-4 font-semibold text-right">Gross Revenue</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {offerCodeRows.map((o) => (
                  <tr key={o.id}>
                    <td className="py-3 px-4 font-mono font-semibold text-slate-900 dark:text-white">
                      {o.code}
                    </td>
                    <td className="py-3 px-4 text-slate-600 dark:text-slate-300">
                      {o.discountType === 'percent' ? `${o.discountValue}% off` : `${formatCurrency(o.discountValue)} flat`}
                    </td>
                    <td className="py-3 px-4 text-slate-600 dark:text-slate-300">
                      {o.active ? 'Active' : 'Paused'} · {o.usageCount}/{o.maxUses} total
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums">{o.matchedBills}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-amber-700 dark:text-amber-400">
                      {formatCurrency(o.discountGiven)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono font-semibold tabular-nums text-slate-900 dark:text-white">
                      {formatCurrency(o.grossRevenue)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {activeTab === 'age' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="py-3 px-4 font-semibold">Age Bracket</th>
                  <th className="py-3 px-4 font-semibold text-right">Customers</th>
                  <th className="py-3 px-4 font-semibold text-right">Total Visits</th>
                  <th className="py-3 px-4 font-semibold text-right">Lifetime Spend</th>
                  <th className="py-3 px-4 font-semibold text-right">Avg Spend / Client</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {ageRows.map((r) => (
                  <tr key={r.bracket}>
                    <td className="py-3 px-4 font-semibold text-slate-900 dark:text-white">{r.bracket}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums">{r.clients}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums">{r.visits}</td>
                    <td className="py-3 px-4 text-right font-mono font-semibold tabular-nums">
                      {formatCurrency(r.spend)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-600 dark:text-slate-300">
                      {formatCurrency(r.clients > 0 ? r.spend / r.clients : 0)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {activeTab === 'funnel' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                Enquiry Conversion Funnel
              </h3>
              <span className="text-xs font-mono font-semibold text-teal-700 dark:text-teal-400">
                {funnelData.conversionRate}% Booked/Converted
              </span>
            </div>
            <div className="space-y-3 text-xs">
              {[
                { label: 'Total Enquiries Captured', value: funnelData.totalEnquiries, tone: 'bg-slate-800 dark:bg-slate-300' },
                { label: 'Active (New / Follow-up)', value: funnelData.newOrFollowUp, tone: 'bg-sky-600' },
                { label: 'Booked Visits', value: funnelData.booked, tone: 'bg-teal-600' },
                { label: 'Converted & Billed', value: funnelData.converted, tone: 'bg-emerald-600' },
                { label: 'Lost / Dropped', value: funnelData.lost, tone: 'bg-rose-600' },
              ].map((step) => {
                const pct =
                  funnelData.totalEnquiries > 0
                    ? Math.round((step.value / funnelData.totalEnquiries) * 100)
                    : 0;
                return (
                  <div key={step.label}>
                    <div className="flex justify-between mb-1">
                      <span className="text-slate-700 dark:text-slate-300">{step.label}</span>
                      <span className="font-mono font-semibold tabular-nums">
                        {step.value} ({pct}%)
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <div className={`h-full ${step.tone}`} style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-4">
              Appointments by Booking Source
            </h3>
            {funnelData.sources.length === 0 ? (
              <p className="text-xs text-slate-500">No appointments in selected date range.</p>
            ) : (
              <div className="space-y-2.5 text-xs">
                {funnelData.sources.map(([src, count]) => (
                  <div
                    key={src}
                    className="flex items-center justify-between py-2 border-b border-slate-100 dark:border-slate-800 last:border-0"
                  >
                    <span className="font-medium text-slate-800 dark:text-slate-200">{src}</span>
                    <span className="font-mono font-semibold tabular-nums text-slate-900 dark:text-white">
                      {count} visits
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {activeTab === 'noshow' && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
              <p className="text-xs text-slate-500 dark:text-slate-400">Total Appointments</p>
              <p className="mt-1 font-display text-xl font-bold text-slate-900 dark:text-white tabular-nums">
                {noShowData.total}
              </p>
              <p className="mt-0.5 text-[11px] text-slate-500">
                {noShowData.completedCount} completed · {noShowData.activeCount} upcoming
              </p>
            </div>
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
              <p className="text-xs text-slate-500 dark:text-slate-400">Cancelled</p>
              <p className="mt-1 font-display text-xl font-bold text-amber-700 dark:text-amber-400 tabular-nums">
                {noShowData.cancelledCount}
              </p>
              <p className="mt-0.5 text-[11px] text-slate-500">
                {noShowData.total > 0
                  ? `${Math.round((noShowData.cancelledCount / noShowData.total) * 100)}% rate`
                  : '0% rate'}
              </p>
            </div>
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
              <p className="text-xs text-slate-500 dark:text-slate-400">No-Show</p>
              <p className="mt-1 font-display text-xl font-bold text-rose-700 dark:text-rose-400 tabular-nums">
                {noShowData.noShowCount}
              </p>
              <p className="mt-0.5 text-[11px] text-slate-500">
                {noShowData.total > 0
                  ? `${Math.round((noShowData.noShowCount / noShowData.total) * 100)}% rate`
                  : '0% rate'}
              </p>
            </div>
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
              <p className="text-xs text-slate-500 dark:text-slate-400">Potential Revenue Lost</p>
              <p className="mt-1 font-display text-xl font-bold text-slate-900 dark:text-white tabular-nums">
                {formatCurrency(noShowData.lostValue)}
              </p>
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            {noShowData.exceptionList.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500">
                Zero cancellations or no-shows in this date range.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
                    <tr>
                      <th className="py-3 px-4 font-semibold">Date</th>
                      <th className="py-3 px-4 font-semibold">Customer</th>
                      <th className="py-3 px-4 font-semibold">Service & Provider</th>
                      <th className="py-3 px-4 font-semibold">Status</th>
                      <th className="py-3 px-4 font-semibold text-right">Est. Value</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                    {noShowData.exceptionList.map((a) => (
                      <tr key={a.id}>
                        <td className="py-3 px-4 font-mono tabular-nums">{a.date}</td>
                        <td className="py-3 px-4 font-semibold text-slate-900 dark:text-white">
                          {a.clientName}
                        </td>
                        <td className="py-3 px-4">
                          {a.serviceName} · <span className="text-slate-500">{a.staffName}</span>
                        </td>
                        <td className="py-3 px-4 font-medium text-rose-700 dark:text-rose-400">
                          {a.status === 'no_show' ? 'No-Show' : 'Cancelled'}
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums">
                          {formatCurrency(a.price)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

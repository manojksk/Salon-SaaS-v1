import React, { useEffect, useMemo, useState } from 'react';
import {
  RefreshCw,
  MessageCircle,
  AlertTriangle,
  ArrowRight,
  CreditCard,
  CalendarDays,
  PhoneIncoming,
  Sparkles,
  IndianRupee,
  Users,
  Crown,
  Clock,
} from 'lucide-react';
import {
  Appointment,
  BackbarProduct,
  Client,
  Enquiry,
  Invoice,
  MakeupBooking,
  MembershipPlan,
  NavSection,
  Product,
  Salon,
  ServiceItem,
  StaffMember,
  StockMove,
} from '../types/salon';
import {
  computeBackbarBalances,
  computeBillMetrics,
  normalizeMakeup,
} from '../lib/analyticsEngine';
import {
  addDaysISO,
  buildWhatsAppUrl,
  daysBetweenISO,
  formatCurrency,
  formatCurrencyCompact,
  formatMinutesToTime,
  formatShortDayLabel,
  getCycleDateRange,
  getTodayISO,
} from '../lib/format';

interface OverviewViewProps {
  salon: Salon;
  appointments: Appointment[];
  invoices: Invoice[];
  staff: StaffMember[];
  clients: Client[];
  services: ServiceItem[];
  products: Product[];
  memberships: MembershipPlan[];
  enquiries: Enquiry[];
  makeupBookings: MakeupBooking[];
  backbarProducts: BackbarProduct[];
  stockMoves: StockMove[];
  onCheckoutAppointment: (appointment: Appointment) => void;
  onNavigate: (section: NavSection) => void;
  onInspectMakeup: (bookingId: string) => void;
}

type TimelinePreset = 'today' | '7d' | '30d' | 'cycle' | 'custom';

function isBirthdayUpcoming(dob: string | undefined, todayIso: string, windowDays: number): boolean {
  if (!dob || !/^\d{4}-\d{2}-\d{2}$/.test(dob)) return false;
  const [, bm, bd] = dob.split('-').map(Number);
  const [ty, tm, td] = todayIso.split('-').map(Number);
  const todayDate = new Date(ty, tm - 1, td);
  let nextBday = new Date(ty, bm - 1, bd);
  if (nextBday.getTime() < todayDate.getTime()) {
    nextBday = new Date(ty + 1, bm - 1, bd);
  }
  const diffDays = Math.round((nextBday.getTime() - todayDate.getTime()) / (1000 * 60 * 60 * 24));
  return diffDays >= 0 && diffDays <= windowDays;
}

export const OverviewView: React.FC<OverviewViewProps> = ({
  salon,
  appointments,
  invoices,
  staff,
  clients,
  services,
  products,
  enquiries,
  makeupBookings,
  backbarProducts,
  stockMoves,
  onCheckoutAppointment,
  onNavigate,
  onInspectMakeup,
}) => {
  const today = getTodayISO();
  const [preset, setPreset] = useState<TimelinePreset>('7d');
  const [customFrom, setCustomFrom] = useState(addDaysISO(today, -6));
  const [customTo, setCustomTo] = useState(today);
  const [refreshedAtMs, setRefreshedAtMs] = useState(() => Date.now());
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [hoveredBarIdx, setHoveredBarIdx] = useState<number | null>(null);

  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 30000);
    return () => window.clearInterval(timer);
  }, []);

  const minsSinceRefresh = Math.max(0, Math.floor((nowMs - refreshedAtMs) / 60000));
  const feePct = salon.feeDeductionPct ?? 4.7;
  const cycleStartDay = salon.workingMonthStartDay ?? 11;
  const inactiveThreshold = salon.inactiveDaysThreshold ?? 45;
  const birthdayWindow = salon.birthdayWindowDays ?? 7;

  const dateRange = useMemo(() => {
    if (preset === 'today') return { from: today, to: today };
    if (preset === '7d') return { from: addDaysISO(today, -6), to: today };
    if (preset === '30d') return { from: addDaysISO(today, -29), to: today };
    if (preset === 'cycle') return getCycleDateRange(cycleStartDay, 0);
    return {
      from: customFrom <= customTo ? customFrom : customTo,
      to: customTo >= customFrom ? customTo : customFrom,
    };
  }, [preset, today, cycleStartDay, customFrom, customTo]);

  const metrics = useMemo(() => {
    const validInvoices = invoices.filter(
      (i) => i.status !== 'refunded' && i.issuedDate >= dateRange.from && i.issuedDate <= dateRange.to
    );

    let grossSales = 0;
    let netSales = 0;
    let gstTotal = 0;
    let serviceSales = 0;
    let productAmountTotal = 0;
    let retailSales = 0;

    for (const inv of validInvoices) {
      const m = computeBillMetrics(inv, feePct);
      grossSales += m.grossSales;
      netSales += m.netSales;
      gstTotal += m.gst;
      serviceSales += m.serviceRevenue;
      productAmountTotal += m.productAmountRevenue;
      retailSales += m.retailRevenue;
    }

    const currentMonthPrefix = today.slice(0, 7);
    const newClientsThisMonth = clients.filter((c) =>
      (c.createdDate || c.lastVisitDate || '').startsWith(currentMonthPrefix)
    ).length;

    const serviceMap = new Map(services.map((s) => [s.id, s]));
    let premiumServicesCount = 0;
    const tierMix = { Regular: 0, Premium: 0, Combo: 0 };
    for (const inv of validInvoices) {
      if (Array.isArray(inv.lineItems) && inv.lineItems.length > 0) {
        for (const li of inv.lineItems) {
          if (li.kind !== 'service') continue;
          const qty = Number(li.qty || 1);
          const tier = li.serviceTier || serviceMap.get(li.itemId)?.serviceTier || 'Regular';
          tierMix[tier] = (tierMix[tier] || 0) + qty;
          if (tier === 'Premium') premiumServicesCount += qty;
        }
      }
    }

    const totalEnquiries = enquiries.filter((e) => {
      const d = e.createdDate || e.followUpDate || '';
      return !d || (d >= dateRange.from && d <= dateRange.to);
    }).length;

    const spanDays = Math.min(10, Math.max(7, daysBetweenISO(dateRange.from, dateRange.to) + 1));
    const chartStart = addDaysISO(dateRange.to, -(spanDays - 1));
    const chartBuckets = Array.from({ length: spanDays }, (_, i) => {
      const iso = addDaysISO(chartStart, i);
      let gross = 0;
      let svc = 0;
      let prod = 0;
      let ret = 0;
      for (const inv of invoices) {
        if (inv.status === 'refunded' || inv.issuedDate !== iso) continue;
        const m = computeBillMetrics(inv, feePct);
        gross += m.grossSales;
        svc += m.serviceRevenue;
        prod += m.productAmountRevenue;
        ret += m.retailRevenue;
      }
      return {
        iso,
        label: formatShortDayLabel(iso),
        gross: Number(gross.toFixed(2)),
        svc: Number(svc.toFixed(2)),
        prod: Number(prod.toFixed(2)),
        ret: Number(ret.toFixed(2)),
      };
    });

    const weekStrip = Array.from({ length: 7 }, (_, i) => {
      const iso = addDaysISO(today, i);
      const count = appointments.filter(
        (a) => a.date === iso && a.status !== 'cancelled' && a.status !== 'no_show'
      ).length;
      return { iso, label: formatShortDayLabel(iso), count };
    });

    const genderCounts = { Female: 0, Male: 0, Other: 0 };
    for (const c of clients) {
      const g = c.gender || 'Female';
      genderCounts[g] = (genderCounts[g] || 0) + 1;
    }

    const upcomingBirthdays = clients.filter((c) =>
      isBirthdayUpcoming(c.dob, today, birthdayWindow)
    );
    const inactiveGuests = clients.filter(
      (c) => c.lastVisitDate && daysBetweenISO(c.lastVisitDate, today) >= inactiveThreshold
    );
    const dueFollowups = enquiries.filter(
      (e) =>
        (e.status === 'New' || e.status === 'Follow-up') &&
        e.followUpDate &&
        e.followUpDate <= today
    );
    const makeupBalancesDue = makeupBookings
      .map(normalizeMakeup)
      .filter((m) => m.balanceDue > 0 && m.stage !== 'Closed');

    const backbarBalances = computeBackbarBalances(backbarProducts, stockMoves, invoices, today);
    const backbarToReorder = backbarBalances.filter((b) => b.isLow);
    const retailLowCount = products.filter((p) => p.stockQty <= p.reorderLevel).length;

    const billsMissingBackbar = invoices.filter(
      (inv) =>
        inv.status !== 'refunded' &&
        inv.serviceTotal > 0 &&
        (!Array.isArray(inv.productsUsed) || inv.productsUsed.length === 0)
    );

    return {
      grossSales,
      netSales,
      gstTotal,
      serviceSales,
      productAmountTotal,
      retailSales,
      billCount: validInvoices.length,
      newClientsThisMonth,
      premiumServicesCount,
      totalEnquiries,
      tierMix,
      chartBuckets,
      weekStrip,
      genderCounts,
      upcomingBirthdays,
      inactiveGuests,
      dueFollowups,
      makeupBalancesDue,
      backbarToReorder,
      retailLowCount,
      billsMissingBackbar,
    };
  }, [
    invoices,
    dateRange,
    feePct,
    today,
    clients,
    services,
    enquiries,
    appointments,
    birthdayWindow,
    inactiveThreshold,
    makeupBookings,
    backbarProducts,
    stockMoves,
    products,
  ]);

  const maxChartGross = Math.max(
    1000,
    ...metrics.chartBuckets.map((b) => Math.max(b.gross, b.svc + b.prod + b.ret))
  );
  const maxWeekCount = Math.max(1, ...metrics.weekStrip.map((d) => d.count));

  const activeQueue = appointments
    .filter(
      (a) =>
        a.date === today &&
        a.status !== 'completed' &&
        a.status !== 'cancelled' &&
        a.status !== 'no_show'
    )
    .sort((a, b) => a.startMinutes - b.startMinutes);

  const totalGender = Math.max(1, clients.length);
  const femPct = (metrics.genderCounts.Female / totalGender) * 100;
  const malePct = (metrics.genderCounts.Male / totalGender) * 100;
  const otherPct = Math.max(0, 100 - femPct - malePct);
  const radius = 38;
  const circumference = 2 * Math.PI * radius;

  const totalTierCount = Math.max(
    1,
    metrics.tierMix.Regular + metrics.tierMix.Premium + metrics.tierMix.Combo
  );

  return (
    <div className="space-y-6">
      {/* Zero-Demo Studio Command Strip — Instant 1-Click Everyday Actions */}
      <section aria-label="Quick desk shortcuts" className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <button
          type="button"
          onClick={() => onNavigate('pos')}
          className="group flex items-center gap-3.5 p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 hover:border-emerald-300 dark:hover:border-emerald-700 hover:shadow-md hover:shadow-emerald-600/10 transition-all text-left"
        >
          <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-emerald-500 to-teal-600 text-white flex items-center justify-center shadow-sm shadow-emerald-600/25 shrink-0">
            <CreditCard className="w-5 h-5" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-bold text-slate-900 dark:text-white group-hover:text-emerald-700 dark:group-hover:text-emerald-400 transition-colors">
              Create Bill / POS
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
              Walk-in or queued guest checkout
            </p>
          </div>
          <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-emerald-600 group-hover:translate-x-0.5 transition-all shrink-0" />
        </button>

        <button
          type="button"
          onClick={() => onNavigate('calendar')}
          className="group flex items-center gap-3.5 p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 hover:border-violet-300 dark:hover:border-violet-700 hover:shadow-md hover:shadow-violet-600/10 transition-all text-left"
        >
          <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-violet-600 to-indigo-600 text-white flex items-center justify-center shadow-sm shadow-violet-600/25 shrink-0">
            <CalendarDays className="w-5 h-5" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-bold text-slate-900 dark:text-white group-hover:text-violet-700 dark:group-hover:text-violet-400 transition-colors">
              Chair Calendar
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 truncate tabular-nums">
              {activeQueue.length} active visits in queue today
            </p>
          </div>
          <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-violet-600 group-hover:translate-x-0.5 transition-all shrink-0" />
        </button>

        <button
          type="button"
          onClick={() => onNavigate('enquiries')}
          className="group flex items-center gap-3.5 p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 hover:border-sky-300 dark:hover:border-sky-700 hover:shadow-md hover:shadow-sky-600/10 transition-all text-left"
        >
          <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-sky-500 to-cyan-600 text-white flex items-center justify-center shadow-sm shadow-sky-600/25 shrink-0">
            <PhoneIncoming className="w-5 h-5" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-bold text-slate-900 dark:text-white group-hover:text-sky-700 dark:group-hover:text-sky-400 transition-colors">
              Leads & Follow-ups
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 truncate tabular-nums">
              {metrics.dueFollowups.length} due today · {metrics.totalEnquiries} in range
            </p>
          </div>
          <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-sky-600 group-hover:translate-x-0.5 transition-all shrink-0" />
        </button>

        <button
          type="button"
          onClick={() => onNavigate('makeup')}
          className="group flex items-center gap-3.5 p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 hover:border-rose-300 dark:hover:border-rose-700 hover:shadow-md hover:shadow-rose-600/10 transition-all text-left"
        >
          <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-rose-500 to-fuchsia-600 text-white flex items-center justify-center shadow-sm shadow-rose-600/25 shrink-0">
            <Sparkles className="w-5 h-5" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-bold text-slate-900 dark:text-white group-hover:text-rose-700 dark:group-hover:text-rose-400 transition-colors">
              Bridal & Makeup
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 truncate tabular-nums">
              {metrics.makeupBalancesDue.length} pending balance bookings
            </p>
          </div>
          <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-rose-600 group-hover:translate-x-0.5 transition-all shrink-0" />
        </button>
      </section>

      {/* Timeline Filter & Live Refresh Bar */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-xl px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg overflow-x-auto">
            {(
              [
                { id: 'today', label: 'Today' },
                { id: '7d', label: '7 days' },
                { id: '30d', label: '30 days' },
                { id: 'cycle', label: `This cycle (${cycleStartDay}th)` },
                { id: 'custom', label: 'Custom' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setPreset(tab.id)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-all whitespace-nowrap shrink-0 ${
                  preset === tab.id
                    ? 'bg-violet-600 text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-950 dark:hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {preset === 'custom' && (
            <div className="flex items-center gap-2">
              <input
                type="date"
                value={customFrom}
                onChange={(e) => setCustomFrom(e.target.value)}
                aria-label="From date"
                className="h-8 px-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 tabular-nums"
              />
              <span className="text-xs text-slate-400">to</span>
              <input
                type="date"
                value={customTo}
                onChange={(e) => setCustomTo(e.target.value)}
                aria-label="To date"
                className="h-8 px-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 tabular-nums"
              />
            </div>
          )}
        </div>

        <div className="flex items-center gap-3 text-xs text-slate-500 dark:text-slate-400">
          <span className="tabular-nums">
            {dateRange.from} to {dateRange.to} · Updated{' '}
            {minsSinceRefresh === 0 ? 'just now' : `${minsSinceRefresh} min ago`}
          </span>
          <button
            type="button"
            onClick={() => {
              setRefreshedAtMs(Date.now());
              setNowMs(Date.now());
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-violet-200 dark:border-violet-800 bg-violet-50/70 dark:bg-violet-950/40 text-violet-700 dark:text-violet-300 hover:bg-violet-100 dark:hover:bg-violet-900/50 whitespace-nowrap shrink-0"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* KPI Summary Strip — Top Horizontal Accent Bars + Colored Icon Squares */}
      <section aria-label="Key business metrics" className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="h-1 bg-gradient-to-r from-violet-600 to-indigo-600" />
          <div className="p-4">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">Gross Salon Sales</p>
              <div className="w-7 h-7 rounded-lg bg-violet-100 dark:bg-violet-950/60 text-violet-700 dark:text-violet-300 flex items-center justify-center shrink-0">
                <IndianRupee className="w-3.5 h-3.5" />
              </div>
            </div>
            <p className="mt-2 font-mono text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
              {formatCurrency(metrics.grossSales)}
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              Net {formatCurrency(metrics.netSales)} · GST {formatCurrency(metrics.gstTotal)}
            </p>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="h-1 bg-gradient-to-r from-sky-500 to-cyan-500" />
          <div className="p-4">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">Total Clients</p>
              <div className="w-7 h-7 rounded-lg bg-sky-100 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300 flex items-center justify-center shrink-0">
                <Users className="w-3.5 h-3.5" />
              </div>
            </div>
            <p className="mt-2 font-mono text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
              {clients.length}
            </p>
            <p className="mt-1 text-xs text-sky-700 dark:text-sky-400 font-medium tabular-nums">
              +{metrics.newClientsThisMonth} new this month
            </p>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="h-1 bg-gradient-to-r from-rose-500 to-fuchsia-600" />
          <div className="p-4">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">Premium Services</p>
              <div className="w-7 h-7 rounded-lg bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 flex items-center justify-center shrink-0">
                <Crown className="w-3.5 h-3.5" />
              </div>
            </div>
            <p className="mt-2 font-mono text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
              {metrics.premiumServicesCount}
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              {metrics.tierMix.Combo} combo · {metrics.tierMix.Regular} regular
            </p>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="h-1 bg-gradient-to-r from-amber-500 to-orange-500" />
          <div className="p-4">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">Total Enquiries</p>
              <div className="w-7 h-7 rounded-lg bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 flex items-center justify-center shrink-0">
                <PhoneIncoming className="w-3.5 h-3.5" />
              </div>
            </div>
            <p className="mt-2 font-mono text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
              {metrics.totalEnquiries}
            </p>
            <p className="mt-1 text-xs text-amber-700 dark:text-amber-400 font-medium tabular-nums">
              {metrics.dueFollowups.length} follow-ups due
            </p>
          </div>
        </div>

        <div className="col-span-2 lg:col-span-1 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="h-1 bg-gradient-to-r from-emerald-500 to-teal-500" />
          <div className="p-4">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">Active Floor Queue</p>
              <div className="w-7 h-7 rounded-lg bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 flex items-center justify-center shrink-0">
                <Clock className="w-3.5 h-3.5" />
              </div>
            </div>
            <p className="mt-2 font-mono text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
              {activeQueue.length}
            </p>
            <p className="mt-1 text-xs text-emerald-700 dark:text-emerald-400 font-medium tabular-nums">
              {staff.filter((s) => s.status === 'active').length} stylists on duty
            </p>
          </div>
        </div>
      </section>

      {/* Stacked 3-Color Sales Bar Chart + Client & Service Mix */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <section className="lg:col-span-8 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-xl p-6">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <div>
              <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                Daily Revenue Breakdown
              </h2>
              <div className="mt-1.5 flex flex-wrap items-center gap-4 text-xs text-slate-600 dark:text-slate-400">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-sm bg-violet-600 inline-block" />
                  Services ({formatCurrencyCompact(metrics.serviceSales)})
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-sm bg-amber-500 inline-block" />
                  Product Amt ({formatCurrencyCompact(metrics.productAmountTotal)})
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-sm bg-emerald-500 inline-block" />
                  Retail ({formatCurrencyCompact(metrics.retailSales)})
                </span>
              </div>
            </div>

            {hoveredBarIdx !== null && metrics.chartBuckets[hoveredBarIdx] && (
              <div className="px-3 py-1.5 rounded-lg bg-violet-700 text-white text-xs font-mono font-semibold tabular-nums shadow-sm">
                {metrics.chartBuckets[hoveredBarIdx].label}:{' '}
                {formatCurrency(metrics.chartBuckets[hoveredBarIdx].gross)} (Svc{' '}
                {formatCurrencyCompact(metrics.chartBuckets[hoveredBarIdx].svc)} · Prod{' '}
                {formatCurrencyCompact(metrics.chartBuckets[hoveredBarIdx].prod)} · Ret{' '}
                {formatCurrencyCompact(metrics.chartBuckets[hoveredBarIdx].ret)})
              </div>
            )}
          </div>

          <div className="overflow-x-auto">
            <svg
              viewBox="0 0 680 225"
              className="w-full min-w-[460px] h-56 select-none"
              role="img"
              aria-label="Daily gross sales stacked bar chart"
            >
              {[0, 0.25, 0.5, 0.75, 1].map((frac) => {
                const y = 182 - frac * 142;
                return (
                  <g key={frac}>
                    <line
                      x1="44"
                      x2="665"
                      y1={y}
                      y2={y}
                      className="stroke-slate-100 dark:stroke-slate-800"
                      strokeWidth="1"
                    />
                    <text
                      x="38"
                      y={y + 4}
                      textAnchor="end"
                      className="fill-slate-400 text-[10px] font-mono"
                    >
                      {formatCurrencyCompact(maxChartGross * frac)}
                    </text>
                  </g>
                );
              })}

              {metrics.chartBuckets.map((bucket, idx) => {
                const slotW = (665 - 55) / metrics.chartBuckets.length;
                const barW = Math.min(42, slotW * 0.62);
                const x = 55 + idx * slotW + (slotW - barW) / 2;
                const baseY = 182;

                const svcH = (bucket.svc / maxChartGross) * 142;
                const prodH = (bucket.prod / maxChartGross) * 142;
                const retH = (bucket.ret / maxChartGross) * 142;
                const totalStackH = svcH + prodH + retH;
                const fallbackH = bucket.gross > 0 && totalStackH === 0 ? Math.max(4, (bucket.gross / maxChartGross) * 142) : 0;

                const svcY = baseY - svcH;
                const prodY = svcY - prodH;
                const retY = prodY - retH;
                const topY = fallbackH > 0 ? baseY - fallbackH : Math.min(retY, baseY - 2);
                const isHovered = hoveredBarIdx === idx;

                return (
                  <g
                    key={bucket.iso}
                    onMouseEnter={() => setHoveredBarIdx(idx)}
                    onMouseLeave={() => setHoveredBarIdx(null)}
                    className="cursor-pointer"
                  >
                    {isHovered && (
                      <rect
                        x={x - 4}
                        y={28}
                        width={barW + 8}
                        height={158}
                        rx={6}
                        className="fill-violet-50 dark:fill-violet-950/40"
                      />
                    )}
                    {svcH > 0 && (
                      <rect
                        x={x}
                        y={svcY}
                        width={barW}
                        height={Math.max(2, svcH)}
                        rx={prodH === 0 && retH === 0 ? 4 : 0}
                        className={isHovered ? 'fill-violet-500' : 'fill-violet-600'}
                      />
                    )}
                    {prodH > 0 && (
                      <rect
                        x={x}
                        y={prodY}
                        width={barW}
                        height={Math.max(2, prodH)}
                        rx={retH === 0 ? 4 : 0}
                        className={isHovered ? 'fill-amber-400' : 'fill-amber-500'}
                      />
                    )}
                    {retH > 0 && (
                      <rect
                        x={x}
                        y={retY}
                        width={barW}
                        height={Math.max(2, retH)}
                        rx={4}
                        className={isHovered ? 'fill-emerald-400' : 'fill-emerald-500'}
                      />
                    )}
                    {fallbackH > 0 && (
                      <rect
                        x={x}
                        y={baseY - fallbackH}
                        width={barW}
                        height={fallbackH}
                        rx={4}
                        className="fill-violet-600"
                      />
                    )}
                    {bucket.gross === 0 && (
                      <rect
                        x={x}
                        y={baseY - 2}
                        width={barW}
                        height={2}
                        rx={1}
                        className="fill-slate-200 dark:fill-slate-700"
                      />
                    )}
                    <text
                      x={x + barW / 2}
                      y={Math.max(14, topY - 7)}
                      textAnchor="middle"
                      className={`text-[10px] font-mono font-semibold ${
                        isHovered
                          ? 'fill-violet-700 dark:fill-violet-300'
                          : 'fill-slate-700 dark:fill-slate-300'
                      }`}
                    >
                      {bucket.gross > 0 ? formatCurrencyCompact(bucket.gross) : '₹0'}
                    </text>
                    <text
                      x={x + barW / 2}
                      y={204}
                      textAnchor="middle"
                      className="fill-slate-500 dark:fill-slate-400 text-[10px] font-mono"
                    >
                      {bucket.label}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>
        </section>

        {/* Client Gender Donut & Proportional Service Tier Mix */}
        <section className="lg:col-span-4 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-xl p-6 space-y-5">
          <div>
            <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
              Client & Service Mix
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Demographics and service tier share
            </p>
          </div>

          <div className="flex items-center gap-5">
            <svg width="96" height="96" viewBox="0 0 96 96" className="shrink-0">
              <circle
                cx="48"
                cy="48"
                r={radius}
                fill="none"
                strokeWidth="12"
                className="stroke-slate-100 dark:stroke-slate-800"
              />
              <circle
                cx="48"
                cy="48"
                r={radius}
                fill="none"
                strokeWidth="12"
                strokeDasharray={`${(femPct / 100) * circumference} ${circumference}`}
                strokeDashoffset={0}
                transform="rotate(-90 48 48)"
                className="stroke-rose-500"
              />
              <circle
                cx="48"
                cy="48"
                r={radius}
                fill="none"
                strokeWidth="12"
                strokeDasharray={`${(malePct / 100) * circumference} ${circumference}`}
                strokeDashoffset={-((femPct / 100) * circumference)}
                transform="rotate(-90 48 48)"
                className="stroke-indigo-600"
              />
              {otherPct > 0 && (
                <circle
                  cx="48"
                  cy="48"
                  r={radius}
                  fill="none"
                  strokeWidth="12"
                  strokeDasharray={`${(otherPct / 100) * circumference} ${circumference}`}
                  strokeDashoffset={-(((femPct + malePct) / 100) * circumference)}
                  transform="rotate(-90 48 48)"
                  className="stroke-amber-500"
                />
              )}
            </svg>
            <div className="space-y-2 text-xs tabular-nums flex-1">
              <div className="flex justify-between items-center">
                <span className="inline-flex items-center gap-1.5 text-slate-700 dark:text-slate-300">
                  <span className="w-2.5 h-2.5 rounded-sm bg-rose-500 inline-block" />
                  Female
                </span>
                <span className="font-mono font-bold text-slate-900 dark:text-white">
                  {metrics.genderCounts.Female}
                </span>
              </div>
              <div className="flex justify-between items-center">
                <span className="inline-flex items-center gap-1.5 text-slate-700 dark:text-slate-300">
                  <span className="w-2.5 h-2.5 rounded-sm bg-indigo-600 inline-block" />
                  Male
                </span>
                <span className="font-mono font-bold text-slate-900 dark:text-white">
                  {metrics.genderCounts.Male}
                </span>
              </div>
              <div className="flex justify-between items-center">
                <span className="inline-flex items-center gap-1.5 text-slate-700 dark:text-slate-300">
                  <span className="w-2.5 h-2.5 rounded-sm bg-amber-500 inline-block" />
                  Other
                </span>
                <span className="font-mono font-bold text-slate-900 dark:text-white">
                  {metrics.genderCounts.Other}
                </span>
              </div>
            </div>
          </div>

          <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-2.5 text-xs tabular-nums">
            <p className="font-semibold text-slate-700 dark:text-slate-300">Service Tier Mix</p>
            <div className="h-2.5 w-full rounded-full overflow-hidden bg-slate-100 dark:bg-slate-800 flex">
              <div
                style={{ width: `${(metrics.tierMix.Regular / totalTierCount) * 100}%` }}
                className="bg-sky-500 h-full"
              />
              <div
                style={{ width: `${(metrics.tierMix.Premium / totalTierCount) * 100}%` }}
                className="bg-rose-500 h-full"
              />
              <div
                style={{ width: `${(metrics.tierMix.Combo / totalTierCount) * 100}%` }}
                className="bg-amber-500 h-full"
              />
            </div>
            <div className="flex justify-between text-slate-600 dark:text-slate-400">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-sm bg-sky-500 inline-block" />
                Regular
              </span>
              <span className="font-mono font-bold text-slate-900 dark:text-white">
                {metrics.tierMix.Regular}
              </span>
            </div>
            <div className="flex justify-between text-slate-600 dark:text-slate-400">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-sm bg-rose-500 inline-block" />
                Premium
              </span>
              <span className="font-mono font-bold text-rose-700 dark:text-rose-400">
                {metrics.tierMix.Premium}
              </span>
            </div>
            <div className="flex justify-between text-slate-600 dark:text-slate-400">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-sm bg-amber-500 inline-block" />
                Combo Packages
              </span>
              <span className="font-mono font-bold text-amber-700 dark:text-amber-400">
                {metrics.tierMix.Combo}
              </span>
            </div>
          </div>
        </section>
      </div>

      {/* 7-Day Timezone-Safe Week Strip + Active Queue */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <section className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-xl p-6 space-y-5">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                7-Day Schedule & Today Floor Queue
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Tap any day to open calendar or bill waiting guests immediately
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('calendar')}
              className="text-xs font-semibold text-violet-700 dark:text-violet-400 hover:underline whitespace-nowrap"
            >
              Open Calendar
            </button>
          </div>

          <div className="grid grid-cols-7 gap-2">
            {metrics.weekStrip.map((day, idx) => {
              const barWidth = Math.max(15, Math.round((day.count / maxWeekCount) * 100));
              return (
                <button
                  key={day.iso}
                  type="button"
                  onClick={() => onNavigate('calendar')}
                  className={`p-2.5 rounded-xl border text-center transition-all ${
                    idx === 0
                      ? 'border-violet-600 bg-gradient-to-br from-violet-600 to-indigo-600 text-white shadow-sm shadow-violet-600/25'
                      : 'border-slate-200 dark:border-slate-800 hover:border-violet-300 dark:hover:border-violet-700 hover:bg-violet-50/50 dark:hover:bg-slate-800/60'
                  }`}
                >
                  <p
                    className={`text-[11px] font-medium truncate ${
                      idx === 0 ? 'text-violet-100' : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    {day.label}
                  </p>
                  <p
                    className={`mt-1 font-mono text-base font-bold tabular-nums ${
                      idx === 0 ? 'text-white' : 'text-slate-900 dark:text-white'
                    }`}
                  >
                    {day.count}
                  </p>
                  <div
                    className={`mt-1.5 h-1 w-full rounded-full overflow-hidden ${
                      idx === 0 ? 'bg-white/25' : 'bg-slate-100 dark:bg-slate-800'
                    }`}
                  >
                    <div
                      style={{ width: `${barWidth}%` }}
                      className={`h-full rounded-full ${
                        idx === 0 ? 'bg-white' : 'bg-violet-500'
                      }`}
                    />
                  </div>
                </button>
              );
            })}
          </div>

          <div className="divide-y divide-slate-200/80 dark:divide-slate-800">
            {activeQueue.length === 0 ? (
              <p className="py-6 text-xs text-slate-500 dark:text-slate-400 text-center">
                No pending floor appointments left for today.
              </p>
            ) : (
              activeQueue.slice(0, 6).map((apt) => (
                <div key={apt.id} className="py-3 flex items-center justify-between gap-4">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                      {apt.clientName}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 truncate tabular-nums">
                      {formatMinutesToTime(apt.startMinutes)} · {apt.serviceName} · {apt.staffName}
                    </p>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <span className="font-mono text-xs font-bold text-slate-900 dark:text-white tabular-nums">
                      {formatCurrency(apt.price)}
                    </span>
                    <button
                      type="button"
                      onClick={() => onCheckoutAppointment(apt)}
                      className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 shadow-sm shadow-emerald-600/20 transition-colors whitespace-nowrap"
                    >
                      Bill Now
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </section>

        {/* Actionable Reminders, Balances & Audits */}
        <section className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-xl p-6 space-y-5">
          <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
            Operational Reminders & Alerts
          </h2>

          <div className="grid grid-cols-2 gap-3 text-xs">
            <button
              type="button"
              onClick={() => onNavigate('backbar')}
              className="rounded-xl border border-amber-200 dark:border-amber-900/60 bg-amber-50/70 dark:bg-amber-950/30 p-3.5 text-left hover:bg-amber-100/70 dark:hover:bg-amber-950/50 transition-colors"
            >
              <p className="font-medium text-amber-900 dark:text-amber-200">Back-bar to Reorder</p>
              <p className="mt-1 font-mono text-xl font-bold text-amber-700 dark:text-amber-400 tabular-nums">
                {metrics.backbarToReorder.length}
              </p>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('pos')}
              className="rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50/70 dark:bg-rose-950/30 p-3.5 text-left hover:bg-rose-100/70 dark:hover:bg-rose-950/50 transition-colors"
            >
              <p className="font-medium text-rose-900 dark:text-rose-200">Bills Missing Usage</p>
              <p className="mt-1 font-mono text-xl font-bold text-rose-700 dark:text-rose-400 tabular-nums">
                {metrics.billsMissingBackbar.length}
              </p>
            </button>
          </div>

          {metrics.makeupBalancesDue.length > 0 && (
            <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-800 dark:text-slate-200">
                  Makeup Balances Due ({metrics.makeupBalancesDue.length})
                </span>
                <button
                  type="button"
                  onClick={() => onNavigate('makeup')}
                  className="font-semibold text-rose-600 dark:text-rose-400 hover:underline"
                >
                  View all
                </button>
              </div>
              {metrics.makeupBalancesDue.slice(0, 3).map((mk) => (
                <button
                  key={mk.id}
                  type="button"
                  onClick={() => onInspectMakeup(mk.id)}
                  className="w-full flex items-center justify-between text-xs py-2 px-3 rounded-lg bg-rose-50/60 dark:bg-rose-950/25 border border-rose-100 dark:border-rose-900/50 hover:bg-rose-100/70 dark:hover:bg-rose-950/40 text-left transition-colors"
                >
                  <span className="font-medium text-slate-900 dark:text-slate-100 truncate">
                    {mk.bookingCode} · {mk.clientName}
                  </span>
                  <span className="font-mono font-bold text-rose-700 dark:text-rose-400 tabular-nums shrink-0">
                    Due {formatCurrency(mk.balanceDue)}
                  </span>
                </button>
              ))}
            </div>
          )}

          <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-slate-800 dark:text-slate-200">
                Birthdays ({birthdayWindow}d) & Win-back ({inactiveThreshold}d+)
              </span>
              <button
                type="button"
                onClick={() => onNavigate('outreach')}
                className="inline-flex items-center gap-1 font-semibold text-violet-700 dark:text-violet-400 hover:underline"
              >
                <span>Outreach</span>
                <ArrowRight className="w-3 h-3" />
              </button>
            </div>
            {metrics.upcomingBirthdays.length === 0 && metrics.inactiveGuests.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                No birthday or inactive reminders due right now.
              </p>
            ) : (
              <div className="space-y-1.5">
                {metrics.upcomingBirthdays.slice(0, 2).map((c) => (
                  <div key={`bd_${c.id}`} className="flex items-center justify-between text-xs py-1">
                    <span className="text-slate-700 dark:text-slate-300 truncate">
                      Birthday · {c.fullName} ({c.dob})
                    </span>
                    <a
                      href={buildWhatsAppUrl(
                        c.phone,
                        `Happy Birthday ${c.fullName}! Enjoy 15% birthday pampering at ${salon.name} this week.`
                      )}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 font-semibold text-emerald-700 dark:text-emerald-400 hover:underline shrink-0"
                    >
                      <MessageCircle className="w-3 h-3" />
                      <span>WhatsApp</span>
                    </a>
                  </div>
                ))}
                {metrics.inactiveGuests.slice(0, 2).map((c) => (
                  <div key={`in_${c.id}`} className="flex items-center justify-between text-xs py-1">
                    <span className="text-slate-700 dark:text-slate-300 truncate">
                      Win-back · {c.fullName} ({daysBetweenISO(c.lastVisitDate, today)}d ago)
                    </span>
                    <a
                      href={buildWhatsAppUrl(
                        c.phone,
                        `Hi ${c.fullName}, we miss you at ${salon.name}! Reply to reserve your next session.`
                      )}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 font-semibold text-sky-700 dark:text-sky-400 hover:underline shrink-0"
                    >
                      <MessageCircle className="w-3 h-3" />
                      <span>WhatsApp</span>
                    </a>
                  </div>
                ))}
              </div>
            )}
          </div>

          {metrics.dueFollowups.length > 0 && (
            <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs">
              <span className="inline-flex items-center gap-1.5 text-amber-700 dark:text-amber-400 font-semibold">
                <AlertTriangle className="w-3.5 h-3.5" />
                {metrics.dueFollowups.length} enquiry follow-up(s) due today
              </span>
              <button
                type="button"
                onClick={() => onNavigate('enquiries')}
                className="font-semibold text-violet-700 dark:text-violet-400 hover:underline"
              >
                Open Enquiries
              </button>
            </div>
          )}
        </section>
      </div>
    </div>
  );
};

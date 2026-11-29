import type {
  Appointment,
  AttendanceRecord,
  BackbarProduct,
  Client,
  Enquiry,
  ExpenseRecord,
  Invoice,
  MakeupBooking,
  MakeupPayment,
  OfferCode,
  PayrollRecord,
  PnlLiability,
  Product,
  RosterEntry,
  Salon,
  ServiceItem,
  StaffMember,
  StockEntry,
  StockMove,
} from '../types/salon.ts';

export interface WorkspaceSnapshot {
  salon: Salon;
  staff: StaffMember[];
  services: ServiceItem[];
  clients: Client[];
  appointments: Appointment[];
  products: Product[];
  invoices: Invoice[];
  offerCodes: OfferCode[];
  enquiries: Enquiry[];
  attendance: AttendanceRecord[];
  rosters: RosterEntry[];
  makeupBookings: MakeupBooking[];
  backbarProducts: BackbarProduct[];
  stockMoves: StockMove[];
  stockEntries: StockEntry[];
  expenses: ExpenseRecord[];
  payrollRecords: PayrollRecord[];
  pnlLiabilities: PnlLiability[];
}

export interface BillMetrics {
  grossSales: number;
  netSales: number;
  gst: number;
  serviceRevenue: number;
  productAmountRevenue: number;
  retailRevenue: number;
  discount: number;
}

export interface NormalizedMakeup extends MakeupBooking {
  normalizedPayments: MakeupPayment[];
  paidTotal: number;
  balanceDue: number;
}

export interface BackbarBalanceSummary {
  product: BackbarProduct;
  openingStock: number;
  receiptsQty: number;
  wastageQty: number;
  adjustmentsQty: number;
  usedInBillsQty: number;
  currentBalance: number;
  avgDailyUsage: number;
  daysLeft: number | null;
  isLow: boolean;
  isNegative: boolean;
}

export interface StaffDailyComputation {
  staff: StaffMember;
  date: string;
  isWeekend: boolean;
  targetApplied: number;
  grossSales: number;
  netSales: number;
  gst: number;
  serviceCount: number;
  premiumCount: number;
  comboCount: number;
  comboPotential: number;
  metTarget: boolean;
  normalIncentive: number;
  comboIncentive: number;
  otHours: number;
  otPay: number;
  totalPayout: number;
}

export function isWeekendDateIso(iso: string): boolean {
  const [y, m, d] = (iso || '').split('-').map(Number);
  if (!y || !m || !d) return false;
  const day = new Date(y, m - 1, d).getDay();
  return day === 0 || day === 6;
}

export function getStaffTargetForDate(staff: StaffMember, dateIso: string): number {
  const weekend = isWeekendDateIso(dateIso);
  if (weekend) {
    return Number(staff.weekendDailyTarget ?? staff.dailyTarget ?? 0);
  }
  return Number(staff.weekdayDailyTarget ?? staff.dailyTarget ?? 0);
}

export function getNetFromGrossFactor(feeDeductionPct = 4.7): number {
  const pct = Number.isFinite(feeDeductionPct) ? Math.max(0, Math.min(30, feeDeductionPct)) : 4.7;
  return 1 - pct / 100;
}

export function computeBillMetrics(inv: Invoice, feeDeductionPct = 4.7): BillMetrics {
  if (inv.status === 'refunded') {
    return {
      grossSales: 0,
      netSales: 0,
      gst: 0,
      serviceRevenue: 0,
      productAmountRevenue: 0,
      retailRevenue: 0,
      discount: 0,
    };
  }
  const serviceRevenue = Number(inv.serviceTotal || 0);
  const productAmountRevenue = Number(inv.productAmount || 0);
  const retailRevenue = Number(inv.retailTotal || 0);
  const discount = Number(inv.discount || 0);
  // Makeup advances on legacy bills are explicitly excluded from salon sales.
  const grossSales = Math.max(0, Number((serviceRevenue + productAmountRevenue + retailRevenue - discount).toFixed(2)));
  const factor = getNetFromGrossFactor(feeDeductionPct);
  const netSales = Number((grossSales * factor).toFixed(2));
  const gst = Number(inv.tax || 0);
  return {
    grossSales,
    netSales,
    gst,
    serviceRevenue,
    productAmountRevenue,
    retailRevenue,
    discount,
  };
}

export function normalizeMakeup(booking: MakeupBooking): NormalizedMakeup {
  const existingPayments = Array.isArray(booking.payments) ? [...booking.payments] : [];
  const legacyAdv = Number(booking.legacyAdvance || 0);
  const normalizedPayments =
    existingPayments.length === 0 && legacyAdv > 0
      ? [
          {
            id: 'legacy_adv',
            date: booking.eventDate || '',
            amount: legacyAdv,
            mode: 'Cash' as const,
            collectedBy: 'Legacy Record',
            notes: 'Migrated advance',
          },
        ]
      : existingPayments;

  const paidTotal = Number(
    normalizedPayments.reduce((sum, p) => sum + (Number(p.amount) || 0), 0).toFixed(2)
  );
  const balanceDue = Math.max(0, Number(((Number(booking.packagePrice) || 0) - paidTotal).toFixed(2)));
  return {
    ...booking,
    normalizedPayments,
    paidTotal,
    balanceDue,
  };
}

export function computeBackbarBalances(
  products: BackbarProduct[],
  stockMoves: StockMove[],
  invoices: Invoice[],
  referenceTodayIso: string
): BackbarBalanceSummary[] {
  const validBills = invoices.filter((inv) => inv.status !== 'refunded');
  const [ry, rm, rd] = referenceTodayIso.split('-').map(Number);
  const refMs = new Date(ry, (rm || 1) - 1, rd || 1).getTime();
  const thirtyDaysAgoMs = refMs - 30 * 24 * 60 * 60 * 1000;

  return products.map((product) => {
    const openingStock = Number(product.openingStock || 0);
    let receiptsQty = 0;
    let wastageQty = 0;
    let adjustmentsQty = 0;
    let netMovesQty = 0;

    for (const m of stockMoves) {
      if (m.productId !== product.id) continue;
      const qty = Number(m.quantity || 0);
      netMovesQty += qty;
      if (m.moveType === 'receipt') receiptsQty += qty;
      else if (m.moveType === 'wastage') wastageQty += Math.abs(qty);
      else adjustmentsQty += qty;
    }

    let usedInBillsQty = 0;
    let usedLast30Days = 0;
    for (const bill of validBills) {
      if (!Array.isArray(bill.productsUsed)) continue;
      const [by, bm, bd] = (bill.issuedDate || '').split('-').map(Number);
      const billMs = by ? new Date(by, bm - 1, bd).getTime() : 0;
      for (const u of bill.productsUsed) {
        if (u.productId !== product.id) continue;
        const qty = Number(u.quantity || 0);
        usedInBillsQty += qty;
        if (billMs >= thirtyDaysAgoMs && billMs <= refMs) {
          usedLast30Days += qty;
        }
      }
    }

    const currentBalance = Number((openingStock + netMovesQty - usedInBillsQty).toFixed(2));
    const avgDailyUsage = Number((usedLast30Days / 30).toFixed(2));
    const daysLeft = avgDailyUsage > 0 ? Math.max(0, Math.floor(currentBalance / avgDailyUsage)) : null;

    return {
      product,
      openingStock,
      receiptsQty,
      wastageQty,
      adjustmentsQty,
      usedInBillsQty,
      currentBalance,
      avgDailyUsage,
      daysLeft,
      isLow: currentBalance <= Number(product.reorderLevel || 0),
      isNegative: currentBalance < 0,
    };
  });
}

export function computeStaffDailyMetrics(params: {
  staff: StaffMember[];
  services: ServiceItem[];
  invoices: Invoice[];
  attendance: AttendanceRecord[];
  rosters: RosterEntry[];
  dateIso: string;
  feeDeductionPct?: number;
}): StaffDailyComputation[] {
  const { staff, services, invoices, attendance, rosters, dateIso, feeDeductionPct = 4.7 } = params;
  const serviceMap = new Map(services.map((s) => [s.id, s]));
  const factor = getNetFromGrossFactor(feeDeductionPct);
  const weekend = isWeekendDateIso(dateIso);

  const dayInvoices = invoices.filter((inv) => inv.issuedDate === dateIso && inv.status !== 'refunded');

  return staff.map((member) => {
    let grossSales = 0;
    let gst = 0;
    let serviceCount = 0;
    let premiumCount = 0;
    let comboCount = 0;
    let comboPotential = 0;

    for (const inv of dayInvoices) {
      const m = computeBillMetrics(inv, feeDeductionPct);
      if (Array.isArray(inv.lineItems) && inv.lineItems.length > 0) {
        const rawSubtotal =
          inv.lineItems.reduce((s, li) => s + Number(li.unitPrice || 0) * Number(li.qty || 1), 0) +
          Number(inv.productAmount || 0);
        const ratio = rawSubtotal > 0 ? m.grossSales / rawSubtotal : 1;

        let staffPortion = 0;
        for (const li of inv.lineItems) {
          if (li.staffId !== member.id) continue;
          const lineRaw = Number(li.unitPrice || 0) * Number(li.qty || 1);
          staffPortion += lineRaw * ratio;
          if (li.kind === 'service') {
            const qty = Number(li.qty || 1);
            serviceCount += qty;
            const svc = serviceMap.get(li.itemId);
            const tier = li.serviceTier || svc?.serviceTier || 'Regular';
            if (tier === 'Premium') premiumCount += qty;
            if (tier === 'Combo') {
              comboCount += qty;
              comboPotential += Number(li.comboIncentive ?? svc?.comboIncentive ?? 0) * qty;
            }
          }
        }
        if (inv.staffId === member.id && Number(inv.productAmount || 0) > 0) {
          staffPortion += Number(inv.productAmount || 0) * ratio;
        }
        grossSales += staffPortion;
        if (m.grossSales > 0 && staffPortion > 0) {
          gst += m.gst * (staffPortion / m.grossSales);
        }
      } else if (inv.staffId === member.id) {
        grossSales += m.grossSales;
        gst += m.gst;
        serviceCount += 1;
      }
    }

    grossSales = Number(grossSales.toFixed(2));
    const netSales = Number((grossSales * factor).toFixed(2));
    gst = Number(gst.toFixed(2));

    const targetApplied = getStaffTargetForDate(member, dateIso);
    const metTarget = targetApplied > 0 ? netSales >= targetApplied : netSales > 0;
    const pct = Number(member.incentivePct ?? 8);
    const normalIncentive = metTarget ? Number(((netSales * pct) / 100).toFixed(2)) : 0;
    const comboIncentive = !metTarget ? Number(comboPotential.toFixed(2)) : 0;

    // OT calculation from attendance and shift roster
    const att = attendance.find((a) => a.staffId === member.id && a.date === dateIso);
    const roster = rosters.find((r) => r.staffId === member.id && r.date === dateIso);
    const scheduledStart = roster ? roster.shiftStartHour : member.shiftStartHour;
    const scheduledEnd = roster ? roster.shiftEndHour : member.shiftEndHour;
    const standardHours = roster?.isOff ? 0 : Math.max(1, scheduledEnd - scheduledStart);
    const workedHours =
      att?.status === 'Present'
        ? Number(att.hoursWorked ?? standardHours)
        : att?.status === 'Half day'
        ? Number(att.hoursWorked ?? standardHours / 2)
        : 0;
    const otHours = Number(Math.max(0, workedHours - standardHours).toFixed(2));
    const otPay = Number((otHours * Number(member.hourlyRate || 0)).toFixed(2));
    const totalPayout = Number((normalIncentive + comboIncentive + otPay).toFixed(2));

    return {
      staff: member,
      date: dateIso,
      isWeekend: weekend,
      targetApplied,
      grossSales,
      netSales,
      gst,
      serviceCount,
      premiumCount,
      comboCount,
      comboPotential: Number(comboPotential.toFixed(2)),
      metTarget,
      normalIncentive,
      comboIncentive,
      otHours,
      otPay,
      totalPayout,
    };
  });
}

export function computeRetailMarginForRange(params: {
  invoices: Invoice[];
  products: Product[];
  stockEntries: StockEntry[];
  fromDate: string;
  toDate: string;
}): {
  retailRevenue: number;
  retailCostOfGoods: number;
  retailMargin: number;
  unitsSold: number;
} {
  const { invoices, products, stockEntries, fromDate, toDate } = params;
  const productById = new Map(products.map((p) => [p.id, p]));
  const latestLandingByProduct = new Map<string, number>();

  const sortedEntries = [...stockEntries].sort((a, b) => a.date.localeCompare(b.date));
  for (const entry of sortedEntries) {
    for (const item of entry.items || []) {
      latestLandingByProduct.set(item.productId, Number(item.landingCost || 0));
    }
  }

  let retailRevenue = 0;
  let retailCostOfGoods = 0;
  let unitsSold = 0;

  for (const inv of invoices) {
    if (inv.status === 'refunded') continue;
    if (inv.issuedDate < fromDate || inv.issuedDate > toDate) continue;

    if (Array.isArray(inv.lineItems) && inv.lineItems.length > 0) {
      for (const li of inv.lineItems) {
        if (li.kind !== 'retail') continue;
        const qty = Number(li.qty || 1);
        const unitSale = Number(li.unitPrice || 0);
        const prod = productById.get(li.itemId);
        const landing = latestLandingByProduct.get(li.itemId) ?? Number(prod?.unitCost ?? 0);
        retailRevenue += unitSale * qty;
        retailCostOfGoods += landing * qty;
        unitsSold += qty;
      }
    } else if (Number(inv.retailTotal || 0) > 0) {
      // Legacy fallback: estimate COGS at 60% if itemized SKUs were not recorded
      const rev = Number(inv.retailTotal || 0);
      retailRevenue += rev;
      retailCostOfGoods += rev * 0.6;
      unitsSold += 1;
    }
  }

  const retailMargin = Number((retailRevenue - retailCostOfGoods).toFixed(2));
  return {
    retailRevenue: Number(retailRevenue.toFixed(2)),
    retailCostOfGoods: Number(retailCostOfGoods.toFixed(2)),
    retailMargin,
    unitsSold,
  };
}

export function computeStaffAggregateReport(params: {
  staff: StaffMember[];
  services: ServiceItem[];
  invoices: Invoice[];
  attendance: AttendanceRecord[];
  rosters: RosterEntry[];
  fromDate: string;
  toDate: string;
  feeDeductionPct?: number;
}) {
  const { staff, services, invoices, attendance, rosters, fromDate, toDate, feeDeductionPct = 4.7 } = params;
  const filteredInvoices = invoices.filter(
    (inv) => inv.status !== 'refunded' && inv.issuedDate >= fromDate && inv.issuedDate <= toDate
  );

  const uniqueDates = Array.from(new Set(filteredInvoices.map((i) => i.issuedDate))).sort();
  const accum = new Map<
    string,
    {
      staffId: string;
      staffName: string;
      roleTitle: string;
      grossSales: number;
      netSales: number;
      gst: number;
      serviceCount: number;
      premiumCount: number;
      comboCount: number;
      normalIncentive: number;
      comboIncentive: number;
      otPay: number;
      daysTargetMet: number;
      daysActive: number;
    }
  >();

  for (const s of staff) {
    accum.set(s.id, {
      staffId: s.id,
      staffName: s.name,
      roleTitle: s.roleTitle,
      grossSales: 0,
      netSales: 0,
      gst: 0,
      serviceCount: 0,
      premiumCount: 0,
      comboCount: 0,
      normalIncentive: 0,
      comboIncentive: 0,
      otPay: 0,
      daysTargetMet: 0,
      daysActive: 0,
    });
  }

  for (const d of uniqueDates) {
    const dailyRows = computeStaffDailyMetrics({
      staff,
      services,
      invoices: filteredInvoices,
      attendance,
      rosters,
      dateIso: d,
      feeDeductionPct,
    });
    for (const row of dailyRows) {
      const target = accum.get(row.staff.id);
      if (!target) continue;
      if (row.grossSales > 0 || row.otPay > 0) {
        target.daysActive += 1;
      }
      if (row.grossSales > 0 && row.metTarget) {
        target.daysTargetMet += 1;
      }
      target.grossSales = Number((target.grossSales + row.grossSales).toFixed(2));
      target.netSales = Number((target.netSales + row.netSales).toFixed(2));
      target.gst = Number((target.gst + row.gst).toFixed(2));
      target.serviceCount += row.serviceCount;
      target.premiumCount += row.premiumCount;
      target.comboCount += row.comboCount;
      target.normalIncentive = Number((target.normalIncentive + row.normalIncentive).toFixed(2));
      target.comboIncentive = Number((target.comboIncentive + row.comboIncentive).toFixed(2));
      target.otPay = Number((target.otPay + row.otPay).toFixed(2));
    }
  }

  return Array.from(accum.values()).sort((a, b) => b.netSales - a.netSales);
}

export function computeBusinessSummaryReport(
  snapshot: WorkspaceSnapshot,
  fromDate: string,
  toDate: string
) {
  const feePct = snapshot.salon.feeDeductionPct ?? 4.7;
  const bills = snapshot.invoices.filter(
    (inv) => inv.status !== 'refunded' && inv.issuedDate >= fromDate && inv.issuedDate <= toDate
  );

  let grossSales = 0;
  let netSales = 0;
  let gstTotal = 0;
  let serviceRevenue = 0;
  let productAmountRevenue = 0;
  let retailRevenue = 0;
  let discountTotal = 0;
  const paymentMix: Record<string, number> = {};

  for (const b of bills) {
    const m = computeBillMetrics(b, feePct);
    grossSales += m.grossSales;
    netSales += m.netSales;
    gstTotal += m.gst;
    serviceRevenue += m.serviceRevenue;
    productAmountRevenue += m.productAmountRevenue;
    retailRevenue += m.retailRevenue;
    discountTotal += m.discount;
    paymentMix[b.paymentMethod] = Number(((paymentMix[b.paymentMethod] || 0) + b.grandTotal).toFixed(2));
  }

  const expensesTotal = snapshot.expenses
    .filter((e) => e.date >= fromDate && e.date <= toDate)
    .reduce((s, e) => s + Number(e.amount || 0), 0);

  return {
    fromDate,
    toDate,
    billCount: bills.length,
    grossSales: Number(grossSales.toFixed(2)),
    netSales: Number(netSales.toFixed(2)),
    gstTotal: Number(gstTotal.toFixed(2)),
    serviceRevenue: Number(serviceRevenue.toFixed(2)),
    productAmountRevenue: Number(productAmountRevenue.toFixed(2)),
    retailRevenue: Number(retailRevenue.toFixed(2)),
    discountTotal: Number(discountTotal.toFixed(2)),
    expensesTotal: Number(expensesTotal.toFixed(2)),
    averageTicket: bills.length > 0 ? Number((grossSales / bills.length).toFixed(2)) : 0,
    paymentMix,
  };
}

export function getAgeGroupLabel(dob?: string): string {
  if (!dob || !/^\d{4}-\d{2}-\d{2}$/.test(dob)) return 'Unknown';
  const [y, m, d] = dob.split('-').map(Number);
  const now = new Date();
  let age = now.getFullYear() - y;
  if (now.getMonth() + 1 < m || (now.getMonth() + 1 === m && now.getDate() < d)) {
    age -= 1;
  }
  if (age < 25) return 'Under 25';
  if (age <= 34) return '25–34';
  if (age <= 44) return '35–44';
  return '45+';
}

export function runScopedAnalyticsTool(
  toolName: string,
  args: Record<string, unknown>,
  snapshot: WorkspaceSnapshot
): unknown {
  const fromDate = typeof args.fromDate === 'string' && args.fromDate ? args.fromDate : '2000-01-01';
  const toDate = typeof args.toDate === 'string' && args.toDate ? args.toDate : '2099-12-31';
  const feePct = snapshot.salon.feeDeductionPct ?? 4.7;

  switch (toolName) {
    case 'get_business_summary':
      return computeBusinessSummaryReport(snapshot, fromDate, toDate);

    case 'get_staff_report':
      return computeStaffAggregateReport({
        staff: snapshot.staff,
        services: snapshot.services,
        invoices: snapshot.invoices,
        attendance: snapshot.attendance,
        rosters: snapshot.rosters,
        fromDate,
        toDate,
        feeDeductionPct: feePct,
      });

    case 'get_premium_services_by_staff': {
      const report = computeStaffAggregateReport({
        staff: snapshot.staff,
        services: snapshot.services,
        invoices: snapshot.invoices,
        attendance: snapshot.attendance,
        rosters: snapshot.rosters,
        fromDate,
        toDate,
        feeDeductionPct: feePct,
      });
      return report.map((r) => ({
        staffId: r.staffId,
        staffName: r.staffName,
        premiumCount: r.premiumCount,
        comboCount: r.comboCount,
        totalServices: r.serviceCount,
        netSales: r.netSales,
      }));
    }

    case 'get_offer_code_performance': {
      const filteredBills = snapshot.invoices.filter(
        (i) => i.status !== 'refunded' && i.issuedDate >= fromDate && i.issuedDate <= toDate
      );
      return snapshot.offerCodes.map((oc) => {
        const matched = filteredBills.filter(
          (b) => (b.offerCode || '').toUpperCase() === oc.code.toUpperCase()
        );
        const grossRevenue = matched.reduce((s, b) => s + computeBillMetrics(b, feePct).grossSales, 0);
        const discountGiven = matched.reduce((s, b) => s + Number(b.discount || 0), 0);
        return {
          code: oc.code,
          discountType: oc.discountType,
          discountValue: oc.discountValue,
          active: oc.active,
          totalRecordedUses: oc.usageCount,
          rangeBillsCount: matched.length,
          grossRevenueGenerated: Number(grossRevenue.toFixed(2)),
          discountGiven: Number(discountGiven.toFixed(2)),
        };
      });
    }

    case 'get_age_bracket_summary': {
      const brackets: Record<string, { clients: number; totalSpend: number; visits: number }> = {};
      for (const c of snapshot.clients) {
        const label = getAgeGroupLabel(c.dob);
        if (!brackets[label]) {
          brackets[label] = { clients: 0, totalSpend: 0, visits: 0 };
        }
        brackets[label].clients += 1;
        brackets[label].totalSpend = Number((brackets[label].totalSpend + Number(c.totalSpend || 0)).toFixed(2));
        brackets[label].visits += Number(c.visitCount || 0);
      }
      return brackets;
    }

    case 'get_enquiries': {
      const statusFilter = typeof args.status === 'string' ? args.status : '';
      const rows = snapshot.enquiries.filter((e) => !statusFilter || e.status === statusFilter);
      return {
        total: rows.length,
        funnel: {
          newOrFollowUp: rows.filter((r) => r.status === 'New' || r.status === 'Follow-up').length,
          booked: rows.filter((r) => r.status === 'Booked').length,
          converted: rows.filter((r) => r.status === 'Converted').length,
          lost: rows.filter((r) => r.status === 'Lost').length,
        },
        enquiries: rows.slice(0, 40),
      };
    }

    case 'get_appointments': {
      const statusFilter = typeof args.status === 'string' ? args.status : '';
      const rows = snapshot.appointments.filter(
        (a) => a.date >= fromDate && a.date <= toDate && (!statusFilter || a.status === statusFilter)
      );
      return {
        total: rows.length,
        completed: rows.filter((r) => r.status === 'completed').length,
        cancelled: rows.filter((r) => r.status === 'cancelled').length,
        noShow: rows.filter((r) => r.status === 'no_show').length,
        appointments: rows.slice(0, 40),
      };
    }

    case 'list_staff':
      return snapshot.staff.map((s) => ({
        id: s.id,
        name: s.name,
        roleTitle: s.roleTitle,
        specialty: s.specialty,
        status: s.status,
        weekdayDailyTarget: s.weekdayDailyTarget ?? s.dailyTarget ?? 0,
        weekendDailyTarget: s.weekendDailyTarget ?? s.dailyTarget ?? 0,
        monthlyTarget: s.monthlyTarget ?? 0,
        incentivePct: s.incentivePct ?? 8,
      }));

    case 'list_services':
      return snapshot.services.map((srv) => ({
        id: srv.id,
        name: srv.name,
        category: srv.category,
        serviceTier: srv.serviceTier ?? 'Regular',
        comboIncentive: srv.comboIncentive ?? 0,
        durationMinutes: srv.durationMinutes,
        price: srv.price,
        active: srv.active,
      }));

    default:
      return { error: `Unknown scoped tool: ${toolName}` };
  }
}

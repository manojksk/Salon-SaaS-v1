import React, { useEffect, useMemo, useState } from 'react';
import {
  Search,
  Plus,
  Minus,
  Trash2,
  Download,
  CheckCircle2,
  AlertTriangle,
  Pencil,
  X,
  Smartphone,
  Banknote,
  CreditCard,
  Split,
  Award,
} from 'lucide-react';
import {
  Appointment,
  BackbarProduct,
  BackbarUnit,
  BillBackbarUsage,
  Center,
  Client,
  ClientGender,
  Invoice,
  InvoiceLineItem,
  MembershipPlan,
  OfferCode,
  PaymentMethod,
  Product,
  ServiceItem,
  ServiceTier,
  StaffMember,
  StockMove,
} from '../types/salon';
import { computeBackbarBalances } from '../lib/analyticsEngine';
import {
  completePosCheckout,
  deleteInvoiceWithReconciliation,
  getNextSequentialCode,
  refundInvoice,
  updateInvoiceWithReconciliation,
} from '../lib/salonActions';
import {
  exportRowsToCsv,
  formatCurrency,
  formatMinutesToTime,
  getTodayISO,
  normalizePhone,
} from '../lib/format';

interface PosViewProps {
  uid: string;
  salonId: string;
  centers: Center[];
  selectedCenterId: string;
  appointments: Appointment[];
  services: ServiceItem[];
  products: Product[];
  backbarProducts: BackbarProduct[];
  stockMoves: StockMove[];
  clients: Client[];
  staff: StaffMember[];
  invoices: Invoice[];
  memberships: MembershipPlan[];
  offerCodes: OfferCode[];
  initialAppointment: Appointment | null;
  onClearInitialAppointment: () => void;
  onNotify: (msg: string) => void;
}

interface CartLine {
  key: string;
  kind: 'service' | 'retail';
  itemId: string;
  name: string;
  staffId: string;
  unitPrice: number;
  qty: number;
  taxable: boolean;
  serviceTier?: ServiceTier;
  comboIncentive?: number;
  maxStock?: number;
}

interface DraftBackbarLine {
  productId: string;
  productName: string;
  staffId: string;
  quantity: number;
  unit: BackbarUnit;
}

export const PosView: React.FC<PosViewProps> = ({
  uid,
  salonId,
  centers,
  selectedCenterId,
  appointments,
  services,
  products,
  backbarProducts,
  stockMoves,
  clients,
  staff,
  invoices,
  memberships,
  offerCodes,
  initialAppointment,
  onClearInitialAppointment,
  onNotify,
}) => {
  const defaultCenter = selectedCenterId !== 'all' ? selectedCenterId : centers[0]?.id || '';
  const today = getTodayISO();

  const [ticketCenterId, setTicketCenterId] = useState(defaultCenter);
  const [linkedAppointmentId, setLinkedAppointmentId] = useState('');
  const [clientId, setClientId] = useState(clients[0]?.id || '');
  const [primaryStaffId, setPrimaryStaffId] = useState(staff[0]?.id || '');
  const [issuedDate, setIssuedDate] = useState(today);
  const [cart, setCart] = useState<CartLine[]>([]);
  const [backbarUsed, setBackbarUsed] = useState<DraftBackbarLine[]>([]);
  const [productAmount, setProductAmount] = useState(0);
  const [catalogTab, setCatalogTab] = useState<'services' | 'retail'>('services');
  const [catalogSearch, setCatalogSearch] = useState('');
  const [applyMemberDiscount, setApplyMemberDiscount] = useState(true);
  const [offerCodeInput, setOfferCodeInput] = useState('');
  const [discountFlatInput, setDiscountFlatInput] = useState(0);
  const [discountPctInput, setDiscountPctInput] = useState(0);
  const [tipAmount, setTipAmount] = useState(0);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('UPI');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [lastCompletedInv, setLastCompletedInv] = useState<string | null>(null);

  // Backbar quick-add helper
  const [addBackbarId, setAddBackbarId] = useState(backbarProducts[0]?.id || '');

  // Billing history filters & editing
  const [invoiceSearch, setInvoiceSearch] = useState('');
  const [genderFilter, setGenderFilter] = useState<'All' | ClientGender>('All');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [confirmRefundId, setConfirmRefundId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [editingInvoice, setEditingInvoice] = useState<Invoice | null>(null);
  const [editNotes, setEditNotes] = useState('');
  const [editPaymentMethod, setEditPaymentMethod] = useState<PaymentMethod>('UPI');
  const [editProductAmount, setEditProductAmount] = useState(0);
  const [editDiscountFlat, setEditDiscountFlat] = useState(0);
  const [editIssuedDate, setEditIssuedDate] = useState('');
  const [editLineStaffIds, setEditLineStaffIds] = useState<Record<number, string>>({});
  const [savingEdit, setSavingEdit] = useState(false);

  useEffect(() => {
    if (selectedCenterId !== 'all') setTicketCenterId(selectedCenterId);
  }, [selectedCenterId]);

  useEffect(() => {
    if (!clientId && clients.length > 0) setClientId(clients[0].id);
  }, [clients, clientId]);

  useEffect(() => {
    if (!primaryStaffId && staff.length > 0) setPrimaryStaffId(staff[0].id);
  }, [staff, primaryStaffId]);

  useEffect(() => {
    if (!addBackbarId && backbarProducts.length > 0) setAddBackbarId(backbarProducts[0].id);
  }, [backbarProducts, addBackbarId]);

  const staffMap = useMemo(() => new Map(staff.map((s) => [s.id, s])), [staff]);
  const clientMap = useMemo(() => new Map(clients.map((c) => [c.id, c])), [clients]);
  const backbarBalances = useMemo(
    () => computeBackbarBalances(backbarProducts, stockMoves, invoices, today),
    [backbarProducts, stockMoves, invoices, today]
  );
  const backbarBalanceMap = useMemo(
    () => new Map(backbarBalances.map((b) => [b.product.id, b])),
    [backbarBalances]
  );

  const appendServiceDefaultsToBackbar = (srv: ServiceItem, assignedStaffId: string) => {
    if (!Array.isArray(srv.defaultBackbarUsage) || srv.defaultBackbarUsage.length === 0) return;
    setBackbarUsed((prev) => {
      const next = [...prev];
      for (const def of srv.defaultBackbarUsage || []) {
        const idx = next.findIndex((x) => x.productId === def.productId);
        if (idx >= 0) {
          next[idx] = { ...next[idx], quantity: Number((next[idx].quantity + def.quantity).toFixed(2)) };
        } else {
          next.push({
            productId: def.productId,
            productName: def.productName,
            staffId: assignedStaffId,
            quantity: def.quantity,
            unit: def.unit,
          });
        }
      }
      return next;
    });
  };

  const loadAppointmentIntoPos = (apt: Appointment) => {
    setLinkedAppointmentId(apt.id);
    setTicketCenterId(apt.centerId);
    setClientId(apt.clientId);
    setPrimaryStaffId(apt.staffId);
    const srv = services.find((s) => s.id === apt.serviceId);
    setCart([
      {
        key: `srv_${apt.serviceId}_${Date.now()}`,
        kind: 'service',
        itemId: apt.serviceId,
        name: apt.serviceName,
        staffId: apt.staffId,
        unitPrice: apt.price,
        qty: 1,
        taxable: srv ? srv.taxable : true,
        serviceTier: srv?.serviceTier || 'Regular',
        comboIncentive: srv?.comboIncentive || 0,
      },
    ]);
    setBackbarUsed([]);
    if (srv) appendServiceDefaultsToBackbar(srv, apt.staffId);
    setLastCompletedInv(null);
  };

  useEffect(() => {
    if (initialAppointment) {
      loadAppointmentIntoPos(initialAppointment);
      onClearInitialAppointment();
    }
  }, [initialAppointment]);

  const openAppointments = appointments.filter(
    (a) => a.status === 'checked_in' || a.status === 'in_service' || a.status === 'confirmed'
  );

  const selectedClient = clientMap.get(clientId);
  const selectedStaff = staffMap.get(primaryStaffId) || staff[0];
  const activeCenter = centers.find((c) => c.id === ticketCenterId) || centers[0];
  const taxRate = activeCenter ? activeCenter.taxRate / 100 : 0.18;

  const clientMembership = selectedClient?.membershipName
    ? memberships.find((m) => m.name === selectedClient.membershipName)
    : undefined;

  const matchedOfferCode = useMemo(() => {
    const normalized = offerCodeInput.trim().toUpperCase();
    if (!normalized) return null;
    const found = offerCodes.find((oc) => oc.code.toUpperCase() === normalized);
    if (!found || !found.active || found.usageCount >= found.maxUses) return null;
    return found;
  }, [offerCodeInput, offerCodes]);

  const serviceTotal = cart
    .filter((l) => l.kind === 'service')
    .reduce((sum, l) => sum + l.unitPrice * l.qty, 0);
  const retailTotal = cart
    .filter((l) => l.kind === 'retail')
    .reduce((sum, l) => sum + l.unitPrice * l.qty, 0);
  const preDiscountSubtotal = serviceTotal + retailTotal + Math.max(0, Number(productAmount || 0));

  const memberSvcDisc =
    applyMemberDiscount && clientMembership
      ? (serviceTotal * Number(clientMembership.serviceDiscountPct || 0)) / 100
      : 0;
  const memberRetDisc =
    applyMemberDiscount && clientMembership
      ? (retailTotal * Number(clientMembership.retailDiscountPct || 0)) / 100
      : 0;
  const offerDisc = matchedOfferCode
    ? matchedOfferCode.discountType === 'percent'
      ? (preDiscountSubtotal * matchedOfferCode.discountValue) / 100
      : matchedOfferCode.discountValue
    : 0;
  const pctDisc = (preDiscountSubtotal * Math.max(0, Number(discountPctInput || 0))) / 100;
  const flatDisc = Math.max(0, Number(discountFlatInput || 0));
  const discount = Number(
    Math.min(preDiscountSubtotal, memberSvcDisc + memberRetDisc + offerDisc + pctDisc + flatDisc).toFixed(2)
  );

  const taxableBaseRaw =
    cart.reduce((sum, l) => (l.taxable || l.kind === 'retail' ? sum + l.unitPrice * l.qty : sum), 0) +
    Math.max(0, Number(productAmount || 0));
  const discountRatio = preDiscountSubtotal > 0 ? Math.max(0, preDiscountSubtotal - discount) / preDiscountSubtotal : 1;
  const tax = Number((taxableBaseRaw * discountRatio * taxRate).toFixed(2));
  const grandTotal = Number((Math.max(0, preDiscountSubtotal - discount) + tax + Math.max(0, tipAmount)).toFixed(2));

  const addServiceToCart = (srv: ServiceItem) => {
    const defaultStaffId = primaryStaffId || staff[0]?.id || '';
    setCart((prev) => [
      ...prev,
      {
        key: `srv_${srv.id}_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
        kind: 'service',
        itemId: srv.id,
        name: srv.name,
        staffId: defaultStaffId,
        unitPrice: srv.price,
        qty: 1,
        taxable: srv.taxable,
        serviceTier: srv.serviceTier || 'Regular',
        comboIncentive: srv.comboIncentive || 0,
      },
    ]);
    appendServiceDefaultsToBackbar(srv, defaultStaffId);
  };

  const addProductToCart = (prd: Product) => {
    if (prd.stockQty <= 0) return;
    const defaultStaffId = primaryStaffId || staff[0]?.id || '';
    setCart((prev) => {
      const existing = prev.find((l) => l.kind === 'retail' && l.itemId === prd.id);
      if (existing) {
        if (existing.qty >= prd.stockQty) return prev;
        return prev.map((l) => (l.key === existing.key ? { ...l, qty: l.qty + 1 } : l));
      }
      return [
        ...prev,
        {
          key: `prd_${prd.id}`,
          kind: 'retail',
          itemId: prd.id,
          name: `${prd.brand} ${prd.name}`,
          staffId: defaultStaffId,
          unitPrice: prd.retailPrice,
          qty: 1,
          taxable: true,
          maxStock: prd.stockQty,
        },
      ];
    });
  };

  const updateCartQty = (key: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((l) => {
          if (l.key !== key) return l;
          const next = l.qty + delta;
          if (l.maxStock !== undefined && next > l.maxStock) return l;
          return { ...l, qty: next };
        })
        .filter((l) => l.qty > 0)
    );
  };

  const addManualBackbarLine = () => {
    const bp = backbarProducts.find((b) => b.id === addBackbarId);
    if (!bp) return;
    setBackbarUsed((prev) => {
      const existing = prev.find((p) => p.productId === bp.id);
      if (existing) {
        return prev.map((p) => (p.productId === bp.id ? { ...p, quantity: p.quantity + 1 } : p));
      }
      return [
        ...prev,
        {
          productId: bp.id,
          productName: bp.name,
          staffId: primaryStaffId || staff[0]?.id || '',
          quantity: bp.unit === 'count' ? 1 : 30,
          unit: bp.unit,
        },
      ];
    });
  };

  const outOfStockWarnings = backbarUsed.filter((u) => {
    const bal = backbarBalanceMap.get(u.productId);
    if (!bal) return false;
    return bal.currentBalance - u.quantity < 0;
  });
  const hasServicesWithoutBackbar =
    cart.some((c) => c.kind === 'service') && backbarUsed.filter((u) => u.quantity > 0).length === 0;

  const handleCheckout = async () => {
    if ((cart.length === 0 && productAmount <= 0) || !selectedClient || !selectedStaff || !activeCenter)
      return;
    setSubmitting(true);
    try {
      const invoiceNumber = getNextSequentialCode(
        invoices.map((i) => i.invoiceNumber),
        'INV',
        5
      );

      const lineItems: InvoiceLineItem[] = cart.map((l) => ({
        kind: l.kind,
        itemId: l.itemId,
        name: l.name,
        staffId: l.staffId,
        staffName: staffMap.get(l.staffId)?.name || selectedStaff.name,
        unitPrice: l.unitPrice,
        qty: l.qty,
        taxable: l.taxable,
        serviceTier: l.serviceTier,
        comboIncentive: l.comboIncentive,
      }));

      const productsUsedPayload: BillBackbarUsage[] = backbarUsed
        .filter((u) => u.quantity > 0)
        .map((u) => ({
          productId: u.productId,
          productName: u.productName,
          staffId: u.staffId || selectedStaff.id,
          staffName: staffMap.get(u.staffId || selectedStaff.id)?.name || selectedStaff.name,
          quantity: Number(u.quantity),
          unit: u.unit,
        }));

      const summaryParts = cart.map((l) => (l.qty > 1 ? `${l.name} x${l.qty}` : l.name));
      if (productAmount > 0) summaryParts.push(`Product Charge (${formatCurrency(productAmount)})`);
      const itemsSummary = summaryParts.join(' + ') || 'Product Amount Bill';

      const retailQtyByProd = new Map<string, number>();
      for (const l of cart) {
        if (l.kind === 'retail') {
          retailQtyByProd.set(l.itemId, (retailQtyByProd.get(l.itemId) || 0) + l.qty);
        }
      }
      const retailDeductions = Array.from(retailQtyByProd.entries()).map(([productId, qty]) => {
        const prod = products.find((p) => p.id === productId);
        return {
          productId,
          newStockQty: Math.max(0, (prod?.stockQty ?? 0) - qty),
        };
      });

      await completePosCheckout({
        uid,
        salonId,
        invoice: {
          centerId: activeCenter.id,
          invoiceNumber,
          appointmentId: linkedAppointmentId,
          clientId: selectedClient.id,
          clientName: selectedClient.fullName,
          clientPhone: selectedClient.phone,
          clientGender: selectedClient.gender || 'Female',
          staffId: selectedStaff.id,
          staffName: selectedStaff.name,
          itemsSummary,
          lineItems,
          productsUsed: productsUsedPayload,
          productAmount: Number(productAmount || 0),
          serviceTotal: Number(serviceTotal.toFixed(2)),
          retailTotal: Number(retailTotal.toFixed(2)),
          discount,
          discountFlat: Number(discountFlatInput || 0),
          discountPct: Number(discountPctInput || 0),
          offerCode: matchedOfferCode?.code || '',
          tax,
          tip: Number(tipAmount || 0),
          grandTotal,
          paymentMethod,
          notes: notes.trim(),
          status: 'paid',
          issuedDate,
        },
        appointmentId: linkedAppointmentId || undefined,
        clientRecord: selectedClient,
        retailDeductions,
        offerCodeToIncrement: matchedOfferCode,
      });

      setLastCompletedInv(invoiceNumber);
      setCart([]);
      setBackbarUsed([]);
      setLinkedAppointmentId('');
      setProductAmount(0);
      setDiscountFlatInput(0);
      setDiscountPctInput(0);
      setOfferCodeInput('');
      setTipAmount(0);
      setNotes('');
      onNotify(`Bill saved: ${invoiceNumber} (${formatCurrency(grandTotal)}).`);
    } finally {
      setSubmitting(false);
    }
  };

  const openEditModal = (inv: Invoice) => {
    setEditingInvoice(inv);
    setEditNotes(inv.notes || '');
    setEditPaymentMethod(inv.paymentMethod);
    setEditProductAmount(Number(inv.productAmount || 0));
    setEditDiscountFlat(Number(inv.discountFlat ?? inv.discount ?? 0));
    setEditIssuedDate(inv.issuedDate);
    const staffMapping: Record<number, string> = {};
    (inv.lineItems || []).forEach((li, idx) => {
      staffMapping[idx] = li.staffId;
    });
    setEditLineStaffIds(staffMapping);
  };

  const handleSaveInvoiceEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingInvoice) return;
    setSavingEdit(true);
    try {
      const updatedLines = (editingInvoice.lineItems || []).map((li, idx) => {
        const sid = editLineStaffIds[idx] || li.staffId;
        return {
          ...li,
          staffId: sid,
          staffName: staffMap.get(sid)?.name || li.staffName,
        };
      });
      const newSubtotal =
        editingInvoice.serviceTotal + editingInvoice.retailTotal + Number(editProductAmount || 0);
      const safeDiscount = Math.min(newSubtotal, Math.max(0, Number(editDiscountFlat || 0)));
      const newGrand = Math.max(
        0,
        Number((newSubtotal - safeDiscount + editingInvoice.tax + editingInvoice.tip).toFixed(2))
      );
      await updateInvoiceWithReconciliation({
        salonId,
        originalInvoice: editingInvoice,
        updatedInvoice: {
          centerId: editingInvoice.centerId,
          appointmentId: editingInvoice.appointmentId,
          clientId: editingInvoice.clientId,
          clientName: editingInvoice.clientName,
          clientPhone: editingInvoice.clientPhone,
          clientGender: editingInvoice.clientGender,
          staffId: editingInvoice.staffId,
          staffName: editingInvoice.staffName,
          itemsSummary: editingInvoice.itemsSummary,
          lineItems: updatedLines,
          productsUsed: editingInvoice.productsUsed || [],
          productAmount: Number(editProductAmount || 0),
          serviceTotal: editingInvoice.serviceTotal,
          retailTotal: editingInvoice.retailTotal,
          discount: safeDiscount,
          discountFlat: safeDiscount,
          discountPct: editingInvoice.discountPct || 0,
          offerCode: editingInvoice.offerCode || '',
          tax: editingInvoice.tax,
          tip: editingInvoice.tip,
          grandTotal: newGrand,
          paymentMethod: editPaymentMethod,
          notes: editNotes.trim(),
          status: editingInvoice.status,
          issuedDate: editIssuedDate,
        },
        products,
      });
      onNotify(`Updated ${editingInvoice.invoiceNumber} & reconciled inventory.`);
      setEditingInvoice(null);
    } finally {
      setSavingEdit(false);
    }
  };

  const handleDeleteInvoice = async (inv: Invoice) => {
    await deleteInvoiceWithReconciliation({ salonId, invoice: inv, products });
    setConfirmDeleteId(null);
    onNotify(`Deleted ${inv.invoiceNumber} and restored retail & back-bar balances.`);
  };

  const filteredServices = services.filter(
    (s) =>
      s.active &&
      (s.name.toLowerCase().includes(catalogSearch.toLowerCase()) ||
        s.category.toLowerCase().includes(catalogSearch.toLowerCase()))
  );

  const filteredRetail = products.filter(
    (p) =>
      p.isRetail &&
      p.retailPrice > 0 &&
      (p.name.toLowerCase().includes(catalogSearch.toLowerCase()) ||
        p.brand.toLowerCase().includes(catalogSearch.toLowerCase()))
  );

  const filteredInvoices = invoices
    .filter((i) => {
      const gender = i.clientGender || clientMap.get(i.clientId)?.gender || 'Female';
      if (genderFilter !== 'All' && gender !== genderFilter) return false;
      if (dateFrom && i.issuedDate < dateFrom) return false;
      if (dateTo && i.issuedDate > dateTo) return false;
      const q = invoiceSearch.trim().toLowerCase();
      if (!q) return true;
      const qPhone = normalizePhone(q);
      const invPhone = normalizePhone(i.clientPhone || clientMap.get(i.clientId)?.phone || '');
      return (
        i.invoiceNumber.toLowerCase().includes(q) ||
        i.clientName.toLowerCase().includes(q) ||
        i.itemsSummary.toLowerCase().includes(q) ||
        (qPhone.length > 0 && invPhone.includes(qPhone))
      );
    })
    .sort((a, b) => b.invoiceNumber.localeCompare(a.invoiceNumber));

  return (
    <div className="space-y-8">
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left: Open Tickets & Service/Retail Catalog */}
        <div className="xl:col-span-6 space-y-6">
          <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
            <div className="flex items-center justify-between gap-4">
              <div>
                <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                  Ready for Checkout
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Load an appointment or build a multi-stylist walk-in bill
                </p>
              </div>
              {linkedAppointmentId && (
                <button
                  type="button"
                  onClick={() => {
                    setLinkedAppointmentId('');
                    setCart([]);
                    setBackbarUsed([]);
                  }}
                  className="text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 underline whitespace-nowrap"
                >
                  Clear linked ticket
                </button>
              )}
            </div>

            {openAppointments.length === 0 ? (
              <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">
                No active floor tickets waiting. Add services or retail items below.
              </p>
            ) : (
              <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {openAppointments.slice(0, 4).map((apt) => (
                  <button
                    key={apt.id}
                    type="button"
                    onClick={() => loadAppointmentIntoPos(apt)}
                    className={`p-3 rounded-xl border text-left transition-all ${
                      linkedAppointmentId === apt.id
                        ? 'border-violet-600 bg-violet-50 dark:bg-violet-950/50 dark:border-violet-500 shadow-sm'
                        : 'border-slate-200 dark:border-slate-800 hover:border-emerald-400 dark:hover:border-emerald-700 hover:bg-emerald-50/40 dark:hover:bg-slate-800/60'
                    }`}
                  >
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-bold text-slate-900 dark:text-white truncate">
                        {apt.clientName}
                      </span>
                      <span className="font-mono font-semibold text-violet-700 dark:text-violet-300 tabular-nums">
                        {formatMinutesToTime(apt.startMinutes)}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-slate-600 dark:text-slate-300 truncate">
                      {apt.serviceName} · {apt.staffName}
                    </p>
                  </button>
                ))}
              </div>
            )}
          </section>

          <section className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-xl p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
                <button
                  type="button"
                  onClick={() => setCatalogTab('services')}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                    catalogTab === 'services'
                      ? 'bg-violet-600 text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  Services ({filteredServices.length})
                </button>
                <button
                  type="button"
                  onClick={() => setCatalogTab('retail')}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                    catalogTab === 'retail'
                      ? 'bg-emerald-600 text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  Retail SKUs ({filteredRetail.length})
                </button>
              </div>

              <div className="relative flex-1 min-w-[180px]">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={catalogSearch}
                  onChange={(e) => setCatalogSearch(e.target.value)}
                  placeholder={`Search ${catalogTab}...`}
                  className="w-full h-9 pl-8 pr-3 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </div>
            </div>

            <div className="mt-4 divide-y divide-slate-200/80 dark:divide-slate-800 max-h-[420px] overflow-y-auto">
              {catalogTab === 'services'
                ? filteredServices.map((srv) => (
                    <div key={srv.id} className="py-3 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                          {srv.name}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                          {srv.category} ·{' '}
                          <span
                            className={
                              srv.serviceTier === 'Premium'
                                ? 'text-rose-600 dark:text-rose-400 font-semibold'
                                : srv.serviceTier === 'Combo'
                                ? 'text-amber-600 dark:text-amber-400 font-semibold'
                                : ''
                            }
                          >
                            {srv.serviceTier || 'Regular'}
                          </span>{' '}
                          · {srv.durationMinutes}m
                        </p>
                      </div>
                      <div className="flex items-center gap-3 shrink-0">
                        <span className="font-mono text-xs font-bold text-slate-900 dark:text-white tabular-nums">
                          {formatCurrency(srv.price)}
                        </span>
                        <button
                          type="button"
                          onClick={() => addServiceToCart(srv)}
                          className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-violet-50 dark:bg-violet-950/60 text-violet-700 dark:text-violet-300 border border-violet-200 dark:border-violet-800 hover:bg-violet-600 hover:text-white hover:border-violet-600 transition-colors whitespace-nowrap"
                        >
                          + Add
                        </button>
                      </div>
                    </div>
                  ))
                : filteredRetail.map((prd) => (
                    <div key={prd.id} className="py-3 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                          {prd.name}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                          {prd.brand} · {prd.stockQty} in stock
                        </p>
                      </div>
                      <div className="flex items-center gap-3 shrink-0">
                        <span className="font-mono text-xs font-bold text-slate-900 dark:text-white tabular-nums">
                          {formatCurrency(prd.retailPrice)}
                        </span>
                        <button
                          type="button"
                          disabled={prd.stockQty <= 0}
                          onClick={() => addProductToCart(prd)}
                          className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 hover:bg-emerald-600 hover:text-white hover:border-emerald-600 disabled:opacity-40 transition-colors whitespace-nowrap"
                        >
                          {prd.stockQty > 0 ? '+ Add' : 'Out'}
                        </button>
                      </div>
                    </div>
                  ))}
            </div>
          </section>
        </div>

        {/* Right: Active Checkout Register */}
        <section className="xl:col-span-6 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="h-1.5 bg-gradient-to-r from-violet-600 via-emerald-500 to-teal-500" />
          <div className="p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                  Checkout Register
                </h2>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  1. Pick guest & stylist · 2. Review items · 3. Tap payment method
                </p>
              </div>
              <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                <input
                  type="date"
                  value={issuedDate}
                  onChange={(e) => setIssuedDate(e.target.value)}
                  aria-label="Bill date"
                  className="h-7 px-2 text-xs rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
                <span>{activeCenter?.name} · {activeCenter?.taxRate ?? 18}% GST</span>
              </div>
            </div>

            {lastCompletedInv && (
              <div className="p-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 flex items-center gap-2 text-xs font-medium text-emerald-800 dark:text-emerald-200">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>Invoice {lastCompletedInv} settled cleanly.</span>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  1. Guest
                </label>
                <select
                  value={clientId}
                  onChange={(e) => setClientId(e.target.value)}
                  className="w-full h-9 px-2.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                >
                  {clients.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.fullName} · {c.phone || c.tier}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Default Stylist
                </label>
                <select
                  value={primaryStaffId}
                  onChange={(e) => setPrimaryStaffId(e.target.value)}
                  className="w-full h-9 px-2.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                >
                  {staff.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

          {/* Cart Items with Per-Line Staff Attribution */}
          <div className="border-t border-b border-slate-200 dark:border-slate-800 py-3 space-y-3 min-h-[100px]">
            {cart.length === 0 ? (
              <p className="py-6 text-center text-xs text-slate-500 dark:text-slate-400">
                Add services or retail SKUs from the left catalog.
              </p>
            ) : (
              cart.map((line) => (
                <div key={line.key} className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2 text-sm">
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-medium text-slate-900 dark:text-slate-100 truncate">
                        {line.name}
                      </p>
                      <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                        <select
                          aria-label={`Stylist for ${line.name}`}
                          value={line.staffId}
                          onChange={(e) =>
                            setCart((prev) =>
                              prev.map((l) =>
                                l.key === line.key ? { ...l, staffId: e.target.value } : l
                              )
                            )
                          }
                          className="h-6 px-1.5 text-[11px] rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-200"
                        >
                          {staff.map((s) => (
                            <option key={s.id} value={s.id}>
                              {s.name}
                            </option>
                          ))}
                        </select>
                        <span>₹</span>
                        <input
                          type="number"
                          min={0}
                          value={line.unitPrice}
                          onChange={(e) =>
                            setCart((prev) =>
                              prev.map((l) =>
                                l.key === line.key
                                  ? { ...l, unitPrice: Math.max(0, Number(e.target.value) || 0) }
                                  : l
                              )
                            )
                          }
                          className="w-20 h-6 px-1.5 font-mono text-[11px] rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 tabular-nums"
                        />
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => updateCartQty(line.key, -1)}
                        className="p-1 rounded border border-slate-200 dark:border-slate-700"
                      >
                        <Minus className="w-3 h-3" />
                      </button>
                      <span className="w-6 text-center font-mono text-xs tabular-nums">
                        {line.qty}
                      </span>
                      <button
                        type="button"
                        onClick={() => updateCartQty(line.key, 1)}
                        className="p-1 rounded border border-slate-200 dark:border-slate-700"
                      >
                        <Plus className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => updateCartQty(line.key, -line.qty)}
                        className="p-1 text-slate-400 hover:text-rose-600"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <span className="w-20 text-right font-mono text-xs font-semibold tabular-nums shrink-0">
                      {formatCurrency(line.unitPrice * line.qty)}
                    </span>
                  </div>
                </div>
              ))
            )}
          </div>

          {/* Back-bar Products Used Section */}
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Back-bar Products Used ({backbarUsed.length})
              </span>
              <div className="flex items-center gap-1.5">
                <select
                  value={addBackbarId}
                  onChange={(e) => setAddBackbarId(e.target.value)}
                  className="h-7 px-2 text-[11px] rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 max-w-[180px]"
                >
                  {backbarProducts.map((bp) => (
                    <option key={bp.id} value={bp.id}>
                      {bp.name} ({bp.unit})
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={addManualBackbarLine}
                  className="px-2.5 py-1 text-[11px] font-medium rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
                >
                  + Log Used
                </button>
              </div>
            </div>

            {hasServicesWithoutBackbar && (
              <p className="text-[11px] text-amber-700 dark:text-amber-400 flex items-center gap-1.5">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                <span>Service bill has no back-bar product usage logged yet.</span>
              </p>
            )}

            {outOfStockWarnings.length > 0 && (
              <p className="text-[11px] text-rose-700 dark:text-rose-400 flex items-center gap-1.5">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                <span>Out of stock. Update Stock & Orders (checkout remains enabled).</span>
              </p>
            )}

            {backbarUsed.length > 0 && (
              <div className="space-y-1.5">
                {backbarUsed.map((u) => {
                  const bal = backbarBalanceMap.get(u.productId);
                  return (
                    <div
                      key={u.productId}
                      className="flex items-center justify-between gap-2 text-xs bg-slate-50 dark:bg-slate-800/60 px-2.5 py-1.5 rounded-lg"
                    >
                      <span className="truncate flex-1">
                        {u.productName}{' '}
                        {bal && (
                          <span className="text-[11px] text-slate-400 tabular-nums">
                            (bal {bal.currentBalance} {u.unit})
                          </span>
                        )}
                      </span>
                      <input
                        type="number"
                        min={0}
                        step="1"
                        value={u.quantity}
                        onChange={(e) =>
                          setBackbarUsed((prev) =>
                            prev.map((x) =>
                              x.productId === u.productId
                                ? { ...x, quantity: Math.max(0, Number(e.target.value) || 0) }
                                : x
                            )
                          )
                        }
                        className="w-16 h-6 px-1.5 text-right font-mono text-xs rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 tabular-nums"
                      />
                      <span className="text-[11px] text-slate-500 w-10">{u.unit}</span>
                      <button
                        type="button"
                        onClick={() =>
                          setBackbarUsed((prev) => prev.filter((x) => x.productId !== u.productId))
                        }
                        className="text-slate-400 hover:text-rose-600"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Discounts, Product Amount, Offer Code & Tender */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
            <div>
              <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                Product Amt (₹)
              </label>
              <input
                type="number"
                min={0}
                value={productAmount}
                onChange={(e) => setProductAmount(Math.max(0, Number(e.target.value) || 0))}
                className="w-full h-8 px-2 font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 tabular-nums"
              />
            </div>
            <div>
              <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                Flat Disc (₹)
              </label>
              <input
                type="number"
                min={0}
                value={discountFlatInput}
                onChange={(e) => setDiscountFlatInput(Math.max(0, Number(e.target.value) || 0))}
                className="w-full h-8 px-2 font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 tabular-nums"
              />
            </div>
            <div>
              <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                Discount (%)
              </label>
              <input
                type="number"
                min={0}
                max={100}
                value={discountPctInput}
                onChange={(e) =>
                  setDiscountPctInput(Math.min(100, Math.max(0, Number(e.target.value) || 0)))
                }
                className="w-full h-8 px-2 font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 tabular-nums"
              />
            </div>
            <div>
              <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                Offer Code
              </label>
              <input
                type="text"
                value={offerCodeInput}
                onChange={(e) => setOfferCodeInput(e.target.value.toUpperCase())}
                placeholder="GLOW15"
                className="w-full h-8 px-2 font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 uppercase"
              />
            </div>
          </div>

          {clientMembership && (
            <label className="flex items-center justify-between text-xs text-slate-700 dark:text-slate-300">
              <span>
                {clientMembership.name} ({clientMembership.serviceDiscountPct ?? 0}% svc ·{' '}
                {clientMembership.retailDiscountPct}% retail)
              </span>
              <input
                type="checkbox"
                checked={applyMemberDiscount}
                onChange={(e) => setApplyMemberDiscount(e.target.checked)}
              />
            </label>
          )}

          <div className="space-y-3 text-xs">
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                3. Payment Mode
              </label>
              <div className="grid grid-cols-5 gap-1.5">
                {(
                  [
                    { id: 'UPI', label: 'UPI', icon: Smartphone },
                    { id: 'Cash', label: 'Cash', icon: Banknote },
                    { id: 'Card', label: 'Card', icon: CreditCard },
                    { id: 'Mixed', label: 'Mixed', icon: Split },
                    { id: 'Membership', label: 'Plan', icon: Award },
                  ] as const
                ).map((mode) => {
                  const Icon = mode.icon;
                  const active = paymentMethod === mode.id;
                  return (
                    <button
                      key={mode.id}
                      type="button"
                      onClick={() => setPaymentMethod(mode.id)}
                      className={`flex flex-col items-center justify-center gap-1 py-2 px-1 rounded-lg border text-[11px] font-semibold transition-all ${
                        active
                          ? 'border-violet-600 bg-violet-600 text-white shadow-sm shadow-violet-600/20'
                          : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:border-violet-300 dark:hover:border-violet-700'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      <span>{mode.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                  Tip / Gratuity (₹)
                </label>
                <input
                  type="number"
                  min={0}
                  value={tipAmount}
                  onChange={(e) => setTipAmount(Math.max(0, Number(e.target.value) || 0))}
                  className="w-full h-9 px-2.5 font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 tabular-nums"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                  Bill Notes (shown in ledger)
                </label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  maxLength={500}
                  placeholder="Formula mix, reference notes..."
                  className="w-full h-9 px-3 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </div>
            </div>
          </div>

          {/* Totals Summary */}
          <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-1 text-xs tabular-nums">
            <div className="flex justify-between text-slate-600 dark:text-slate-400">
              <span>Services + Product Amt + Retail</span>
              <span className="font-mono">{formatCurrency(preDiscountSubtotal)}</span>
            </div>
            {discount > 0 && (
              <div className="flex justify-between text-emerald-700 dark:text-emerald-400 font-medium">
                <span>
                  Discounts {matchedOfferCode ? `(${matchedOfferCode.code})` : ''}
                </span>
                <span className="font-mono">-{formatCurrency(discount)}</span>
              </div>
            )}
            <div className="flex justify-between text-slate-600 dark:text-slate-400">
              <span>GST ({activeCenter?.taxRate ?? 18}%)</span>
              <span className="font-mono">{formatCurrency(tax)}</span>
            </div>
            <div className="pt-2 border-t border-slate-200 dark:border-slate-800 flex justify-between text-base font-bold text-slate-900 dark:text-white">
              <span>Grand Total</span>
              <span className="font-mono text-emerald-700 dark:text-emerald-400">
                {formatCurrency(grandTotal)}
              </span>
            </div>
          </div>

          <button
            type="button"
            disabled={(cart.length === 0 && productAmount <= 0) || submitting}
            onClick={handleCheckout}
            className="w-full py-3 text-sm font-bold text-white bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 rounded-xl shadow-md shadow-emerald-600/25 transition-all disabled:opacity-50"
          >
            {submitting ? 'Saving Bill...' : `Complete Payment · ${formatCurrency(grandTotal)}`}
          </button>
          </div>
        </section>
      </div>

      {/* Invoices Ledger */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              Billing History & Receipts ({filteredInvoices.length})
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Search by customer, phone (spaces ignored), or invoice #. Edit & Delete reconcile retail stock.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={invoiceSearch}
                onChange={(e) => setInvoiceSearch(e.target.value)}
                placeholder="Name, phone, or INV-..."
                className="h-9 pl-8 pr-3 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
              />
            </div>

            <select
              value={genderFilter}
              onChange={(e) => setGenderFilter(e.target.value as 'All' | ClientGender)}
              aria-label="Filter invoices by gender"
              className="h-9 px-2.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
            >
              <option value="All">All Genders</option>
              <option value="Female">Female</option>
              <option value="Male">Male</option>
              <option value="Other">Other</option>
            </select>

            <input
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              aria-label="Filter invoices from"
              className="h-9 px-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 tabular-nums"
            />
            <input
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              aria-label="Filter invoices to"
              className="h-9 px-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 tabular-nums"
            />

            <button
              type="button"
              onClick={() =>
                exportRowsToCsv(
                  'atelier-bills.csv',
                  ['Invoice', 'Date', 'Guest', 'Gender', 'Phone', 'Provider', 'Items', 'Notes', 'Method', 'Status', 'Total'],
                  filteredInvoices.map((i) => [
                    i.invoiceNumber,
                    i.issuedDate,
                    i.clientName,
                    i.clientGender || 'Female',
                    i.clientPhone || '',
                    i.staffName,
                    i.itemsSummary,
                    i.notes || '',
                    i.paymentMethod,
                    i.status,
                    i.grandTotal.toFixed(2),
                  ])
                )
              }
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export</span>
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-500 dark:text-slate-400 bg-slate-50/70 dark:bg-slate-800/40">
                <th className="py-3 px-5">Invoice</th>
                <th className="py-3 px-3">Date</th>
                <th className="py-3 px-3">Guest</th>
                <th className="py-3 px-3">Gender</th>
                <th className="py-3 px-3">Items & Notes</th>
                <th className="py-3 px-3">Method</th>
                <th className="py-3 px-3 text-right">Total</th>
                <th className="py-3 px-5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-sm">
              {filteredInvoices.map((inv) => {
                const gender = inv.clientGender || clientMap.get(inv.clientId)?.gender || 'Female';
                return (
                  <tr key={inv.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="py-3 px-5 font-mono text-xs font-medium whitespace-nowrap">
                      {inv.invoiceNumber}
                      {inv.status === 'refunded' && (
                        <span className="block text-[11px] text-rose-600 font-sans">Refunded</span>
                      )}
                    </td>
                    <td className="py-3 px-3 font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums whitespace-nowrap">
                      {inv.issuedDate}
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap">
                      <p className="text-xs font-medium text-slate-900 dark:text-slate-100">
                        {inv.clientName}
                      </p>
                      <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                        {inv.clientPhone || '—'}
                      </p>
                    </td>
                    <td className="py-3 px-3 text-xs text-slate-600 dark:text-slate-300 whitespace-nowrap">
                      {gender}
                    </td>
                    <td className="py-3 px-3 text-xs max-w-xs">
                      <p className="text-slate-800 dark:text-slate-200 truncate">{inv.itemsSummary}</p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                        {inv.notes || 'No notes'}
                        {inv.makeupAdvance ? ` · Legacy Makeup Adv: ${formatCurrency(inv.makeupAdvance)}` : ''}
                      </p>
                    </td>
                    <td className="py-3 px-3 text-xs text-slate-600 dark:text-slate-300 whitespace-nowrap">
                      {inv.paymentMethod}
                    </td>
                    <td className="py-3 px-3 text-right font-mono text-xs font-semibold tabular-nums whitespace-nowrap">
                      {formatCurrency(inv.grandTotal)}
                    </td>
                    <td className="py-3 px-5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-2 text-xs">
                        <button
                          type="button"
                          onClick={() => openEditModal(inv)}
                          className="inline-flex items-center gap-1 text-teal-700 dark:text-teal-400 hover:underline"
                        >
                          <Pencil className="w-3 h-3" />
                          <span>Edit</span>
                        </button>
                        {inv.status === 'paid' && (
                          confirmRefundId === inv.id ? (
                            <button
                              type="button"
                              onClick={async () => {
                                await refundInvoice(salonId, inv.id);
                                setConfirmRefundId(null);
                                onNotify(`Refunded ${inv.invoiceNumber}.`);
                              }}
                              className="text-amber-700 font-semibold"
                            >
                              Confirm Refund
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmRefundId(inv.id)}
                              className="text-slate-500 hover:text-amber-700"
                            >
                              Refund
                            </button>
                          )
                        )}
                        {confirmDeleteId === inv.id ? (
                          <button
                            type="button"
                            onClick={() => handleDeleteInvoice(inv)}
                            className="text-rose-700 font-semibold"
                          >
                            Confirm Del
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(inv.id)}
                            className="text-slate-500 hover:text-rose-700"
                          >
                            Delete
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Edit Bill Modal */}
      {editingInvoice && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="fixed inset-0 bg-slate-950/40" onClick={() => setEditingInvoice(null)} />
          <div className="relative z-10 w-full max-w-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-lg overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h3 className="font-display text-base font-semibold">
                Edit {editingInvoice.invoiceNumber} · {editingInvoice.clientName}
              </h3>
              <button type="button" onClick={() => setEditingInvoice(null)} className="p-1">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveInvoiceEdit} className="p-6 space-y-4 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-500 mb-1">Issued Date</label>
                  <input
                    type="date"
                    value={editIssuedDate}
                    onChange={(e) => setEditIssuedDate(e.target.value)}
                    className="w-full h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                  />
                </div>
                <div>
                  <label className="block text-slate-500 mb-1">Tender Method</label>
                  <select
                    value={editPaymentMethod}
                    onChange={(e) => setEditPaymentMethod(e.target.value as PaymentMethod)}
                    className="w-full h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                  >
                    <option value="UPI">UPI</option>
                    <option value="Cash">Cash</option>
                    <option value="Card">Card</option>
                    <option value="Mixed">Mixed</option>
                    <option value="Membership">Membership</option>
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-500 mb-1">Product Amount (₹)</label>
                  <input
                    type="number"
                    min={0}
                    value={editProductAmount}
                    onChange={(e) => setEditProductAmount(Number(e.target.value))}
                    className="w-full h-9 px-2.5 font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-slate-500 mb-1">Total Discount (₹)</label>
                  <input
                    type="number"
                    min={0}
                    value={editDiscountFlat}
                    onChange={(e) => setEditDiscountFlat(Number(e.target.value))}
                    className="w-full h-9 px-2.5 font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 tabular-nums"
                  />
                </div>
              </div>
              {(editingInvoice.lineItems || []).length > 0 && (
                <div className="space-y-2">
                  <label className="block text-slate-500">Line-Item Stylist Attribution</label>
                  {(editingInvoice.lineItems || []).map((li, idx) => (
                    <div key={`${li.itemId}_${idx}`} className="flex items-center justify-between gap-2">
                      <span className="truncate flex-1">{li.name}</span>
                      <select
                        value={editLineStaffIds[idx] || li.staffId}
                        onChange={(e) =>
                          setEditLineStaffIds((prev) => ({ ...prev, [idx]: e.target.value }))
                        }
                        className="h-8 px-2 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                      >
                        {staff.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  ))}
                </div>
              )}
              <div>
                <label className="block text-slate-500 mb-1">Notes</label>
                <textarea
                  rows={2}
                  value={editNotes}
                  onChange={(e) => setEditNotes(e.target.value)}
                  className="w-full p-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                />
              </div>
              <div className="pt-2 flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setEditingInvoice(null)}
                  className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingEdit}
                  className="px-4 py-2 font-medium text-white bg-slate-900 dark:bg-teal-600 rounded-lg"
                >
                  {savingEdit ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

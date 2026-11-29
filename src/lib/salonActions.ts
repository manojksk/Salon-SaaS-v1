import {
  deleteDoc,
  doc,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import { normalizePhone } from './format';
import {
  Appointment,
  AppointmentStatus,
  AttendanceRecord,
  BackbarProduct,
  Center,
  Client,
  Enquiry,
  ExpenseRecord,
  Invoice,
  MakeupBooking,
  MakeupStage,
  MembershipPlan,
  OfferCode,
  OutreachLog,
  PayrollRecord,
  PnlLiability,
  Product,
  PurchaseOrder,
  RosterEntry,
  Salon,
  ServiceItem,
  StaffMember,
  StaffStatus,
  StockEntry,
  StockMove,
  TeamUser,
} from '../types/salon';

export function makeDocId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now().toString(36)}_${rand}`;
}

export function getNextSequentialCode(existingCodes: string[], prefix: string, padWidth: number): string {
  const regex = new RegExp(`^${prefix}-(\\d+)$`, 'i');
  let maxNum = 0;
  for (const code of existingCodes) {
    const match = (code || '').trim().match(regex);
    if (match) {
      const n = Number(match[1]);
      if (Number.isFinite(n) && n > maxNum) maxNum = n;
    }
  }
  return `${prefix}-${String(maxNum + 1).padStart(padWidth, '0')}`;
}

export async function updateSalonSettings(
  salonId: string,
  updates: Partial<
    Pick<
      Salon,
      | 'name'
      | 'currency'
      | 'timezone'
      | 'inactiveDaysThreshold'
      | 'birthdayWindowDays'
      | 'workingMonthStartDay'
      | 'feeDeductionPct'
      | 'lastBackupAt'
    >
  >
): Promise<void> {
  const path = `salons/${salonId}`;
  const payload: Record<string, unknown> = { updatedAt: serverTimestamp() };
  if (updates.name !== undefined) payload.name = updates.name.trim().slice(0, 120);
  if (updates.currency !== undefined) payload.currency = updates.currency.slice(0, 3);
  if (updates.timezone !== undefined) payload.timezone = updates.timezone.slice(0, 64);
  if (updates.inactiveDaysThreshold !== undefined)
    payload.inactiveDaysThreshold = Math.max(1, Math.min(365, Math.round(updates.inactiveDaysThreshold)));
  if (updates.birthdayWindowDays !== undefined)
    payload.birthdayWindowDays = Math.max(0, Math.min(90, Math.round(updates.birthdayWindowDays)));
  if (updates.workingMonthStartDay !== undefined)
    payload.workingMonthStartDay = Math.max(1, Math.min(28, Math.round(updates.workingMonthStartDay)));
  if (updates.feeDeductionPct !== undefined)
    payload.feeDeductionPct = Math.max(0, Math.min(30, Number(updates.feeDeductionPct)));
  if (updates.lastBackupAt !== undefined) payload.lastBackupAt = updates.lastBackupAt.slice(0, 40);

  try {
    await updateDoc(doc(db, 'salons', salonId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateUserDefaultSalon(uid: string, defaultSalonId: string): Promise<void> {
  const path = `users/${uid}/private/profile`;
  try {
    await updateDoc(doc(db, 'users', uid, 'private', 'profile'), {
      defaultSalonId,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function createAppointment(
  uid: string,
  salonId: string,
  payload: Omit<Appointment, 'id' | 'ownerUid' | 'salonId' | 'invoiceId'>
): Promise<string> {
  const id = makeDocId('apt');
  const path = `salons/${salonId}/appointments/${id}`;
  try {
    const docData: Record<string, unknown> = {
      ownerUid: uid,
      salonId,
      centerId: payload.centerId,
      clientId: payload.clientId,
      clientName: payload.clientName.slice(0, 120),
      staffId: payload.staffId,
      staffName: payload.staffName.slice(0, 100),
      serviceId: payload.serviceId,
      serviceName: payload.serviceName.slice(0, 120),
      category: payload.category,
      date: payload.date,
      startMinutes: Math.round(payload.startMinutes),
      durationMinutes: Math.round(payload.durationMinutes),
      price: Number(payload.price),
      status: payload.status,
      source: (payload.source || 'Walk-in').slice(0, 40),
      roomOrChair: payload.roomOrChair.slice(0, 60),
      notes: payload.notes.slice(0, 500),
      invoiceId: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(doc(db, 'salons', salonId, 'appointments', id), docData);
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateAppointmentStatus(
  salonId: string,
  appointmentId: string,
  status: AppointmentStatus
): Promise<void> {
  const path = `salons/${salonId}/appointments/${appointmentId}`;
  try {
    await updateDoc(doc(db, 'salons', salonId, 'appointments', appointmentId), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateAppointmentDetails(
  salonId: string,
  appointmentId: string,
  updates: Pick<
    Appointment,
    | 'date'
    | 'startMinutes'
    | 'durationMinutes'
    | 'staffId'
    | 'staffName'
    | 'serviceId'
    | 'serviceName'
    | 'category'
    | 'price'
    | 'source'
    | 'roomOrChair'
    | 'notes'
    | 'status'
  >
): Promise<void> {
  const path = `salons/${salonId}/appointments/${appointmentId}`;
  try {
    await updateDoc(doc(db, 'salons', salonId, 'appointments', appointmentId), {
      date: updates.date,
      startMinutes: Math.round(updates.startMinutes),
      durationMinutes: Math.round(updates.durationMinutes),
      staffId: updates.staffId,
      staffName: updates.staffName.slice(0, 100),
      serviceId: updates.serviceId,
      serviceName: updates.serviceName.slice(0, 120),
      category: updates.category,
      price: Number(updates.price),
      source: (updates.source || 'Walk-in').slice(0, 40),
      roomOrChair: updates.roomOrChair.slice(0, 60),
      notes: updates.notes.slice(0, 500),
      status: updates.status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteAppointment(salonId: string, appointmentId: string): Promise<void> {
  const path = `salons/${salonId}/appointments/${appointmentId}`;
  try {
    await deleteDoc(doc(db, 'salons', salonId, 'appointments', appointmentId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function completePosCheckout(params: {
  uid: string;
  salonId: string;
  invoice: Omit<Invoice, 'id' | 'ownerUid' | 'salonId'>;
  appointmentId?: string;
  clientRecord?: Client;
  retailDeductions: { productId: string; newStockQty: number }[];
  offerCodeToIncrement?: OfferCode | null;
}): Promise<string> {
  const {
    uid,
    salonId,
    invoice,
    appointmentId,
    clientRecord,
    retailDeductions,
    offerCodeToIncrement,
  } = params;
  const invoiceId = makeDocId('inv');
  const path = `salons/${salonId}/invoices/${invoiceId}`;

  try {
    const batch = writeBatch(db);
    const invPayload: Record<string, unknown> = {
      ownerUid: uid,
      salonId,
      centerId: invoice.centerId,
      invoiceNumber: invoice.invoiceNumber.slice(0, 40),
      appointmentId: appointmentId || '',
      clientId: invoice.clientId,
      clientName: invoice.clientName.slice(0, 120),
      clientPhone: (invoice.clientPhone || clientRecord?.phone || '').slice(0, 40),
      clientGender: invoice.clientGender || clientRecord?.gender || 'Female',
      staffId: invoice.staffId,
      staffName: invoice.staffName.slice(0, 100),
      itemsSummary: invoice.itemsSummary.slice(0, 500),
      lineItems: (invoice.lineItems || []).slice(0, 30),
      productsUsed: (invoice.productsUsed || []).slice(0, 30),
      productAmount: Number(invoice.productAmount || 0),
      serviceTotal: Number(invoice.serviceTotal),
      retailTotal: Number(invoice.retailTotal),
      discount: Number(invoice.discount),
      discountFlat: Number(invoice.discountFlat || 0),
      discountPct: Number(invoice.discountPct || 0),
      offerCode: (invoice.offerCode || '').slice(0, 40),
      tax: Number(invoice.tax),
      tip: Number(invoice.tip),
      grandTotal: Number(invoice.grandTotal),
      paymentMethod: invoice.paymentMethod,
      notes: (invoice.notes || '').slice(0, 500),
      status: 'paid',
      issuedDate: invoice.issuedDate,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    batch.set(doc(db, 'salons', salonId, 'invoices', invoiceId), invPayload);

    if (appointmentId) {
      batch.update(doc(db, 'salons', salonId, 'appointments', appointmentId), {
        status: 'completed',
        invoiceId,
        updatedAt: serverTimestamp(),
      });
    }

    if (clientRecord) {
      const earnedPoints = Math.round(invoice.grandTotal / 10);
      batch.update(doc(db, 'salons', salonId, 'clients', clientRecord.id), {
        loyaltyPoints: Math.round(clientRecord.loyaltyPoints + earnedPoints),
        totalSpend: Number((clientRecord.totalSpend + invoice.grandTotal).toFixed(2)),
        visitCount: Math.round(clientRecord.visitCount + 1),
        lastVisitDate: invoice.issuedDate,
        updatedAt: serverTimestamp(),
      });
    }

    for (const item of retailDeductions) {
      batch.update(doc(db, 'salons', salonId, 'inventory', item.productId), {
        stockQty: Math.max(0, Math.round(item.newStockQty)),
        updatedAt: serverTimestamp(),
      });
    }

    if (offerCodeToIncrement) {
      batch.update(doc(db, 'salons', salonId, 'offerCodes', offerCodeToIncrement.id), {
        usageCount: Math.round((offerCodeToIncrement.usageCount || 0) + 1),
        updatedAt: serverTimestamp(),
      });
    }

    await batch.commit();
    return invoiceId;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updateInvoiceWithReconciliation(params: {
  salonId: string;
  originalInvoice: Invoice;
  updatedInvoice: Omit<Invoice, 'id' | 'ownerUid' | 'salonId' | 'invoiceNumber'>;
  products: Product[];
}): Promise<void> {
  const { salonId, originalInvoice, updatedInvoice, products } = params;
  const path = `salons/${salonId}/invoices/${originalInvoice.id}`;

  const oldRetailQty = new Map<string, number>();
  for (const li of originalInvoice.lineItems || []) {
    if (li.kind === 'retail') {
      oldRetailQty.set(li.itemId, (oldRetailQty.get(li.itemId) || 0) + Number(li.qty || 1));
    }
  }

  const newRetailQty = new Map<string, number>();
  for (const li of updatedInvoice.lineItems || []) {
    if (li.kind === 'retail') {
      newRetailQty.set(li.itemId, (newRetailQty.get(li.itemId) || 0) + Number(li.qty || 1));
    }
  }

  const affectedIds = new Set([...oldRetailQty.keys(), ...newRetailQty.keys()]);
  const productById = new Map(products.map((p) => [p.id, p]));

  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'salons', salonId, 'invoices', originalInvoice.id), {
      centerId: updatedInvoice.centerId,
      clientId: updatedInvoice.clientId,
      clientName: updatedInvoice.clientName.slice(0, 120),
      clientPhone: (updatedInvoice.clientPhone || '').slice(0, 40),
      clientGender: updatedInvoice.clientGender || 'Female',
      staffId: updatedInvoice.staffId,
      staffName: updatedInvoice.staffName.slice(0, 100),
      itemsSummary: updatedInvoice.itemsSummary.slice(0, 500),
      lineItems: (updatedInvoice.lineItems || []).slice(0, 30),
      productsUsed: (updatedInvoice.productsUsed || []).slice(0, 30),
      productAmount: Number(updatedInvoice.productAmount || 0),
      serviceTotal: Number(updatedInvoice.serviceTotal),
      retailTotal: Number(updatedInvoice.retailTotal),
      discount: Number(updatedInvoice.discount),
      discountFlat: Number(updatedInvoice.discountFlat || 0),
      discountPct: Number(updatedInvoice.discountPct || 0),
      offerCode: (updatedInvoice.offerCode || '').slice(0, 40),
      tax: Number(updatedInvoice.tax),
      tip: Number(updatedInvoice.tip),
      grandTotal: Number(updatedInvoice.grandTotal),
      paymentMethod: updatedInvoice.paymentMethod,
      notes: (updatedInvoice.notes || '').slice(0, 500),
      status: updatedInvoice.status,
      issuedDate: updatedInvoice.issuedDate,
      updatedAt: serverTimestamp(),
    });

    for (const prodId of affectedIds) {
      const prod = productById.get(prodId);
      if (!prod) continue;
      const delta = (newRetailQty.get(prodId) || 0) - (oldRetailQty.get(prodId) || 0);
      if (delta !== 0) {
        batch.update(doc(db, 'salons', salonId, 'inventory', prodId), {
          stockQty: Math.max(0, Math.round(prod.stockQty - delta)),
          updatedAt: serverTimestamp(),
        });
      }
    }

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteInvoiceWithReconciliation(params: {
  salonId: string;
  invoice: Invoice;
  products: Product[];
}): Promise<void> {
  const { salonId, invoice, products } = params;
  const path = `salons/${salonId}/invoices/${invoice.id}`;
  const productById = new Map(products.map((p) => [p.id, p]));

  const returnQty = new Map<string, number>();
  for (const li of invoice.lineItems || []) {
    if (li.kind === 'retail') {
      returnQty.set(li.itemId, (returnQty.get(li.itemId) || 0) + Number(li.qty || 1));
    }
  }

  try {
    const batch = writeBatch(db);
    for (const [prodId, qty] of returnQty.entries()) {
      const prod = productById.get(prodId);
      if (!prod) continue;
      batch.update(doc(db, 'salons', salonId, 'inventory', prodId), {
        stockQty: Math.max(0, Math.round(prod.stockQty + qty)),
        updatedAt: serverTimestamp(),
      });
    }
    batch.delete(doc(db, 'salons', salonId, 'invoices', invoice.id));
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function refundInvoice(salonId: string, invoiceId: string): Promise<void> {
  const path = `salons/${salonId}/invoices/${invoiceId}`;
  try {
    await updateDoc(doc(db, 'salons', salonId, 'invoices', invoiceId), {
      status: 'refunded',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export function assertUniqueClientPhone(
  phone: string,
  existingClients: Client[],
  ignoreClientId?: string
): void {
  const target = normalizePhone(phone);
  if (!target) return;
  const duplicate = existingClients.find(
    (c) => c.id !== ignoreClientId && normalizePhone(c.phone) === target
  );
  if (duplicate) {
    throw new Error(`A customer with this phone number already exists (${duplicate.fullName}).`);
  }
}

export async function createClient(
  uid: string,
  salonId: string,
  payload: Omit<Client, 'id' | 'ownerUid' | 'salonId'>,
  existingClients: Client[] = []
): Promise<string> {
  assertUniqueClientPhone(payload.phone, existingClients);
  const id = makeDocId('cli');
  const path = `salons/${salonId}/clients/${id}`;
  try {
    await setDoc(doc(db, 'salons', salonId, 'clients', id), {
      ownerUid: uid,
      salonId,
      centerId: payload.centerId,
      fullName: payload.fullName.slice(0, 120),
      email: payload.email.slice(0, 200),
      phone: payload.phone.slice(0, 40),
      gender: payload.gender || 'Female',
      dob: (payload.dob || '').slice(0, 20),
      createdDate: (payload.createdDate || payload.lastVisitDate || '').slice(0, 20),
      tier: payload.tier,
      membershipName: payload.membershipName.slice(0, 100),
      loyaltyPoints: Math.round(payload.loyaltyPoints),
      totalSpend: Number(payload.totalSpend),
      visitCount: Math.round(payload.visitCount),
      notes: payload.notes.slice(0, 600),
      lastVisitDate: payload.lastVisitDate.slice(0, 20),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateClient(
  salonId: string,
  clientId: string,
  payload: Omit<Client, 'id' | 'ownerUid' | 'salonId'>,
  existingClients: Client[] = []
): Promise<void> {
  assertUniqueClientPhone(payload.phone, existingClients, clientId);
  const path = `salons/${salonId}/clients/${clientId}`;
  try {
    await updateDoc(doc(db, 'salons', salonId, 'clients', clientId), {
      centerId: payload.centerId,
      fullName: payload.fullName.slice(0, 120),
      email: payload.email.slice(0, 200),
      phone: payload.phone.slice(0, 40),
      gender: payload.gender || 'Female',
      dob: (payload.dob || '').slice(0, 20),
      tier: payload.tier,
      membershipName: payload.membershipName.slice(0, 100),
      loyaltyPoints: Math.round(payload.loyaltyPoints),
      totalSpend: Number(payload.totalSpend),
      visitCount: Math.round(payload.visitCount),
      notes: payload.notes.slice(0, 600),
      lastVisitDate: payload.lastVisitDate.slice(0, 20),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function createStaffMember(
  uid: string,
  salonId: string,
  payload: Omit<StaffMember, 'id' | 'ownerUid' | 'salonId'>
): Promise<string> {
  const id = makeDocId('stf');
  const path = `salons/${salonId}/staff/${id}`;
  try {
    await setDoc(doc(db, 'salons', salonId, 'staff', id), {
      ownerUid: uid,
      salonId,
      centerId: payload.centerId,
      name: payload.name.slice(0, 100),
      roleTitle: payload.roleTitle.slice(0, 80),
      specialty: payload.specialty.slice(0, 140),
      phone: (payload.phone || '').slice(0, 40),
      avatarUrl: payload.avatarUrl.slice(0, 300),
      commissionRate: Number(payload.commissionRate),
      hourlyRate: Number(payload.hourlyRate),
      monthlyTarget: Number(payload.monthlyTarget || 0),
      weekdayDailyTarget: Number(payload.weekdayDailyTarget || payload.dailyTarget || 0),
      weekendDailyTarget: Number(payload.weekendDailyTarget || payload.dailyTarget || 0),
      dailyTarget: Number(payload.dailyTarget || payload.weekdayDailyTarget || 0),
      incentivePct: Number(payload.incentivePct ?? 8),
      status: payload.status,
      shiftStartHour: Math.round(payload.shiftStartHour),
      shiftEndHour: Math.round(payload.shiftEndHour),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateStaffMember(
  salonId: string,
  staffId: string,
  payload: Omit<StaffMember, 'id' | 'ownerUid' | 'salonId'>
): Promise<void> {
  const path = `salons/${salonId}/staff/${staffId}`;
  try {
    await updateDoc(doc(db, 'salons', salonId, 'staff', staffId), {
      centerId: payload.centerId,
      name: payload.name.slice(0, 100),
      roleTitle: payload.roleTitle.slice(0, 80),
      specialty: payload.specialty.slice(0, 140),
      phone: (payload.phone || '').slice(0, 40),
      avatarUrl: payload.avatarUrl.slice(0, 300),
      commissionRate: Number(payload.commissionRate),
      hourlyRate: Number(payload.hourlyRate),
      monthlyTarget: Number(payload.monthlyTarget || 0),
      weekdayDailyTarget: Number(payload.weekdayDailyTarget || payload.dailyTarget || 0),
      weekendDailyTarget: Number(payload.weekendDailyTarget || payload.dailyTarget || 0),
      dailyTarget: Number(payload.dailyTarget || payload.weekdayDailyTarget || 0),
      incentivePct: Number(payload.incentivePct ?? 8),
      status: payload.status,
      shiftStartHour: Math.round(payload.shiftStartHour),
      shiftEndHour: Math.round(payload.shiftEndHour),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateStaffStatus(
  salonId: string,
  staffId: string,
  status: StaffStatus
): Promise<void> {
  const path = `salons/${salonId}/staff/${staffId}`;
  try {
    await updateDoc(doc(db, 'salons', salonId, 'staff', staffId), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function saveServiceItem(
  uid: string,
  salonId: string,
  payload: Omit<ServiceItem, 'id' | 'ownerUid' | 'salonId'>,
  existingId?: string
): Promise<string> {
  const id = existingId || makeDocId('srv');
  const path = `salons/${salonId}/services/${id}`;
  const commonFields = {
    name: payload.name.slice(0, 120),
    category: payload.category,
    serviceTier: payload.serviceTier || 'Regular',
    comboIncentive: Number(payload.comboIncentive || 0),
    durationMinutes: Math.round(payload.durationMinutes),
    price: Number(payload.price),
    taxable: payload.taxable,
    active: payload.active,
    description: payload.description.slice(0, 400),
    defaultBackbarUsage: (payload.defaultBackbarUsage || []).slice(0, 20),
  };

  try {
    if (existingId) {
      await updateDoc(doc(db, 'salons', salonId, 'services', id), {
        ...commonFields,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(doc(db, 'salons', salonId, 'services', id), {
        ownerUid: uid,
        salonId,
        ...commonFields,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return id;
  } catch (error) {
    handleFirestoreError(error, existingId ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function createProduct(
  uid: string,
  salonId: string,
  payload: Omit<Product, 'id' | 'ownerUid' | 'salonId'>
): Promise<string> {
  const id = makeDocId('prd');
  const path = `salons/${salonId}/inventory/${id}`;
  try {
    await setDoc(doc(db, 'salons', salonId, 'inventory', id), {
      ownerUid: uid,
      salonId,
      centerId: payload.centerId,
      sku: payload.sku.slice(0, 40),
      name: payload.name.slice(0, 140),
      brand: payload.brand.slice(0, 80),
      category: payload.category,
      stockQty: Math.max(0, Math.round(payload.stockQty)),
      reorderLevel: Math.max(0, Math.round(payload.reorderLevel)),
      unitCost: Number(payload.unitCost),
      retailPrice: Number(payload.retailPrice),
      isRetail: payload.isRetail,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateProduct(
  salonId: string,
  productId: string,
  payload: Omit<Product, 'id' | 'ownerUid' | 'salonId'>
): Promise<void> {
  const path = `salons/${salonId}/inventory/${productId}`;
  try {
    await updateDoc(doc(db, 'salons', salonId, 'inventory', productId), {
      centerId: payload.centerId,
      sku: payload.sku.slice(0, 40),
      name: payload.name.slice(0, 140),
      brand: payload.brand.slice(0, 80),
      category: payload.category,
      stockQty: Math.max(0, Math.round(payload.stockQty)),
      reorderLevel: Math.max(0, Math.round(payload.reorderLevel)),
      unitCost: Number(payload.unitCost),
      retailPrice: Number(payload.retailPrice),
      isRetail: payload.isRetail,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteProduct(salonId: string, productId: string): Promise<void> {
  const path = `salons/${salonId}/inventory/${productId}`;
  try {
    await deleteDoc(doc(db, 'salons', salonId, 'inventory', productId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function updateProductStock(
  salonId: string,
  productId: string,
  stockQty: number
): Promise<void> {
  const path = `salons/${salonId}/inventory/${productId}`;
  try {
    await updateDoc(doc(db, 'salons', salonId, 'inventory', productId), {
      stockQty: Math.max(0, Math.round(stockQty)),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function saveMembershipPlan(
  uid: string,
  salonId: string,
  payload: Omit<MembershipPlan, 'id' | 'ownerUid' | 'salonId'>,
  existingId?: string
): Promise<string> {
  const id = existingId || makeDocId('mem');
  const path = `salons/${salonId}/memberships/${id}`;
  const fields = {
    name: payload.name.slice(0, 100),
    tier: payload.tier,
    monthlyPrice: Number(payload.monthlyPrice),
    validityDays: Math.max(1, Math.round(payload.validityDays || 30)),
    includedServices: payload.includedServices.slice(0, 240),
    serviceDiscountPct: Number(payload.serviceDiscountPct || 0),
    retailDiscountPct: Number(payload.retailDiscountPct),
    activeMembersCount: Math.max(0, Math.round(payload.activeMembersCount)),
    status: payload.status,
  };
  try {
    if (existingId) {
      await updateDoc(doc(db, 'salons', salonId, 'memberships', id), {
        ...fields,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(doc(db, 'salons', salonId, 'memberships', id), {
        ownerUid: uid,
        salonId,
        ...fields,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return id;
  } catch (error) {
    handleFirestoreError(error, existingId ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function saveOfferCode(
  uid: string,
  salonId: string,
  payload: Omit<OfferCode, 'id' | 'ownerUid' | 'salonId'>,
  existingId?: string
): Promise<string> {
  const id = existingId || makeDocId('ofr');
  const path = `salons/${salonId}/offerCodes/${id}`;
  const fields = {
    code: payload.code.trim().toUpperCase().slice(0, 40),
    description: (payload.description || '').slice(0, 200),
    discountType: payload.discountType,
    discountValue: Number(payload.discountValue),
    usageCount: Math.max(0, Math.round(payload.usageCount)),
    maxUses: Math.max(0, Math.round(payload.maxUses)),
    active: payload.active,
  };
  try {
    if (existingId) {
      await updateDoc(doc(db, 'salons', salonId, 'offerCodes', id), {
        ...fields,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(doc(db, 'salons', salonId, 'offerCodes', id), {
        ownerUid: uid,
        salonId,
        ...fields,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return id;
  } catch (error) {
    handleFirestoreError(error, existingId ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function deleteOfferCode(salonId: string, codeId: string): Promise<void> {
  const path = `salons/${salonId}/offerCodes/${codeId}`;
  try {
    await deleteDoc(doc(db, 'salons', salonId, 'offerCodes', codeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function createCenter(
  uid: string,
  salonId: string,
  payload: Omit<Center, 'id' | 'ownerUid' | 'salonId'>
): Promise<string> {
  const id = makeDocId('ctr');
  const path = `salons/${salonId}/centers/${id}`;
  try {
    await setDoc(doc(db, 'salons', salonId, 'centers', id), {
      ownerUid: uid,
      salonId,
      name: payload.name.slice(0, 120),
      city: payload.city.slice(0, 80),
      address: payload.address.slice(0, 200),
      phone: payload.phone.slice(0, 40),
      taxRate: Number(payload.taxRate),
      openHour: Math.round(payload.openHour),
      closeHour: Math.round(payload.closeHour),
      chairCount: Math.round(payload.chairCount),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function saveEnquiry(
  uid: string,
  salonId: string,
  payload: Omit<Enquiry, 'id' | 'ownerUid' | 'salonId'>,
  existingId?: string
): Promise<string> {
  const id = existingId || makeDocId('enq');
  const path = `salons/${salonId}/enquiries/${id}`;
  const fields = {
    centerId: payload.centerId,
    name: payload.name.slice(0, 120),
    phone: payload.phone.slice(0, 40),
    source: payload.source.slice(0, 50),
    serviceInterest: (payload.serviceInterest || '').slice(0, 120),
    status: payload.status,
    followUpDate: payload.followUpDate.slice(0, 20),
    notes: payload.notes.slice(0, 500),
    appointmentId: (payload.appointmentId || '').slice(0, 128),
    createdDate: (payload.createdDate || payload.followUpDate).slice(0, 20),
  };
  try {
    if (existingId) {
      await updateDoc(doc(db, 'salons', salonId, 'enquiries', id), {
        ...fields,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(doc(db, 'salons', salonId, 'enquiries', id), {
        ownerUid: uid,
        salonId,
        ...fields,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return id;
  } catch (error) {
    handleFirestoreError(error, existingId ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function deleteEnquiry(salonId: string, enquiryId: string): Promise<void> {
  const path = `salons/${salonId}/enquiries/${enquiryId}`;
  try {
    await deleteDoc(doc(db, 'salons', salonId, 'enquiries', enquiryId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function createOutreachLog(
  uid: string,
  salonId: string,
  payload: Omit<OutreachLog, 'id' | 'ownerUid' | 'salonId'>
): Promise<string> {
  const id = makeDocId('out');
  const path = `salons/${salonId}/outreachLogs/${id}`;
  try {
    await setDoc(doc(db, 'salons', salonId, 'outreachLogs', id), {
      ownerUid: uid,
      salonId,
      centerId: payload.centerId,
      clientId: payload.clientId,
      clientName: payload.clientName.slice(0, 120),
      phone: payload.phone.slice(0, 40),
      campaignType: payload.campaignType,
      message: payload.message.slice(0, 500),
      sentDate: payload.sentDate.slice(0, 20),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function upsertAttendanceRecord(
  uid: string,
  salonId: string,
  payload: Omit<AttendanceRecord, 'id' | 'ownerUid' | 'salonId'>,
  existingId?: string
): Promise<string> {
  const safeId = existingId || `att_${payload.staffId.replace(/[^a-zA-Z0-9_-]/g, '')}_${payload.date}`;
  const path = `salons/${salonId}/attendance/${safeId}`;
  try {
    if (existingId) {
      await updateDoc(doc(db, 'salons', salonId, 'attendance', safeId), {
        status: payload.status,
        hoursWorked: Number(payload.hoursWorked ?? 0),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(doc(db, 'salons', salonId, 'attendance', safeId), {
        ownerUid: uid,
        salonId,
        centerId: payload.centerId,
        staffId: payload.staffId,
        staffName: payload.staffName.slice(0, 100),
        date: payload.date,
        status: payload.status,
        hoursWorked: Number(payload.hoursWorked ?? 0),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return safeId;
  } catch (error) {
    handleFirestoreError(error, existingId ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function upsertRosterEntry(
  uid: string,
  salonId: string,
  payload: Omit<RosterEntry, 'id' | 'ownerUid' | 'salonId'>,
  existingId?: string
): Promise<string> {
  const safeId = existingId || `ros_${payload.staffId.replace(/[^a-zA-Z0-9_-]/g, '')}_${payload.date}`;
  const path = `salons/${salonId}/rosters/${safeId}`;
  try {
    if (existingId) {
      await updateDoc(doc(db, 'salons', salonId, 'rosters', safeId), {
        shiftStartHour: Math.round(payload.shiftStartHour),
        shiftEndHour: Math.round(payload.shiftEndHour),
        isOff: payload.isOff,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(doc(db, 'salons', salonId, 'rosters', safeId), {
        ownerUid: uid,
        salonId,
        centerId: payload.centerId,
        staffId: payload.staffId,
        date: payload.date,
        shiftStartHour: Math.round(payload.shiftStartHour),
        shiftEndHour: Math.round(payload.shiftEndHour),
        isOff: payload.isOff,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return safeId;
  } catch (error) {
    handleFirestoreError(error, existingId ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

const CONFIRM_PLUS_STAGES: MakeupStage[] = [
  'Confirmed',
  'Trial done',
  'Event done',
  'Balance collected',
  'Closed',
];

export function validateMakeupTransition(booking: Omit<MakeupBooking, 'id' | 'ownerUid' | 'salonId'>): void {
  const paidTotal = (booking.payments || []).reduce((s, p) => s + Number(p.amount || 0), 0);
  const balance = Math.max(0, Number(booking.packagePrice || 0) - paidTotal);
  if (CONFIRM_PLUS_STAGES.includes(booking.stage) && paidTotal <= 0) {
    throw new Error('Cannot mark booking as Confirmed without recording an advance payment.');
  }
  if (booking.stage === 'Closed') {
    if (balance > 0) {
      throw new Error('Cannot close booking while balance due is above ₹0.');
    }
    if (!booking.rating || booking.rating < 1) {
      throw new Error('Cannot close booking without collecting a client star rating.');
    }
  }
}

export async function saveMakeupBooking(
  uid: string,
  salonId: string,
  payload: Omit<MakeupBooking, 'id' | 'ownerUid' | 'salonId'>,
  existingId?: string
): Promise<string> {
  validateMakeupTransition(payload);
  const id = existingId || makeDocId('mkb');
  const path = `salons/${salonId}/makeupBookings/${id}`;
  const fields: Record<string, unknown> = {
    centerId: payload.centerId,
    clientName: payload.clientName.slice(0, 120),
    clientPhone: (payload.clientPhone || '').slice(0, 40),
    packageType: payload.packageType,
    packagePrice: Number(payload.packagePrice),
    packageFeatures: (payload.packageFeatures || '').slice(0, 400),
    servicesIncluded: (payload.servicesIncluded || '').slice(0, 400),
    packageNotes: (payload.packageNotes || '').slice(0, 400),
    location: (payload.location || '').slice(0, 200),
    eventDate: (payload.eventDate || '').slice(0, 40),
    eventTime: (payload.eventTime || '').slice(0, 20),
    trialDate: (payload.trialDate || '').slice(0, 40),
    staffId: (payload.staffId || '').slice(0, 128),
    staffName: (payload.staffName || '').slice(0, 100),
    stage: payload.stage,
    payments: (payload.payments || []).slice(0, 30),
    driveLink: (payload.driveLink || '').slice(0, 300),
    rating: Number(payload.rating || 0),
    review: (payload.review || '').slice(0, 500),
    notes: (payload.notes || '').slice(0, 500),
  };

  try {
    if (existingId) {
      await updateDoc(doc(db, 'salons', salonId, 'makeupBookings', id), {
        ...fields,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(doc(db, 'salons', salonId, 'makeupBookings', id), {
        ownerUid: uid,
        salonId,
        bookingCode: payload.bookingCode.slice(0, 30),
        ...fields,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return id;
  } catch (error) {
    handleFirestoreError(error, existingId ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function deleteMakeupBooking(salonId: string, bookingId: string): Promise<void> {
  const path = `salons/${salonId}/makeupBookings/${bookingId}`;
  try {
    await deleteDoc(doc(db, 'salons', salonId, 'makeupBookings', bookingId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveBackbarProduct(
  uid: string,
  salonId: string,
  payload: Omit<BackbarProduct, 'id' | 'ownerUid' | 'salonId'>,
  existingId?: string
): Promise<string> {
  const id = existingId || makeDocId('bbp');
  const path = `salons/${salonId}/backbarProducts/${id}`;
  const fields = {
    centerId: payload.centerId,
    name: payload.name.slice(0, 140),
    brand: payload.brand.slice(0, 80),
    kind: payload.kind,
    unit: payload.unit,
    packSize: Math.max(1, Number(payload.packSize)),
    reorderLevel: Math.max(0, Number(payload.reorderLevel)),
    costPerPack: Math.max(0, Number(payload.costPerPack)),
    vendor: payload.vendor.slice(0, 100),
    vendorPhone: (payload.vendorPhone || '').slice(0, 40),
    expiryDate: (payload.expiryDate || '').slice(0, 20),
    openingStock: Math.max(0, Number(payload.openingStock)),
  };
  try {
    if (existingId) {
      await updateDoc(doc(db, 'salons', salonId, 'backbarProducts', id), {
        ...fields,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(doc(db, 'salons', salonId, 'backbarProducts', id), {
        ownerUid: uid,
        salonId,
        ...fields,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return id;
  } catch (error) {
    handleFirestoreError(error, existingId ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function deleteBackbarProduct(salonId: string, productId: string): Promise<void> {
  const path = `salons/${salonId}/backbarProducts/${productId}`;
  try {
    await deleteDoc(doc(db, 'salons', salonId, 'backbarProducts', productId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function createStockMove(
  uid: string,
  salonId: string,
  payload: Omit<StockMove, 'id' | 'ownerUid' | 'salonId'>
): Promise<string> {
  const id = makeDocId('smv');
  const path = `salons/${salonId}/stockMoves/${id}`;
  try {
    await setDoc(doc(db, 'salons', salonId, 'stockMoves', id), {
      ownerUid: uid,
      salonId,
      centerId: payload.centerId,
      productId: payload.productId,
      productName: payload.productName.slice(0, 140),
      moveType: payload.moveType,
      quantity: Number(payload.quantity),
      reason: payload.reason.slice(0, 240),
      recordedBy: payload.recordedBy.slice(0, 100),
      date: payload.date,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function savePurchaseOrder(
  uid: string,
  salonId: string,
  payload: Omit<PurchaseOrder, 'id' | 'ownerUid' | 'salonId'>,
  existingId?: string
): Promise<string> {
  const id = existingId || makeDocId('po');
  const path = `salons/${salonId}/purchaseOrders/${id}`;
  try {
    if (existingId) {
      await updateDoc(doc(db, 'salons', salonId, 'purchaseOrders', id), {
        status: payload.status,
        items: (payload.items || []).slice(0, 30),
        totalCost: Number(payload.totalCost),
        vendorPhone: (payload.vendorPhone || '').slice(0, 40),
        notes: (payload.notes || '').slice(0, 300),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(doc(db, 'salons', salonId, 'purchaseOrders', id), {
        ownerUid: uid,
        salonId,
        centerId: payload.centerId,
        poNumber: payload.poNumber.slice(0, 30),
        vendor: payload.vendor.slice(0, 100),
        vendorPhone: (payload.vendorPhone || '').slice(0, 40),
        status: payload.status,
        items: (payload.items || []).slice(0, 30),
        totalCost: Number(payload.totalCost),
        orderDate: payload.orderDate,
        notes: (payload.notes || '').slice(0, 300),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return id;
  } catch (error) {
    handleFirestoreError(error, existingId ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function receivePurchaseOrder(params: {
  uid: string;
  salonId: string;
  po: PurchaseOrder;
  receivedQuantities: Record<string, number>;
  recordedBy: string;
  dateIso: string;
}): Promise<void> {
  const { uid, salonId, po, receivedQuantities, recordedBy, dateIso } = params;
  const path = `salons/${salonId}/purchaseOrders/${po.id}`;

  const updatedItems = po.items.map((item) => {
    const addQty = Math.max(0, Number(receivedQuantities[item.productId] || 0));
    return {
      ...item,
      receivedQty: Math.min(item.orderedQty, Number((item.receivedQty + addQty).toFixed(2))),
    };
  });

  const allReceived = updatedItems.every((i) => i.receivedQty >= i.orderedQty);
  const anyReceived = updatedItems.some((i) => i.receivedQty > 0);
  const nextStatus = allReceived ? 'Received' : anyReceived ? 'Partial' : po.status;

  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'salons', salonId, 'purchaseOrders', po.id), {
      items: updatedItems.slice(0, 30),
      status: nextStatus,
      updatedAt: serverTimestamp(),
    });

    for (const item of po.items) {
      const addQty = Math.max(0, Number(receivedQuantities[item.productId] || 0));
      if (addQty <= 0) continue;
      const moveId = makeDocId('smv');
      batch.set(doc(db, 'salons', salonId, 'stockMoves', moveId), {
        ownerUid: uid,
        salonId,
        centerId: po.centerId,
        productId: item.productId,
        productName: item.productName.slice(0, 140),
        moveType: 'receipt',
        quantity: addQty,
        reason: `Received against ${po.poNumber}`.slice(0, 240),
        recordedBy: recordedBy.slice(0, 100),
        date: dateIso,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function createStockEntry(params: {
  uid: string;
  salonId: string;
  entry: Omit<StockEntry, 'id' | 'ownerUid' | 'salonId'>;
  products: Product[];
}): Promise<string> {
  const { uid, salonId, entry, products } = params;
  const id = makeDocId('ste');
  const path = `salons/${salonId}/stockEntries/${id}`;
  const productMap = new Map(products.map((p) => [p.id, p]));

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'salons', salonId, 'stockEntries', id), {
      ownerUid: uid,
      salonId,
      centerId: entry.centerId,
      invoiceNumber: entry.invoiceNumber.slice(0, 40),
      vendor: entry.vendor.slice(0, 100),
      date: entry.date,
      items: (entry.items || []).slice(0, 30),
      totalCost: Number(entry.totalCost),
      notes: (entry.notes || '').slice(0, 300),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    for (const item of entry.items) {
      const prod = productMap.get(item.productId);
      if (!prod) continue;
      batch.update(doc(db, 'salons', salonId, 'inventory', prod.id), {
        stockQty: Math.max(0, Math.round(prod.stockQty + Number(item.qty || 0))),
        unitCost: Number(item.landingCost),
        updatedAt: serverTimestamp(),
      });
    }

    await batch.commit();
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function saveExpenseRecord(
  uid: string,
  salonId: string,
  payload: Omit<ExpenseRecord, 'id' | 'ownerUid' | 'salonId'>,
  existingId?: string
): Promise<string> {
  const id = existingId || makeDocId('exp');
  const path = `salons/${salonId}/expenses/${id}`;
  const fields = {
    centerId: payload.centerId,
    category: payload.category.slice(0, 60),
    date: payload.date,
    amount: Number(payload.amount),
    paymentMethod: (payload.paymentMethod || 'UPI').slice(0, 40),
    notes: (payload.notes || '').slice(0, 300),
  };
  try {
    if (existingId) {
      await updateDoc(doc(db, 'salons', salonId, 'expenses', id), {
        ...fields,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(doc(db, 'salons', salonId, 'expenses', id), {
        ownerUid: uid,
        salonId,
        ...fields,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return id;
  } catch (error) {
    handleFirestoreError(error, existingId ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function deleteExpenseRecord(salonId: string, expenseId: string): Promise<void> {
  const path = `salons/${salonId}/expenses/${expenseId}`;
  try {
    await deleteDoc(doc(db, 'salons', salonId, 'expenses', expenseId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function upsertPayrollRecord(
  uid: string,
  salonId: string,
  payload: Omit<PayrollRecord, 'id' | 'ownerUid' | 'salonId'>,
  existingId?: string
): Promise<string> {
  const safeId = existingId || `pay_${payload.staffId.replace(/[^a-zA-Z0-9_-]/g, '')}_${payload.date}`;
  const path = `salons/${salonId}/payrollRecords/${safeId}`;
  try {
    if (existingId) {
      await updateDoc(doc(db, 'salons', salonId, 'payrollRecords', safeId), {
        grossSales: Number(payload.grossSales),
        netSales: Number(payload.netSales),
        targetApplied: Number(payload.targetApplied || 0),
        normalIncentive: Number(payload.normalIncentive),
        comboIncentive: Number(payload.comboIncentive),
        otHours: Number(payload.otHours),
        otPay: Number(payload.otPay),
        totalPayout: Number(payload.totalPayout),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(doc(db, 'salons', salonId, 'payrollRecords', safeId), {
        ownerUid: uid,
        salonId,
        centerId: payload.centerId,
        staffId: payload.staffId,
        staffName: payload.staffName.slice(0, 100),
        date: payload.date,
        grossSales: Number(payload.grossSales),
        netSales: Number(payload.netSales),
        targetApplied: Number(payload.targetApplied || 0),
        normalIncentive: Number(payload.normalIncentive),
        comboIncentive: Number(payload.comboIncentive),
        otHours: Number(payload.otHours),
        otPay: Number(payload.otPay),
        totalPayout: Number(payload.totalPayout),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return safeId;
  } catch (error) {
    handleFirestoreError(error, existingId ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function savePnlLiability(
  uid: string,
  salonId: string,
  payload: Omit<PnlLiability, 'id' | 'ownerUid' | 'salonId'>,
  existsAlready: boolean
): Promise<string> {
  const id = `${payload.fromDate}_${payload.toDate}`;
  const path = `salons/${salonId}/pnlLiabilities/${id}`;
  try {
    if (existsAlready) {
      await updateDoc(doc(db, 'salons', salonId, 'pnlLiabilities', id), {
        items: (payload.items || []).slice(0, 30),
        totalAmount: Number(payload.totalAmount),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(doc(db, 'salons', salonId, 'pnlLiabilities', id), {
        ownerUid: uid,
        salonId,
        fromDate: payload.fromDate,
        toDate: payload.toDate,
        items: (payload.items || []).slice(0, 30),
        totalAmount: Number(payload.totalAmount),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return id;
  } catch (error) {
    handleFirestoreError(error, existsAlready ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function saveTeamUser(
  uid: string,
  salonId: string,
  payload: Omit<TeamUser, 'id' | 'ownerUid' | 'salonId'>,
  existingId?: string
): Promise<string> {
  const id = existingId || makeDocId('usr');
  const path = `salons/${salonId}/teamUsers/${id}`;
  const fields = {
    name: payload.name.slice(0, 100),
    email: payload.email.slice(0, 200),
    role: payload.role,
    active: payload.active,
    linkedStaffId: (payload.linkedStaffId || '').slice(0, 128),
  };
  try {
    if (existingId) {
      await updateDoc(doc(db, 'salons', salonId, 'teamUsers', id), {
        ...fields,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(doc(db, 'salons', salonId, 'teamUsers', id), {
        ownerUid: uid,
        salonId,
        ...fields,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return id;
  } catch (error) {
    handleFirestoreError(error, existingId ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function deleteTeamUser(salonId: string, userRecordId: string): Promise<void> {
  const path = `salons/${salonId}/teamUsers/${userRecordId}`;
  try {
    await deleteDoc(doc(db, 'salons', salonId, 'teamUsers', userRecordId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

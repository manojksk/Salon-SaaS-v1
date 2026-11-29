import { User } from 'firebase/auth';
import {
  collection,
  doc,
  DocumentReference,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import { addDaysISO, getCycleDateRange, getTodayISO } from './format';

export const STYLIST_AVATARS = {
  elena: '/src/assets/images/avatar_stylist_elena_1795951834596.jpg',
  marcus: '/src/assets/images/avatar_stylist_marcus_1795951835068.jpg',
  nadia: '/src/assets/images/avatar_stylist_nadia_1795951835432.jpg',
  julian: '/src/assets/images/avatar_stylist_julian_1795951835073.jpg',
};

export const FLAGSHIP_HERO_IMAGE = '/src/assets/images/salon_interior_flagship_1795951835372.jpg';

export async function ensureSalonWorkspace(user: User): Promise<string> {
  const uid = user.uid;
  const fallbackSalonId = `salon_${uid.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 24)}`;
  const profilePath = `users/${uid}/private/profile`;

  let targetSalonId = fallbackSalonId;

  // Check private profile first to respect multi-tenant defaultSalonId
  try {
    const profileSnap = await getDoc(doc(db, 'users', uid, 'private', 'profile'));
    if (profileSnap.exists()) {
      const defId = profileSnap.data()?.defaultSalonId;
      if (typeof defId === 'string' && defId.length > 0) {
        targetSalonId = defId;
      }
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, profilePath);
  }

  const salonPath = `salons/${targetSalonId}`;
  let existingSalonSnap;
  try {
    existingSalonSnap = await getDoc(doc(db, 'salons', targetSalonId));
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, salonPath);
  }

  if (existingSalonSnap.exists()) {
    const data = existingSalonSnap.data();
    // Idempotent startup migration: backfill missing SaaS settings or new subcollections
    const needsSettingsBackfill =
      data?.workingMonthStartDay === undefined ||
      data?.inactiveDaysThreshold === undefined ||
      data?.birthdayWindowDays === undefined ||
      data?.feeDeductionPct === undefined ||
      data?.currency !== 'INR';

    if (needsSettingsBackfill) {
      try {
        await updateDoc(doc(db, 'salons', targetSalonId), {
          currency: 'INR',
          timezone: data?.timezone || 'Asia/Kolkata',
          inactiveDaysThreshold: data?.inactiveDaysThreshold ?? 45,
          birthdayWindowDays: data?.birthdayWindowDays ?? 7,
          workingMonthStartDay: data?.workingMonthStartDay ?? 11,
          feeDeductionPct: data?.feeDeductionPct ?? 4.7,
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, salonPath);
      }
    }

    if (data?.seeded === true) {
      await ensureExtendedSubcollections(user, targetSalonId);
      return targetSalonId;
    }
  } else {
    try {
      const q = query(collection(db, 'salons'), where('ownerUid', '==', uid));
      const snap = await getDocs(q);
      if (!snap.empty) {
        const firstDoc = snap.docs[0];
        if (firstDoc.data()?.seeded === true) {
          await ensureExtendedSubcollections(user, firstDoc.id);
          return firstDoc.id;
        }
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, 'salons');
    }
  }

  try {
    const profileRef = doc(db, 'users', uid, 'private', 'profile');
    const profileSnap = await getDoc(profileRef);
    const safeDisplayName = (user.displayName || 'Salon Director').slice(0, 120);
    if (!profileSnap.exists()) {
      await setDoc(profileRef, {
        uid,
        email: (user.email || 'operator@ateliersalon.com').slice(0, 200),
        displayName: safeDisplayName,
        defaultSalonId: targetSalonId,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(profileRef, {
        displayName: safeDisplayName,
        defaultSalonId: targetSalonId,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, profilePath);
  }

  if (!existingSalonSnap.exists()) {
    try {
      await setDoc(doc(db, 'salons', targetSalonId), {
        ownerUid: uid,
        name: 'Atelier Bridal & Salon Studio',
        currency: 'INR',
        timezone: 'Asia/Kolkata',
        seeded: false,
        inactiveDaysThreshold: 45,
        birthdayWindowDays: 7,
        workingMonthStartDay: 11,
        feeDeductionPct: 4.7,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, salonPath);
    }
  }

  await seedWorkspaceCollections(user, targetSalonId);

  try {
    await updateDoc(doc(db, 'salons', targetSalonId), {
      seeded: true,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, salonPath);
  }

  return targetSalonId;
}

export async function createNewTenantWorkspace(
  user: User,
  params: { salonName: string; centerName: string; city: string; address: string; phone: string }
): Promise<string> {
  const uid = user.uid;
  const rand = Math.random().toString(36).slice(2, 7);
  const salonId = `salon_${Date.now().toString(36)}_${rand}`;
  const centerId = `ctr_${Date.now().toString(36)}_${rand}`;
  const salonPath = `salons/${salonId}`;

  try {
    await setDoc(doc(db, 'salons', salonId), {
      ownerUid: uid,
      name: params.salonName.trim().slice(0, 120),
      currency: 'INR',
      timezone: 'Asia/Kolkata',
      seeded: true,
      inactiveDaysThreshold: 45,
      birthdayWindowDays: 7,
      workingMonthStartDay: 11,
      feeDeductionPct: 4.7,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, salonPath);
  }

  const now = serverTimestamp();
  const batch = writeBatch(db);
  batch.set(doc(db, 'salons', salonId, 'centers', centerId), {
    ownerUid: uid,
    salonId,
    name: (params.centerName || 'Main Studio').slice(0, 120),
    city: (params.city || 'Mumbai, MH').slice(0, 80),
    address: (params.address || 'Studio Ground Floor').slice(0, 200),
    phone: (params.phone || '+91 98200 00000').slice(0, 40),
    taxRate: 18,
    openHour: 9,
    closeHour: 21,
    chairCount: 8,
    createdAt: now,
    updatedAt: now,
  });

  batch.set(doc(db, 'salons', salonId, 'teamUsers', 'usr_owner'), {
    ownerUid: uid,
    salonId,
    name: (user.displayName || 'Tenant Owner').slice(0, 100),
    email: (user.email || 'owner@salon.in').slice(0, 200),
    role: 'owner',
    active: true,
    linkedStaffId: '',
    createdAt: now,
    updatedAt: now,
  });

  batch.set(doc(db, 'salons', salonId, 'teamUsers', 'usr_admin'), {
    ownerUid: uid,
    salonId,
    name: 'Finance Admin',
    email: user.email || 'admin@salon.in',
    role: 'admin',
    active: true,
    linkedStaffId: '',
    createdAt: now,
    updatedAt: now,
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `${salonPath}/centers`);
  }

  return salonId;
}

async function getExistingIds(uid: string, salonId: string, subName: string): Promise<Set<string>> {
  const path = `salons/${salonId}/${subName}`;
  try {
    const snap = await getDocs(
      query(collection(db, 'salons', salonId, subName), where('ownerUid', '==', uid))
    );
    return new Set(snap.docs.map((d) => d.id));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

async function commitInChunks(
  writes: { path: string; ref: DocumentReference; data: Record<string, unknown> }[]
): Promise<void> {
  const CHUNK_SIZE = 4;
  for (let i = 0; i < writes.length; i += CHUNK_SIZE) {
    const chunk = writes.slice(i, i + CHUNK_SIZE);
    const batch = writeBatch(db);
    for (const item of chunk) {
      batch.set(item.ref, item.data);
    }
    try {
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, chunk.map((c) => c.path).join(', '));
    }
  }
}

async function ensureExtendedSubcollections(user: User, salonId: string): Promise<void> {
  const uid = user.uid;
  const [
    existingCenters,
    existingStaff,
    existingOfferCodes,
    existingEnquiries,
    existingMakeup,
    existingBackbar,
    existingPurchaseOrders,
    existingExpenses,
    existingTeam,
    existingLiabilities,
  ] = await Promise.all([
    getExistingIds(uid, salonId, 'centers'),
    getExistingIds(uid, salonId, 'staff'),
    getExistingIds(uid, salonId, 'offerCodes'),
    getExistingIds(uid, salonId, 'enquiries'),
    getExistingIds(uid, salonId, 'makeupBookings'),
    getExistingIds(uid, salonId, 'backbarProducts'),
    getExistingIds(uid, salonId, 'purchaseOrders'),
    getExistingIds(uid, salonId, 'expenses'),
    getExistingIds(uid, salonId, 'teamUsers'),
    getExistingIds(uid, salonId, 'pnlLiabilities'),
  ]);

  if (
    existingOfferCodes.size > 0 &&
    existingEnquiries.size > 0 &&
    existingMakeup.size > 0 &&
    existingBackbar.size > 0 &&
    existingPurchaseOrders.size > 0 &&
    existingExpenses.size > 0 &&
    existingTeam.size > 0 &&
    existingLiabilities.size > 0
  ) {
    return;
  }

  const defaultCenterId = Array.from(existingCenters)[0] || 'ctr_bandra';
  const defaultStaffId = Array.from(existingStaff)[0] || 'stf_elena';
  const today = getTodayISO();
  const yesterday = addDaysISO(today, -1);
  const twoDaysAgo = addDaysISO(today, -2);
  const tomorrow = addDaysISO(today, 1);
  const nextMonth = addDaysISO(today, 22);
  const now = serverTimestamp();
  const writes: { path: string; ref: DocumentReference; data: Record<string, unknown> }[] = [];

  if (existingOfferCodes.size === 0) {
    const offers = [
      {
        id: 'ofr_festive15',
        code: 'GLOW15',
        description: '15% off skin & hair rituals for loyalty guests',
        discountType: 'percent',
        discountValue: 15,
        usageCount: 9,
        maxUses: 100,
        active: true,
      },
      {
        id: 'ofr_flat500',
        code: 'ATELIER500',
        description: 'Flat ₹500 off bills above ₹3,500',
        discountType: 'flat',
        discountValue: 500,
        usageCount: 5,
        maxUses: 50,
        active: true,
      },
    ];
    for (const o of offers) {
      if (existingOfferCodes.has(o.id)) continue;
      const { id, ...fields } = o;
      writes.push({
        path: `salons/${salonId}/offerCodes/${id}`,
        ref: doc(db, 'salons', salonId, 'offerCodes', id),
        data: { ownerUid: uid, salonId, ...fields, createdAt: now, updatedAt: now },
      });
    }
  }

  if (existingEnquiries.size === 0) {
    const enquiries = [
      {
        id: 'enq_01',
        centerId: defaultCenterId,
        name: 'Riya Deshmukh',
        phone: '+91 98204 11223',
        source: 'Instagram',
        serviceInterest: 'Bridal HD Makeup & Trial',
        status: 'Follow-up',
        followUpDate: today,
        notes: 'Looking for December wedding morning slot; shared portfolio.',
        appointmentId: '',
        createdDate: twoDaysAgo,
      },
      {
        id: 'enq_02',
        centerId: defaultCenterId,
        name: 'Karan Malhotra',
        phone: '+91 98192 44510',
        source: 'Google Maps',
        serviceInterest: 'Keratin Smooth & Grooming',
        status: 'Booked',
        followUpDate: tomorrow,
        notes: 'Booked consultation for Saturday.',
        appointmentId: '',
        createdDate: yesterday,
      },
      {
        id: 'enq_03',
        centerId: defaultCenterId,
        name: 'Meera Iyer',
        phone: '+91 98211 77650',
        source: 'Walk-in',
        serviceInterest: 'Custom Balayage & Olaplex',
        status: 'Converted',
        followUpDate: yesterday,
        notes: 'Completed initial patch test and billed.',
        appointmentId: '',
        createdDate: twoDaysAgo,
      },
    ];
    for (const e of enquiries) {
      if (existingEnquiries.has(e.id)) continue;
      const { id, ...fields } = e;
      writes.push({
        path: `salons/${salonId}/enquiries/${id}`,
        ref: doc(db, 'salons', salonId, 'enquiries', id),
        data: { ownerUid: uid, salonId, ...fields, createdAt: now, updatedAt: now },
      });
    }
  }

  if (existingMakeup.size === 0) {
    const makeups = [
      {
        id: 'mkb_01',
        centerId: defaultCenterId,
        bookingCode: 'MK-0001',
        clientName: 'Ananya Kapoor',
        clientPhone: '+91 98201 33490',
        packageType: 'Bride',
        packagePrice: 38000,
        packageFeatures: 'Airbrush Bridal HD Makeup, Hair Styling, Draping & Lashes',
        servicesIncluded: 'Trial session + Venue visit within Mumbai',
        packageNotes: 'Prefers soft rose-gold shimmer eyes',
        location: 'Taj Lands End, Bandra',
        eventDate: nextMonth,
        eventTime: '07:30 AM',
        trialDate: addDaysISO(today, 6),
        staffId: defaultStaffId,
        staffName: 'Ananya Rao',
        stage: 'Confirmed',
        payments: [
          {
            id: 'pay_mk1',
            date: twoDaysAgo,
            amount: 15000,
            mode: 'UPI',
            collectedBy: 'Front Desk',
            notes: 'Booking advance',
          },
        ],
        driveLink: '',
        rating: 0,
        review: '',
        notes: 'Silk Kanjivaram saree + floral bun.',
      },
      {
        id: 'mkb_02',
        centerId: defaultCenterId,
        bookingCode: 'MK-0002',
        clientName: 'Zoya Merchant',
        clientPhone: '+91 98208 99120',
        packageType: 'Party',
        packagePrice: 12500,
        packageFeatures: 'Sangeet Glam Makeup & Textured Waves',
        servicesIncluded: 'Studio session + Lashes',
        packageNotes: 'Emerald lehenga outfit',
        location: 'In-Studio Bridal Suite',
        eventDate: yesterday,
        eventTime: '04:00 PM',
        trialDate: '',
        staffId: defaultStaffId,
        staffName: 'Ananya Rao',
        stage: 'Closed',
        payments: [
          {
            id: 'pay_mk2a',
            date: addDaysISO(today, -10),
            amount: 5000,
            mode: 'UPI',
            collectedBy: 'Front Desk',
            notes: 'Advance',
          },
          {
            id: 'pay_mk2b',
            date: yesterday,
            amount: 7500,
            mode: 'Card',
            collectedBy: 'Front Desk',
            notes: 'Final balance settled',
          },
        ],
        driveLink: 'https://drive.google.com/drive/folders/sample-bridal-look',
        rating: 5,
        review: 'Flawless dewy finish that lasted 12 hours!',
        notes: 'Completed and gallery delivered.',
      },
    ];
    for (const mk of makeups) {
      if (existingMakeup.has(mk.id)) continue;
      const { id, ...fields } = mk;
      writes.push({
        path: `salons/${salonId}/makeupBookings/${id}`,
        ref: doc(db, 'salons', salonId, 'makeupBookings', id),
        data: { ownerUid: uid, salonId, ...fields, createdAt: now, updatedAt: now },
      });
    }
  }

  if (existingBackbar.size === 0) {
    const backbars = [
      {
        id: 'bbp_wella_color',
        centerId: defaultCenterId,
        name: 'Koleston Perfect 7/0 Tube',
        brand: 'Wella Professionals',
        kind: 'Colour',
        unit: 'grams',
        packSize: 60,
        reorderLevel: 180,
        costPerPack: 580,
        vendor: 'Beauty Essentials India',
        vendorPhone: '+91 98205 66110',
        expiryDate: addDaysISO(today, 220),
        openingStock: 420,
      },
      {
        id: 'bbp_welloxon_20',
        centerId: defaultCenterId,
        name: 'Welloxon 20 Vol Developer',
        brand: 'Wella Professionals',
        kind: 'Developer',
        unit: 'ml',
        packSize: 1000,
        reorderLevel: 500,
        costPerPack: 1150,
        vendor: 'Beauty Essentials India',
        vendorPhone: '+91 98205 66110',
        expiryDate: addDaysISO(today, 180),
        openingStock: 1600,
      },
      {
        id: 'bbp_lotus_facial',
        centerId: defaultCenterId,
        name: 'O3+ Bridal Radiance Facial Kit',
        brand: 'O3+ Professional',
        kind: 'Facial Kit',
        unit: 'count',
        packSize: 1,
        reorderLevel: 4,
        costPerPack: 1450,
        vendor: 'DermaPro Distributors',
        vendorPhone: '+91 98114 55200',
        expiryDate: addDaysISO(today, 35),
        openingStock: 6,
      },
      {
        id: 'bbp_kerastase_serum',
        centerId: defaultCenterId,
        name: 'Elixir Ultime Backbar Serum',
        brand: 'Kerastase',
        kind: 'Serum',
        unit: 'ml',
        packSize: 100,
        reorderLevel: 120,
        costPerPack: 2400,
        vendor: 'LuxeSalon Supply',
        vendorPhone: '+91 98200 77881',
        expiryDate: addDaysISO(today, 290),
        openingStock: 90,
      },
    ];
    for (const bp of backbars) {
      if (existingBackbar.has(bp.id)) continue;
      const { id, ...fields } = bp;
      writes.push({
        path: `salons/${salonId}/backbarProducts/${id}`,
        ref: doc(db, 'salons', salonId, 'backbarProducts', id),
        data: { ownerUid: uid, salonId, ...fields, createdAt: now, updatedAt: now },
      });
    }
  }

  if (existingPurchaseOrders.size === 0) {
    writes.push({
      path: `salons/${salonId}/purchaseOrders/po_01`,
      ref: doc(db, 'salons', salonId, 'purchaseOrders', 'po_01'),
      data: {
        ownerUid: uid,
        salonId,
        centerId: defaultCenterId,
        poNumber: 'PO-0001',
        vendor: 'LuxeSalon Supply',
        vendorPhone: '+91 98200 77881',
        status: 'Sent',
        items: [
          {
            productId: 'bbp_kerastase_serum',
            productName: 'Elixir Ultime Backbar Serum',
            unit: 'ml',
            orderedQty: 300,
            receivedQty: 0,
            costPerUnit: 24,
          },
        ],
        totalCost: 7200,
        orderDate: yesterday,
        notes: 'Urgent backbar restock for weekend bookings',
        createdAt: now,
        updatedAt: now,
      },
    });
  }

  if (existingExpenses.size === 0) {
    const expenses = [
      {
        id: 'exp_01',
        centerId: defaultCenterId,
        category: 'Electricity & Utilities',
        date: yesterday,
        amount: 6450,
        paymentMethod: 'UPI',
        notes: 'Monthly power & chiller servicing',
      },
      {
        id: 'exp_02',
        centerId: defaultCenterId,
        category: 'Hospitality & Pantry',
        date: today,
        amount: 1280,
        paymentMethod: 'Cash',
        notes: 'Artisanal tea, coffee beans & guest refreshments',
      },
      {
        id: 'exp_03',
        centerId: defaultCenterId,
        category: 'Marketing & Meta Ads',
        date: twoDaysAgo,
        amount: 4500,
        paymentMethod: 'Card',
        notes: 'Bridal season Instagram campaign',
      },
    ];
    for (const ex of expenses) {
      if (existingExpenses.has(ex.id)) continue;
      const { id, ...fields } = ex;
      writes.push({
        path: `salons/${salonId}/expenses/${id}`,
        ref: doc(db, 'salons', salonId, 'expenses', id),
        data: { ownerUid: uid, salonId, ...fields, createdAt: now, updatedAt: now },
      });
    }
  }

  if (existingTeam.size === 0) {
    const users = [
      {
        id: 'usr_owner',
        name: (user.displayName || 'Salon Owner').slice(0, 100),
        email: (user.email || 'owner@ateliersalon.in').slice(0, 200),
        role: 'owner',
        active: true,
        linkedStaffId: '',
      },
      {
        id: 'usr_admin',
        name: 'Studio Admin',
        email: (user.email || 'admin@ateliersalon.in').slice(0, 200),
        role: 'admin',
        active: true,
        linkedStaffId: '',
      },
      {
        id: 'usr_manager',
        name: 'Front Desk Manager',
        email: 'desk@ateliersalon.in',
        role: 'manager',
        active: true,
        linkedStaffId: '',
      },
    ];
    for (const u of users) {
      if (existingTeam.has(u.id)) continue;
      const { id, ...fields } = u;
      writes.push({
        path: `salons/${salonId}/teamUsers/${id}`,
        ref: doc(db, 'salons', salonId, 'teamUsers', id),
        data: { ownerUid: uid, salonId, ...fields, createdAt: now, updatedAt: now },
      });
    }
  }

  if (existingLiabilities.size === 0) {
    const cycle = getCycleDateRange(11, 0);
    writes.push({
      path: `salons/${salonId}/pnlLiabilities/${cycle.from}_${cycle.to}`,
      ref: doc(db, 'salons', salonId, 'pnlLiabilities', `${cycle.from}_${cycle.to}`),
      data: {
        ownerUid: uid,
        salonId,
        fromDate: cycle.from,
        toDate: cycle.to,
        items: [
          { label: 'Studio Rent', amount: 85000 },
          { label: 'Base Fixed Salaries', amount: 112000 },
          { label: 'EB & Maintenance', amount: 14500 },
        ],
        totalAmount: 211500,
        createdAt: now,
        updatedAt: now,
      },
    });
  }

  if (writes.length > 0) {
    await commitInChunks(writes);
  }
}

export async function seedWorkspaceCollections(user: User, salonId: string): Promise<void> {
  const uid = user.uid;
  const today = getTodayISO();
  const yesterday = addDaysISO(today, -1);
  const twoDaysAgo = addDaysISO(today, -2);
  const threeDaysAgo = addDaysISO(today, -3);
  const tomorrow = addDaysISO(today, 1);

  const [
    existingCenters,
    existingStaff,
    existingServices,
    existingClients,
    existingAppointments,
    existingInventory,
    existingInvoices,
    existingMemberships,
  ] = await Promise.all([
    getExistingIds(uid, salonId, 'centers'),
    getExistingIds(uid, salonId, 'staff'),
    getExistingIds(uid, salonId, 'services'),
    getExistingIds(uid, salonId, 'clients'),
    getExistingIds(uid, salonId, 'appointments'),
    getExistingIds(uid, salonId, 'inventory'),
    getExistingIds(uid, salonId, 'invoices'),
    getExistingIds(uid, salonId, 'memberships'),
  ]);

  const now = serverTimestamp();
  const writes: { path: string; ref: DocumentReference; data: Record<string, unknown> }[] = [];

  const centers = [
    {
      id: 'ctr_bandra',
      name: 'Bandra Flagship',
      city: 'Mumbai, MH',
      address: '14th Road, Pali Hill, Bandra West',
      phone: '+91 22 2600 4148',
      taxRate: 18,
      openHour: 9,
      closeHour: 21,
      chairCount: 12,
    },
    {
      id: 'ctr_indiranagar',
      name: 'Indiranagar Atelier',
      city: 'Bengaluru, KA',
      address: '100 Feet Road, HAL 2nd Stage',
      phone: '+91 80 4122 8900',
      taxRate: 18,
      openHour: 9,
      closeHour: 21,
      chairCount: 10,
    },
  ];

  for (const c of centers) {
    if (existingCenters.has(c.id)) continue;
    writes.push({
      path: `salons/${salonId}/centers/${c.id}`,
      ref: doc(db, 'salons', salonId, 'centers', c.id),
      data: {
        ownerUid: uid,
        salonId,
        name: c.name,
        city: c.city,
        address: c.address,
        phone: c.phone,
        taxRate: c.taxRate,
        openHour: c.openHour,
        closeHour: c.closeHour,
        chairCount: c.chairCount,
        createdAt: now,
        updatedAt: now,
      },
    });
  }

  const staff = [
    {
      id: 'stf_ananya',
      centerId: 'ctr_bandra',
      name: 'Ananya Rao',
      roleTitle: 'Creative & Bridal Director',
      specialty: 'Bridal Airbrush, Balayage & Couture Styling',
      phone: '+91 98201 55101',
      avatarUrl: STYLIST_AVATARS.elena,
      commissionRate: 45,
      hourlyRate: 350,
      monthlyTarget: 240000,
      weekdayDailyTarget: 7500,
      weekendDailyTarget: 12000,
      dailyTarget: 7500,
      incentivePct: 10,
      status: 'active',
      shiftStartHour: 10,
      shiftEndHour: 19,
    },
    {
      id: 'stf_rohan',
      centerId: 'ctr_bandra',
      name: 'Rohan Kulkarni',
      roleTitle: 'Senior Hair Architect',
      specialty: 'Precision Haircuts, Keratin & Men Grooming',
      phone: '+91 98201 55102',
      avatarUrl: STYLIST_AVATARS.marcus,
      commissionRate: 40,
      hourlyRate: 280,
      monthlyTarget: 175000,
      weekdayDailyTarget: 5500,
      weekendDailyTarget: 9000,
      dailyTarget: 5500,
      incentivePct: 8,
      status: 'active',
      shiftStartHour: 10,
      shiftEndHour: 20,
    },
    {
      id: 'stf_priya',
      centerId: 'ctr_bandra',
      name: 'Priya Menon',
      roleTitle: 'Lead Aesthetician',
      specialty: 'HydraFacial MD, Bridal Glow & Skin Barrier',
      phone: '+91 98201 55103',
      avatarUrl: STYLIST_AVATARS.nadia,
      commissionRate: 38,
      hourlyRate: 300,
      monthlyTarget: 160000,
      weekdayDailyTarget: 5000,
      weekendDailyTarget: 8500,
      dailyTarget: 5000,
      incentivePct: 8,
      status: 'active',
      shiftStartHour: 10,
      shiftEndHour: 19,
    },
    {
      id: 'stf_arjun',
      centerId: 'ctr_indiranagar',
      name: 'Arjun Nair',
      roleTitle: 'Studio Director & Wellness',
      specialty: 'Hair Spa, Scalp Detox & Deep Tissue Therapy',
      phone: '+91 98450 33104',
      avatarUrl: STYLIST_AVATARS.julian,
      commissionRate: 42,
      hourlyRate: 320,
      monthlyTarget: 190000,
      weekdayDailyTarget: 6000,
      weekendDailyTarget: 10000,
      dailyTarget: 6000,
      incentivePct: 9,
      status: 'active',
      shiftStartHour: 10,
      shiftEndHour: 20,
    },
  ];

  for (const s of staff) {
    if (existingStaff.has(s.id)) continue;
    const { id, ...fields } = s;
    writes.push({
      path: `salons/${salonId}/staff/${id}`,
      ref: doc(db, 'salons', salonId, 'staff', id),
      data: {
        ownerUid: uid,
        salonId,
        ...fields,
        createdAt: now,
        updatedAt: now,
      },
    });
  }

  const services = [
    {
      id: 'srv_cut_signature',
      name: 'Signature Haircut & Blowdry',
      category: 'Hair',
      serviceTier: 'Regular',
      comboIncentive: 0,
      durationMinutes: 60,
      price: 1650,
      taxable: true,
      active: true,
      description: 'Consultation, relaxing wash ritual, precision haircut, and bouncy blowout.',
      defaultBackbarUsage: [],
    },
    {
      id: 'srv_balayage',
      name: 'Custom Balayage & Olaplex Gloss',
      category: 'Color',
      serviceTier: 'Premium',
      comboIncentive: 0,
      durationMinutes: 150,
      price: 7800,
      taxable: true,
      active: true,
      description: 'Hand-painted dimensional colour with bond protection and glossy toner.',
      defaultBackbarUsage: [
        { productId: 'bbp_wella_color', productName: 'Koleston Perfect 7/0 Tube', quantity: 60, unit: 'grams' },
        { productId: 'bbp_welloxon_20', productName: 'Welloxon 20 Vol Developer', quantity: 90, unit: 'ml' },
      ],
    },
    {
      id: 'srv_hydrafacial',
      name: 'O3+ Bridal Radiance Facial',
      category: 'Skin & Facial',
      serviceTier: 'Premium',
      comboIncentive: 0,
      durationMinutes: 60,
      price: 3800,
      taxable: true,
      active: true,
      description: 'Glass-skin multi-step brightening facial with ultrasonic exfoliation.',
      defaultBackbarUsage: [
        { productId: 'bbp_lotus_facial', productName: 'O3+ Bridal Radiance Facial Kit', quantity: 1, unit: 'count' },
      ],
    },
    {
      id: 'srv_keratin_combo',
      name: 'Keratin Smooth + Haircut Combo',
      category: 'Hair',
      serviceTier: 'Combo',
      comboIncentive: 450,
      durationMinutes: 150,
      price: 6200,
      taxable: true,
      active: true,
      description: 'Frizz-taming keratin infusion bundled with tailored haircut and serum finish.',
      defaultBackbarUsage: [
        { productId: 'bbp_kerastase_serum', productName: 'Elixir Ultime Backbar Serum', quantity: 15, unit: 'ml' },
      ],
    },
    {
      id: 'srv_spa_combo',
      name: 'Detox Hair Spa + Pedicure Combo',
      category: 'Massage & Body',
      serviceTier: 'Combo',
      comboIncentive: 300,
      durationMinutes: 90,
      price: 2950,
      taxable: true,
      active: true,
      description: 'Aromatherapy scalp spa ritual paired with relaxing spa pedicure.',
      defaultBackbarUsage: [
        { productId: 'bbp_kerastase_serum', productName: 'Elixir Ultime Backbar Serum', quantity: 10, unit: 'ml' },
      ],
    },
    {
      id: 'srv_gel_mani',
      name: 'Russian Gel Manicure & BIAB',
      category: 'Nails',
      serviceTier: 'Regular',
      comboIncentive: 0,
      durationMinutes: 60,
      price: 1850,
      taxable: true,
      active: true,
      description: 'Precision cuticle work, builder base overlay, and chip-free gel polish.',
      defaultBackbarUsage: [],
    },
  ];

  for (const srv of services) {
    if (existingServices.has(srv.id)) continue;
    const { id, ...fields } = srv;
    writes.push({
      path: `salons/${salonId}/services/${id}`,
      ref: doc(db, 'salons', salonId, 'services', id),
      data: {
        ownerUid: uid,
        salonId,
        ...fields,
        createdAt: now,
        updatedAt: now,
      },
    });
  }

  const clients = [
    {
      id: 'cli_aisha',
      centerId: 'ctr_bandra',
      fullName: 'Aisha Sharma',
      email: 'aisha.sharma@example.in',
      phone: '+91 98201 11001',
      gender: 'Female',
      dob: `1995-${today.slice(5, 7)}-${today.slice(8, 10)}`,
      createdDate: today,
      tier: 'VIP',
      membershipName: 'Atelier Radiance VIP',
      loyaltyPoints: 1840,
      totalSpend: 42800,
      visitCount: 14,
      notes: 'Formula: Wella 7/0 + 7/73 roots. Prefers ginger masala chai.',
      lastVisitDate: today,
    },
    {
      id: 'cli_kabir',
      centerId: 'ctr_bandra',
      fullName: 'Kabir Mehta',
      email: 'kabir.mehta@example.in',
      phone: '+91 98201 11002',
      gender: 'Male',
      dob: '1991-08-19',
      createdDate: twoDaysAgo,
      tier: 'Gold',
      membershipName: '',
      loyaltyPoints: 720,
      totalSpend: 16400,
      visitCount: 8,
      notes: 'Taper fade #2 sides + textured crop top.',
      lastVisitDate: yesterday,
    },
    {
      id: 'cli_divya',
      centerId: 'ctr_bandra',
      fullName: 'Divya Nair',
      email: 'divya.nair@example.in',
      phone: '+91 98201 11003',
      gender: 'Female',
      dob: '1989-11-24',
      createdDate: addDaysISO(today, -65),
      tier: 'Silver',
      membershipName: 'Blowout Club Monthly',
      loyaltyPoints: 490,
      totalSpend: 12900,
      visitCount: 5,
      notes: 'Has not visited in 52 days — win-back candidate.',
      lastVisitDate: addDaysISO(today, -52),
    },
    {
      id: 'cli_sana',
      centerId: 'ctr_indiranagar',
      fullName: 'Sana Merchant',
      email: 'sana.merchant@example.in',
      phone: '+91 98450 22004',
      gender: 'Female',
      dob: '1999-03-14',
      createdDate: yesterday,
      tier: 'Standard',
      membershipName: '',
      loyaltyPoints: 295,
      totalSpend: 6200,
      visitCount: 2,
      notes: 'Keratin care shampoo guest.',
      lastVisitDate: yesterday,
    },
  ];

  for (const c of clients) {
    if (existingClients.has(c.id)) continue;
    const { id, ...fields } = c;
    writes.push({
      path: `salons/${salonId}/clients/${id}`,
      ref: doc(db, 'salons', salonId, 'clients', id),
      data: {
        ownerUid: uid,
        salonId,
        ...fields,
        createdAt: now,
        updatedAt: now,
      },
    });
  }

  const appointments = [
    {
      id: 'apt_101',
      centerId: 'ctr_bandra',
      clientId: 'cli_aisha',
      clientName: 'Aisha Sharma',
      staffId: 'stf_ananya',
      staffName: 'Ananya Rao',
      serviceId: 'srv_balayage',
      serviceName: 'Custom Balayage & Olaplex Gloss',
      category: 'Color',
      date: today,
      startMinutes: 600,
      durationMinutes: 150,
      price: 7800,
      status: 'completed',
      source: 'Membership',
      roomOrChair: 'Color Bar 01',
      notes: 'Dimensional honey-caramel glaze.',
      invoiceId: 'inv_00001',
    },
    {
      id: 'apt_102',
      centerId: 'ctr_bandra',
      clientId: 'cli_kabir',
      clientName: 'Kabir Mehta',
      staffId: 'stf_rohan',
      staffName: 'Rohan Kulkarni',
      serviceId: 'srv_cut_signature',
      serviceName: 'Signature Haircut & Blowdry',
      category: 'Hair',
      date: today,
      startMinutes: 720,
      durationMinutes: 60,
      price: 1650,
      status: 'checked_in',
      source: 'WhatsApp',
      roomOrChair: 'Chair 03',
      notes: 'Regular 4-week trim.',
      invoiceId: '',
    },
    {
      id: 'apt_103',
      centerId: 'ctr_bandra',
      clientId: 'cli_divya',
      clientName: 'Divya Nair',
      staffId: 'stf_priya',
      staffName: 'Priya Menon',
      serviceId: 'srv_hydrafacial',
      serviceName: 'O3+ Bridal Radiance Facial',
      category: 'Skin & Facial',
      date: tomorrow,
      startMinutes: 690,
      durationMinutes: 60,
      price: 3800,
      status: 'confirmed',
      source: 'Instagram',
      roomOrChair: 'Suite 02',
      notes: 'Pre-wedding glow facial.',
      invoiceId: '',
    },
  ];

  for (const a of appointments) {
    if (existingAppointments.has(a.id)) continue;
    const { id, ...fields } = a;
    writes.push({
      path: `salons/${salonId}/appointments/${id}`,
      ref: doc(db, 'salons', salonId, 'appointments', id),
      data: {
        ownerUid: uid,
        salonId,
        ...fields,
        createdAt: now,
        updatedAt: now,
      },
    });
  }

  const products = [
    {
      id: 'prd_k18_mask',
      centerId: 'ctr_bandra',
      sku: 'K18-MM-050',
      name: 'K18 Leave-In Molecular Repair Mask 50ml',
      brand: 'K18',
      category: 'Hair Care',
      stockQty: 14,
      reorderLevel: 5,
      unitCost: 2650,
      retailPrice: 4400,
      isRetail: true,
    },
    {
      id: 'prd_moroccanoil',
      centerId: 'ctr_bandra',
      sku: 'MOR-TR-100',
      name: 'Moroccanoil Treatment Oil 100ml',
      brand: 'Moroccanoil',
      category: 'Retail',
      stockQty: 4,
      reorderLevel: 6,
      unitCost: 2100,
      retailPrice: 3650,
      isRetail: true,
    },
    {
      id: 'prd_kerastase_shampoo',
      centerId: 'ctr_bandra',
      sku: 'KER-BD-250',
      name: 'Kerastase Bain Discipline Shampoo 250ml',
      brand: 'Kerastase',
      category: 'Hair Care',
      stockQty: 11,
      reorderLevel: 4,
      unitCost: 1650,
      retailPrice: 2800,
      isRetail: true,
    },
  ];

  for (const p of products) {
    if (existingInventory.has(p.id)) continue;
    const { id, ...fields } = p;
    writes.push({
      path: `salons/${salonId}/inventory/${id}`,
      ref: doc(db, 'salons', salonId, 'inventory', id),
      data: {
        ownerUid: uid,
        salonId,
        ...fields,
        createdAt: now,
        updatedAt: now,
      },
    });
  }

  const invoices = [
    {
      id: 'inv_00001',
      centerId: 'ctr_bandra',
      invoiceNumber: 'INV-00001',
      appointmentId: 'apt_101',
      clientId: 'cli_aisha',
      clientName: 'Aisha Sharma',
      clientPhone: '+91 98201 11001',
      clientGender: 'Female',
      staffId: 'stf_ananya',
      staffName: 'Ananya Rao',
      itemsSummary: 'Custom Balayage & Olaplex Gloss + K18 Mask 50ml',
      lineItems: [
        {
          kind: 'service',
          itemId: 'srv_balayage',
          name: 'Custom Balayage & Olaplex Gloss',
          staffId: 'stf_ananya',
          staffName: 'Ananya Rao',
          unitPrice: 7800,
          qty: 1,
          taxable: true,
          serviceTier: 'Premium',
          comboIncentive: 0,
        },
        {
          kind: 'retail',
          itemId: 'prd_k18_mask',
          name: 'K18 Leave-In Molecular Repair Mask 50ml',
          staffId: 'stf_ananya',
          staffName: 'Ananya Rao',
          unitPrice: 4400,
          qty: 1,
          taxable: true,
        },
      ],
      productsUsed: [
        {
          productId: 'bbp_wella_color',
          productName: 'Koleston Perfect 7/0 Tube',
          staffId: 'stf_ananya',
          staffName: 'Ananya Rao',
          quantity: 60,
          unit: 'grams',
        },
        {
          productId: 'bbp_welloxon_20',
          productName: 'Welloxon 20 Vol Developer',
          staffId: 'stf_ananya',
          staffName: 'Ananya Rao',
          quantity: 90,
          unit: 'ml',
        },
      ],
      productAmount: 0,
      serviceTotal: 7800,
      retailTotal: 4400,
      discount: 0,
      discountFlat: 0,
      discountPct: 0,
      offerCode: '',
      tax: 2196,
      tip: 0,
      grandTotal: 14396,
      paymentMethod: 'UPI',
      notes: 'Used warm honey toner mix',
      status: 'paid',
      issuedDate: today,
    },
    {
      id: 'inv_00002',
      centerId: 'ctr_bandra',
      invoiceNumber: 'INV-00002',
      appointmentId: '',
      clientId: 'cli_kabir',
      clientName: 'Kabir Mehta',
      clientPhone: '+91 98201 11002',
      clientGender: 'Male',
      staffId: 'stf_rohan',
      staffName: 'Rohan Kulkarni',
      itemsSummary: 'Detox Hair Spa + Pedicure Combo',
      lineItems: [
        {
          kind: 'service',
          itemId: 'srv_spa_combo',
          name: 'Detox Hair Spa + Pedicure Combo',
          staffId: 'stf_rohan',
          staffName: 'Rohan Kulkarni',
          unitPrice: 2950,
          qty: 1,
          taxable: true,
          serviceTier: 'Combo',
          comboIncentive: 300,
        },
      ],
      productsUsed: [
        {
          productId: 'bbp_kerastase_serum',
          productName: 'Elixir Ultime Backbar Serum',
          staffId: 'stf_rohan',
          staffName: 'Rohan Kulkarni',
          quantity: 10,
          unit: 'ml',
        },
      ],
      productAmount: 450,
      serviceTotal: 2950,
      retailTotal: 0,
      discount: 0,
      discountFlat: 0,
      discountPct: 0,
      offerCode: '',
      tax: 612,
      tip: 0,
      grandTotal: 4012,
      paymentMethod: 'Card',
      notes: 'Combo ritual session',
      status: 'paid',
      issuedDate: yesterday,
    },
    {
      id: 'inv_00003',
      centerId: 'ctr_bandra',
      invoiceNumber: 'INV-00003',
      appointmentId: '',
      clientId: 'cli_sana',
      clientName: 'Sana Merchant',
      clientPhone: '+91 98450 22004',
      clientGender: 'Female',
      staffId: 'stf_ananya',
      staffName: 'Ananya Rao',
      itemsSummary: 'Keratin Smooth + Haircut Combo + O3+ Bridal Radiance Facial',
      lineItems: [
        {
          kind: 'service',
          itemId: 'srv_keratin_combo',
          name: 'Keratin Smooth + Haircut Combo',
          staffId: 'stf_rohan',
          staffName: 'Rohan Kulkarni',
          unitPrice: 6200,
          qty: 1,
          taxable: true,
          serviceTier: 'Combo',
          comboIncentive: 450,
        },
        {
          kind: 'service',
          itemId: 'srv_hydrafacial',
          name: 'O3+ Bridal Radiance Facial',
          staffId: 'stf_priya',
          staffName: 'Priya Menon',
          unitPrice: 3800,
          qty: 1,
          taxable: true,
          serviceTier: 'Premium',
          comboIncentive: 0,
        },
      ],
      productsUsed: [],
      productAmount: 0,
      serviceTotal: 10000,
      retailTotal: 0,
      discount: 1500,
      discountFlat: 0,
      discountPct: 15,
      offerCode: 'GLOW15',
      tax: 1530,
      tip: 0,
      grandTotal: 10030,
      paymentMethod: 'Mixed',
      notes: 'Split staff bill (Rohan + Priya)',
      status: 'paid',
      issuedDate: threeDaysAgo,
    },
  ];

  for (const inv of invoices) {
    if (existingInvoices.has(inv.id)) continue;
    const { id, ...fields } = inv;
    writes.push({
      path: `salons/${salonId}/invoices/${id}`,
      ref: doc(db, 'salons', salonId, 'invoices', id),
      data: {
        ownerUid: uid,
        salonId,
        ...fields,
        createdAt: now,
        updatedAt: now,
      },
    });
  }

  const memberships = [
    {
      id: 'mem_blowout',
      name: 'Blowout Club Monthly',
      tier: 'Silver',
      monthlyPrice: 3999,
      validityDays: 30,
      includedServices: '3 Signature Blowouts per month + priority weekend slots',
      serviceDiscountPct: 10,
      retailDiscountPct: 10,
      activeMembersCount: 42,
      status: 'active',
    },
    {
      id: 'mem_radiance',
      name: 'Atelier Radiance VIP',
      tier: 'VIP',
      monthlyPrice: 12999,
      validityDays: 90,
      includedServices: 'Monthly Bridal Facial + Hair Spa + 20% off colour & retail',
      serviceDiscountPct: 20,
      retailDiscountPct: 20,
      activeMembersCount: 24,
      status: 'active',
    },
  ];

  for (const m of memberships) {
    if (existingMemberships.has(m.id)) continue;
    const { id, ...fields } = m;
    writes.push({
      path: `salons/${salonId}/memberships/${id}`,
      ref: doc(db, 'salons', salonId, 'memberships', id),
      data: {
        ownerUid: uid,
        salonId,
        ...fields,
        createdAt: now,
        updatedAt: now,
      },
    });
  }

  if (writes.length > 0) {
    await commitInChunks(writes);
  }

  await ensureExtendedSubcollections(user, salonId);
}

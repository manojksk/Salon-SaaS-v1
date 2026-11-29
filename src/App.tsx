import React, { Suspense, lazy, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, signOut, User } from 'firebase/auth';
import { collection, onSnapshot, query, where } from 'firebase/firestore';
import { X } from 'lucide-react';
import { auth, db, handleFirestoreError, OperationType } from './lib/firebase';
import { createNewTenantWorkspace, ensureSalonWorkspace } from './lib/seedData';
import { updateUserDefaultSalon } from './lib/salonActions';
import { computeBackbarBalances } from './lib/analyticsEngine';
import { getTodayISO } from './lib/format';
import {
  Appointment,
  AttendanceRecord,
  BackbarProduct,
  Center,
  Client,
  Enquiry,
  ExpenseRecord,
  Invoice,
  MakeupBooking,
  MembershipPlan,
  NavSection,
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
  StockEntry,
  StockMove,
  TeamUser,
  TenantRole,
} from './types/salon';
import { ErrorBoundary } from './components/ErrorBoundary';
import { SignInScreen } from './components/SignInScreen';
import { Sidebar } from './components/Sidebar';
import { TopBar } from './components/TopBar';
import { OverviewView } from './components/OverviewView';
import { CalendarView } from './components/CalendarView';
import { PosView } from './components/PosView';
import { ClientsView } from './components/ClientsView';
import { StaffView } from './components/StaffView';
import { ServicesView } from './components/ServicesView';
import { InventoryView } from './components/InventoryView';
import { MembershipsView } from './components/MembershipsView';
import { AppointmentModal } from './components/AppointmentModal';

const EnquiriesOutreachView = lazy(() =>
  import('./components/EnquiriesOutreachView').then((m) => ({ default: m.EnquiriesOutreachView }))
);
const MakeupBookingsView = lazy(() =>
  import('./components/MakeupBookingsView').then((m) => ({ default: m.MakeupBookingsView }))
);
const BackbarStockView = lazy(() =>
  import('./components/BackbarStockView').then((m) => ({ default: m.BackbarStockView }))
);
const ExpensesView = lazy(() =>
  import('./components/ExpensesView').then((m) => ({ default: m.ExpensesView }))
);
const PayrollOtView = lazy(() =>
  import('./components/PayrollOtView').then((m) => ({ default: m.PayrollOtView }))
);
const ReportsView = lazy(() =>
  import('./components/ReportsView').then((m) => ({ default: m.ReportsView }))
);
const ProfitLossView = lazy(() =>
  import('./components/ProfitLossView').then((m) => ({ default: m.ProfitLossView }))
);
const AssistantView = lazy(() =>
  import('./components/AssistantView').then((m) => ({ default: m.AssistantView }))
);
const SettingsView = lazy(() =>
  import('./components/SettingsView').then((m) => ({ default: m.SettingsView }))
);

const ViewFallback: React.FC = () => (
  <div className="space-y-4 animate-pulse">
    <div className="h-24 rounded-xl bg-slate-200/70 dark:bg-slate-800/70" />
    <div className="h-72 rounded-xl bg-slate-200/70 dark:bg-slate-800/70" />
  </div>
);

const WorkspaceApp: React.FC = () => {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [salons, setSalons] = useState<Salon[]>([]);
  const [salonId, setSalonId] = useState<string | null>(null);
  const [bootstrapping, setBootstrapping] = useState(false);
  const [bootstrapError, setBootstrapError] = useState<string | null>(null);

  // Core & extended tenant subcollections
  const [centers, setCenters] = useState<Center[]>([]);
  const [staff, setStaff] = useState<StaffMember[]>([]);
  const [services, setServices] = useState<ServiceItem[]>([]);
  const [clients, setClients] = useState<Client[]>([]);
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [memberships, setMemberships] = useState<MembershipPlan[]>([]);
  const [offerCodes, setOfferCodes] = useState<OfferCode[]>([]);
  const [enquiries, setEnquiries] = useState<Enquiry[]>([]);
  const [outreachLogs, setOutreachLogs] = useState<OutreachLog[]>([]);
  const [attendance, setAttendance] = useState<AttendanceRecord[]>([]);
  const [rosters, setRosters] = useState<RosterEntry[]>([]);
  const [makeupBookings, setMakeupBookings] = useState<MakeupBooking[]>([]);
  const [backbarProducts, setBackbarProducts] = useState<BackbarProduct[]>([]);
  const [stockMoves, setStockMoves] = useState<StockMove[]>([]);
  const [purchaseOrders, setPurchaseOrders] = useState<PurchaseOrder[]>([]);
  const [stockEntries, setStockEntries] = useState<StockEntry[]>([]);
  const [expenses, setExpenses] = useState<ExpenseRecord[]>([]);
  const [payrollRecords, setPayrollRecords] = useState<PayrollRecord[]>([]);
  const [pnlLiabilities, setPnlLiabilities] = useState<PnlLiability[]>([]);
  const [teamUsers, setTeamUsers] = useState<TeamUser[]>([]);
  const [dataLoaded, setDataLoaded] = useState(false);

  const [activeSection, setActiveSection] = useState<NavSection>('overview');
  const [selectedCenterId, setSelectedCenterId] = useState<string>('all');
  const [activeRole, setActiveRole] = useState<TenantRole>('owner');
  const [calendarDate, setCalendarDate] = useState<string>(getTodayISO());
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [darkMode, setDarkMode] = useState(false);

  const [bookingModalOpen, setBookingModalOpen] = useState(false);
  const [prefillStaffId, setPrefillStaffId] = useState<string | undefined>(undefined);
  const [prefillStartMinutes, setPrefillStartMinutes] = useState<number | undefined>(undefined);
  const [posInitialAppointment, setPosInitialAppointment] = useState<Appointment | null>(null);
  const [focusedMakeupId, setFocusedMakeupId] = useState<string | null>(null);

  const [tenantModalOpen, setTenantModalOpen] = useState(false);
  const [tenantName, setTenantName] = useState('');
  const [tenantBranch, setTenantBranch] = useState('');
  const [tenantCity, setTenantCity] = useState('');
  const [tenantPhone, setTenantPhone] = useState('');
  const [creatingTenant, setCreatingTenant] = useState(false);

  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode);
  }, [darkMode]);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 3500);
    return () => window.clearTimeout(timer);
  }, [toast]);

  // Enforce Role View restriction if switching to non-admin role while on Admin P&L
  useEffect(() => {
    if (activeSection === 'pnl' && activeRole !== 'owner' && activeRole !== 'admin') {
      setActiveSection('overview');
    }
  }, [activeRole, activeSection]);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      if (!nextUser) {
        setSalonId(null);
        setSalons([]);
        setDataLoaded(false);
        return;
      }
      setBootstrapping(true);
      setBootstrapError(null);
      try {
        const resolvedId = await ensureSalonWorkspace(nextUser);
        setSalonId(resolvedId);
      } catch (err) {
        setBootstrapError(err instanceof Error ? err.message : 'Failed to initialize salon workspace.');
      } finally {
        setBootstrapping(false);
      }
    });
    return () => unsub();
  }, []);

  // Subscribe to all tenant organizations owned by this user
  useEffect(() => {
    if (!authReady || !user) return;
    const q = query(collection(db, 'salons'), where('ownerUid', '==', user.uid));
    return onSnapshot(
      q,
      (snapshot) => {
        const list = snapshot.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Record<string, unknown>),
        })) as Salon[];
        setSalons(list);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'salons');
      }
    );
  }, [authReady, user]);

  // Subscribe to all 22 subcollections for the active tenant
  useEffect(() => {
    if (!authReady || !user || !salonId) return;

    const uid = user.uid;
    setDataLoaded(false);
    let loadedCount = 0;
    const markLoaded = () => {
      loadedCount += 1;
      if (loadedCount >= 8) setDataLoaded(true);
    };

    const subscribe = <T,>(
      subName: string,
      setter: React.Dispatch<React.SetStateAction<T[]>>,
      critical = false
    ) => {
      const colPath = `salons/${salonId}/${subName}`;
      const q = query(collection(db, 'salons', salonId, subName), where('ownerUid', '==', uid));
      return onSnapshot(
        q,
        (snapshot) => {
          const rows = snapshot.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Record<string, unknown>),
          })) as T[];
          setter(rows);
          if (critical) markLoaded();
        },
        (error) => {
          handleFirestoreError(error, OperationType.LIST, colPath);
        }
      );
    };

    const unsubs = [
      subscribe<Center>('centers', setCenters, true),
      subscribe<StaffMember>('staff', setStaff, true),
      subscribe<ServiceItem>('services', setServices, true),
      subscribe<Client>('clients', setClients, true),
      subscribe<Appointment>('appointments', setAppointments, true),
      subscribe<Product>('inventory', setProducts, true),
      subscribe<Invoice>('invoices', setInvoices, true),
      subscribe<MembershipPlan>('memberships', setMemberships, true),
      subscribe<OfferCode>('offerCodes', setOfferCodes),
      subscribe<Enquiry>('enquiries', setEnquiries),
      subscribe<OutreachLog>('outreachLogs', setOutreachLogs),
      subscribe<AttendanceRecord>('attendance', setAttendance),
      subscribe<RosterEntry>('rosters', setRosters),
      subscribe<MakeupBooking>('makeupBookings', setMakeupBookings),
      subscribe<BackbarProduct>('backbarProducts', setBackbarProducts),
      subscribe<StockMove>('stockMoves', setStockMoves),
      subscribe<PurchaseOrder>('purchaseOrders', setPurchaseOrders),
      subscribe<StockEntry>('stockEntries', setStockEntries),
      subscribe<ExpenseRecord>('expenses', setExpenses),
      subscribe<PayrollRecord>('payrollRecords', setPayrollRecords),
      subscribe<PnlLiability>('pnlLiabilities', setPnlLiabilities),
      subscribe<TeamUser>('teamUsers', setTeamUsers),
    ];

    return () => {
      unsubs.forEach((u) => u());
    };
  }, [authReady, user, salonId]);

  useEffect(() => {
    if (
      selectedCenterId !== 'all' &&
      centers.length > 0 &&
      !centers.some((c) => c.id === selectedCenterId)
    ) {
      setSelectedCenterId('all');
    }
  }, [centers, selectedCenterId]);

  const activeSalon: Salon = useMemo(() => {
    return (
      salons.find((s) => s.id === salonId) || {
        id: salonId || '',
        ownerUid: user?.uid || '',
        name: 'Atelier Bridal & Salon Studio',
        currency: 'INR',
        timezone: 'Asia/Kolkata',
        seeded: true,
        inactiveDaysThreshold: 45,
        birthdayWindowDays: 7,
        workingMonthStartDay: 11,
        feeDeductionPct: 4.7,
      }
    );
  }, [salons, salonId, user?.uid]);

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#F6F7FB] dark:bg-slate-950 flex items-center justify-center">
        <div className="flex items-center gap-3 text-sm font-medium text-slate-600 dark:text-slate-300">
          <div className="w-3 h-3 rounded-full bg-violet-600 animate-ping" />
          <span>Loading Atelier Salon OS...</span>
        </div>
      </div>
    );
  }

  if (!user) {
    return <SignInScreen />;
  }

  if (bootstrapping || !salonId) {
    return (
      <div className="min-h-screen bg-[#F6F7FB] dark:bg-slate-950 flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden shadow-sm text-center">
          <div className="h-1.5 bg-gradient-to-r from-violet-600 via-fuchsia-500 to-rose-500" />
          <div className="p-8">
            <h1 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
              {bootstrapError ? 'Unable to load workspace' : 'Preparing Atelier Salon OS'}
            </h1>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
              {bootstrapError || 'Syncing tenant organizations, staff schedules, and point-of-sale register...'}
            </p>
            {bootstrapError && (
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="mt-5 px-4 py-2 text-xs font-semibold text-white bg-gradient-to-r from-violet-600 to-indigo-600 hover:from-violet-700 hover:to-indigo-700 rounded-lg shadow-sm shadow-violet-600/20"
              >
                Retry
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  const filterByCenter = <T extends { centerId: string }>(items: T[]): T[] =>
    selectedCenterId === 'all' ? items : items.filter((item) => item.centerId === selectedCenterId);

  const scopedStaff = filterByCenter(staff);
  const scopedClients = filterByCenter(clients);
  const scopedAppointments = filterByCenter(appointments);
  const scopedProducts = filterByCenter(products);
  const scopedInvoices = filterByCenter(invoices);
  const scopedEnquiries = filterByCenter(enquiries);
  const scopedOutreach = filterByCenter(outreachLogs);
  const scopedAttendance = filterByCenter(attendance);
  const scopedRosters = filterByCenter(rosters);
  const scopedMakeup = filterByCenter(makeupBookings);
  const scopedBackbar = filterByCenter(backbarProducts);
  const scopedStockMoves = filterByCenter(stockMoves);
  const scopedPOs = filterByCenter(purchaseOrders);
  const scopedStockEntries = filterByCenter(stockEntries);
  const scopedExpenses = filterByCenter(expenses);
  const scopedPayroll = filterByCenter(payrollRecords);

  const activeCenterName =
    selectedCenterId === 'all'
      ? `All Branches (${centers.length})`
      : centers.find((c) => c.id === selectedCenterId)?.name || 'Branch';

  const today = getTodayISO();
  const openQueueCount = scopedAppointments.filter(
    (a) =>
      a.date === today &&
      a.status !== 'completed' &&
      a.status !== 'cancelled' &&
      a.status !== 'no_show'
  ).length;
  const lowStockCount = scopedProducts.filter((p) => p.stockQty <= p.reorderLevel).length;
  const backbarLowCount = computeBackbarBalances(
    scopedBackbar,
    scopedStockMoves,
    scopedInvoices,
    today
  ).filter((b) => b.isLow).length;
  const dueFollowupsCount = scopedEnquiries.filter(
    (e) => (e.status === 'New' || e.status === 'Follow-up') && e.followUpDate <= today
  ).length;

  const handleSelectSalon = async (nextSalonId: string) => {
    if (nextSalonId === salonId) return;
    setSalonId(nextSalonId);
    setSelectedCenterId('all');
    setPosInitialAppointment(null);
    setFocusedMakeupId(null);
    try {
      await updateUserDefaultSalon(user.uid, nextSalonId);
      const nextName = salons.find((s) => s.id === nextSalonId)?.name || 'Tenant';
      setToast(`Switched workspace to ${nextName}.`);
    } catch {
      // ignore if profile update races
    }
  };

  const handleCreateTenantSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tenantName.trim()) return;
    setCreatingTenant(true);
    try {
      const nextId = await createNewTenantWorkspace(user, {
        salonName: tenantName.trim(),
        centerName: tenantBranch.trim() || 'Main Studio',
        city: tenantCity.trim() || 'Mumbai, MH',
        address: 'Studio Ground Floor',
        phone: tenantPhone.trim() || '+91 98200 00000',
      });
      await updateUserDefaultSalon(user.uid, nextId);
      setTenantModalOpen(false);
      setTenantName('');
      setTenantBranch('');
      setTenantCity('');
      setTenantPhone('');
      setSalonId(nextId);
      setSelectedCenterId('all');
      setActiveSection('overview');
      setToast(`Created tenant "${tenantName.trim()}".`);
    } catch (err) {
      setToast(err instanceof Error ? err.message : 'Unable to create tenant.');
    } finally {
      setCreatingTenant(false);
    }
  };

  const handleBookSlot = (staffId: string, startMinutes: number) => {
    setPrefillStaffId(staffId);
    setPrefillStartMinutes(startMinutes);
    setBookingModalOpen(true);
  };

  const handleOpenNewBooking = () => {
    setPrefillStaffId(undefined);
    setPrefillStartMinutes(undefined);
    setBookingModalOpen(true);
  };

  const handleCheckoutAppointment = (apt: Appointment) => {
    setPosInitialAppointment(apt);
    setActiveSection('pos');
  };

  const handleInspectMakeup = (bookingId: string) => {
    setFocusedMakeupId(bookingId);
    setActiveSection('makeup');
  };

  return (
    <div className="min-h-screen bg-[#F6F7FB] dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex">
      <Sidebar
        activeSection={activeSection}
        onSelectSection={setActiveSection}
        salons={salons.length > 0 ? salons : [activeSalon]}
        activeSalonId={salonId}
        onSelectSalon={(id) => void handleSelectSalon(id)}
        onCreateTenant={() => setTenantModalOpen(true)}
        centers={centers}
        selectedCenterId={selectedCenterId}
        onSelectCenter={setSelectedCenterId}
        activeRole={activeRole}
        onChangeRole={setActiveRole}
        userDisplayName={user.displayName || 'Salon Director'}
        userEmail={user.email || ''}
        onSignOut={() => void signOut(auth)}
        darkMode={darkMode}
        onToggleDarkMode={() => setDarkMode((d) => !d)}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
        openQueueCount={openQueueCount}
        lowStockCount={lowStockCount}
        backbarLowCount={backbarLowCount}
        dueFollowupsCount={dueFollowupsCount}
      />

      <div className="flex-1 min-w-0 flex flex-col">
        <TopBar
          salonName={activeSalon.name}
          centerLabel={activeCenterName}
          activeSection={activeSection}
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
          onNewAppointment={handleOpenNewBooking}
          onOpenPos={() => setActiveSection('pos')}
          onOpenAssistant={() => setActiveSection('assistant')}
        />

        <main className="flex-1 max-w-[1440px] w-full mx-auto px-4 lg:px-8 py-6 lg:py-8">
          {!dataLoaded ? (
            <ViewFallback />
          ) : (
            <Suspense fallback={<ViewFallback />}>
              {activeSection === 'overview' && (
                <OverviewView
                  salon={activeSalon}
                  appointments={scopedAppointments}
                  invoices={scopedInvoices}
                  staff={scopedStaff}
                  clients={scopedClients}
                  services={services}
                  products={scopedProducts}
                  memberships={memberships}
                  enquiries={scopedEnquiries}
                  makeupBookings={scopedMakeup}
                  backbarProducts={scopedBackbar}
                  stockMoves={scopedStockMoves}
                  onCheckoutAppointment={handleCheckoutAppointment}
                  onNavigate={setActiveSection}
                  onInspectMakeup={handleInspectMakeup}
                />
              )}

              {activeSection === 'calendar' && (
                <CalendarView
                  salonId={salonId}
                  staff={scopedStaff}
                  services={services}
                  clients={clients}
                  appointments={scopedAppointments}
                  selectedDate={calendarDate}
                  onChangeDate={setCalendarDate}
                  onBookSlot={handleBookSlot}
                  onCheckoutAppointment={handleCheckoutAppointment}
                  onNotify={setToast}
                />
              )}

              {activeSection === 'pos' && (
                <PosView
                  uid={user.uid}
                  salonId={salonId}
                  centers={centers}
                  selectedCenterId={selectedCenterId}
                  appointments={scopedAppointments}
                  services={services}
                  products={products}
                  backbarProducts={scopedBackbar}
                  stockMoves={scopedStockMoves}
                  clients={clients}
                  staff={staff}
                  invoices={scopedInvoices}
                  memberships={memberships}
                  offerCodes={offerCodes}
                  initialAppointment={posInitialAppointment}
                  onClearInitialAppointment={() => setPosInitialAppointment(null)}
                  onNotify={setToast}
                />
              )}

              {(activeSection === 'enquiries' || activeSection === 'outreach') && (
                <EnquiriesOutreachView
                  uid={user.uid}
                  salon={activeSalon}
                  centers={centers}
                  selectedCenterId={selectedCenterId}
                  enquiries={scopedEnquiries}
                  appointments={scopedAppointments}
                  invoices={scopedInvoices}
                  clients={scopedClients}
                  outreachLogs={scopedOutreach}
                  initialTab={activeSection === 'outreach' ? 'outreach' : 'enquiries'}
                  onOpenNewAppointment={handleOpenNewBooking}
                  onNotify={setToast}
                />
              )}

              {activeSection === 'makeup' && (
                <MakeupBookingsView
                  uid={user.uid}
                  salonId={salonId}
                  centers={centers}
                  selectedCenterId={selectedCenterId}
                  staff={staff}
                  makeupBookings={scopedMakeup}
                  focusedBookingId={focusedMakeupId}
                  onClearFocus={() => setFocusedMakeupId(null)}
                  onNotify={setToast}
                />
              )}

              {activeSection === 'clients' && (
                <ClientsView
                  uid={user.uid}
                  salonId={salonId}
                  centers={centers}
                  selectedCenterId={selectedCenterId}
                  clients={scopedClients}
                  appointments={appointments}
                  invoices={invoices}
                  memberships={memberships}
                  onBookForClient={handleOpenNewBooking}
                  onNotify={setToast}
                />
              )}

              {activeSection === 'staff' && (
                <StaffView
                  uid={user.uid}
                  salonId={salonId}
                  centers={centers}
                  selectedCenterId={selectedCenterId}
                  staff={scopedStaff}
                  invoices={scopedInvoices}
                  attendance={scopedAttendance}
                  rosters={scopedRosters}
                  onNotify={setToast}
                />
              )}

              {activeSection === 'payroll' && (
                <PayrollOtView
                  uid={user.uid}
                  salon={activeSalon}
                  staff={scopedStaff}
                  services={services}
                  invoices={scopedInvoices}
                  attendance={scopedAttendance}
                  rosters={scopedRosters}
                  payrollRecords={scopedPayroll}
                  onNotify={setToast}
                />
              )}

              {activeSection === 'services' && (
                <ServicesView
                  uid={user.uid}
                  salonId={salonId}
                  services={services}
                  backbarProducts={backbarProducts}
                  onNotify={setToast}
                />
              )}

              {activeSection === 'memberships' && (
                <MembershipsView
                  uid={user.uid}
                  salonId={salonId}
                  memberships={memberships}
                  offerCodes={offerCodes}
                  invoices={invoices}
                  centers={centers}
                  onNotify={setToast}
                />
              )}

              {activeSection === 'backbar' && (
                <BackbarStockView
                  uid={user.uid}
                  salonId={salonId}
                  centers={centers}
                  selectedCenterId={selectedCenterId}
                  backbarProducts={scopedBackbar}
                  stockMoves={scopedStockMoves}
                  purchaseOrders={scopedPOs}
                  invoices={scopedInvoices}
                  staff={scopedStaff}
                  onNotify={setToast}
                />
              )}

              {activeSection === 'inventory' && (
                <InventoryView
                  uid={user.uid}
                  salonId={salonId}
                  centers={centers}
                  selectedCenterId={selectedCenterId}
                  products={scopedProducts}
                  stockEntries={scopedStockEntries}
                  onNotify={setToast}
                />
              )}

              {activeSection === 'expenses' && (
                <ExpensesView
                  uid={user.uid}
                  salonId={salonId}
                  centers={centers}
                  selectedCenterId={selectedCenterId}
                  expenses={scopedExpenses}
                  onNotify={setToast}
                />
              )}

              {activeSection === 'reports' && (
                <ReportsView
                  salon={activeSalon}
                  centers={centers}
                  selectedCenterId={selectedCenterId}
                  staff={scopedStaff}
                  services={services}
                  clients={scopedClients}
                  appointments={scopedAppointments}
                  invoices={scopedInvoices}
                  offerCodes={offerCodes}
                  enquiries={scopedEnquiries}
                  attendance={scopedAttendance}
                  rosters={scopedRosters}
                  expenses={scopedExpenses}
                />
              )}

              {activeSection === 'pnl' && (
                <ProfitLossView
                  uid={user.uid}
                  salon={activeSalon}
                  activeRole={activeRole}
                  centers={centers}
                  selectedCenterId={selectedCenterId}
                  products={scopedProducts}
                  stockEntries={scopedStockEntries}
                  invoices={scopedInvoices}
                  expenses={scopedExpenses}
                  payrollRecords={scopedPayroll}
                  makeupBookings={scopedMakeup}
                  pnlLiabilities={pnlLiabilities}
                  onInspectMakeup={handleInspectMakeup}
                  onNotify={setToast}
                />
              )}

              {activeSection === 'assistant' && (
                <AssistantView
                  salon={activeSalon}
                  staff={scopedStaff}
                  services={services}
                  clients={scopedClients}
                  appointments={scopedAppointments}
                  products={scopedProducts}
                  invoices={scopedInvoices}
                  offerCodes={offerCodes}
                  enquiries={scopedEnquiries}
                  attendance={scopedAttendance}
                  rosters={scopedRosters}
                  makeupBookings={scopedMakeup}
                  backbarProducts={scopedBackbar}
                  stockMoves={scopedStockMoves}
                  stockEntries={scopedStockEntries}
                  expenses={scopedExpenses}
                  payrollRecords={scopedPayroll}
                  pnlLiabilities={pnlLiabilities}
                />
              )}

              {activeSection === 'settings' && (
                <SettingsView
                  uid={user.uid}
                  salon={activeSalon}
                  salons={salons}
                  centers={centers}
                  staff={staff}
                  teamUsers={teamUsers}
                  services={services}
                  clients={clients}
                  appointments={appointments}
                  products={products}
                  invoices={invoices}
                  memberships={memberships}
                  offerCodes={offerCodes}
                  enquiries={enquiries}
                  outreachLogs={outreachLogs}
                  attendance={attendance}
                  rosters={rosters}
                  makeupBookings={makeupBookings}
                  backbarProducts={backbarProducts}
                  stockMoves={stockMoves}
                  purchaseOrders={purchaseOrders}
                  stockEntries={stockEntries}
                  expenses={expenses}
                  payrollRecords={payrollRecords}
                  pnlLiabilities={pnlLiabilities}
                  onSelectSalon={(id) => void handleSelectSalon(id)}
                  onTenantCreated={(id) => {
                    void updateUserDefaultSalon(user.uid, id);
                    setSalonId(id);
                    setSelectedCenterId('all');
                  }}
                  onNotify={setToast}
                />
              )}
            </Suspense>
          )}
        </main>
      </div>

      <AppointmentModal
        isOpen={bookingModalOpen}
        onClose={() => setBookingModalOpen(false)}
        uid={user.uid}
        salonId={salonId}
        centers={centers}
        staff={staff}
        services={services}
        clients={clients}
        defaultCenterId={selectedCenterId}
        prefillDate={calendarDate}
        prefillStaffId={prefillStaffId}
        prefillStartMinutes={prefillStartMinutes}
        onCreated={setToast}
      />

      {/* New Tenant Provisioning Modal */}
      {tenantModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-slate-950/40"
            onClick={() => setTenantModalOpen(false)}
            aria-hidden="true"
          />
          <div className="relative z-10 w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-lg overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                Create New Salon Tenant
              </h2>
              <button
                type="button"
                onClick={() => setTenantModalOpen(false)}
                aria-label="Close modal"
                className="p-1.5 rounded-md text-slate-500 hover:text-slate-900 dark:hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateTenantSubmit} className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Tenant Brand / Organization Name
                </label>
                <input
                  type="text"
                  value={tenantName}
                  onChange={(e) => setTenantName(e.target.value)}
                  placeholder="e.g. Lumina Bridal & Hair Studio"
                  required
                  className="w-full h-10 px-3 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    First Branch Name
                  </label>
                  <input
                    type="text"
                    value={tenantBranch}
                    onChange={(e) => setTenantBranch(e.target.value)}
                    placeholder="Koregaon Park"
                    className="w-full h-10 px-3 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    City
                  </label>
                  <input
                    type="text"
                    value={tenantCity}
                    onChange={(e) => setTenantCity(e.target.value)}
                    placeholder="Pune, MH"
                    className="w-full h-10 px-3 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Contact Phone
                </label>
                <input
                  type="text"
                  value={tenantPhone}
                  onChange={(e) => setTenantPhone(e.target.value)}
                  placeholder="+91 98200 00000"
                  className="w-full h-10 px-3 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                />
              </div>

              <div className="pt-2 flex justify-end gap-2 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setTenantModalOpen(false)}
                  className="px-4 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creatingTenant}
                  className="px-4 py-2 text-xs font-semibold rounded-lg bg-gradient-to-r from-violet-600 to-indigo-600 text-white hover:from-violet-700 hover:to-indigo-700 shadow-sm shadow-violet-600/20 disabled:opacity-60"
                >
                  {creatingTenant ? 'Provisioning...' : 'Create Tenant'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {toast && (
        <div
          role="status"
          className="fixed bottom-5 right-5 z-50 px-4 py-3 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-600 text-white text-xs font-semibold shadow-lg shadow-violet-600/25"
        >
          {toast}
        </div>
      )}
    </div>
  );
};

export default function App() {
  return (
    <ErrorBoundary>
      <WorkspaceApp />
    </ErrorBoundary>
  );
}

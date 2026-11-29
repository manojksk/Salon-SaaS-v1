export type ServiceCategory =
  | 'Hair'
  | 'Color'
  | 'Skin & Facial'
  | 'Massage & Body'
  | 'Nails'
  | 'Bridal & Packages';

export type ServiceTier = 'Regular' | 'Premium' | 'Combo';

export type StaffStatus = 'active' | 'on_leave' | 'off_duty';

export type ClientGender = 'Female' | 'Male' | 'Other';

export type ClientTier = 'Standard' | 'Silver' | 'Gold' | 'VIP';

export type AppointmentStatus =
  | 'booked'
  | 'confirmed'
  | 'checked_in'
  | 'in_service'
  | 'completed'
  | 'cancelled'
  | 'no_show';

export type ProductCategory =
  | 'Hair Care'
  | 'Skin Care'
  | 'Color & Backbar'
  | 'Tools'
  | 'Retail';

export type PaymentMethod =
  | 'Cash'
  | 'UPI'
  | 'Card'
  | 'Mixed'
  | 'Membership'
  | 'Gift Card'
  | 'Split';

export type InvoiceStatus = 'paid' | 'refunded';

export type MembershipTier = 'Silver' | 'Gold' | 'VIP';

export type TenantRole = 'owner' | 'admin' | 'manager' | 'staff';

export type EnquiryStatus = 'New' | 'Follow-up' | 'Booked' | 'Converted' | 'Lost';

export type AttendanceStatus = 'Present' | 'Absent' | 'Half day' | 'Leave' | 'Off';

export type MakeupStage =
  | 'Enquiry'
  | 'Confirmed'
  | 'Trial done'
  | 'Event done'
  | 'Balance collected'
  | 'Closed';

export type MakeupPackageType = 'Bride' | 'Groom' | 'Party';

export type BackbarKind = 'Facial Kit' | 'Cream' | 'Gel' | 'Colour' | 'Developer' | 'Serum';

export type BackbarUnit = 'count' | 'grams' | 'ml';

export type StockMoveType = 'receipt' | 'wastage' | 'adjustment';

export type PurchaseOrderStatus = 'Draft' | 'Sent' | 'Partial' | 'Received';

export type NavSection =
  | 'overview'
  | 'calendar'
  | 'pos'
  | 'enquiries'
  | 'makeup'
  | 'clients'
  | 'staff'
  | 'payroll'
  | 'services'
  | 'memberships'
  | 'outreach'
  | 'backbar'
  | 'inventory'
  | 'expenses'
  | 'reports'
  | 'pnl'
  | 'assistant'
  | 'settings';

export interface Salon {
  id: string;
  ownerUid: string;
  name: string;
  currency: string;
  timezone: string;
  seeded: boolean;
  inactiveDaysThreshold?: number;
  birthdayWindowDays?: number;
  workingMonthStartDay?: number;
  feeDeductionPct?: number;
  lastBackupAt?: string;
}

export interface Center {
  id: string;
  ownerUid: string;
  salonId: string;
  name: string;
  city: string;
  address: string;
  phone: string;
  taxRate: number;
  openHour: number;
  closeHour: number;
  chairCount: number;
}

export interface StaffMember {
  id: string;
  ownerUid: string;
  salonId: string;
  centerId: string;
  name: string;
  roleTitle: string;
  specialty: string;
  phone?: string;
  avatarUrl: string;
  commissionRate: number;
  hourlyRate: number;
  monthlyTarget?: number;
  weekdayDailyTarget?: number;
  weekendDailyTarget?: number;
  dailyTarget?: number;
  incentivePct?: number;
  status: StaffStatus;
  shiftStartHour: number;
  shiftEndHour: number;
}

export interface ServiceBackbarDefault {
  productId: string;
  productName: string;
  quantity: number;
  unit: BackbarUnit;
}

export interface ServiceItem {
  id: string;
  ownerUid: string;
  salonId: string;
  name: string;
  category: ServiceCategory;
  serviceTier?: ServiceTier;
  comboIncentive?: number;
  durationMinutes: number;
  price: number;
  taxable: boolean;
  active: boolean;
  description: string;
  defaultBackbarUsage?: ServiceBackbarDefault[];
}

export interface Client {
  id: string;
  ownerUid: string;
  salonId: string;
  centerId: string;
  fullName: string;
  email: string;
  phone: string;
  gender?: ClientGender;
  dob?: string;
  createdDate?: string;
  tier: ClientTier;
  membershipName: string;
  loyaltyPoints: number;
  totalSpend: number;
  visitCount: number;
  notes: string;
  lastVisitDate: string;
}

export interface Appointment {
  id: string;
  ownerUid: string;
  salonId: string;
  centerId: string;
  clientId: string;
  clientName: string;
  staffId: string;
  staffName: string;
  serviceId: string;
  serviceName: string;
  category: ServiceCategory;
  date: string;
  startMinutes: number;
  durationMinutes: number;
  price: number;
  status: AppointmentStatus;
  source?: string;
  roomOrChair: string;
  notes: string;
  invoiceId: string;
}

export interface Product {
  id: string;
  ownerUid: string;
  salonId: string;
  centerId: string;
  sku: string;
  name: string;
  brand: string;
  category: ProductCategory;
  stockQty: number;
  reorderLevel: number;
  unitCost: number;
  retailPrice: number;
  isRetail: boolean;
}

export interface InvoiceLineItem {
  kind: 'service' | 'retail';
  itemId: string;
  name: string;
  staffId: string;
  staffName: string;
  unitPrice: number;
  qty: number;
  taxable: boolean;
  serviceTier?: ServiceTier;
  comboIncentive?: number;
}

export interface BillBackbarUsage {
  productId: string;
  productName: string;
  staffId: string;
  staffName: string;
  quantity: number;
  unit: BackbarUnit;
}

export interface Invoice {
  id: string;
  ownerUid: string;
  salonId: string;
  centerId: string;
  invoiceNumber: string;
  appointmentId: string;
  clientId: string;
  clientName: string;
  clientPhone?: string;
  clientGender?: ClientGender;
  staffId: string;
  staffName: string;
  itemsSummary: string;
  lineItems?: InvoiceLineItem[];
  productsUsed?: BillBackbarUsage[];
  productAmount?: number;
  serviceTotal: number;
  retailTotal: number;
  discount: number;
  discountFlat?: number;
  discountPct?: number;
  offerCode?: string;
  tax: number;
  tip: number;
  makeupAdvance?: number;
  grandTotal: number;
  paymentMethod: PaymentMethod;
  notes?: string;
  status: InvoiceStatus;
  issuedDate: string;
}

export interface MembershipPlan {
  id: string;
  ownerUid: string;
  salonId: string;
  name: string;
  tier: MembershipTier;
  monthlyPrice: number;
  validityDays?: number;
  includedServices: string;
  serviceDiscountPct?: number;
  retailDiscountPct: number;
  activeMembersCount: number;
  status: 'active' | 'archived';
}

export interface OfferCode {
  id: string;
  ownerUid: string;
  salonId: string;
  code: string;
  description?: string;
  discountType: 'percent' | 'flat';
  discountValue: number;
  usageCount: number;
  maxUses: number;
  active: boolean;
}

export interface Enquiry {
  id: string;
  ownerUid: string;
  salonId: string;
  centerId: string;
  name: string;
  phone: string;
  source: string;
  serviceInterest?: string;
  status: EnquiryStatus;
  followUpDate: string;
  notes: string;
  appointmentId?: string;
  createdDate?: string;
}

export interface OutreachLog {
  id: string;
  ownerUid: string;
  salonId: string;
  centerId: string;
  clientId: string;
  clientName: string;
  phone: string;
  campaignType: 'birthday' | 'winback' | 'reminder';
  message: string;
  sentDate: string;
}

export interface AttendanceRecord {
  id: string;
  ownerUid: string;
  salonId: string;
  centerId: string;
  staffId: string;
  staffName: string;
  date: string;
  status: AttendanceStatus;
  hoursWorked?: number;
}

export interface RosterEntry {
  id: string;
  ownerUid: string;
  salonId: string;
  centerId: string;
  staffId: string;
  date: string;
  shiftStartHour: number;
  shiftEndHour: number;
  isOff: boolean;
}

export interface MakeupPayment {
  id: string;
  date: string;
  amount: number;
  mode: 'Cash' | 'UPI' | 'Card' | 'Bank';
  collectedBy: string;
  notes: string;
}

export interface MakeupBooking {
  id: string;
  ownerUid: string;
  salonId: string;
  centerId: string;
  bookingCode: string;
  clientName: string;
  clientPhone?: string;
  packageType: MakeupPackageType;
  packagePrice: number;
  packageFeatures?: string;
  servicesIncluded?: string;
  packageNotes?: string;
  location?: string;
  eventDate?: string;
  eventTime?: string;
  trialDate?: string;
  staffId?: string;
  staffName?: string;
  stage: MakeupStage;
  payments: MakeupPayment[];
  legacyAdvance?: number;
  driveLink?: string;
  rating?: number;
  review?: string;
  notes?: string;
}

export interface BackbarProduct {
  id: string;
  ownerUid: string;
  salonId: string;
  centerId: string;
  name: string;
  brand: string;
  kind: BackbarKind;
  unit: BackbarUnit;
  packSize: number;
  reorderLevel: number;
  costPerPack: number;
  vendor: string;
  vendorPhone?: string;
  expiryDate?: string;
  openingStock: number;
}

export interface StockMove {
  id: string;
  ownerUid: string;
  salonId: string;
  centerId: string;
  productId: string;
  productName: string;
  moveType: StockMoveType;
  quantity: number;
  reason: string;
  recordedBy: string;
  date: string;
}

export interface PurchaseOrderItem {
  productId: string;
  productName: string;
  unit: BackbarUnit;
  orderedQty: number;
  receivedQty: number;
  costPerUnit: number;
}

export interface PurchaseOrder {
  id: string;
  ownerUid: string;
  salonId: string;
  centerId: string;
  poNumber: string;
  vendor: string;
  vendorPhone?: string;
  status: PurchaseOrderStatus;
  items: PurchaseOrderItem[];
  totalCost: number;
  orderDate: string;
  notes?: string;
}

export interface StockEntryItem {
  productId: string;
  productName: string;
  qty: number;
  landingCost: number;
}

export interface StockEntry {
  id: string;
  ownerUid: string;
  salonId: string;
  centerId: string;
  invoiceNumber: string;
  vendor: string;
  date: string;
  items: StockEntryItem[];
  totalCost: number;
  notes?: string;
}

export interface ExpenseRecord {
  id: string;
  ownerUid: string;
  salonId: string;
  centerId: string;
  category: string;
  date: string;
  amount: number;
  paymentMethod?: string;
  notes?: string;
}

export interface PayrollRecord {
  id: string;
  ownerUid: string;
  salonId: string;
  centerId: string;
  staffId: string;
  staffName: string;
  date: string;
  grossSales: number;
  netSales: number;
  targetApplied?: number;
  normalIncentive: number;
  comboIncentive: number;
  otHours: number;
  otPay: number;
  totalPayout: number;
}

export interface LiabilityItem {
  label: string;
  amount: number;
}

export interface PnlLiability {
  id: string;
  ownerUid: string;
  salonId: string;
  fromDate: string;
  toDate: string;
  items: LiabilityItem[];
  totalAmount: number;
}

export interface TeamUser {
  id: string;
  ownerUid: string;
  salonId: string;
  name: string;
  email: string;
  role: TenantRole;
  active: boolean;
  linkedStaffId?: string;
}

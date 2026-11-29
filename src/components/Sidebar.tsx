import React from 'react';
import {
  LayoutDashboard,
  CalendarDays,
  CreditCard,
  Users,
  UserCheck,
  Scissors,
  Package,
  Award,
  LogOut,
  Sun,
  Moon,
  X,
  PhoneIncoming,
  Sparkles,
  Megaphone,
  Boxes,
  ReceiptIndianRupee,
  Clock,
  BarChart3,
  TrendingUp,
  Bot,
  Settings,
  Building2,
} from 'lucide-react';
import { Center, NavSection, Salon, TenantRole } from '../types/salon';

interface SidebarProps {
  activeSection: NavSection;
  onSelectSection: (section: NavSection) => void;
  salons: Salon[];
  activeSalonId: string;
  onSelectSalon: (salonId: string) => void;
  onCreateTenant: () => void;
  centers: Center[];
  selectedCenterId: string;
  onSelectCenter: (centerId: string) => void;
  activeRole: TenantRole;
  onChangeRole: (role: TenantRole) => void;
  userDisplayName: string;
  userEmail: string;
  onSignOut: () => void;
  darkMode: boolean;
  onToggleDarkMode: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  openQueueCount: number;
  lowStockCount: number;
  backbarLowCount: number;
  dueFollowupsCount: number;
}

interface NavGroup {
  label: string;
  accentClass: string;
  items: {
    id: NavSection;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    adminOnly?: boolean;
  }[];
}

const NAV_GROUPS: NavGroup[] = [
  {
    label: 'Operations',
    accentClass: 'text-violet-600 dark:text-violet-400',
    items: [
      { id: 'overview', label: 'Dashboard', icon: LayoutDashboard },
      { id: 'calendar', label: 'Appointments', icon: CalendarDays },
      { id: 'pos', label: 'Billing / POS', icon: CreditCard },
      { id: 'enquiries', label: 'Enquiries', icon: PhoneIncoming },
      { id: 'makeup', label: 'Makeup Bookings', icon: Sparkles },
    ],
  },
  {
    label: 'People',
    accentClass: 'text-sky-600 dark:text-sky-400',
    items: [
      { id: 'clients', label: 'Customers', icon: Users },
      { id: 'staff', label: 'Staff & Attendance', icon: UserCheck },
      { id: 'payroll', label: 'OT & Incentives', icon: Clock },
    ],
  },
  {
    label: 'Sales & Marketing',
    accentClass: 'text-rose-600 dark:text-rose-400',
    items: [
      { id: 'services', label: 'Services', icon: Scissors },
      { id: 'memberships', label: 'Memberships & Codes', icon: Award },
      { id: 'outreach', label: 'Outreach', icon: Megaphone },
    ],
  },
  {
    label: 'Stock & Money',
    accentClass: 'text-amber-600 dark:text-amber-400',
    items: [
      { id: 'backbar', label: 'Stock & Orders', icon: Boxes },
      { id: 'inventory', label: 'Retail Inventory', icon: Package },
      { id: 'expenses', label: 'Expenses', icon: ReceiptIndianRupee },
    ],
  },
  {
    label: 'Admin',
    accentClass: 'text-emerald-600 dark:text-emerald-400',
    items: [
      { id: 'reports', label: 'Reports', icon: BarChart3 },
      { id: 'pnl', label: 'Profit & Loss', icon: TrendingUp, adminOnly: true },
      { id: 'assistant', label: 'AI Assistant', icon: Bot },
      { id: 'settings', label: 'Settings & SaaS', icon: Settings },
    ],
  },
];

export const Sidebar: React.FC<SidebarProps> = ({
  activeSection,
  onSelectSection,
  salons,
  activeSalonId,
  onSelectSalon,
  onCreateTenant,
  centers,
  selectedCenterId,
  onSelectCenter,
  activeRole,
  onChangeRole,
  userDisplayName,
  userEmail,
  onSignOut,
  darkMode,
  onToggleDarkMode,
  mobileOpen,
  onCloseMobile,
  openQueueCount,
  lowStockCount,
  backbarLowCount,
  dueFollowupsCount,
}) => {
  const canSeePnl = activeRole === 'admin' || activeRole === 'owner';

  const getCountHint = (id: NavSection): number | null => {
    if (id === 'calendar' && openQueueCount > 0) return openQueueCount;
    if (id === 'inventory' && lowStockCount > 0) return lowStockCount;
    if (id === 'backbar' && backbarLowCount > 0) return backbarLowCount;
    if (id === 'enquiries' && dueFollowupsCount > 0) return dueFollowupsCount;
    return null;
  };

  const sidebarContent = (
    <div className="h-full flex flex-col bg-white dark:bg-slate-900 border-r border-slate-200/80 dark:border-slate-800 w-[264px]">
      <div className="h-16 px-4 flex items-center justify-between border-b border-slate-200/80 dark:border-slate-800 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-violet-600 via-fuchsia-600 to-rose-500 flex items-center justify-center text-white shadow-sm shadow-violet-600/25 shrink-0">
            <Building2 className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <span className="font-display text-base font-bold tracking-tight text-slate-900 dark:text-white truncate block leading-tight">
              Atelier OS
            </span>
            <span className="text-[11px] font-medium text-violet-700 dark:text-violet-400 block leading-tight">
              Salon & Bridal Suite
            </span>
          </div>
        </div>
        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Close navigation"
          className="lg:hidden p-1.5 rounded-md text-slate-500 hover:text-slate-900 dark:hover:text-white"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Multi-Tenant Organization & Center Switcher */}
      <div className="px-3.5 py-3 border-b border-slate-200/80 dark:border-slate-800 bg-violet-50/45 dark:bg-slate-800/35 space-y-2.5">
        <div>
          <div className="flex items-center justify-between mb-1">
            <label
              htmlFor="tenant-switcher"
              className="text-[11px] font-semibold text-slate-600 dark:text-slate-300"
            >
              Organization
            </label>
            <button
              type="button"
              onClick={() => {
                onCreateTenant();
                onCloseMobile();
              }}
              className="text-[11px] font-semibold text-violet-700 dark:text-violet-400 hover:underline whitespace-nowrap"
            >
              + New Tenant
            </button>
          </div>
          <select
            id="tenant-switcher"
            value={activeSalonId}
            onChange={(e) => onSelectSalon(e.target.value)}
            className="w-full h-8 px-2.5 text-xs font-semibold rounded-lg border border-violet-200/80 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-violet-600"
          >
            {salons.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div>
            <label
              htmlFor="center-switcher"
              className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1"
            >
              Branch
            </label>
            <select
              id="center-switcher"
              value={selectedCenterId}
              onChange={(e) => onSelectCenter(e.target.value)}
              className="w-full h-8 px-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-violet-600"
            >
              <option value="all">All ({centers.length})</option>
              {centers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="role-switcher"
              className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1"
            >
              Role View
            </label>
            <select
              id="role-switcher"
              value={activeRole}
              onChange={(e) => onChangeRole(e.target.value as TenantRole)}
              className="w-full h-8 px-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-violet-600"
            >
              <option value="owner">Owner</option>
              <option value="admin">Admin</option>
              <option value="manager">Manager</option>
              <option value="staff">Staff</option>
            </select>
          </div>
        </div>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-3 space-y-5" aria-label="Primary Workspace Navigation">
        {NAV_GROUPS.map((group) => {
          const visibleItems = group.items.filter((it) => !it.adminOnly || canSeePnl);
          if (visibleItems.length === 0) return null;
          return (
            <div key={group.label}>
              <p className="px-3 mb-1.5 text-[11px] font-semibold tracking-wide text-slate-400 dark:text-slate-500">
                {group.label}
              </p>
              <div className="space-y-0.5">
                {visibleItems.map((item) => {
                  const Icon = item.icon;
                  const isActive = activeSection === item.id;
                  const countHint = getCountHint(item.id);
                  const isWarning = item.id === 'inventory' || item.id === 'backbar';

                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        onSelectSection(item.id);
                        onCloseMobile();
                      }}
                      className={`w-full flex items-center justify-between gap-2 px-3 py-2 text-xs font-medium rounded-lg transition-all whitespace-nowrap ${
                        isActive
                          ? 'bg-gradient-to-r from-violet-600 to-indigo-600 text-white shadow-sm shadow-violet-600/20'
                          : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100/90 dark:hover:bg-slate-800 hover:text-slate-950 dark:hover:text-white'
                      }`}
                    >
                      <span className="flex items-center gap-2.5 min-w-0">
                        <Icon
                          className={`w-4 h-4 shrink-0 ${
                            isActive ? 'text-white' : group.accentClass
                          }`}
                        />
                        <span className="truncate">{item.label}</span>
                      </span>
                      {countHint !== null && (
                        <span
                          className={`text-[11px] font-mono font-semibold tabular-nums ${
                            isActive
                              ? 'text-violet-100'
                              : isWarning
                              ? 'text-amber-700 dark:text-amber-400'
                              : 'text-violet-700 dark:text-violet-400'
                          }`}
                        >
                          {countHint}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </nav>

      <div className="p-3.5 border-t border-slate-200/80 dark:border-slate-800 space-y-2.5 shrink-0">
        <button
          type="button"
          onClick={onToggleDarkMode}
          className="w-full flex items-center justify-between px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
        >
          <span>{darkMode ? 'Light Appearance' : 'Dark Appearance'}</span>
          {darkMode ? (
            <Sun className="w-3.5 h-3.5 text-amber-500" />
          ) : (
            <Moon className="w-3.5 h-3.5 text-violet-600" />
          )}
        </button>

        <div className="flex items-center justify-between gap-2 pt-0.5">
          <div className="min-w-0">
            <p className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
              {userDisplayName}
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
              {userEmail} · {activeRole}
            </p>
          </div>
          <button
            type="button"
            onClick={onSignOut}
            title="Sign out"
            aria-label="Sign out"
            className="p-2 rounded-lg text-slate-500 hover:text-rose-700 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-slate-800 transition-colors shrink-0"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden lg:block shrink-0 h-screen sticky top-0">
        {sidebarContent}
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-950/40"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <div className="relative z-10 h-full">{sidebarContent}</div>
        </div>
      )}
    </>
  );
};

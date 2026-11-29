import React from 'react';
import { Menu, Plus, CreditCard, Bot } from 'lucide-react';
import { NavSection } from '../types/salon';

interface TopBarProps {
  salonName: string;
  centerLabel: string;
  activeSection: NavSection;
  onOpenMobileMenu: () => void;
  onNewAppointment: () => void;
  onOpenPos: () => void;
  onOpenAssistant: () => void;
}

const SECTION_LABELS: Record<NavSection, string> = {
  overview: 'Dashboard',
  calendar: 'Appointments',
  pos: 'Billing & POS',
  enquiries: 'Enquiries & Funnel',
  makeup: 'Makeup Bookings',
  clients: 'Customers CRM',
  staff: 'Staff & Attendance',
  payroll: 'OT & Incentives',
  services: 'Service Menu',
  memberships: 'Memberships & Offer Codes',
  outreach: 'Outreach Campaigns',
  backbar: 'Stock & Orders (Back-bar)',
  inventory: 'Retail Product Inventory',
  expenses: 'Expenses Log',
  reports: 'Analytics Reports',
  pnl: 'Profit & Loss (Admin)',
  assistant: 'AI Assistant',
  settings: 'Settings & Multi-Tenant SaaS',
};

export const TopBar: React.FC<TopBarProps> = ({
  salonName,
  centerLabel,
  activeSection,
  onOpenMobileMenu,
  onNewAppointment,
  onOpenPos,
  onOpenAssistant,
}) => {
  return (
    <header className="h-16 bg-white/95 dark:bg-slate-900/95 backdrop-blur border-b border-slate-200/80 dark:border-slate-800 px-4 lg:px-8 flex items-center justify-between gap-3 sticky top-0 z-30">
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          aria-label="Open navigation"
          className="lg:hidden p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-violet-50 dark:hover:bg-slate-800 shrink-0"
        >
          <Menu className="w-5 h-5" />
        </button>
        <div className="flex items-center gap-2 text-sm min-w-0 truncate">
          <span className="text-slate-500 dark:text-slate-400 truncate hidden md:inline">
            {salonName} · {centerLabel}
          </span>
          <span className="text-slate-300 dark:text-slate-700 hidden md:inline" aria-hidden="true">/</span>
          <h1 className="font-display font-bold text-slate-900 dark:text-white truncate">
            {SECTION_LABELS[activeSection]}
          </h1>
        </div>
      </div>

      <div className="flex items-center gap-2 shrink-0">
        {activeSection !== 'assistant' && (
          <button
            type="button"
            onClick={onOpenAssistant}
            className="hidden md:inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-violet-700 dark:text-violet-300 bg-violet-50 dark:bg-violet-950/50 border border-violet-200 dark:border-violet-800 rounded-lg hover:bg-violet-100 dark:hover:bg-violet-900/60 transition-colors whitespace-nowrap shrink-0"
          >
            <Bot className="w-3.5 h-3.5 text-violet-600 dark:text-violet-400" />
            <span>AI Analyst</span>
          </button>
        )}
        {activeSection !== 'pos' && (
          <button
            type="button"
            onClick={onOpenPos}
            className="hidden sm:inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg shadow-sm shadow-emerald-600/20 transition-colors whitespace-nowrap shrink-0"
          >
            <CreditCard className="w-3.5 h-3.5" />
            <span>New Bill</span>
          </button>
        )}
        <button
          type="button"
          onClick={onNewAppointment}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-gradient-to-r from-violet-600 to-indigo-600 hover:from-violet-700 hover:to-indigo-700 rounded-lg shadow-sm shadow-violet-600/25 transition-all whitespace-nowrap shrink-0"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Book Visit</span>
        </button>
      </div>
    </header>
  );
};

import React, { useEffect, useMemo, useState } from 'react';
import { Bot, Send, Sparkles } from 'lucide-react';
import {
  Appointment,
  AttendanceRecord,
  BackbarProduct,
  Client,
  Enquiry,
  ExpenseRecord,
  Invoice,
  MakeupBooking,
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
} from '../types/salon';
import { auth } from '../lib/firebase';
import type { WorkspaceSnapshot } from '../lib/analyticsEngine';

interface AssistantViewProps {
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

interface ChatTurn {
  role: 'user' | 'model';
  text: string;
  toolsUsed?: string[];
}

const STARTER_PROMPTS = [
  "Summarize today's gross sales, net sales, GST, and payment modes",
  'Compare staff weekday/weekend target achievement across bills',
  'Which services have the strongest premium or combo upsell momentum?',
  'List open enquiries and upcoming follow-ups',
];

export const AssistantView: React.FC<AssistantViewProps> = ({
  salon,
  staff,
  services,
  clients,
  appointments,
  products,
  invoices,
  offerCodes,
  enquiries,
  attendance,
  rosters,
  makeupBookings,
  backbarProducts,
  stockMoves,
  stockEntries,
  expenses,
  payrollRecords,
  pnlLiabilities,
}) => {
  const [status, setStatus] = useState<{ configured: boolean; model?: string; toolsCount?: number } | null>(
    null
  );
  const [messages, setMessages] = useState<ChatTurn[]>([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    fetch('/api/assistant/status')
      .then((r) => r.json())
      .then((data) => {
        if (active) setStatus(data);
      })
      .catch(() => {
        if (active) setStatus({ configured: false });
      });
    return () => {
      active = false;
    };
  }, []);

  const snapshot: WorkspaceSnapshot = useMemo(
    () => ({
      salon,
      staff,
      services,
      clients,
      appointments,
      products,
      invoices,
      offerCodes,
      enquiries,
      attendance,
      rosters,
      makeupBookings,
      backbarProducts,
      stockMoves,
      stockEntries,
      expenses,
      payrollRecords,
      pnlLiabilities,
    }),
    [
      salon,
      staff,
      services,
      clients,
      appointments,
      products,
      invoices,
      offerCodes,
      enquiries,
      attendance,
      rosters,
      makeupBookings,
      backbarProducts,
      stockMoves,
      stockEntries,
      expenses,
      payrollRecords,
      pnlLiabilities,
    ]
  );

  const sendPrompt = async (promptText: string) => {
    const clean = promptText.trim();
    if (!clean || loading) return;

    const nextHistory = [...messages, { role: 'user' as const, text: clean }];
    setMessages(nextHistory);
    setInput('');
    setLoading(true);
    setError(null);

    try {
      const token = await auth.currentUser?.getIdToken();
      if (!token) {
        throw new Error('Please sign in again to authenticate the assistant request.');
      }

      const resp = await fetch('/api/assistant', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          message: clean,
          history: messages.map((m) => ({ role: m.role, text: m.text })),
          snapshot,
        }),
      });

      const data = (await resp.json()) as {
        reply?: string;
        toolsUsed?: string[];
        error?: string;
      };

      if (!resp.ok) {
        throw new Error(data.error || 'Assistant request failed.');
      }

      setMessages((prev) => [
        ...prev,
        {
          role: 'model',
          text: data.reply || 'No response returned.',
          toolsUsed: data.toolsUsed || [],
        },
      ]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reach assistant.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto space-y-5">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-lg bg-teal-50 dark:bg-teal-950/50 border border-teal-200 dark:border-teal-900 flex items-center justify-center shrink-0">
            <Bot className="w-5 h-5 text-teal-700 dark:text-teal-400" />
          </div>
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              Scoped Salon Operations Analyst · {salon.name}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Answers strictly from live tenant records via {status?.toolsCount ?? 9} scoped analytical tools in INR (₹).
            </p>
          </div>
        </div>
        <span className="text-xs font-medium text-slate-600 dark:text-slate-300 shrink-0">
          {status === null
            ? 'Checking server...'
            : status.configured
            ? `Server Ready · ${status.model}`
            : 'GEMINI_API_KEY not set in Secrets'}
        </span>
      </div>

      {status && !status.configured && (
        <div className="p-4 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 text-xs text-amber-800 dark:text-amber-200">
          Server-side assistant requires <span className="font-mono font-semibold">GEMINI_API_KEY</span> configured in the hosting Secrets panel.
        </div>
      )}

      {/* Starter Prompts */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        {STARTER_PROMPTS.map((prompt) => (
          <button
            key={prompt}
            type="button"
            disabled={loading}
            onClick={() => void sendPrompt(prompt)}
            className="text-left p-3.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-teal-500 dark:hover:border-teal-600 transition-colors flex items-start gap-2.5"
          >
            <Sparkles className="w-4 h-4 text-teal-700 dark:text-teal-400 shrink-0 mt-0.5" />
            <span className="text-xs font-medium text-slate-700 dark:text-slate-200">{prompt}</span>
          </button>
        ))}
      </div>

      {/* Conversation Thread */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl flex flex-col min-h-[360px]">
        <div className="flex-1 p-5 space-y-4 overflow-y-auto max-h-[480px]">
          {messages.length === 0 ? (
            <div className="py-12 text-center text-xs text-slate-500 dark:text-slate-400">
              Ask any question about sales, GST, staff targets, offer codes, age brackets, enquiries, or appointments.
            </div>
          ) : (
            messages.map((m, idx) => (
              <div
                key={idx}
                className={`flex flex-col ${m.role === 'user' ? 'items-end' : 'items-start'}`}
              >
                <div
                  className={`max-w-[85%] rounded-xl px-4 py-3 text-xs leading-relaxed whitespace-pre-wrap ${
                    m.role === 'user'
                      ? 'bg-slate-900 text-white dark:bg-teal-600'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-slate-100'
                  }`}
                >
                  {m.text}
                </div>
                {m.role === 'model' && m.toolsUsed && m.toolsUsed.length > 0 && (
                  <p className="mt-1 px-1 text-[11px] font-mono text-slate-400">
                    Used tools: {m.toolsUsed.join(', ')}
                  </p>
                )}
              </div>
            ))
          )}
          {loading && (
            <div className="text-xs text-slate-500 dark:text-slate-400">
              Analyzing {salon.name} records...
            </div>
          )}
          {error && (
            <div className="p-3 rounded-lg bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900 text-xs text-rose-800 dark:text-rose-200">
              {error}
            </div>
          )}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void sendPrompt(input);
          }}
          className="p-3.5 border-t border-slate-200 dark:border-slate-800 flex items-center gap-2"
        >
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask about today's revenue, staff incentives, premium mix, or overdue enquiries..."
            className="flex-1 h-10 px-3.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-600"
          />
          <button
            type="submit"
            disabled={loading || !input.trim()}
            className="h-10 inline-flex items-center gap-1.5 px-4 text-xs font-medium rounded-lg bg-slate-900 dark:bg-teal-600 text-white hover:bg-slate-800 dark:hover:bg-teal-500 disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <Send className="w-3.5 h-3.5" />
            <span>Ask</span>
          </button>
        </form>
      </div>
    </div>
  );
};

import React, { useMemo, useState } from 'react';
import { Plus, X, Trash2, Pencil } from 'lucide-react';
import { Center, ExpenseRecord } from '../types/salon';
import { deleteExpenseRecord, saveExpenseRecord } from '../lib/salonActions';
import { formatCurrency, getTodayISO } from '../lib/format';

interface ExpensesViewProps {
  uid: string;
  salonId: string;
  centers: Center[];
  selectedCenterId: string;
  expenses: ExpenseRecord[];
  onNotify: (msg: string) => void;
}

const EXPENSE_CATEGORIES = [
  'Electricity & Utilities',
  'Hospitality & Pantry',
  'Marketing & Meta Ads',
  'Laundry & Housekeeping',
  'Equipment Maintenance',
  'Studio Supplies',
  'Other',
];

export const ExpensesView: React.FC<ExpensesViewProps> = ({
  uid,
  salonId,
  centers,
  selectedCenterId,
  expenses,
  onNotify,
}) => {
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [catFilter, setCatFilter] = useState('All');

  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState<ExpenseRecord | null>(null);
  const [centerId, setCenterId] = useState(
    selectedCenterId !== 'all' ? selectedCenterId : centers[0]?.id || ''
  );
  const [category, setCategory] = useState('Electricity & Utilities');
  const [date, setDate] = useState(getTodayISO());
  const [amount, setAmount] = useState(1500);
  const [paymentMethod, setPaymentMethod] = useState('UPI');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  const openModal = (exp?: ExpenseRecord) => {
    if (exp) {
      setEditing(exp);
      setCenterId(exp.centerId);
      setCategory(exp.category);
      setDate(exp.date);
      setAmount(exp.amount);
      setPaymentMethod(exp.paymentMethod || 'UPI');
      setNotes(exp.notes || '');
    } else {
      setEditing(null);
      setCenterId(selectedCenterId !== 'all' ? selectedCenterId : centers[0]?.id || '');
      setCategory('Electricity & Utilities');
      setDate(getTodayISO());
      setAmount(1000);
      setPaymentMethod('UPI');
      setNotes('');
    }
    setShowModal(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!centerId || amount <= 0) return;
    setSaving(true);
    try {
      await saveExpenseRecord(
        uid,
        salonId,
        {
          centerId,
          category,
          date,
          amount: Number(amount),
          paymentMethod,
          notes: notes.trim(),
        },
        editing?.id
      );
      onNotify(`${editing ? 'Updated' : 'Recorded'} expense (${formatCurrency(amount)}).`);
      setShowModal(false);
    } finally {
      setSaving(false);
    }
  };

  const filtered = useMemo(
    () =>
      expenses
        .filter((e) => {
          if (catFilter !== 'All' && e.category !== catFilter) return false;
          if (dateFrom && e.date < dateFrom) return false;
          if (dateTo && e.date > dateTo) return false;
          return true;
        })
        .sort((a, b) => b.date.localeCompare(a.date)),
    [expenses, catFilter, dateFrom, dateTo]
  );

  const totalOutflow = filtered.reduce((s, e) => s + Number(e.amount || 0), 0);

  return (
    <div className="space-y-6">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-5 py-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <select
            value={catFilter}
            onChange={(e) => setCatFilter(e.target.value)}
            className="h-9 px-3 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
          >
            <option value="All">All Categories</option>
            {EXPENSE_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
          <input
            type="date"
            value={dateFrom}
            onChange={(e) => setDateFrom(e.target.value)}
            className="h-9 px-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 tabular-nums"
          />
          <input
            type="date"
            value={dateTo}
            onChange={(e) => setDateTo(e.target.value)}
            className="h-9 px-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 tabular-nums"
          />
          <span className="text-xs font-mono font-semibold text-slate-800 dark:text-slate-200 tabular-nums">
            Total: {formatCurrency(totalOutflow)}
          </span>
        </div>

        <button
          type="button"
          onClick={() => openModal()}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-slate-900 dark:bg-teal-600 rounded-lg whitespace-nowrap"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Add Expense</span>
        </button>
      </div>

      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-500 bg-slate-50/70 dark:bg-slate-800/40">
                <th className="py-3 px-6">Date</th>
                <th className="py-3 px-4">Category</th>
                <th className="py-3 px-4">Payment Mode</th>
                <th className="py-3 px-4">Notes</th>
                <th className="py-3 px-4 text-right">Amount (₹)</th>
                <th className="py-3 px-6 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-xs tabular-nums">
              {filtered.map((exp) => (
                <tr key={exp.id}>
                  <td className="py-3 px-6 font-mono text-slate-500">{exp.date}</td>
                  <td className="py-3 px-4 font-medium text-slate-900 dark:text-white">
                    {exp.category}
                  </td>
                  <td className="py-3 px-4 text-slate-600 dark:text-slate-300">
                    {exp.paymentMethod || 'UPI'}
                  </td>
                  <td className="py-3 px-4 text-slate-500 max-w-xs truncate">{exp.notes || '—'}</td>
                  <td className="py-3 px-4 text-right font-mono font-semibold text-rose-700 dark:text-rose-400">
                    {formatCurrency(exp.amount)}
                  </td>
                  <td className="py-3 px-6 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() => openModal(exp)}
                        className="inline-flex items-center gap-1 text-teal-700 dark:text-teal-400 hover:underline"
                      >
                        <Pencil className="w-3 h-3" />
                        <span>Edit</span>
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await deleteExpenseRecord(salonId, exp.id);
                          onNotify('Deleted expense entry.');
                        }}
                        className="text-slate-400 hover:text-rose-700"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="fixed inset-0 bg-slate-950/40" onClick={() => setShowModal(false)} />
          <div className="relative z-10 w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-lg overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h2 className="font-display text-base font-semibold">
                {editing ? 'Edit Expense' : 'Record Expense'}
              </h2>
              <button type="button" onClick={() => setShowModal(false)} className="p-1.5">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSave} className="p-6 space-y-4 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-500 mb-1">Category</label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="w-full h-9 px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                  >
                    {EXPENSE_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-slate-500 mb-1">Date</label>
                  <input
                    type="date"
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    className="w-full h-9 px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                  />
                </div>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-slate-500 mb-1">Amount (₹)</label>
                  <input
                    type="number"
                    min={1}
                    value={amount}
                    onChange={(e) => setAmount(Number(e.target.value))}
                    className="w-full h-9 px-2 font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                  />
                </div>
                <div>
                  <label className="block text-slate-500 mb-1">Method</label>
                  <select
                    value={paymentMethod}
                    onChange={(e) => setPaymentMethod(e.target.value)}
                    className="w-full h-9 px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                  >
                    <option value="UPI">UPI</option>
                    <option value="Cash">Cash</option>
                    <option value="Card">Card</option>
                    <option value="Bank">Bank</option>
                  </select>
                </div>
                <div>
                  <label className="block text-slate-500 mb-1">Branch</label>
                  <select
                    value={centerId}
                    onChange={(e) => setCenterId(e.target.value)}
                    className="w-full h-9 px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                  >
                    {centers.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-slate-500 mb-1">Notes</label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full p-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                />
              </div>
              <div className="pt-2 flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 font-medium text-white bg-slate-900 dark:bg-teal-600 rounded-lg"
                >
                  {saving ? 'Saving...' : 'Save Expense'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

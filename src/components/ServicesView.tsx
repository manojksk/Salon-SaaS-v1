import React, { useState } from 'react';
import { Search, Plus, X, Trash2 } from 'lucide-react';
import {
  BackbarProduct,
  ServiceBackbarDefault,
  ServiceCategory,
  ServiceItem,
  ServiceTier,
} from '../types/salon';
import { saveServiceItem } from '../lib/salonActions';
import { formatCurrency } from '../lib/format';

interface ServicesViewProps {
  uid: string;
  salonId: string;
  services: ServiceItem[];
  backbarProducts: BackbarProduct[];
  onNotify: (msg: string) => void;
}

const CATEGORIES: ServiceCategory[] = [
  'Hair',
  'Color',
  'Skin & Facial',
  'Massage & Body',
  'Nails',
  'Bridal & Packages',
];

export const ServicesView: React.FC<ServicesViewProps> = ({
  uid,
  salonId,
  services,
  backbarProducts,
  onNotify,
}) => {
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'All' | ServiceCategory>('All');
  const [editing, setEditing] = useState<ServiceItem | null>(null);
  const [showModal, setShowModal] = useState(false);

  const [name, setName] = useState('');
  const [category, setCategory] = useState<ServiceCategory>('Hair');
  const [serviceTier, setServiceTier] = useState<ServiceTier>('Regular');
  const [comboIncentive, setComboIncentive] = useState(0);
  const [durationMinutes, setDurationMinutes] = useState(60);
  const [price, setPrice] = useState(1500);
  const [taxable, setTaxable] = useState(true);
  const [active, setActive] = useState(true);
  const [description, setDescription] = useState('');
  const [defaultBackbarUsage, setDefaultBackbarUsage] = useState<ServiceBackbarDefault[]>([]);
  const [pickBackbarId, setPickBackbarId] = useState(backbarProducts[0]?.id || '');
  const [saving, setSaving] = useState(false);

  const openCreate = () => {
    setEditing(null);
    setName('');
    setCategory('Hair');
    setServiceTier('Regular');
    setComboIncentive(0);
    setDurationMinutes(60);
    setPrice(1500);
    setTaxable(true);
    setActive(true);
    setDescription('');
    setDefaultBackbarUsage([]);
    setPickBackbarId(backbarProducts[0]?.id || '');
    setShowModal(true);
  };

  const openEdit = (srv: ServiceItem) => {
    setEditing(srv);
    setName(srv.name);
    setCategory(srv.category);
    setServiceTier(srv.serviceTier || 'Regular');
    setComboIncentive(srv.comboIncentive || 0);
    setDurationMinutes(srv.durationMinutes);
    setPrice(srv.price);
    setTaxable(srv.taxable);
    setActive(srv.active);
    setDescription(srv.description);
    setDefaultBackbarUsage(srv.defaultBackbarUsage ? [...srv.defaultBackbarUsage] : []);
    setPickBackbarId(backbarProducts[0]?.id || '');
    setShowModal(true);
  };

  const handleToggleActive = async (srv: ServiceItem) => {
    await saveServiceItem(
      uid,
      salonId,
      {
        name: srv.name,
        category: srv.category,
        serviceTier: srv.serviceTier || 'Regular',
        comboIncentive: srv.comboIncentive || 0,
        durationMinutes: srv.durationMinutes,
        price: srv.price,
        taxable: srv.taxable,
        active: !srv.active,
        description: srv.description,
        defaultBackbarUsage: srv.defaultBackbarUsage || [],
      },
      srv.id
    );
    onNotify(`${srv.name} is now ${!srv.active ? 'active' : 'archived'}.`);
  };

  const handleAddBackbarDefault = () => {
    const bp = backbarProducts.find((b) => b.id === pickBackbarId);
    if (!bp) return;
    setDefaultBackbarUsage((prev) => {
      if (prev.some((x) => x.productId === bp.id)) return prev;
      return [
        ...prev,
        {
          productId: bp.id,
          productName: bp.name,
          quantity: bp.unit === 'count' ? 1 : 30,
          unit: bp.unit,
        },
      ];
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setSaving(true);
    try {
      await saveServiceItem(
        uid,
        salonId,
        {
          name: name.trim(),
          category,
          serviceTier,
          comboIncentive: serviceTier === 'Combo' ? Math.max(0, Number(comboIncentive)) : 0,
          durationMinutes: Number(durationMinutes),
          price: Number(price),
          taxable,
          active,
          description: description.trim(),
          defaultBackbarUsage: defaultBackbarUsage.filter((d) => d.quantity > 0),
        },
        editing?.id
      );
      onNotify(`${editing ? 'Updated' : 'Created'} service ${name.trim()}.`);
      setShowModal(false);
    } finally {
      setSaving(false);
    }
  };

  const filtered = services.filter((s) => {
    if (categoryFilter !== 'All' && s.category !== categoryFilter) return false;
    const q = search.toLowerCase();
    return s.name.toLowerCase().includes(q) || s.description.toLowerCase().includes(q);
  });

  return (
    <div className="space-y-6">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-5 py-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3 flex-1">
          <div className="relative min-w-[200px] max-w-xs flex-1">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search service catalog..."
              className="w-full h-9 pl-8 pr-3 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
            />
          </div>

          <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
            <button
              type="button"
              onClick={() => setCategoryFilter('All')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                categoryFilter === 'All'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              All
            </button>
            {CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategoryFilter(cat)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  categoryFilter === cat
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>

        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-slate-900 dark:bg-teal-600 rounded-lg hover:bg-slate-800 dark:hover:bg-teal-500 whitespace-nowrap shrink-0"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Add Service</span>
        </button>
      </div>

      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-500 dark:text-slate-400 bg-slate-50/70 dark:bg-slate-800/40">
                <th className="py-3 px-6">Service</th>
                <th className="py-3 px-4">Category · Tier</th>
                <th className="py-3 px-4">Default Back-bar</th>
                <th className="py-3 px-4 text-right">Duration</th>
                <th className="py-3 px-4 text-right">Price (₹)</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-6 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-sm">
              {filtered.map((srv) => {
                const tier = srv.serviceTier || 'Regular';
                return (
                  <tr
                    key={srv.id}
                    onClick={() => openEdit(srv)}
                    className="hover:bg-slate-50 dark:hover:bg-slate-800/40 cursor-pointer transition-colors"
                  >
                    <td className="py-3.5 px-6">
                      <p className="font-medium text-slate-900 dark:text-white">{srv.name}</p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm truncate">
                        {srv.description}
                      </p>
                    </td>
                    <td className="py-3.5 px-4 text-xs text-slate-600 dark:text-slate-300 whitespace-nowrap">
                      <span>{srv.category}</span> ·{' '}
                      <span
                        className={
                          tier === 'Premium'
                            ? 'font-semibold text-teal-700 dark:text-teal-400'
                            : tier === 'Combo'
                            ? 'font-semibold text-amber-700 dark:text-amber-400'
                            : ''
                        }
                      >
                        {tier}
                      </span>
                      {tier === 'Combo' && (srv.comboIncentive || 0) > 0 && (
                        <span className="block text-[11px] font-mono text-slate-500">
                          Combo bonus: {formatCurrency(srv.comboIncentive || 0)}
                        </span>
                      )}
                    </td>
                    <td className="py-3.5 px-4 text-xs text-slate-500 dark:text-slate-400">
                      {(srv.defaultBackbarUsage || []).length === 0
                        ? 'None'
                        : (srv.defaultBackbarUsage || [])
                            .map((d) => `${d.productName} (${d.quantity} ${d.unit})`)
                            .join(', ')}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono text-xs tabular-nums whitespace-nowrap">
                      {srv.durationMinutes} min
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono text-xs font-semibold tabular-nums whitespace-nowrap">
                      {formatCurrency(srv.price)}
                    </td>
                    <td
                      className={`py-3.5 px-4 text-xs font-semibold whitespace-nowrap ${
                        srv.active ? 'text-emerald-700 dark:text-emerald-400' : 'text-slate-500'
                      }`}
                    >
                      {srv.active ? 'Active' : 'Archived'}
                    </td>
                    <td className="py-3.5 px-6 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-2">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            openEdit(srv);
                          }}
                          className="px-2.5 py-1 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
                        >
                          Edit Service
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleToggleActive(srv);
                          }}
                          className="px-2.5 py-1 text-xs font-medium text-slate-500 hover:text-slate-900 dark:hover:text-white"
                        >
                          {srv.active ? 'Archive' : 'Activate'}
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="fixed inset-0 bg-slate-950/40" onClick={() => setShowModal(false)} />
          <div className="relative z-10 w-full max-w-lg max-h-[90vh] overflow-y-auto bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-lg">
            <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h2 className="font-display text-base font-semibold">
                {editing ? 'Edit Service' : 'Add Service'}
              </h2>
              <button type="button" onClick={() => setShowModal(false)} className="p-1.5">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSubmit} className="p-6 space-y-4 text-xs">
              <div>
                <label className="block font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Service Name
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  maxLength={120}
                  className="w-full h-10 px-3 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                />
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Category
                  </label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value as ServiceCategory)}
                    className="w-full h-10 px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                  >
                    {CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Tier
                  </label>
                  <select
                    value={serviceTier}
                    onChange={(e) => setServiceTier(e.target.value as ServiceTier)}
                    className="w-full h-10 px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                  >
                    <option value="Regular">Regular</option>
                    <option value="Premium">Premium</option>
                    <option value="Combo">Combo</option>
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Minutes
                  </label>
                  <input
                    type="number"
                    min={10}
                    max={480}
                    step={5}
                    value={durationMinutes}
                    onChange={(e) => setDurationMinutes(Number(e.target.value))}
                    className="w-full h-10 px-3 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 tabular-nums"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Price (₹)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={1000000}
                    step="1"
                    value={price}
                    onChange={(e) => setPrice(Number(e.target.value))}
                    className="w-full h-10 px-3 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 tabular-nums"
                  />
                </div>
              </div>

              {serviceTier === 'Combo' && (
                <div>
                  <label className="block font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Fixed Combo Incentive (₹ — paid when daily target is missed)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={50000}
                    value={comboIncentive}
                    onChange={(e) => setComboIncentive(Number(e.target.value))}
                    className="w-full h-10 px-3 text-sm font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 tabular-nums"
                  />
                </div>
              )}

              <div>
                <label className="block font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Description
                </label>
                <textarea
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  maxLength={400}
                  className="w-full p-3 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                />
              </div>

              {/* Default Back-bar Products Prefill */}
              <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-medium text-slate-700 dark:text-slate-300">
                    Products Usually Used (POS Auto-Prefill)
                  </span>
                  <div className="flex items-center gap-1.5">
                    <select
                      value={pickBackbarId}
                      onChange={(e) => setPickBackbarId(e.target.value)}
                      className="h-8 px-2 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 max-w-[180px]"
                    >
                      {backbarProducts.map((bp) => (
                        <option key={bp.id} value={bp.id}>
                          {bp.name} ({bp.unit})
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={handleAddBackbarDefault}
                      className="px-2.5 py-1.5 font-medium rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800"
                    >
                      + Add
                    </button>
                  </div>
                </div>

                {defaultBackbarUsage.length > 0 && (
                  <div className="space-y-1.5">
                    {defaultBackbarUsage.map((item) => (
                      <div
                        key={item.productId}
                        className="flex items-center justify-between gap-2 bg-slate-50 dark:bg-slate-800/60 px-2.5 py-1.5 rounded-lg"
                      >
                        <span className="truncate flex-1">{item.productName}</span>
                        <input
                          type="number"
                          min={0.5}
                          step="0.5"
                          value={item.quantity}
                          onChange={(e) =>
                            setDefaultBackbarUsage((prev) =>
                              prev.map((x) =>
                                x.productId === item.productId
                                  ? { ...x, quantity: Math.max(0, Number(e.target.value) || 0) }
                                  : x
                              )
                            )
                          }
                          className="w-16 h-7 px-2 text-right font-mono rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 tabular-nums"
                        />
                        <span className="text-slate-500 w-10">{item.unit}</span>
                        <button
                          type="button"
                          onClick={() =>
                            setDefaultBackbarUsage((prev) =>
                              prev.filter((x) => x.productId !== item.productId)
                            )
                          }
                          className="text-slate-400 hover:text-rose-600"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex items-center justify-between text-slate-700 dark:text-slate-300">
                <label className="inline-flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={taxable}
                    onChange={(e) => setTaxable(e.target.checked)}
                    className="rounded border-slate-300"
                  />
                  <span>Apply GST tax</span>
                </label>
                <label className="inline-flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={active}
                    onChange={(e) => setActive(e.target.checked)}
                    className="rounded border-slate-300"
                  />
                  <span>Active on menu</span>
                </label>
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
                  {saving ? 'Saving...' : 'Save Service'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

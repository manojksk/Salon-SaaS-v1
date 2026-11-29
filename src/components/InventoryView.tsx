import React, { useState } from 'react';
import { Search, Plus, Minus, X, Download, Pencil, Trash2 } from 'lucide-react';
import { Center, Product, ProductCategory, StockEntry } from '../types/salon';
import {
  createProduct,
  createStockEntry,
  deleteProduct,
  updateProduct,
  updateProductStock,
} from '../lib/salonActions';
import { exportRowsToCsv, formatCurrency, getTodayISO } from '../lib/format';

interface InventoryViewProps {
  uid: string;
  salonId: string;
  centers: Center[];
  selectedCenterId: string;
  products: Product[];
  stockEntries: StockEntry[];
  onNotify: (msg: string) => void;
}

const PRODUCT_CATEGORIES: ProductCategory[] = [
  'Hair Care',
  'Skin Care',
  'Color & Backbar',
  'Tools',
  'Retail',
];

export const InventoryView: React.FC<InventoryViewProps> = ({
  uid,
  salonId,
  centers,
  selectedCenterId,
  products,
  stockEntries,
  onNotify,
}) => {
  const [activeTab, setActiveTab] = useState<'skus' | 'entries'>('skus');
  const [search, setSearch] = useState('');
  const [stockFilter, setStockFilter] = useState<'all' | 'low' | 'retail'>('all');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // SKU Modal (create/edit)
  const [showSkuModal, setShowSkuModal] = useState(false);
  const [editingSku, setEditingSku] = useState<Product | null>(null);
  const [sku, setSku] = useState('');
  const [name, setName] = useState('');
  const [brand, setBrand] = useState('');
  const [category, setCategory] = useState<ProductCategory>('Retail');
  const [centerId, setCenterId] = useState(
    selectedCenterId !== 'all' ? selectedCenterId : centers[0]?.id || ''
  );
  const [stockQty, setStockQty] = useState(12);
  const [reorderLevel, setReorderLevel] = useState(5);
  const [unitCost, setUnitCost] = useState(1500);
  const [retailPrice, setRetailPrice] = useState(2800);
  const [isRetail, setIsRetail] = useState(true);
  const [savingSku, setSavingSku] = useState(false);

  // Stock Entry Modal (vendor purchase bill)
  const [showEntryModal, setShowEntryModal] = useState(false);
  const [entryInvoiceNo, setEntryInvoiceNo] = useState('');
  const [entryVendor, setEntryVendor] = useState('');
  const [entryDate, setEntryDate] = useState(getTodayISO());
  const [entryProductId, setEntryProductId] = useState(products[0]?.id || '');
  const [entryQty, setEntryQty] = useState(6);
  const [entryLandingCost, setEntryLandingCost] = useState(1500);
  const [entryNotes, setEntryNotes] = useState('');
  const [savingEntry, setSavingEntry] = useState(false);

  const openCreateSku = () => {
    setEditingSku(null);
    setSku('');
    setName('');
    setBrand('');
    setCategory('Retail');
    setCenterId(selectedCenterId !== 'all' ? selectedCenterId : centers[0]?.id || '');
    setStockQty(10);
    setReorderLevel(4);
    setUnitCost(1500);
    setRetailPrice(2800);
    setIsRetail(true);
    setShowSkuModal(true);
  };

  const openEditSku = (p: Product) => {
    setEditingSku(p);
    setSku(p.sku);
    setName(p.name);
    setBrand(p.brand);
    setCategory(p.category);
    setCenterId(p.centerId);
    setStockQty(p.stockQty);
    setReorderLevel(p.reorderLevel);
    setUnitCost(p.unitCost);
    setRetailPrice(p.retailPrice);
    setIsRetail(p.isRetail);
    setShowSkuModal(true);
  };

  const filtered = products.filter((p) => {
    if (stockFilter === 'low' && p.stockQty > p.reorderLevel) return false;
    if (stockFilter === 'retail' && !p.isRetail) return false;
    const q = search.toLowerCase();
    return (
      p.name.toLowerCase().includes(q) ||
      p.brand.toLowerCase().includes(q) ||
      p.sku.toLowerCase().includes(q)
    );
  });

  const handleAdjustStock = async (product: Product, nextQty: number) => {
    setBusyId(product.id);
    try {
      await updateProductStock(salonId, product.id, Math.max(0, nextQty));
      onNotify(`Stock updated for ${product.name}: ${Math.max(0, nextQty)} units.`);
    } finally {
      setBusyId(null);
    }
  };

  const handleSaveSku = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sku.trim() || !name.trim() || !brand.trim() || !centerId) return;
    setSavingSku(true);
    try {
      const payload = {
        centerId,
        sku: sku.trim().toUpperCase(),
        name: name.trim(),
        brand: brand.trim(),
        category,
        stockQty: Number(stockQty),
        reorderLevel: Number(reorderLevel),
        unitCost: Number(unitCost),
        retailPrice: isRetail ? Number(retailPrice) : 0,
        isRetail,
      };
      if (editingSku) {
        await updateProduct(salonId, editingSku.id, payload);
        onNotify(`Updated SKU ${payload.sku}.`);
      } else {
        await createProduct(uid, salonId, payload);
        onNotify(`Added SKU ${payload.sku}.`);
      }
      setShowSkuModal(false);
    } finally {
      setSavingSku(false);
    }
  };

  const handleSaveStockEntry = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetProd = products.find((p) => p.id === entryProductId);
    if (!targetProd || !entryInvoiceNo.trim() || !entryVendor.trim()) return;
    setSavingEntry(true);
    try {
      const totalCost = Number((Number(entryQty) * Number(entryLandingCost)).toFixed(2));
      await createStockEntry({
        uid,
        salonId,
        entry: {
          centerId: targetProd.centerId,
          invoiceNumber: entryInvoiceNo.trim(),
          vendor: entryVendor.trim(),
          date: entryDate,
          items: [
            {
              productId: targetProd.id,
              productName: targetProd.name,
              qty: Number(entryQty),
              landingCost: Number(entryLandingCost),
            },
          ],
          totalCost,
          notes: entryNotes.trim(),
        },
        products,
      });
      onNotify(`Logged vendor invoice ${entryInvoiceNo.trim()} (+${entryQty} ${targetProd.name}).`);
      setEntryInvoiceNo('');
      setEntryVendor('');
      setEntryNotes('');
      setShowEntryModal(false);
    } finally {
      setSavingEntry(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-5 py-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3 flex-1">
          <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
            <button
              type="button"
              onClick={() => setActiveTab('skus')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                activeTab === 'skus'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              Retail Catalog ({products.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('entries')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                activeTab === 'entries'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              Vendor Stock Entries ({stockEntries.length})
            </button>
          </div>

          {activeTab === 'skus' && (
            <>
              <div className="relative min-w-[180px] max-w-xs flex-1">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search SKU, product, brand..."
                  className="w-full h-9 pl-8 pr-3 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </div>

              <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
                {(
                  [
                    { id: 'all', label: 'All' },
                    { id: 'low', label: 'Low Stock' },
                    { id: 'retail', label: 'Retail' },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setStockFilter(tab.id)}
                    className={`px-2.5 py-1.5 text-xs font-medium rounded-md whitespace-nowrap ${
                      stockFilter === tab.id
                        ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() =>
              exportRowsToCsv(
                'atelier-retail-inventory.csv',
                ['SKU', 'Product', 'Brand', 'Category', 'Stock', 'Reorder', 'Landing Cost', 'Retail Price'],
                filtered.map((p) => [
                  p.sku,
                  p.name,
                  p.brand,
                  p.category,
                  p.stockQty,
                  p.reorderLevel,
                  p.unitCost.toFixed(2),
                  p.retailPrice.toFixed(2),
                ])
              )
            }
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setEntryProductId(products[0]?.id || '');
              setShowEntryModal(true);
            }}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Log Vendor Bill</span>
          </button>
          <button
            type="button"
            onClick={openCreateSku}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-slate-900 dark:bg-teal-600 rounded-lg hover:bg-slate-800 dark:hover:bg-teal-500 whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add SKU</span>
          </button>
        </div>
      </div>

      {activeTab === 'skus' ? (
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-500 dark:text-slate-400 bg-slate-50/70 dark:bg-slate-800/40">
                  <th className="py-3 px-6">SKU</th>
                  <th className="py-3 px-4">Product</th>
                  <th className="py-3 px-4 text-right">Landing Cost</th>
                  <th className="py-3 px-4 text-right">Retail Price</th>
                  <th className="py-3 px-4 text-right">Margin / Unit</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Stock</th>
                  <th className="py-3 px-6 text-right">Edit / Delete</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-sm tabular-nums">
                {filtered.map((p) => {
                  const isLow = p.stockQty <= p.reorderLevel;
                  const isOut = p.stockQty === 0;
                  const margin = p.retailPrice - p.unitCost;
                  return (
                    <tr key={p.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <td className="py-3.5 px-6 font-mono text-xs text-slate-600 dark:text-slate-400 whitespace-nowrap">
                        {p.sku}
                      </td>
                      <td className="py-3.5 px-4">
                        <p className="font-medium text-slate-900 dark:text-white">{p.name}</p>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          {p.brand} · {p.category}
                        </p>
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono text-xs">
                        {formatCurrency(p.unitCost)}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono text-xs font-semibold">
                        {p.isRetail ? formatCurrency(p.retailPrice) : 'Internal'}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono text-xs text-emerald-700 dark:text-emerald-400">
                        {p.isRetail ? formatCurrency(margin) : '—'}
                      </td>
                      <td
                        className={`py-3.5 px-4 text-xs font-semibold whitespace-nowrap ${
                          isOut
                            ? 'text-rose-700 dark:text-rose-400'
                            : isLow
                            ? 'text-amber-700 dark:text-amber-400'
                            : 'text-emerald-700 dark:text-emerald-400'
                        }`}
                      >
                        {isOut ? 'Out' : isLow ? `Low (${p.reorderLevel})` : 'Healthy'}
                      </td>
                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            disabled={busyId === p.id || p.stockQty <= 0}
                            onClick={() => handleAdjustStock(p, p.stockQty - 1)}
                            className="p-1 rounded border border-slate-200 dark:border-slate-700 disabled:opacity-40"
                          >
                            <Minus className="w-3 h-3" />
                          </button>
                          <span className="w-8 text-center font-mono text-xs font-semibold">
                            {p.stockQty}
                          </span>
                          <button
                            type="button"
                            disabled={busyId === p.id}
                            onClick={() => handleAdjustStock(p, p.stockQty + 1)}
                            className="p-1 rounded border border-slate-200 dark:border-slate-700 disabled:opacity-40"
                          >
                            <Plus className="w-3 h-3" />
                          </button>
                        </div>
                      </td>
                      <td className="py-3.5 px-6 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-2 text-xs">
                          <button
                            type="button"
                            onClick={() => openEditSku(p)}
                            className="inline-flex items-center gap-1 text-teal-700 dark:text-teal-400 hover:underline"
                          >
                            <Pencil className="w-3 h-3" />
                            <span>Edit</span>
                          </button>
                          {confirmDeleteId === p.id ? (
                            <button
                              type="button"
                              onClick={async () => {
                                await deleteProduct(salonId, p.id);
                                setConfirmDeleteId(null);
                                onNotify(`Deleted SKU ${p.sku}.`);
                              }}
                              className="text-rose-700 font-semibold"
                            >
                              Confirm
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(p.id)}
                              className="text-slate-400 hover:text-rose-700"
                              aria-label={`Delete ${p.name}`}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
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
      ) : (
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-500 dark:text-slate-400 bg-slate-50/70 dark:bg-slate-800/40">
                  <th className="py-3 px-6">Vendor Invoice #</th>
                  <th className="py-3 px-4">Date</th>
                  <th className="py-3 px-4">Vendor</th>
                  <th className="py-3 px-4">Items Received</th>
                  <th className="py-3 px-6 text-right">Total Cost</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-xs tabular-nums">
                {stockEntries.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-10 text-center text-slate-500">
                      No vendor stock bills recorded yet. Click "Log Vendor Bill" above.
                    </td>
                  </tr>
                ) : (
                  stockEntries.map((st) => (
                    <tr key={st.id}>
                      <td className="py-3 px-6 font-mono font-semibold">{st.invoiceNumber}</td>
                      <td className="py-3 px-4 font-mono text-slate-500">{st.date}</td>
                      <td className="py-3 px-4">{st.vendor}</td>
                      <td className="py-3 px-4">
                        {st.items
                          .map(
                            (it) =>
                              `${it.productName} x${it.qty} @ ${formatCurrency(it.landingCost)}`
                          )
                          .join(', ')}
                      </td>
                      <td className="py-3 px-6 text-right font-mono font-semibold">
                        {formatCurrency(st.totalCost)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* SKU Create/Edit Modal */}
      {showSkuModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="fixed inset-0 bg-slate-950/40" onClick={() => setShowSkuModal(false)} />
          <div className="relative z-10 w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-lg overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h2 className="font-display text-base font-semibold">
                {editingSku ? `Edit ${editingSku.sku}` : 'Add Retail SKU'}
              </h2>
              <button type="button" onClick={() => setShowSkuModal(false)} className="p-1.5">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveSku} className="p-6 space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-slate-500 mb-1">SKU Code</label>
                  <input
                    type="text"
                    required
                    value={sku}
                    onChange={(e) => setSku(e.target.value)}
                    className="w-full h-9 px-3 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-500 mb-1">Brand</label>
                  <input
                    type="text"
                    required
                    value={brand}
                    onChange={(e) => setBrand(e.target.value)}
                    className="w-full h-9 px-3 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs text-slate-500 mb-1">Product Name</label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full h-9 px-3 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-slate-500 mb-1">Category</label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value as ProductCategory)}
                    className="w-full h-9 px-3 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                  >
                    {PRODUCT_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs text-slate-500 mb-1">Branch</label>
                  <select
                    value={centerId}
                    onChange={(e) => setCenterId(e.target.value)}
                    className="w-full h-9 px-3 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                  >
                    {centers.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-4 gap-2">
                <div>
                  <label className="block text-[11px] text-slate-500 mb-1">Stock</label>
                  <input
                    type="number"
                    min={0}
                    value={stockQty}
                    onChange={(e) => setStockQty(Number(e.target.value))}
                    className="w-full h-9 px-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-500 mb-1">Reorder</label>
                  <input
                    type="number"
                    min={0}
                    value={reorderLevel}
                    onChange={(e) => setReorderLevel(Number(e.target.value))}
                    className="w-full h-9 px-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-500 mb-1">Cost (₹)</label>
                  <input
                    type="number"
                    min={0}
                    value={unitCost}
                    onChange={(e) => setUnitCost(Number(e.target.value))}
                    className="w-full h-9 px-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-500 mb-1">Retail (₹)</label>
                  <input
                    type="number"
                    min={0}
                    disabled={!isRetail}
                    value={retailPrice}
                    onChange={(e) => setRetailPrice(Number(e.target.value))}
                    className="w-full h-9 px-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 tabular-nums"
                  />
                </div>
              </div>
              <label className="inline-flex items-center gap-2 text-xs">
                <input
                  type="checkbox"
                  checked={isRetail}
                  onChange={(e) => setIsRetail(e.target.checked)}
                />
                <span>Available for retail sale at POS</span>
              </label>
              <div className="pt-2 flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setShowSkuModal(false)}
                  className="px-4 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingSku}
                  className="px-4 py-2 text-xs font-medium text-white bg-slate-900 dark:bg-teal-600 rounded-lg"
                >
                  {savingSku ? 'Saving...' : 'Save SKU'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Vendor Stock Entry Modal */}
      {showEntryModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="fixed inset-0 bg-slate-950/40" onClick={() => setShowEntryModal(false)} />
          <div className="relative z-10 w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-lg overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h2 className="font-display text-base font-semibold">Log Vendor Stock Bill</h2>
              <button type="button" onClick={() => setShowEntryModal(false)} className="p-1.5">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveStockEntry} className="p-6 space-y-4 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-500 mb-1">Vendor Invoice #</label>
                  <input
                    type="text"
                    required
                    value={entryInvoiceNo}
                    onChange={(e) => setEntryInvoiceNo(e.target.value)}
                    placeholder="VND-8842"
                    className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                  />
                </div>
                <div>
                  <label className="block text-slate-500 mb-1">Date</label>
                  <input
                    type="date"
                    value={entryDate}
                    onChange={(e) => setEntryDate(e.target.value)}
                    className="w-full h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                  />
                </div>
              </div>
              <div>
                <label className="block text-slate-500 mb-1">Distributor / Vendor</label>
                <input
                  type="text"
                  required
                  value={entryVendor}
                  onChange={(e) => setEntryVendor(e.target.value)}
                  placeholder="LuxeSalon Supply Pvt Ltd"
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                />
              </div>
              <div>
                <label className="block text-slate-500 mb-1">Retail Product</label>
                <select
                  value={entryProductId}
                  onChange={(e) => {
                    setEntryProductId(e.target.value);
                    const p = products.find((x) => x.id === e.target.value);
                    if (p) setEntryLandingCost(p.unitCost);
                  }}
                  className="w-full h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                >
                  {products.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} (Stock {p.stockQty})
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-500 mb-1">Qty Received</label>
                  <input
                    type="number"
                    min={1}
                    value={entryQty}
                    onChange={(e) => setEntryQty(Number(e.target.value))}
                    className="w-full h-9 px-3 font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                  />
                </div>
                <div>
                  <label className="block text-slate-500 mb-1">Landing Cost / Unit (₹)</label>
                  <input
                    type="number"
                    min={0}
                    value={entryLandingCost}
                    onChange={(e) => setEntryLandingCost(Number(e.target.value))}
                    className="w-full h-9 px-3 font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                  />
                </div>
              </div>
              <div>
                <label className="block text-slate-500 mb-1">Notes</label>
                <input
                  type="text"
                  value={entryNotes}
                  onChange={(e) => setEntryNotes(e.target.value)}
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                />
              </div>
              <div className="pt-2 flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setShowEntryModal(false)}
                  className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingEntry}
                  className="px-4 py-2 font-medium text-white bg-slate-900 dark:bg-teal-600 rounded-lg"
                >
                  {savingEntry ? 'Logging...' : 'Save Stock Entry'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

import React, { useMemo, useState } from 'react';
import { Plus, X, MessageCircle, AlertTriangle, PackageCheck } from 'lucide-react';
import {
  BackbarKind,
  BackbarProduct,
  BackbarUnit,
  Center,
  Invoice,
  PurchaseOrder,
  StaffMember,
  StockMove,
  StockMoveType,
} from '../types/salon';
import { computeBackbarBalances } from '../lib/analyticsEngine';
import {
  createStockMove,
  deleteBackbarProduct,
  getNextSequentialCode,
  receivePurchaseOrder,
  saveBackbarProduct,
  savePurchaseOrder,
} from '../lib/salonActions';
import { buildWhatsAppUrl, daysBetweenISO, formatCurrency, getTodayISO } from '../lib/format';

interface BackbarStockViewProps {
  uid: string;
  salonId: string;
  centers: Center[];
  selectedCenterId: string;
  backbarProducts: BackbarProduct[];
  stockMoves: StockMove[];
  purchaseOrders: PurchaseOrder[];
  invoices: Invoice[];
  staff: StaffMember[];
  onNotify: (msg: string) => void;
}

type StockTab = 'levels' | 'usage' | 'reorder' | 'count' | 'staff' | 'orders';

const KINDS: BackbarKind[] = ['Facial Kit', 'Cream', 'Gel', 'Colour', 'Developer', 'Serum'];

export const BackbarStockView: React.FC<BackbarStockViewProps> = ({
  uid,
  salonId,
  centers,
  selectedCenterId,
  backbarProducts,
  stockMoves,
  purchaseOrders,
  invoices,
  staff,
  onNotify,
}) => {
  const today = getTodayISO();
  const [tab, setTab] = useState<StockTab>('levels');

  // Product modal
  const [showProdModal, setShowProdModal] = useState(false);
  const [editingProd, setEditingProd] = useState<BackbarProduct | null>(null);
  const [pCenterId, setPCenterId] = useState(
    selectedCenterId !== 'all' ? selectedCenterId : centers[0]?.id || ''
  );
  const [pName, setPName] = useState('');
  const [pBrand, setPBrand] = useState('');
  const [pKind, setPKind] = useState<BackbarKind>('Colour');
  const [pUnit, setPUnit] = useState<BackbarUnit>('grams');
  const [pPackSize, setPPackSize] = useState(60);
  const [pReorder, setPReorder] = useState(180);
  const [pCostPerPack, setPCostPerPack] = useState(580);
  const [pVendor, setPVendor] = useState('');
  const [pVendorPhone, setPVendorPhone] = useState('');
  const [pExpiry, setPExpiry] = useState('');
  const [pOpening, setPOpening] = useState(0);

  // Quick Stock Move modal
  const [moveProd, setMoveProd] = useState<BackbarProduct | null>(null);
  const [moveType, setMoveType] = useState<StockMoveType>('receipt');
  const [moveQty, setMoveQty] = useState(60);
  const [moveReason, setMoveReason] = useState('');

  // Physical stock count inputs
  const [countedValues, setCountedValues] = useState<Record<string, string>>({});

  // Receive PO modal
  const [receivingPo, setReceivingPo] = useState<PurchaseOrder | null>(null);
  const [receiveQtys, setReceiveQtys] = useState<Record<string, number>>({});

  const balances = useMemo(
    () => computeBackbarBalances(backbarProducts, stockMoves, invoices, today),
    [backbarProducts, stockMoves, invoices, today]
  );

  // Usage by staff aggregation
  const staffUsageRows = useMemo(() => {
    const map = new Map<string, { staffId: string; staffName: string; totalUnits: number; itemsCount: number }>();
    for (const s of staff) {
      map.set(s.id, { staffId: s.id, staffName: s.name, totalUnits: 0, itemsCount: 0 });
    }
    for (const inv of invoices) {
      if (inv.status === 'refunded' || !Array.isArray(inv.productsUsed)) continue;
      for (const u of inv.productsUsed) {
        const sid = u.staffId || inv.staffId;
        const row = map.get(sid) || {
          staffId: sid,
          staffName: u.staffName || inv.staffName,
          totalUnits: 0,
          itemsCount: 0,
        };
        row.totalUnits = Number((row.totalUnits + Number(u.quantity || 0)).toFixed(2));
        row.itemsCount += 1;
        map.set(sid, row);
      }
    }
    const list = Array.from(map.values()).sort((a, b) => b.totalUnits - a.totalUnits);
    const active = list.filter((r) => r.totalUnits > 0);
    const avg = active.length > 0 ? active.reduce((s, r) => s + r.totalUnits, 0) / active.length : 0;
    return { list, avg };
  }, [staff, invoices]);

  // Usage log rows
  const usageLog = useMemo(() => {
    const rows: { id: string; date: string; source: string; productName: string; qty: number; actor: string }[] = [];
    for (const inv of invoices) {
      if (inv.status === 'refunded' || !Array.isArray(inv.productsUsed)) continue;
      for (const u of inv.productsUsed) {
        rows.push({
          id: `${inv.id}_${u.productId}`,
          date: inv.issuedDate,
          source: `Bill ${inv.invoiceNumber}`,
          productName: u.productName,
          qty: -Number(u.quantity || 0),
          actor: u.staffName || inv.staffName,
        });
      }
    }
    for (const m of stockMoves) {
      rows.push({
        id: m.id,
        date: m.date,
        source: `Move (${m.moveType})`,
        productName: m.productName,
        qty: m.quantity,
        actor: `${m.recordedBy} · ${m.reason}`,
      });
    }
    return rows.sort((a, b) => b.date.localeCompare(a.date));
  }, [invoices, stockMoves]);

  // Reorder grouped by vendor
  const reorderGroups = useMemo(() => {
    const low = balances.filter((b) => b.isLow);
    const groups = new Map<string, { vendor: string; vendorPhone: string; items: typeof low }>();
    for (const item of low) {
      const v = item.product.vendor || 'General Vendor';
      const g = groups.get(v) || {
        vendor: v,
        vendorPhone: item.product.vendorPhone || '',
        items: [],
      };
      g.items.push(item);
      groups.set(v, g);
    }
    return Array.from(groups.values());
  }, [balances]);

  const openProdModal = (bp?: BackbarProduct) => {
    if (bp) {
      setEditingProd(bp);
      setPCenterId(bp.centerId);
      setPName(bp.name);
      setPBrand(bp.brand);
      setPKind(bp.kind);
      setPUnit(bp.unit);
      setPPackSize(bp.packSize);
      setPReorder(bp.reorderLevel);
      setPCostPerPack(bp.costPerPack);
      setPVendor(bp.vendor);
      setPVendorPhone(bp.vendorPhone || '');
      setPExpiry(bp.expiryDate || '');
      setPOpening(bp.openingStock);
    } else {
      setEditingProd(null);
      setPCenterId(selectedCenterId !== 'all' ? selectedCenterId : centers[0]?.id || '');
      setPName('');
      setPBrand('');
      setPKind('Colour');
      setPUnit('grams');
      setPPackSize(60);
      setPReorder(180);
      setPCostPerPack(580);
      setPVendor('');
      setPVendorPhone('');
      setPExpiry('');
      setPOpening(120);
    }
    setShowProdModal(true);
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pName.trim() || !pBrand.trim() || !pCenterId) return;
    await saveBackbarProduct(
      uid,
      salonId,
      {
        centerId: pCenterId,
        name: pName.trim(),
        brand: pBrand.trim(),
        kind: pKind,
        unit: pKind === 'Facial Kit' ? 'count' : pUnit,
        packSize: pKind === 'Facial Kit' ? 1 : Number(pPackSize),
        reorderLevel: Number(pReorder),
        costPerPack: Number(pCostPerPack),
        vendor: pVendor.trim() || 'Salon Vendor',
        vendorPhone: pVendorPhone.trim(),
        expiryDate: pExpiry,
        openingStock: Number(pOpening),
      },
      editingProd?.id
    );
    onNotify(`${editingProd ? 'Updated' : 'Added'} back-bar product ${pName.trim()}.`);
    setShowProdModal(false);
  };

  const handleSubmitMove = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!moveProd) return;
    const signedQty = moveType === 'wastage' ? -Math.abs(moveQty) : Number(moveQty);
    await createStockMove(uid, salonId, {
      centerId: moveProd.centerId,
      productId: moveProd.id,
      productName: moveProd.name,
      moveType,
      quantity: signedQty,
      reason: moveReason.trim() || moveType,
      recordedBy: 'Admin',
      date: today,
    });
    onNotify(`Recorded ${moveType} (${signedQty} ${moveProd.unit}) for ${moveProd.name}.`);
    setMoveProd(null);
  };

  const handlePostStockCount = async (product: BackbarProduct, systemBalance: number) => {
    const raw = countedValues[product.id];
    if (raw === undefined || raw === '') return;
    const physical = Number(raw);
    const variance = Number((physical - systemBalance).toFixed(2));
    if (variance === 0) return;
    await createStockMove(uid, salonId, {
      centerId: product.centerId,
      productId: product.id,
      productName: product.name,
      moveType: 'adjustment',
      quantity: variance,
      reason: `Monthly physical stock count (${physical} vs ${systemBalance})`,
      recordedBy: 'Stock Count',
      date: today,
    });
    onNotify(`Posted variance adjustment (${variance} ${product.unit}) for ${product.name}.`);
  };

  const handleDraftPoForVendor = async (group: (typeof reorderGroups)[number]) => {
    const poNumber = getNextSequentialCode(
      purchaseOrders.map((p) => p.poNumber),
      'PO',
      4
    );
    const items = group.items.map((b) => {
      const orderPacks = Math.max(2, Math.ceil((b.product.reorderLevel * 2 - b.currentBalance) / Math.max(1, b.product.packSize)));
      const orderedQty = orderPacks * b.product.packSize;
      const costPerUnit = b.product.packSize > 0 ? b.product.costPerPack / b.product.packSize : b.product.costPerPack;
      return {
        productId: b.product.id,
        productName: b.product.name,
        unit: b.product.unit,
        orderedQty,
        receivedQty: 0,
        costPerUnit: Number(costPerUnit.toFixed(2)),
      };
    });
    const totalCost = Number(items.reduce((s, i) => s + i.orderedQty * i.costPerUnit, 0).toFixed(2));
    await savePurchaseOrder(uid, salonId, {
      centerId: group.items[0]?.product.centerId || centers[0]?.id || '',
      poNumber,
      vendor: group.vendor,
      vendorPhone: group.vendorPhone,
      status: 'Draft',
      items,
      totalCost,
      orderDate: today,
      notes: 'Auto-drafted from reorder suggestions',
    });
    setTab('orders');
    onNotify(`Created ${poNumber} for ${group.vendor}.`);
  };

  return (
    <div className="space-y-6">
      {/* Sub-Tabs Header */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-5 py-3.5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
          {(
            [
              { id: 'levels', label: `Stock Levels (${balances.length})` },
              { id: 'usage', label: 'Usage Log' },
              { id: 'reorder', label: `Reorder (${reorderGroups.reduce((s, g) => s + g.items.length, 0)})` },
              { id: 'count', label: 'Monthly Stock Count' },
              { id: 'staff', label: 'Usage by Staff' },
              { id: 'orders', label: `Purchase Orders (${purchaseOrders.length})` },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap ${
                tab === t.id
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => openProdModal()}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-slate-900 dark:bg-teal-600 rounded-lg whitespace-nowrap"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Add Back-bar Item</span>
        </button>
      </div>

      {/* Tab 1: Stock Levels */}
      {tab === 'levels' && (
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-500 dark:text-slate-400 bg-slate-50/70 dark:bg-slate-800/40">
                  <th className="py-3 px-6">Back-bar Product</th>
                  <th className="py-3 px-4">Kind · Pack</th>
                  <th className="py-3 px-4 text-right">Balance</th>
                  <th className="py-3 px-4 text-right">Avg / Day</th>
                  <th className="py-3 px-4 text-right">Days Left</th>
                  <th className="py-3 px-4">Expiry</th>
                  <th className="py-3 px-6 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-xs tabular-nums">
                {balances.map(({ product: p, currentBalance, avgDailyUsage, daysLeft, isLow }) => {
                  const expiryDays = p.expiryDate ? daysBetweenISO(today, p.expiryDate) : null;
                  const expiringSoon = expiryDays !== null && expiryDays <= 45;
                  return (
                    <tr key={p.id}>
                      <td className="py-3.5 px-6">
                        <p className="font-medium text-slate-900 dark:text-white">{p.name}</p>
                        <p className="text-slate-500">
                          {p.brand} · Vendor: {p.vendor}
                        </p>
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        {p.kind} · {p.kind === 'Facial Kit' ? 'per kit' : `${p.packSize} ${p.unit}`}
                      </td>
                      <td
                        className={`py-3.5 px-4 text-right font-mono font-semibold whitespace-nowrap ${
                          isLow ? 'text-rose-700 dark:text-rose-400' : 'text-slate-900 dark:text-white'
                        }`}
                      >
                        {currentBalance} {p.unit}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono">{avgDailyUsage}</td>
                      <td className="py-3.5 px-4 text-right font-mono">
                        {daysLeft !== null ? `${daysLeft}d` : '—'}
                      </td>
                      <td
                        className={`py-3.5 px-4 font-mono whitespace-nowrap ${
                          expiringSoon ? 'text-amber-700 dark:text-amber-400 font-semibold' : 'text-slate-500'
                        }`}
                      >
                        {p.expiryDate || '—'}
                        {expiringSoon ? ` (${expiryDays}d)` : ''}
                      </td>
                      <td className="py-3.5 px-6 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-3">
                          <button
                            type="button"
                            onClick={() => {
                              setMoveProd(p);
                              setMoveType('receipt');
                              setMoveQty(p.packSize);
                              setMoveReason('');
                            }}
                            className="text-teal-700 dark:text-teal-400 hover:underline"
                          >
                            + Move
                          </button>
                          <button
                            type="button"
                            onClick={() => openProdModal(p)}
                            className="text-slate-600 dark:text-slate-300 hover:underline"
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              await deleteBackbarProduct(salonId, p.id);
                              onNotify(`Deleted ${p.name}.`);
                            }}
                            className="text-slate-400 hover:text-rose-700"
                          >
                            Del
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
      )}

      {/* Tab 2: Usage Log */}
      {tab === 'usage' && (
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-500 bg-slate-50/70 dark:bg-slate-800/40">
                  <th className="py-3 px-6">Date</th>
                  <th className="py-3 px-4">Product</th>
                  <th className="py-3 px-4">Source</th>
                  <th className="py-3 px-4">Recorded By / Reason</th>
                  <th className="py-3 px-6 text-right">Qty Delta</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-xs tabular-nums">
                {usageLog.map((r) => (
                  <tr key={r.id}>
                    <td className="py-3 px-6 font-mono text-slate-500">{r.date}</td>
                    <td className="py-3 px-4 font-medium">{r.productName}</td>
                    <td className="py-3 px-4">{r.source}</td>
                    <td className="py-3 px-4 text-slate-500">{r.actor}</td>
                    <td
                      className={`py-3 px-6 text-right font-mono font-semibold ${
                        r.qty < 0 ? 'text-rose-700 dark:text-rose-400' : 'text-emerald-700 dark:text-emerald-400'
                      }`}
                    >
                      {r.qty > 0 ? `+${r.qty}` : r.qty}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Tab 3: Reorder Suggestions Grouped by Vendor */}
      {tab === 'reorder' && (
        <div className="space-y-4">
          {reorderGroups.length === 0 ? (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center text-xs text-slate-500">
              All back-bar products are currently above their reorder threshold.
            </div>
          ) : (
            reorderGroups.map((group) => (
              <section
                key={group.vendor}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="font-display text-sm font-semibold">{group.vendor}</h3>
                    <p className="text-xs text-slate-500 font-mono">{group.vendorPhone || 'No phone'}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDraftPoForVendor(group)}
                    className="px-3.5 py-2 text-xs font-medium text-white bg-slate-900 dark:bg-teal-600 rounded-lg whitespace-nowrap"
                  >
                    Draft PO for Vendor ({group.items.length} items)
                  </button>
                </div>
                <div className="divide-y divide-slate-200 dark:divide-slate-800 text-xs">
                  {group.items.map((b) => (
                    <div key={b.product.id} className="py-2 flex items-center justify-between">
                      <span>{b.product.name}</span>
                      <span className="font-mono text-rose-700 dark:text-rose-400 tabular-nums">
                        Balance {b.currentBalance} / Min {b.product.reorderLevel} {b.product.unit}
                      </span>
                    </div>
                  ))}
                </div>
              </section>
            ))
          )}
        </div>
      )}

      {/* Tab 4: Monthly Physical Stock Count */}
      {tab === 'count' && (
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-500 bg-slate-50/70 dark:bg-slate-800/40">
                  <th className="py-3 px-6">Product</th>
                  <th className="py-3 px-4 text-right">System Balance</th>
                  <th className="py-3 px-4 text-right">Physical Count</th>
                  <th className="py-3 px-4 text-right">Variance</th>
                  <th className="py-3 px-6 text-right">Post Adjustment</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-xs tabular-nums">
                {balances.map(({ product: p, currentBalance }) => {
                  const val = countedValues[p.id];
                  const variance =
                    val !== undefined && val !== '' ? Number((Number(val) - currentBalance).toFixed(2)) : 0;
                  return (
                    <tr key={p.id}>
                      <td className="py-3 px-6 font-medium">{p.name}</td>
                      <td className="py-3 px-4 text-right font-mono">
                        {currentBalance} {p.unit}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <input
                          type="number"
                          step="0.5"
                          placeholder={String(currentBalance)}
                          value={val ?? ''}
                          onChange={(e) =>
                            setCountedValues((prev) => ({ ...prev, [p.id]: e.target.value }))
                          }
                          className="w-24 h-8 px-2 text-right font-mono rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                        />
                      </td>
                      <td
                        className={`py-3 px-4 text-right font-mono font-semibold ${
                          variance < 0
                            ? 'text-rose-700 dark:text-rose-400'
                            : variance > 0
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-slate-400'
                        }`}
                      >
                        {variance > 0 ? `+${variance}` : variance} {p.unit}
                      </td>
                      <td className="py-3 px-6 text-right">
                        <button
                          type="button"
                          disabled={variance === 0}
                          onClick={() => handlePostStockCount(p, currentBalance)}
                          className="px-3 py-1 rounded border border-slate-200 dark:border-slate-700 disabled:opacity-40"
                        >
                          Post Variance
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Tab 5: Usage by Staff */}
      {tab === 'staff' && (
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500">
            Staff Average Consumption: {staffUsageRows.avg.toFixed(1)} units/ml/grams · Flags stylists above 1.5x average
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-500 bg-slate-50/70 dark:bg-slate-800/40">
                  <th className="py-3 px-6">Staff</th>
                  <th className="py-3 px-4 text-right">Lines Logged</th>
                  <th className="py-3 px-4 text-right">Total Consumed (units/g/ml)</th>
                  <th className="py-3 px-6 text-right">Benchmark</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-xs tabular-nums">
                {staffUsageRows.list.map((r) => {
                  const heavy = staffUsageRows.avg > 0 && r.totalUnits > staffUsageRows.avg * 1.5;
                  return (
                    <tr key={r.staffId}>
                      <td className="py-3 px-6 font-medium">{r.staffName}</td>
                      <td className="py-3 px-4 text-right font-mono">{r.itemsCount}</td>
                      <td className="py-3 px-4 text-right font-mono font-semibold">{r.totalUnits}</td>
                      <td className="py-3 px-6 text-right">
                        {heavy ? (
                          <span className="inline-flex items-center gap-1 text-rose-700 dark:text-rose-400 font-semibold">
                            <AlertTriangle className="w-3.5 h-3.5" />
                            <span>Heavy user (&gt;1.5x avg)</span>
                          </span>
                        ) : (
                          <span className="text-slate-500">Normal</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Tab 6: Purchase Orders */}
      {tab === 'orders' && (
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-500 bg-slate-50/70 dark:bg-slate-800/40">
                  <th className="py-3 px-6">PO #</th>
                  <th className="py-3 px-4">Date</th>
                  <th className="py-3 px-4">Vendor</th>
                  <th className="py-3 px-4">Items</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Total Cost</th>
                  <th className="py-3 px-6 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-xs tabular-nums">
                {purchaseOrders.map((po) => {
                  const summary = po.items
                    .map((i) => `${i.productName} (${i.receivedQty}/${i.orderedQty} ${i.unit})`)
                    .join(', ');
                  const waText = `Hi ${po.vendor}, Purchase Order ${po.poNumber}: ${summary}. Please confirm dispatch.`;
                  return (
                    <tr key={po.id}>
                      <td className="py-3 px-6 font-mono font-semibold whitespace-nowrap">{po.poNumber}</td>
                      <td className="py-3 px-4 font-mono text-slate-500">{po.orderDate}</td>
                      <td className="py-3 px-4">{po.vendor}</td>
                      <td className="py-3 px-4 max-w-xs truncate">{summary}</td>
                      <td className="py-3 px-4 font-semibold">{po.status}</td>
                      <td className="py-3 px-4 text-right font-mono">{formatCurrency(po.totalCost)}</td>
                      <td className="py-3 px-6 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-3">
                          {po.vendorPhone && (
                            <a
                              href={buildWhatsAppUrl(po.vendorPhone, waText)}
                              target="_blank"
                              rel="noreferrer"
                              onClick={async () => {
                                if (po.status === 'Draft') {
                                  await savePurchaseOrder(uid, salonId, { ...po, status: 'Sent' }, po.id);
                                }
                              }}
                              className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400 hover:underline"
                            >
                              <MessageCircle className="w-3.5 h-3.5" />
                              <span>WhatsApp PO</span>
                            </a>
                          )}
                          {po.status !== 'Received' && (
                            <button
                              type="button"
                              onClick={() => {
                                setReceivingPo(po);
                                const init: Record<string, number> = {};
                                po.items.forEach((it) => {
                                  init[it.productId] = Math.max(0, it.orderedQty - it.receivedQty);
                                });
                                setReceiveQtys(init);
                              }}
                              className="inline-flex items-center gap-1 text-teal-700 dark:text-teal-400 hover:underline"
                            >
                              <PackageCheck className="w-3.5 h-3.5" />
                              <span>Receive Stock</span>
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
      )}

      {/* Product Modal */}
      {showProdModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="fixed inset-0 bg-slate-950/40" onClick={() => setShowProdModal(false)} />
          <div className="relative z-10 w-full max-w-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-lg overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h2 className="font-display text-base font-semibold">
                {editingProd ? 'Edit Back-bar Item' : 'Add Back-bar Item'}
              </h2>
              <button type="button" onClick={() => setShowProdModal(false)} className="p-1.5">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveProduct} className="p-6 space-y-3.5 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-500 mb-1">Kind</label>
                  <select
                    value={pKind}
                    onChange={(e) => {
                      const nextKind = e.target.value as BackbarKind;
                      setPKind(nextKind);
                      if (nextKind === 'Facial Kit') setPUnit('count');
                      else if (nextKind === 'Colour' || nextKind === 'Cream') setPUnit('grams');
                      else setPUnit('ml');
                    }}
                    className="w-full h-9 px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                  >
                    {KINDS.map((k) => (
                      <option key={k} value={k}>
                        {k}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-slate-500 mb-1">Brand</label>
                  <input
                    type="text"
                    required
                    value={pBrand}
                    onChange={(e) => setPBrand(e.target.value)}
                    className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                  />
                </div>
              </div>
              <div>
                <label className="block text-slate-500 mb-1">
                  Product Name {pKind === 'Facial Kit' ? '(Facial Kit — brand & kit title)' : ''}
                </label>
                <input
                  type="text"
                  required
                  value={pName}
                  onChange={(e) => setPName(e.target.value)}
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                />
              </div>
              <div className="grid grid-cols-4 gap-2">
                <div>
                  <label className="block text-slate-500 mb-1">Unit</label>
                  <select
                    disabled={pKind === 'Facial Kit'}
                    value={pUnit}
                    onChange={(e) => setPUnit(e.target.value as BackbarUnit)}
                    className="w-full h-9 px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                  >
                    <option value="grams">grams</option>
                    <option value="ml">ml</option>
                    <option value="count">count</option>
                  </select>
                </div>
                <div>
                  <label className="block text-slate-500 mb-1">Pack Size</label>
                  <input
                    type="number"
                    min={1}
                    disabled={pKind === 'Facial Kit'}
                    value={pKind === 'Facial Kit' ? 1 : pPackSize}
                    onChange={(e) => setPPackSize(Number(e.target.value))}
                    className="w-full h-9 px-2 font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                  />
                </div>
                <div>
                  <label className="block text-slate-500 mb-1">Reorder Min</label>
                  <input
                    type="number"
                    min={0}
                    value={pReorder}
                    onChange={(e) => setPReorder(Number(e.target.value))}
                    className="w-full h-9 px-2 font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                  />
                </div>
                <div>
                  <label className="block text-slate-500 mb-1">Opening Stk</label>
                  <input
                    type="number"
                    min={0}
                    value={pOpening}
                    onChange={(e) => setPOpening(Number(e.target.value))}
                    className="w-full h-9 px-2 font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                  />
                </div>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-slate-500 mb-1">Vendor</label>
                  <input
                    type="text"
                    value={pVendor}
                    onChange={(e) => setPVendor(e.target.value)}
                    className="w-full h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                  />
                </div>
                <div>
                  <label className="block text-slate-500 mb-1">Vendor Phone</label>
                  <input
                    type="text"
                    value={pVendorPhone}
                    onChange={(e) => setPVendorPhone(e.target.value)}
                    className="w-full h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                  />
                </div>
                <div>
                  <label className="block text-slate-500 mb-1">Expiry Date</label>
                  <input
                    type="date"
                    value={pExpiry}
                    onChange={(e) => setPExpiry(e.target.value)}
                    className="w-full h-9 px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                  />
                </div>
              </div>
              <div className="pt-2 flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setShowProdModal(false)}
                  className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 font-medium text-white bg-slate-900 dark:bg-teal-600 rounded-lg"
                >
                  Save Product
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Quick Move Modal */}
      {moveProd && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="fixed inset-0 bg-slate-950/40" onClick={() => setMoveProd(null)} />
          <div className="relative z-10 w-full max-w-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-lg p-6 space-y-4 text-xs">
            <h3 className="font-display text-base font-semibold">Stock Move · {moveProd.name}</h3>
            <form onSubmit={handleSubmitMove} className="space-y-3">
              <div>
                <label className="block text-slate-500 mb-1">Move Type</label>
                <select
                  value={moveType}
                  onChange={(e) => setMoveType(e.target.value as StockMoveType)}
                  className="w-full h-9 px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                >
                  <option value="receipt">Receipt (+ stock)</option>
                  <option value="wastage">Wastage (- stock)</option>
                  <option value="adjustment">Adjustment (+/-)</option>
                </select>
              </div>
              <div>
                <label className="block text-slate-500 mb-1">Quantity ({moveProd.unit})</label>
                <input
                  type="number"
                  step="0.5"
                  value={moveQty}
                  onChange={(e) => setMoveQty(Number(e.target.value))}
                  className="w-full h-9 px-3 font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                />
              </div>
              <div>
                <label className="block text-slate-500 mb-1">Reason</label>
                <input
                  type="text"
                  value={moveReason}
                  onChange={(e) => setMoveReason(e.target.value)}
                  placeholder="Shelf restock / breakage..."
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setMoveProd(null)}
                  className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 font-medium text-white bg-slate-900 dark:bg-teal-600 rounded-lg"
                >
                  Record Move
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Receive PO Modal */}
      {receivingPo && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="fixed inset-0 bg-slate-950/40" onClick={() => setReceivingPo(null)} />
          <div className="relative z-10 w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-lg p-6 space-y-4 text-xs">
            <h3 className="font-display text-base font-semibold">
              Receive {receivingPo.poNumber} · {receivingPo.vendor}
            </h3>
            <div className="space-y-2.5">
              {receivingPo.items.map((it) => (
                <div key={it.productId} className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-medium truncate">{it.productName}</p>
                    <p className="text-slate-500">
                      Ordered {it.orderedQty} {it.unit} · Received {it.receivedQty}
                    </p>
                  </div>
                  <input
                    type="number"
                    min={0}
                    max={Math.max(0, it.orderedQty - it.receivedQty)}
                    value={receiveQtys[it.productId] ?? 0}
                    onChange={(e) =>
                      setReceiveQtys((prev) => ({
                        ...prev,
                        [it.productId]: Number(e.target.value),
                      }))
                    }
                    className="w-24 h-8 px-2 text-right font-mono rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  />
                </div>
              ))}
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setReceivingPo(null)}
                className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={async () => {
                  await receivePurchaseOrder({
                    uid,
                    salonId,
                    po: receivingPo,
                    receivedQuantities: receiveQtys,
                    recordedBy: 'Stock Admin',
                    dateIso: today,
                  });
                  onNotify(`Updated stock receipts for ${receivingPo.poNumber}.`);
                  setReceivingPo(null);
                }}
                className="px-4 py-2 font-medium text-white bg-slate-900 dark:bg-teal-600 rounded-lg"
              >
                Post Receipt & Update Stock
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

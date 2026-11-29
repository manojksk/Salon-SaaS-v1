import React, { useState } from 'react';
import { Plus, X, MapPin, Trash2 } from 'lucide-react';
import {
  Center,
  Invoice,
  MembershipPlan,
  MembershipTier,
  OfferCode,
} from '../types/salon';
import {
  createCenter,
  deleteOfferCode,
  saveMembershipPlan,
  saveOfferCode,
} from '../lib/salonActions';
import { formatCurrency, formatHour } from '../lib/format';

interface MembershipsViewProps {
  uid: string;
  salonId: string;
  memberships: MembershipPlan[];
  offerCodes: OfferCode[];
  invoices: Invoice[];
  centers: Center[];
  onNotify: (msg: string) => void;
}

export const MembershipsView: React.FC<MembershipsViewProps> = ({
  uid,
  salonId,
  memberships,
  offerCodes,
  invoices,
  centers,
  onNotify,
}) => {
  const [showPlanModal, setShowPlanModal] = useState(false);
  const [editingPlan, setEditingPlan] = useState<MembershipPlan | null>(null);
  const [planName, setPlanName] = useState('');
  const [planTier, setPlanTier] = useState<MembershipTier>('Gold');
  const [monthlyPrice, setMonthlyPrice] = useState(3999);
  const [validityDays, setValidityDays] = useState(30);
  const [includedServices, setIncludedServices] = useState('');
  const [serviceDiscountPct, setServiceDiscountPct] = useState(10);
  const [retailDiscountPct, setRetailDiscountPct] = useState(15);
  const [activeMembersCount, setActiveMembersCount] = useState(12);
  const [savingPlan, setSavingPlan] = useState(false);

  const [showOfferModal, setShowOfferModal] = useState(false);
  const [editingOffer, setEditingOffer] = useState<OfferCode | null>(null);
  const [offerCode, setOfferCode] = useState('');
  const [offerDesc, setOfferDesc] = useState('');
  const [discountType, setDiscountType] = useState<'percent' | 'flat'>('percent');
  const [discountValue, setDiscountValue] = useState(15);
  const [maxUses, setMaxUses] = useState(100);
  const [offerActive, setOfferActive] = useState(true);
  const [savingOffer, setSavingOffer] = useState(false);

  const [showCenterModal, setShowCenterModal] = useState(false);
  const [centerName, setCenterName] = useState('');
  const [centerCity, setCenterCity] = useState('');
  const [centerAddress, setCenterAddress] = useState('');
  const [centerPhone, setCenterPhone] = useState('');
  const [centerTax, setCenterTax] = useState(18);
  const [centerChairs, setCenterChairs] = useState(10);
  const [savingCenter, setSavingCenter] = useState(false);

  const openCreatePlan = () => {
    setEditingPlan(null);
    setPlanName('');
    setPlanTier('Gold');
    setMonthlyPrice(3999);
    setValidityDays(30);
    setIncludedServices('');
    setServiceDiscountPct(10);
    setRetailDiscountPct(15);
    setActiveMembersCount(0);
    setShowPlanModal(true);
  };

  const openEditPlan = (plan: MembershipPlan) => {
    setEditingPlan(plan);
    setPlanName(plan.name);
    setPlanTier(plan.tier);
    setMonthlyPrice(plan.monthlyPrice);
    setValidityDays(plan.validityDays || 30);
    setIncludedServices(plan.includedServices);
    setServiceDiscountPct(plan.serviceDiscountPct ?? 0);
    setRetailDiscountPct(plan.retailDiscountPct);
    setActiveMembersCount(plan.activeMembersCount);
    setShowPlanModal(true);
  };

  const handleSavePlan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!planName.trim() || !includedServices.trim()) return;
    setSavingPlan(true);
    try {
      await saveMembershipPlan(
        uid,
        salonId,
        {
          name: planName.trim(),
          tier: planTier,
          monthlyPrice: Number(monthlyPrice),
          validityDays: Number(validityDays),
          includedServices: includedServices.trim(),
          serviceDiscountPct: Number(serviceDiscountPct),
          retailDiscountPct: Number(retailDiscountPct),
          activeMembersCount: Number(activeMembersCount),
          status: 'active',
        },
        editingPlan?.id
      );
      onNotify(`${editingPlan ? 'Updated' : 'Created'} membership ${planName.trim()}.`);
      setShowPlanModal(false);
    } finally {
      setSavingPlan(false);
    }
  };

  const openCreateOffer = () => {
    setEditingOffer(null);
    setOfferCode('');
    setOfferDesc('');
    setDiscountType('percent');
    setDiscountValue(15);
    setMaxUses(100);
    setOfferActive(true);
    setShowOfferModal(true);
  };

  const openEditOffer = (oc: OfferCode) => {
    setEditingOffer(oc);
    setOfferCode(oc.code);
    setOfferDesc(oc.description || '');
    setDiscountType(oc.discountType);
    setDiscountValue(oc.discountValue);
    setMaxUses(oc.maxUses);
    setOfferActive(oc.active);
    setShowOfferModal(true);
  };

  const handleSaveOffer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!offerCode.trim()) return;
    setSavingOffer(true);
    try {
      await saveOfferCode(
        uid,
        salonId,
        {
          code: offerCode.trim().toUpperCase(),
          description: offerDesc.trim(),
          discountType,
          discountValue: Number(discountValue),
          usageCount: editingOffer?.usageCount ?? 0,
          maxUses: Number(maxUses),
          active: offerActive,
        },
        editingOffer?.id
      );
      onNotify(`Saved offer code ${offerCode.trim().toUpperCase()}.`);
      setShowOfferModal(false);
    } finally {
      setSavingOffer(false);
    }
  };

  const handleCreateCenter = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!centerName.trim() || !centerCity.trim()) return;
    setSavingCenter(true);
    try {
      await createCenter(uid, salonId, {
        name: centerName.trim(),
        city: centerCity.trim(),
        address: centerAddress.trim() || '14th Road, Studio Ground Floor',
        phone: centerPhone.trim() || '+91 98200 00000',
        taxRate: Number(centerTax),
        openHour: 9,
        closeHour: 21,
        chairCount: Number(centerChairs),
      });
      onNotify(`Added branch ${centerName.trim()}.`);
      setCenterName('');
      setCenterCity('');
      setCenterAddress('');
      setCenterPhone('');
      setShowCenterModal(false);
    } finally {
      setSavingCenter(false);
    }
  };

  const totalMrr = memberships
    .filter((m) => m.status === 'active')
    .reduce((sum, m) => sum + m.monthlyPrice * m.activeMembersCount, 0);

  return (
    <div className="space-y-8">
      {/* Memberships Section */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              Membership Tiers
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              Monthly Recurring Value: {formatCurrency(totalMrr)} ·{' '}
              {memberships.reduce((a, b) => a + b.activeMembersCount, 0)} enrolled guests
            </p>
          </div>
          <button
            type="button"
            onClick={openCreatePlan}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-slate-900 dark:bg-teal-600 rounded-lg hover:bg-slate-800 dark:hover:bg-teal-500 whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>New Membership</span>
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {memberships.map((plan) => (
            <div
              key={plan.id}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 flex flex-col justify-between gap-5"
            >
              <div>
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-teal-700 dark:text-teal-400">
                    {plan.tier} · {plan.validityDays || 30}d validity
                  </span>
                  <span className="text-slate-500 dark:text-slate-400 tabular-nums">
                    {plan.activeMembersCount} active
                  </span>
                </div>
                <h3 className="mt-2 font-display text-base font-semibold text-slate-900 dark:text-white">
                  {plan.name}
                </h3>
                <p className="mt-2 font-mono text-2xl font-semibold text-slate-900 dark:text-white tabular-nums">
                  {formatCurrency(plan.monthlyPrice)}
                </p>
                <p className="mt-3 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                  {plan.includedServices}
                </p>
              </div>

              <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs tabular-nums">
                <span className="text-slate-600 dark:text-slate-300">
                  {plan.serviceDiscountPct ?? 0}% svc · {plan.retailDiscountPct}% retail off
                </span>
                <button
                  type="button"
                  onClick={() => openEditPlan(plan)}
                  className="font-medium text-teal-700 dark:text-teal-400 hover:underline"
                >
                  Edit Plan
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Offer Codes Section */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              Promo & Offer Codes ({offerCodes.length})
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Redeemable at Billing / POS and tracked in Offer-Code Reports
            </p>
          </div>
          <button
            type="button"
            onClick={openCreateOffer}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>New Offer Code</span>
          </button>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-500 dark:text-slate-400 bg-slate-50/70 dark:bg-slate-800/40">
                  <th className="py-3 px-6">Code</th>
                  <th className="py-3 px-4">Description</th>
                  <th className="py-3 px-4">Discount</th>
                  <th className="py-3 px-4 text-right">Uses / Limit</th>
                  <th className="py-3 px-4 text-right">Matched Bills</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-6 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-xs tabular-nums">
                {offerCodes.map((oc) => {
                  const matchedBills = invoices.filter(
                    (i) => i.status !== 'refunded' && (i.offerCode || '').toUpperCase() === oc.code
                  ).length;
                  return (
                    <tr key={oc.id}>
                      <td className="py-3 px-6 font-mono font-semibold text-slate-900 dark:text-white">
                        {oc.code}
                      </td>
                      <td className="py-3 px-4 text-slate-600 dark:text-slate-300">
                        {oc.description || '—'}
                      </td>
                      <td className="py-3 px-4 font-mono">
                        {oc.discountType === 'percent'
                          ? `${oc.discountValue}%`
                          : formatCurrency(oc.discountValue)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono">
                        {oc.usageCount} / {oc.maxUses}
                      </td>
                      <td className="py-3 px-4 text-right font-mono">{matchedBills}</td>
                      <td
                        className={`py-3 px-4 font-semibold ${
                          oc.active ? 'text-emerald-700 dark:text-emerald-400' : 'text-slate-400'
                        }`}
                      >
                        {oc.active ? 'Active' : 'Paused'}
                      </td>
                      <td className="py-3 px-6 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-3">
                          <button
                            type="button"
                            onClick={() => openEditOffer(oc)}
                            className="text-teal-700 dark:text-teal-400 hover:underline"
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              await deleteOfferCode(salonId, oc.id);
                              onNotify(`Deleted offer code ${oc.code}.`);
                            }}
                            className="text-slate-400 hover:text-rose-700"
                            aria-label={`Delete ${oc.code}`}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* Multi-Center Locations Section */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              Tenant Branches ({centers.length})
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Branch GST rates, operating hours, and chair capacity
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowCenterModal(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Branch</span>
          </button>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-500 dark:text-slate-400 bg-slate-50/70 dark:bg-slate-800/40">
                  <th className="py-3 px-6">Branch</th>
                  <th className="py-3 px-4">Address</th>
                  <th className="py-3 px-4">Phone</th>
                  <th className="py-3 px-4">Hours</th>
                  <th className="py-3 px-4 text-right">Chairs</th>
                  <th className="py-3 px-6 text-right">GST Rate</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-sm tabular-nums">
                {centers.map((c) => (
                  <tr key={c.id}>
                    <td className="py-3.5 px-6 font-medium whitespace-nowrap">
                      <span className="inline-flex items-center gap-2">
                        <MapPin className="w-3.5 h-3.5 text-teal-700 dark:text-teal-400" />
                        <span>{c.name}</span>
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-xs text-slate-600 dark:text-slate-300">
                      {c.address}, {c.city}
                    </td>
                    <td className="py-3.5 px-4 font-mono text-xs text-slate-500 whitespace-nowrap">
                      {c.phone}
                    </td>
                    <td className="py-3.5 px-4 font-mono text-xs text-slate-500 whitespace-nowrap">
                      {formatHour(c.openHour)} – {formatHour(c.closeHour)}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono text-xs">{c.chairCount}</td>
                    <td className="py-3.5 px-6 text-right font-mono text-xs font-semibold">
                      {c.taxRate}%
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* Membership Plan Modal */}
      {showPlanModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="fixed inset-0 bg-slate-950/40" onClick={() => setShowPlanModal(false)} />
          <div className="relative z-10 w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-lg overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h2 className="font-display text-base font-semibold">
                {editingPlan ? 'Edit Membership' : 'New Membership'}
              </h2>
              <button type="button" onClick={() => setShowPlanModal(false)} className="p-1.5">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSavePlan} className="p-6 space-y-4 text-xs">
              <div>
                <label className="block text-slate-500 mb-1">Plan Name</label>
                <input
                  type="text"
                  required
                  value={planName}
                  onChange={(e) => setPlanName(e.target.value)}
                  className="w-full h-9 px-3 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                />
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-slate-500 mb-1">Tier</label>
                  <select
                    value={planTier}
                    onChange={(e) => setPlanTier(e.target.value as MembershipTier)}
                    className="w-full h-9 px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                  >
                    <option value="Silver">Silver</option>
                    <option value="Gold">Gold</option>
                    <option value="VIP">VIP</option>
                  </select>
                </div>
                <div>
                  <label className="block text-slate-500 mb-1">Price (₹)</label>
                  <input
                    type="number"
                    min={0}
                    value={monthlyPrice}
                    onChange={(e) => setMonthlyPrice(Number(e.target.value))}
                    className="w-full h-9 px-2 font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                  />
                </div>
                <div>
                  <label className="block text-slate-500 mb-1">Validity (days)</label>
                  <input
                    type="number"
                    min={1}
                    value={validityDays}
                    onChange={(e) => setValidityDays(Number(e.target.value))}
                    className="w-full h-9 px-2 font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                  />
                </div>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-slate-500 mb-1">Service % Off</label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={serviceDiscountPct}
                    onChange={(e) => setServiceDiscountPct(Number(e.target.value))}
                    className="w-full h-9 px-2 font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                  />
                </div>
                <div>
                  <label className="block text-slate-500 mb-1">Retail % Off</label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={retailDiscountPct}
                    onChange={(e) => setRetailDiscountPct(Number(e.target.value))}
                    className="w-full h-9 px-2 font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                  />
                </div>
                <div>
                  <label className="block text-slate-500 mb-1">Active Count</label>
                  <input
                    type="number"
                    min={0}
                    value={activeMembersCount}
                    onChange={(e) => setActiveMembersCount(Number(e.target.value))}
                    className="w-full h-9 px-2 font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                  />
                </div>
              </div>
              <div>
                <label className="block text-slate-500 mb-1">Benefits</label>
                <textarea
                  rows={2}
                  required
                  value={includedServices}
                  onChange={(e) => setIncludedServices(e.target.value)}
                  className="w-full p-2.5 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                />
              </div>
              <div className="pt-2 flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setShowPlanModal(false)}
                  className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingPlan}
                  className="px-4 py-2 font-medium text-white bg-slate-900 dark:bg-teal-600 rounded-lg"
                >
                  {savingPlan ? 'Saving...' : 'Save Plan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Offer Code Modal */}
      {showOfferModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="fixed inset-0 bg-slate-950/40" onClick={() => setShowOfferModal(false)} />
          <div className="relative z-10 w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-lg overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h2 className="font-display text-base font-semibold">
                {editingOffer ? `Edit ${editingOffer.code}` : 'New Offer Code'}
              </h2>
              <button type="button" onClick={() => setShowOfferModal(false)} className="p-1.5">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveOffer} className="p-6 space-y-4 text-xs">
              <div>
                <label className="block text-slate-500 mb-1">Offer Code</label>
                <input
                  type="text"
                  required
                  value={offerCode}
                  onChange={(e) => setOfferCode(e.target.value.toUpperCase())}
                  placeholder="DIWALI20"
                  className="w-full h-9 px-3 font-mono uppercase rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                />
              </div>
              <div>
                <label className="block text-slate-500 mb-1">Description</label>
                <input
                  type="text"
                  value={offerDesc}
                  onChange={(e) => setOfferDesc(e.target.value)}
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                />
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-slate-500 mb-1">Type</label>
                  <select
                    value={discountType}
                    onChange={(e) => setDiscountType(e.target.value as 'percent' | 'flat')}
                    className="w-full h-9 px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                  >
                    <option value="percent">Percent (%)</option>
                    <option value="flat">Flat (₹)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-slate-500 mb-1">Value</label>
                  <input
                    type="number"
                    min={1}
                    value={discountValue}
                    onChange={(e) => setDiscountValue(Number(e.target.value))}
                    className="w-full h-9 px-2 font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                  />
                </div>
                <div>
                  <label className="block text-slate-500 mb-1">Max Uses</label>
                  <input
                    type="number"
                    min={1}
                    value={maxUses}
                    onChange={(e) => setMaxUses(Number(e.target.value))}
                    className="w-full h-9 px-2 font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                  />
                </div>
              </div>
              <label className="inline-flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={offerActive}
                  onChange={(e) => setOfferActive(e.target.checked)}
                />
                <span>Code active at POS</span>
              </label>
              <div className="pt-2 flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setShowOfferModal(false)}
                  className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingOffer}
                  className="px-4 py-2 font-medium text-white bg-slate-900 dark:bg-teal-600 rounded-lg"
                >
                  {savingOffer ? 'Saving...' : 'Save Code'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Branch Modal */}
      {showCenterModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="fixed inset-0 bg-slate-950/40" onClick={() => setShowCenterModal(false)} />
          <div className="relative z-10 w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-lg overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h2 className="font-display text-base font-semibold">Add Tenant Branch</h2>
              <button type="button" onClick={() => setShowCenterModal(false)} className="p-1.5">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleCreateCenter} className="p-6 space-y-4 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-500 mb-1">Branch Name</label>
                  <input
                    type="text"
                    required
                    value={centerName}
                    onChange={(e) => setCenterName(e.target.value)}
                    placeholder="Juhu Studio"
                    className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                  />
                </div>
                <div>
                  <label className="block text-slate-500 mb-1">City</label>
                  <input
                    type="text"
                    required
                    value={centerCity}
                    onChange={(e) => setCenterCity(e.target.value)}
                    placeholder="Mumbai, MH"
                    className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                  />
                </div>
              </div>
              <div>
                <label className="block text-slate-500 mb-1">Address</label>
                <input
                  type="text"
                  value={centerAddress}
                  onChange={(e) => setCenterAddress(e.target.value)}
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                />
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-slate-500 mb-1">Phone</label>
                  <input
                    type="text"
                    value={centerPhone}
                    onChange={(e) => setCenterPhone(e.target.value)}
                    className="w-full h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                  />
                </div>
                <div>
                  <label className="block text-slate-500 mb-1">GST (%)</label>
                  <input
                    type="number"
                    step="0.5"
                    min={0}
                    max={35}
                    value={centerTax}
                    onChange={(e) => setCenterTax(Number(e.target.value))}
                    className="w-full h-9 px-2.5 font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                  />
                </div>
                <div>
                  <label className="block text-slate-500 mb-1">Chairs</label>
                  <input
                    type="number"
                    min={1}
                    max={200}
                    value={centerChairs}
                    onChange={(e) => setCenterChairs(Number(e.target.value))}
                    className="w-full h-9 px-2.5 font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                  />
                </div>
              </div>
              <div className="pt-2 flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setShowCenterModal(false)}
                  className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingCenter}
                  className="px-4 py-2 font-medium text-white bg-slate-900 dark:bg-teal-600 rounded-lg"
                >
                  {savingCenter ? 'Creating...' : 'Create Branch'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

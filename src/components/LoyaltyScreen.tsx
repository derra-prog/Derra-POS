import React, { useState } from 'react';
import { Award, Download, MessageSquare, Printer, UserPlus, Star } from 'lucide-react';
import { Customer, OrderRecord } from '../types/pos';
import { DEFAULT_STORE_SETTINGS, StoreSettings, formatGHS } from '../config/storeConfig';

interface Props {
  customers: Customer[];
  orders: OrderRecord[];
  storeSettings?: StoreSettings;
  onAddCustomer: (c: Omit<Customer, 'id' | 'tier' | 'points' | 'stamps'>) => Promise<void>;
}

export const LoyaltyScreen: React.FC<Props> = ({
  customers,
  orders,
  storeSettings = DEFAULT_STORE_SETTINGS,
  onAddCustomer,
}) => {
  const [selectedCustomer, setSelectedCustomer] = useState<Customer>(customers[0]);
  const [selectedReceipt, setSelectedReceipt] = useState<OrderRecord | null>(orders[0] || null);
  const [showNewCustomer, setShowNewCustomer] = useState(false);
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [actionNotice, setActionNotice] = useState<string | null>(null);

  const activeCustomer =
    customers.find((c) => c.id === selectedCustomer?.id) || customers[0];

  const handleCreateCustomer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fullName.trim()) return;
    await onAddCustomer({
      full_name: fullName.trim(),
      phone: phone.trim(),
      email: email.trim(),
    });
    setFullName('');
    setPhone('');
    setEmail('');
    setShowNewCustomer(false);
  };

  const handleDownloadReceipt = () => {
    if (!selectedReceipt) return;
    const lines = [
      storeSettings.businessName.toUpperCase(),
      storeSettings.location,
      `Tel: ${storeSettings.phone}`,
      '----------------------------------------',
      `Receipt #: ${selectedReceipt.receipt_number}`,
      `Date: ${new Date(selectedReceipt.created_at).toLocaleString()}`,
      `Customer: ${selectedReceipt.customer_name || 'Walk-in Guest'}`,
      '----------------------------------------',
      ...selectedReceipt.items.map(
        (it) => `${it.quantity}x ${it.product_name} — ${formatGHS(Number(it.line_total))}`
      ),
      '----------------------------------------',
      `Subtotal: ${formatGHS(Number(selectedReceipt.subtotal))}`,
      `Discount: -${formatGHS(Number(selectedReceipt.discount))}`,
      `Tax: ${formatGHS(Number(selectedReceipt.tax))}`,
      `TOTAL PAID (${selectedReceipt.payment_method}): ${formatGHS(Number(selectedReceipt.total))}`,
      '----------------------------------------',
      storeSettings.receiptFooter,
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/plain;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${selectedReceipt.receipt_number}.txt`;
    link.click();
    URL.revokeObjectURL(url);

    setActionNotice(`Receipt ${selectedReceipt.receipt_number} downloaded!`);
    setTimeout(() => setActionNotice(null), 3000);
  };

  const triggerReceiptAction = (channel: string) => {
    if (!selectedReceipt) return;
    setActionNotice(`${channel} triggered for ${selectedReceipt.receipt_number}`);
    setTimeout(() => setActionNotice(null), 3000);
    if (channel === 'Print') window.print();
  };

  return (
    <div className="space-y-5">
      {/* Top Customer Profile & Loyalty Card */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div>
            <h2 className="text-base font-bold text-slate-800">
              Customer Loyalty & Receipt Management
            </h2>
            <p className="text-xs text-slate-500">Reward tiers, stamp progress, and digital receipts</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={activeCustomer?.id || ''}
              onChange={(e) => {
                const found = customers.find((c) => c.id === e.target.value);
                if (found) setSelectedCustomer(found);
              }}
              className="px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold bg-slate-50"
            >
              {customers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.full_name}
                </option>
              ))}
            </select>
            <button
              onClick={() => setShowNewCustomer(true)}
              className="px-3.5 py-2 rounded-xl bg-emerald-900 hover:bg-emerald-800 text-white text-xs font-semibold flex items-center gap-1.5"
            >
              <UserPlus className="w-4 h-4" /> New Member
            </button>
          </div>
        </div>

        {activeCustomer && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 p-4 rounded-xl bg-[#f7faf8] border border-emerald-900/10">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-full bg-emerald-900 text-white font-bold flex items-center justify-center text-base shrink-0">
                {activeCustomer.full_name
                  .split(' ')
                  .map((n) => n[0])
                  .join('')
                  .slice(0, 2)}
              </div>
              <div>
                <p className="text-sm font-bold text-slate-900">{activeCustomer.full_name}</p>
                <span className="inline-flex items-center gap-1 mt-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-100 text-amber-900">
                  <Award className="w-3 h-3" /> {activeCustomer.tier}
                </span>
                <p className="text-[11px] text-slate-500 mt-1">{activeCustomer.phone}</p>
              </div>
            </div>

            <div className="flex flex-col justify-center">
              <span className="text-[11px] font-semibold uppercase text-slate-400">
                Points Balance
              </span>
              <span className="text-2xl font-extrabold text-emerald-900">
                {activeCustomer.points.toLocaleString()} pts
              </span>
              <span className="text-[11px] text-slate-500">10 pts earned per ₵1 spent</span>
            </div>

            <div className="flex flex-col justify-center">
              <div className="flex items-center justify-between text-xs font-semibold text-slate-600 mb-1.5">
                <span>Active Loyalty Stamps</span>
                <span>{activeCustomer.stamps} / 10</span>
              </div>
              <div className="grid grid-cols-10 gap-1">
                {Array.from({ length: 10 }).map((_, idx) => (
                  <div
                    key={idx}
                    className={`h-6 rounded-md flex items-center justify-center ${
                      idx < activeCustomer.stamps
                        ? 'bg-emerald-800 text-white'
                        : 'bg-slate-200/70 text-slate-400'
                    }`}
                  >
                    <Star className="w-3 h-3 fill-current" />
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Bottom: Digital Receipt Manager & Preview */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200/80 shadow-sm p-4 sm:p-5">
          <h3 className="text-sm font-bold text-slate-800 mb-3">Digital Receipt Manager</h3>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-[11px] font-bold uppercase text-slate-400">
                  <th className="py-2 px-3">Receipt #</th>
                  <th className="py-2 px-3">Customer</th>
                  <th className="py-2 px-3">Method</th>
                  <th className="py-2 px-3 text-right">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {orders.map((ord) => (
                  <tr
                    key={ord.id}
                    onClick={() => setSelectedReceipt(ord)}
                    className={`cursor-pointer transition ${
                      selectedReceipt?.id === ord.id ? 'bg-emerald-50/80' : 'hover:bg-slate-50'
                    }`}
                  >
                    <td className="py-3 px-3 font-bold text-emerald-900">{ord.receipt_number}</td>
                    <td className="py-3 px-3 text-slate-700">{ord.customer_name || 'Walk-in Guest'}</td>
                    <td className="py-3 px-3">
                      <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-semibold text-[11px]">
                        {ord.payment_method}
                      </span>
                    </td>
                    <td className="py-3 px-3 text-right font-bold text-slate-900">
                      {formatGHS(Number(ord.total))}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Receipt Preview Card */}
        <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200/80 shadow-sm p-4 sm:p-5">
          {selectedReceipt ? (
            <div>
              <div className="text-center pb-3 border-b border-dashed border-slate-200">
                <p className="text-xs font-extrabold tracking-widest uppercase text-emerald-900">
                  {storeSettings.businessName}
                </p>
                <p className="text-[11px] text-slate-500">
                  {storeSettings.location} • Tel: {storeSettings.phone}
                </p>
                <p className="text-sm font-bold text-slate-800 mt-1">
                  {selectedReceipt.receipt_number}
                </p>
                <p className="text-[11px] text-slate-400">
                  {new Date(selectedReceipt.created_at).toLocaleString()}
                </p>
              </div>

              <div className="py-3 border-b border-dashed border-slate-200 space-y-1.5 text-xs">
                {selectedReceipt.items.map((it, idx) => (
                  <div key={idx} className="flex justify-between text-slate-700">
                    <span>
                      {it.quantity}x {it.product_name}
                    </span>
                    <span className="font-semibold">{formatGHS(Number(it.line_total))}</span>
                  </div>
                ))}
              </div>

              <div className="py-3 space-y-1 text-xs">
                <div className="flex justify-between text-slate-500">
                  <span>Subtotal</span>
                  <span>{formatGHS(Number(selectedReceipt.subtotal))}</span>
                </div>
                <div className="flex justify-between text-rose-600">
                  <span>Discount</span>
                  <span>-{formatGHS(Number(selectedReceipt.discount))}</span>
                </div>
                <div className="flex justify-between text-slate-500">
                  <span>Tax</span>
                  <span>{formatGHS(Number(selectedReceipt.tax))}</span>
                </div>
                <div className="flex justify-between text-sm font-extrabold text-slate-900 pt-1.5 border-t border-slate-100">
                  <span>Total Paid ({selectedReceipt.payment_method})</span>
                  <span>{formatGHS(Number(selectedReceipt.total))}</span>
                </div>
              </div>

              <p className="text-[11px] text-center text-slate-500 italic border-t border-dashed border-slate-200 pt-2.5 mb-2">
                {storeSettings.receiptFooter}
              </p>

              {actionNotice && (
                <p className="text-[11px] font-semibold text-emerald-800 bg-emerald-50 px-3 py-1.5 rounded-lg mb-2 text-center">
                  {actionNotice}
                </p>
              )}

              <div className="grid grid-cols-3 gap-2 pt-1">
                <button
                  onClick={handleDownloadReceipt}
                  className="py-2 px-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-[11px] font-semibold flex items-center justify-center gap-1"
                >
                  <Download className="w-3.5 h-3.5" /> Download
                </button>
                <button
                  onClick={() => triggerReceiptAction('SMS Receipt')}
                  className="py-2 px-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-[11px] font-semibold flex items-center justify-center gap-1"
                >
                  <MessageSquare className="w-3.5 h-3.5" /> SMS
                </button>
                <button
                  onClick={() => triggerReceiptAction('Print')}
                  className="py-2 px-2 rounded-xl bg-emerald-900 text-white hover:bg-emerald-800 text-[11px] font-semibold flex items-center justify-center gap-1"
                >
                  <Printer className="w-3.5 h-3.5" /> Print
                </button>
              </div>
            </div>
          ) : (
            <p className="text-xs text-slate-400 text-center py-12">Select a receipt to preview</p>
          )}
        </div>
      </div>

      {/* New Customer Modal */}
      {showNewCustomer && (
        <div className="fixed inset-0 bg-slate-900/40 flex items-center justify-center p-4 z-50">
          <form
            onSubmit={handleCreateCustomer}
            className="bg-white rounded-2xl max-w-md w-full p-6 shadow-xl space-y-4"
          >
            <h3 className="text-base font-bold text-slate-800">Enroll Loyalty Member</h3>
            <div>
              <label className="text-xs font-semibold text-slate-600">Full Name</label>
              <input
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Ama Boateng"
                className="mt-1 w-full px-3 py-2 text-xs border border-slate-200 rounded-xl"
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-600">Phone Number</label>
              <input
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="0555057204"
                className="mt-1 w-full px-3 py-2 text-xs border border-slate-200 rounded-xl"
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-600">Email</label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="ama@example.com"
                className="mt-1 w-full px-3 py-2 text-xs border border-slate-200 rounded-xl"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowNewCustomer(false)}
                className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 text-xs font-semibold bg-emerald-900 text-white rounded-xl hover:bg-emerald-800"
              >
                Enroll Member
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};

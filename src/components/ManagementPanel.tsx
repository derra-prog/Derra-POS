import React, { useState } from 'react';
import { Check, Eye, RotateCcw, Settings, Shield, Smartphone } from 'lucide-react';
import {
  DEFAULT_STORE_SETTINGS,
  StoreSettings,
  formatGHS,
  saveStoreSettings,
} from '../config/storeConfig';
import { OrderRecord } from '../types/pos';
import { ReceiptPrintPreview } from './ReceiptPrintPreview';

interface Props {
  mode: 'staff' | 'settings';
  currentUserId?: string;
  storeSettings: StoreSettings;
  onUpdateSettings: (next: StoreSettings) => void;
  canInstallApp?: boolean;
  onTriggerInstall?: () => void;
}

const SAMPLE_PREVIEW_ORDER: OrderRecord = {
  id: 'preview-order',
  receipt_number: 'RCP-4820',
  customer_id: null,
  customer_name: 'Walk-in Guest',
  subtotal: 45.0,
  discount: 0,
  tax: 3.6,
  total: 48.6,
  payment_method: 'Mobile Money',
  points_earned: 486,
  status: 'Completed',
  created_at: new Date().toISOString(),
  items: [
    {
      product_name: 'Spiced Ginger Latte',
      unit_price: 25.0,
      quantity: 1,
      line_total: 25.0,
    },
    {
      product_name: 'Meat Pie',
      unit_price: 10.0,
      quantity: 2,
      line_total: 20.0,
    },
  ],
};

export const ManagementPanel: React.FC<Props> = ({
  mode,
  currentUserId,
  storeSettings,
  onUpdateSettings,
  canInstallApp,
  onTriggerInstall,
}) => {
  const [draft, setDraft] = useState<StoreSettings>(storeSettings);
  const [savedBanner, setSavedBanner] = useState(false);
  const [showPreview, setShowPreview] = useState(false);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned: StoreSettings = {
      ...draft,
      businessName: draft.businessName.trim() || DEFAULT_STORE_SETTINGS.businessName,
      tagline: draft.tagline.trim(),
      location: draft.location.trim(),
      phone: draft.phone.trim(),
      taxRatePercent: Math.max(0, Math.min(100, Number(draft.taxRatePercent) || 0)),
      defaultLowStockThreshold: Math.max(0, Math.floor(Number(draft.defaultLowStockThreshold) || 0)),
      receiptFooter: draft.receiptFooter.trim(),
    };
    saveStoreSettings(cleaned);
    onUpdateSettings(cleaned);
    setDraft(cleaned);
    setSavedBanner(true);
    setTimeout(() => setSavedBanner(false), 2500);
  };

  const handleResetDefaults = () => {
    setDraft(DEFAULT_STORE_SETTINGS);
    saveStoreSettings(DEFAULT_STORE_SETTINGS);
    onUpdateSettings(DEFAULT_STORE_SETTINGS);
    setSavedBanner(true);
    setTimeout(() => setSavedBanner(false), 2500);
  };

  if (mode === 'staff') {
    return (
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-5 space-y-4">
        <div className="flex items-center gap-2.5">
          <Shield className="w-5 h-5 text-emerald-800" />
          <div>
            <h2 className="text-base font-bold text-slate-800">Staff & Access Roles</h2>
            <p className="text-xs text-slate-500">
              Manage cashier checkout access and manager inventory/settings permissions
            </p>
          </div>
        </div>
        <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/70 text-xs text-slate-600 space-y-1">
          <p>
            <span className="font-bold text-slate-800">Cashier:</span> Checkout register, loyalty
            lookup, and receipt history.
          </p>
          <p>
            <span className="font-bold text-slate-800">Manager:</span> Full access to sales
            analytics, detailed inventory settings, CSV exports, and store/receipt configuration.
          </p>
          {currentUserId && (
            <p className="text-[11px] text-slate-400 pt-1 font-mono">Session ID: {currentUserId}</p>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <form
        onSubmit={handleSave}
        className="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-5 space-y-6"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-100">
          <div className="flex items-center gap-2.5">
            <Settings className="w-5 h-5 text-emerald-800" />
            <div>
              <h2 className="text-base font-bold text-slate-800">
                Store, Inventory & Receipt Settings
              </h2>
              <p className="text-xs text-slate-500">
                Configure store details, stock alert rules, and thermal receipt layout
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowPreview(true)}
              className="px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <Eye className="w-3.5 h-3.5 text-emerald-800" /> Preview Receipt
            </button>
            <button
              type="button"
              onClick={handleResetDefaults}
              className="px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <RotateCcw className="w-3.5 h-3.5" /> Reset
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-xl bg-emerald-900 hover:bg-emerald-800 text-white text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <Check className="w-3.5 h-3.5" /> Save Settings
            </button>
          </div>
        </div>

        {savedBanner && (
          <div className="px-4 py-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-semibold">
            Settings saved and applied across Derra POS.
          </div>
        )}

        {/* Store Identity */}
        <div className="space-y-3">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">
            Store Identity
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="text-xs font-semibold text-slate-600">Business Name</label>
              <input
                type="text"
                value={draft.businessName}
                onChange={(e) => setDraft({ ...draft, businessName: e.target.value })}
                className="mt-1 w-full px-3 py-2 text-xs border border-slate-200 rounded-xl"
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-600">Tagline</label>
              <input
                type="text"
                value={draft.tagline}
                onChange={(e) => setDraft({ ...draft, tagline: e.target.value })}
                className="mt-1 w-full px-3 py-2 text-xs border border-slate-200 rounded-xl"
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-600">Location</label>
              <input
                type="text"
                value={draft.location}
                onChange={(e) => setDraft({ ...draft, location: e.target.value })}
                className="mt-1 w-full px-3 py-2 text-xs border border-slate-200 rounded-xl"
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-600">Phone Number</label>
              <input
                type="text"
                value={draft.phone}
                onChange={(e) => setDraft({ ...draft, phone: e.target.value })}
                className="mt-1 w-full px-3 py-2 text-xs border border-slate-200 rounded-xl"
              />
            </div>
          </div>
        </div>

        {/* Inventory & Stock Rules */}
        <div className="space-y-3 pt-4 border-t border-slate-100">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">
            Inventory & Stock Controls
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="text-xs font-semibold text-slate-600">
                Default Low-Stock Alert Threshold (units)
              </label>
              <input
                type="number"
                min="0"
                value={draft.defaultLowStockThreshold}
                onChange={(e) =>
                  setDraft({ ...draft, defaultLowStockThreshold: Number(e.target.value) })
                }
                className="mt-1 w-full px-3 py-2 text-xs border border-slate-200 rounded-xl"
              />
            </div>
            <div className="flex items-end">
              <label className="w-full flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50/70 cursor-pointer">
                <div>
                  <p className="text-xs font-semibold text-slate-700">Block Out-of-Stock Sales</p>
                  <p className="text-[11px] text-slate-500">
                    Prevent adding items with 0 stock at checkout
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={draft.blockOutOfStockSales}
                  onChange={(e) => setDraft({ ...draft, blockOutOfStockSales: e.target.checked })}
                  className="w-4 h-4 accent-emerald-800"
                />
              </label>
            </div>
          </div>
        </div>

        {/* Tax & Receipt Print Accuracy */}
        <div className="space-y-3 pt-4 border-t border-slate-100">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">
            Tax & Receipt Print Accuracy
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="text-xs font-semibold text-slate-600">Tax Rate (%)</label>
              <input
                type="number"
                step="0.1"
                min="0"
                max="100"
                value={draft.taxRatePercent}
                onChange={(e) => setDraft({ ...draft, taxRatePercent: Number(e.target.value) })}
                className="mt-1 w-full px-3 py-2 text-xs border border-slate-200 rounded-xl"
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-600">Thermal Roll Width</label>
              <select
                value={draft.receiptPaperWidth}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    receiptPaperWidth: e.target.value as '80mm' | '58mm',
                  })
                }
                className="mt-1 w-full px-3 py-2 text-xs border border-slate-200 rounded-xl"
              >
                <option value="80mm">80mm Standard Thermal Receipt</option>
                <option value="58mm">58mm Compact Thermal Receipt</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
            <label className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50/70 cursor-pointer">
              <span className="text-xs font-semibold text-slate-700">Show Tax Line on Receipt</span>
              <input
                type="checkbox"
                checked={draft.showTaxOnReceipt}
                onChange={(e) => setDraft({ ...draft, showTaxOnReceipt: e.target.checked })}
                className="w-4 h-4 accent-emerald-800"
              />
            </label>
            <label className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50/70 cursor-pointer">
              <span className="text-xs font-semibold text-slate-700">
                Show Loyalty Points on Receipt
              </span>
              <input
                type="checkbox"
                checked={draft.showLoyaltyPointsOnReceipt}
                onChange={(e) =>
                  setDraft({ ...draft, showLoyaltyPointsOnReceipt: e.target.checked })
                }
                className="w-4 h-4 accent-emerald-800"
              />
            </label>
          </div>

          <div>
            <label className="text-xs font-semibold text-slate-600">Receipt Footer Message</label>
            <textarea
              rows={2}
              value={draft.receiptFooter}
              onChange={(e) => setDraft({ ...draft, receiptFooter: e.target.value })}
              className="mt-1 w-full px-3 py-2 text-xs border border-slate-200 rounded-xl"
            />
          </div>
        </div>

        {canInstallApp && onTriggerInstall && (
          <div className="pt-4 border-t border-slate-100 flex items-center justify-between">
            <div className="text-xs text-slate-600">
              <p className="font-semibold text-slate-800">Installable PWA Available</p>
              <p className="text-[11px] text-slate-500">
                Add {draft.businessName} ({formatGHS(SAMPLE_PREVIEW_ORDER.total)} sample) to home
                screen
              </p>
            </div>
            <button
              type="button"
              onClick={onTriggerInstall}
              className="px-3.5 py-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-900 text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <Smartphone className="w-4 h-4" /> Install App
            </button>
          </div>
        )}
      </form>

      {showPreview && (
        <ReceiptPrintPreview
          order={SAMPLE_PREVIEW_ORDER}
          storeSettings={draft}
          onClose={() => setShowPreview(false)}
        />
      )}
    </div>
  );
};

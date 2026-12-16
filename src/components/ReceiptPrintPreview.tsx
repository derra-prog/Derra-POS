import React from 'react';
import { Printer, X } from 'lucide-react';
import { OrderRecord } from '../types/pos';
import { StoreSettings, formatGHS } from '../config/storeConfig';

interface Props {
  order: OrderRecord;
  storeSettings: StoreSettings;
  onClose: () => void;
}

export const ReceiptPrintPreview: React.FC<Props> = ({
  order,
  storeSettings,
  onClose,
}) => {
  const isNarrow = storeSettings.receiptPaperWidth === '58mm';
  const logoSrc = `${import.meta.env.BASE_URL}derra-logo.jpg`;

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="fixed inset-0 bg-slate-950/60 flex items-center justify-center p-4 z-50 print:static print:bg-transparent print:p-0">
      <style>{`
        @media print {
          body * {
            visibility: hidden !important;
          }
          #derra-printable-receipt,
          #derra-printable-receipt * {
            visibility: visible !important;
          }
          #derra-printable-receipt {
            position: fixed !important;
            left: 0 !important;
            top: 0 !important;
            width: ${isNarrow ? '58mm' : '80mm'} !important;
            max-width: ${isNarrow ? '58mm' : '80mm'} !important;
            margin: 0 !important;
            padding: 4mm !important;
            box-shadow: none !important;
            border: none !important;
            border-radius: 0 !important;
          }
          .no-print {
            display: none !important;
          }
        }
      `}</style>

      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-md w-full overflow-hidden flex flex-col max-h-[92vh] print:max-h-none print:shadow-none print:border-0 print:rounded-none">
        {/* Modal Header (Hidden on Print) */}
        <div className="no-print flex items-center justify-between px-4 py-3 border-b border-slate-100 bg-slate-50">
          <div>
            <h3 className="text-sm font-bold text-slate-800">Receipt Print Preview</h3>
            <p className="text-[11px] text-slate-500">
              Format: {storeSettings.receiptPaperWidth} Thermal • Currency: GHS (₵)
            </p>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={handlePrint}
              className="px-3 py-1.5 rounded-xl bg-emerald-900 hover:bg-emerald-800 text-white text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <Printer className="w-3.5 h-3.5" /> Print
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close preview"
              className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-200/70"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Scrollable Paper Container */}
        <div className="p-4 bg-slate-100/80 overflow-y-auto flex justify-center print:p-0 print:bg-white print:overflow-visible">
          <div
            id="derra-printable-receipt"
            style={{ width: isNarrow ? '220px' : '302px' }}
            className="bg-white text-slate-900 p-4 rounded-xl border border-dashed border-slate-300 shadow-sm font-mono text-[11px] leading-relaxed tabular-nums shrink-0"
          >
            {/* Store Header */}
            <div className="text-center pb-3 border-b border-dashed border-slate-300">
              <img
                src={logoSrc}
                alt={storeSettings.businessName}
                className="w-10 h-10 rounded-lg object-cover mx-auto mb-1.5"
              />
              <p className="text-sm font-extrabold tracking-tight text-slate-900">
                {storeSettings.businessName}
              </p>
              {storeSettings.tagline && (
                <p className="text-[10px] text-slate-600">{storeSettings.tagline}</p>
              )}
              <p className="text-[10px] text-slate-600 mt-0.5">{storeSettings.location}</p>
              {storeSettings.phone && (
                <p className="text-[10px] text-slate-600">Tel: {storeSettings.phone}</p>
              )}
            </div>

            {/* Receipt Metadata */}
            <div className="py-2.5 border-b border-dashed border-slate-300 space-y-1 text-[10px]">
              <div className="flex justify-between gap-2">
                <span className="text-slate-500">Receipt:</span>
                <span className="font-bold">{order.receipt_number}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-500">Date:</span>
                <span className="text-right">
                  {new Date(order.created_at).toLocaleString('en-GH', {
                    dateStyle: 'medium',
                    timeStyle: 'short',
                  })}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-500">Customer:</span>
                <span className="font-semibold truncate">{order.customer_name}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-500">Payment:</span>
                <span className="font-semibold">{order.payment_method}</span>
              </div>
            </div>

            {/* Line Items */}
            <div className="py-2.5 border-b border-dashed border-slate-300 space-y-2">
              {order.items.map((item, idx) => (
                <div key={`${item.product_name}-${idx}`}>
                  <div className="flex justify-between gap-2 font-semibold">
                    <span className="break-words">{item.product_name}</span>
                    <span className="shrink-0">{formatGHS(item.line_total)}</span>
                  </div>
                  <div className="flex justify-between text-[10px] text-slate-500">
                    <span>
                      {item.quantity} × {formatGHS(item.unit_price)}
                    </span>
                  </div>
                </div>
              ))}
            </div>

            {/* Totals Breakdown */}
            <div className="py-2.5 border-b border-dashed border-slate-300 space-y-1">
              <div className="flex justify-between">
                <span className="text-slate-600">Subtotal</span>
                <span>{formatGHS(order.subtotal)}</span>
              </div>

              {order.discount > 0 && (
                <div className="flex justify-between text-emerald-800">
                  <span>Discount</span>
                  <span>-{formatGHS(order.discount)}</span>
                </div>
              )}

              {storeSettings.showTaxOnReceipt && (
                <div className="flex justify-between">
                  <span className="text-slate-600">
                    Tax ({storeSettings.taxRatePercent}%)
                  </span>
                  <span>{formatGHS(order.tax)}</span>
                </div>
              )}

              <div className="flex justify-between pt-1.5 mt-1 border-t border-slate-200 text-xs font-extrabold">
                <span>TOTAL</span>
                <span>{formatGHS(order.total)}</span>
              </div>
            </div>

            {/* Loyalty Points & Footer */}
            <div className="pt-2.5 text-center space-y-1.5">
              {storeSettings.showLoyaltyPointsOnReceipt && order.points_earned > 0 && (
                <p className="text-[10px] font-bold text-emerald-900">
                  Points Earned: +{order.points_earned} pts
                </p>
              )}
              {storeSettings.receiptFooter && (
                <p className="text-[10px] text-slate-600 whitespace-pre-line">
                  {storeSettings.receiptFooter}
                </p>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

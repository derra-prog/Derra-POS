import React, { useMemo, useState } from 'react';
import {
  Smartphone,
  Banknote,
  QrCode,
  Search,
  Plus,
  Minus,
  Trash2,
  UserCheck,
  Tag,
  CheckCircle2,
} from 'lucide-react';
import { CartItem, Category, Customer, PaymentMethod, Product } from '../types/pos';
import { DEFAULT_STORE_SETTINGS, StoreSettings, formatGHS } from '../config/storeConfig';

interface Props {
  products: Product[];
  customers: Customer[];
  cart: CartItem[];
  selectedCustomerId: string;
  discount: number;
  storeSettings?: StoreSettings;
  onSelectCustomer: (id: string) => void;
  onSetDiscount: (val: number) => void;
  onAddToCart: (product: Product) => void;
  onUpdateQty: (productId: string, delta: number) => void;
  onClearCart: () => void;
  onCompleteSale: (method: PaymentMethod) => Promise<void>;
}

const CATEGORIES: Category[] = ['All', 'Coffee', 'Pastry', 'Cold Drinks', 'Merch'];

export const CheckoutScreen: React.FC<Props> = ({
  products,
  customers,
  cart,
  selectedCustomerId,
  discount,
  storeSettings = DEFAULT_STORE_SETTINGS,
  onSelectCustomer,
  onSetDiscount,
  onAddToCart,
  onUpdateQty,
  onClearCart,
  onCompleteSale,
}) => {
  const [activeCategory, setActiveCategory] = useState<Category>('All');
  const [search, setSearch] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('MoMo');
  const [processing, setProcessing] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const filteredProducts = useMemo(() => {
    return products.filter((p) => {
      const matchCat = activeCategory === 'All' || p.category === activeCategory;
      const matchQuery =
        p.name.toLowerCase().includes(search.toLowerCase()) ||
        p.sku.toLowerCase().includes(search.toLowerCase());
      return matchCat && matchQuery;
    });
  }, [products, activeCategory, search]);

  const taxRateDecimal = (storeSettings.taxRatePercent ?? 8) / 100;

  const subtotal = useMemo(
    () => cart.reduce((sum, item) => sum + item.product.price * item.quantity, 0),
    [cart]
  );
  const effectiveDiscount = Math.min(discount, subtotal);
  const tax = (subtotal - effectiveDiscount) * taxRateDecimal;
  const total = Math.max(0, subtotal - effectiveDiscount + tax);

  const handleCheckout = async () => {
    if (cart.length === 0 || processing) return;
    setProcessing(true);
    try {
      await onCompleteSale(paymentMethod);
      setToast(`Payment of ${formatGHS(total)} via ${paymentMethod} recorded!`);
      setTimeout(() => setToast(null), 3500);
    } finally {
      setProcessing(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-5 h-full">
      {/* Left: Product Catalog */}
      <div className="lg:col-span-8 bg-white rounded-2xl border border-slate-200/80 shadow-sm p-4 sm:p-5 flex flex-col">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
          <div className="relative flex-1">
            <Search className="w-5 h-5 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" strokeWidth={2.2} />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search item name or SKU..."
              className="w-full pl-11 pr-4 py-2.5 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-700/20 focus:border-emerald-700"
            />
          </div>
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0">
            {CATEGORIES.map((cat) => (
              <button
                key={cat}
                onClick={() => setActiveCategory(cat)}
                className={`px-4 py-2 rounded-full text-xs font-semibold whitespace-nowrap transition ${
                  activeCategory === cat
                    ? 'bg-emerald-900 text-white shadow-sm'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200/70'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>

        {toast && (
          <div className="mb-4 px-4 py-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-semibold flex items-center gap-2">
            <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0" strokeWidth={2.2} />
            {toast}
          </div>
        )}

        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3 sm:gap-3.5 overflow-y-auto pr-1">
          {filteredProducts.map((product) => {
            const outOfStock = product.stock <= 0;
            const lowStock = product.stock > 0 && product.stock <= product.low_stock_threshold;
            return (
              <button
                key={product.id}
                disabled={outOfStock}
                onClick={() => onAddToCart(product)}
                className={`group text-left p-3 sm:p-3.5 rounded-xl border transition flex flex-col justify-between ${
                  outOfStock
                    ? 'bg-slate-50 border-slate-200 opacity-55 cursor-not-allowed'
                    : 'bg-white border-slate-200/90 hover:border-emerald-700 hover:shadow-md active:scale-[0.99]'
                }`}
              >
                <div>
                  <div className="w-full h-20 sm:h-24 rounded-lg bg-[#f6f8f7] flex items-center justify-center overflow-hidden mb-2.5">
                    {product.image_url ? (
                      <img
                        src={product.image_url}
                        alt={product.name}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                      />
                    ) : (
                      <span className="text-4xl sm:text-5xl group-hover:scale-105 transition-transform">
                        {product.icon}
                      </span>
                    )}
                  </div>
                  <p className="text-xs font-bold text-slate-800 line-clamp-1">{product.name}</p>
                  <p className="text-[11px] text-slate-400 mt-0.5">{product.sku}</p>
                </div>
                <div className="flex items-center justify-between mt-3 pt-2 border-t border-slate-100 gap-1">
                  <span className="text-xs sm:text-sm font-extrabold text-emerald-900">
                    {formatGHS(product.price)}
                  </span>
                  <span
                    className={`text-[10px] font-semibold px-1.5 py-0.5 rounded shrink-0 ${
                      outOfStock
                        ? 'bg-rose-100 text-rose-700'
                        : lowStock
                        ? 'bg-amber-100 text-amber-800'
                        : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    {outOfStock ? 'Out' : `${product.stock} left`}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Right: Current Order & Payment */}
      <div
        id="mobile-cart-section"
        className="lg:col-span-4 bg-white rounded-2xl border border-slate-200/80 shadow-sm p-4 sm:p-5 flex flex-col justify-between scroll-mt-16"
      >
        <div>
          <div className="flex items-center justify-between pb-3 border-b border-slate-100">
            <h2 className="text-base font-bold text-slate-800">Current Order</h2>
            {cart.length > 0 && (
              <button
                onClick={onClearCart}
                className="text-xs font-medium text-rose-600 hover:text-rose-700 flex items-center gap-1"
              >
                <Trash2 className="w-4 h-4" strokeWidth={2.2} /> Clear
              </button>
            )}
          </div>

          {/* Customer Selector */}
          <div className="mt-3">
            <label className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 flex items-center gap-1 mb-1">
              <UserCheck className="w-4 h-4" strokeWidth={2.2} /> Loyalty Customer
            </label>
            <select
              value={selectedCustomerId}
              onChange={(e) => onSelectCustomer(e.target.value)}
              className="w-full text-xs font-medium bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-700 focus:outline-none focus:border-emerald-700"
            >
              <option value="">Walk-in Guest (No Points)</option>
              {customers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.full_name} ({c.tier} • {c.points.toLocaleString()} pts)
                </option>
              ))}
            </select>
          </div>

          {/* Cart Items */}
          <div className="mt-4 space-y-2.5 max-h-[260px] overflow-y-auto pr-1">
            {cart.length === 0 ? (
              <div className="py-12 text-center text-slate-400 text-xs">
                Tap products on the left to build an order.
              </div>
            ) : (
              cart.map(({ product, quantity }) => (
                <div
                  key={product.id}
                  className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 border border-slate-100"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    {product.image_url ? (
                      <img
                        src={product.image_url}
                        alt={product.name}
                        className="w-11 h-11 rounded-lg object-cover shrink-0 border border-slate-200"
                      />
                    ) : (
                      <span className="text-2xl shrink-0">{product.icon}</span>
                    )}
                    <div className="truncate">
                      <p className="text-xs font-bold text-slate-800 truncate">{product.name}</p>
                      <p className="text-[11px] text-slate-500">
                        {formatGHS(product.price * quantity)}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      onClick={() => onUpdateQty(product.id, -1)}
                      className="w-8 h-8 rounded-lg bg-white border border-slate-200 flex items-center justify-center hover:bg-slate-100"
                    >
                      <Minus className="w-4 h-4" strokeWidth={2.4} />
                    </button>
                    <span className="w-6 text-center text-xs font-bold">{quantity}</span>
                    <button
                      onClick={() => onUpdateQty(product.id, 1)}
                      disabled={quantity >= product.stock}
                      className="w-8 h-8 rounded-lg bg-white border border-slate-200 flex items-center justify-center hover:bg-slate-100 disabled:opacity-40"
                    >
                      <Plus className="w-4 h-4" strokeWidth={2.4} />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Totals & Payment Methods */}
        <div className="pt-4 border-t border-slate-100 mt-4 space-y-3">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Subtotal</span>
            <span className="font-semibold text-slate-800">{formatGHS(subtotal)}</span>
          </div>
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span className="flex items-center gap-1">
              <Tag className="w-4 h-4 text-emerald-700" strokeWidth={2.2} /> Discount (₵)
            </span>
            <input
              type="number"
              min={0}
              step={0.5}
              value={discount}
              onChange={(e) => onSetDiscount(Math.max(0, Number(e.target.value)))}
              className="w-24 text-right px-2 py-1 rounded-lg border border-slate-200 text-xs font-semibold text-rose-600"
            />
          </div>
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Tax ({storeSettings.taxRatePercent ?? 8}%)</span>
            <span className="font-semibold text-slate-800">{formatGHS(tax)}</span>
          </div>

          <button
            onClick={handleCheckout}
            disabled={cart.length === 0 || processing}
            className="w-full py-3.5 px-4 rounded-xl bg-emerald-900 hover:bg-emerald-800 disabled:bg-slate-300 text-white font-bold text-sm flex items-center justify-between shadow-sm transition cursor-pointer"
          >
            <span>{processing ? 'Processing...' : 'Charge Total'}</span>
            <span className="text-base font-extrabold">{formatGHS(total)}</span>
          </button>

          <div>
            <p className="text-[11px] font-semibold text-slate-400 text-center mb-2">
              Quick Payment Method
            </p>
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  { id: 'MoMo', icon: Smartphone },
                  { id: 'Cash', icon: Banknote },
                  { id: 'QR', icon: QrCode },
                ] as const
              ).map(({ id, icon: Icon }) => (
                <button
                  key={id}
                  onClick={() => setPaymentMethod(id)}
                  className={`py-2.5 px-2 rounded-xl border text-xs font-semibold flex flex-col items-center gap-1.5 transition ${
                    paymentMethod === id
                      ? 'border-emerald-800 bg-emerald-50 text-emerald-900'
                      : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  <Icon className="w-6 h-6" strokeWidth={2.2} />
                  {id}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

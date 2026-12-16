import React, { useMemo, useState } from 'react';
import {
  TrendingUp,
  ShoppingBag,
  Receipt,
  AlertTriangle,
  PlusCircle,
  Upload,
  X,
  SlidersHorizontal,
  Search,
  Trash2,
} from 'lucide-react';
import { OrderRecord, Product } from '../types/pos';
import {
  DEFAULT_STORE_SETTINGS,
  StoreSettings,
  formatGHS,
} from '../config/storeConfig';
import { readImageFileAsDataUrl } from '../utils/itemImage';

interface Props {
  products: Product[];
  orders: OrderRecord[];
  storeSettings?: StoreSettings;
  onRestockProduct: (productId: string, addQty: number) => Promise<void>;
  onAddProduct: (product: Omit<Product, 'id'>) => Promise<void>;
  onUpdateProduct?: (productId: string, updates: Partial<Product>) => Promise<void>;
  onDeleteProduct?: (productId: string) => Promise<void>;
}

export const DashboardScreen: React.FC<Props> = ({
  products,
  orders,
  storeSettings = DEFAULT_STORE_SETTINGS,
  onRestockProduct,
  onAddProduct,
  onUpdateProduct,
  onDeleteProduct,
}) => {
  const defaultThreshold = storeSettings.defaultLowStockThreshold ?? 15;

  const [searchQuery, setSearchQuery] = useState('');
  const [stockFilter, setStockFilter] = useState<'all' | 'low' | 'out'>('all');

  // Add New Product Modal state
  const [showNewModal, setShowNewModal] = useState(false);
  const [newName, setNewName] = useState('');
  const [newSku, setNewSku] = useState('');
  const [newCat, setNewCat] = useState<Product['category']>('Coffee');
  const [newPrice, setNewPrice] = useState('15.00');
  const [newStock, setNewStock] = useState('30');
  const [newThreshold, setNewThreshold] = useState(String(defaultThreshold));
  const [newImageUrl, setNewImageUrl] = useState<string>('');
  const [uploadingPhoto, setUploadingPhoto] = useState(false);

  // Detailed Item Settings Modal state
  const [editingItem, setEditingItem] = useState<Product | null>(null);
  const [editName, setEditName] = useState('');
  const [editSku, setEditSku] = useState('');
  const [editCat, setEditCat] = useState<Product['category']>('Coffee');
  const [editPrice, setEditPrice] = useState('0.00');
  const [editStock, setEditStock] = useState('0');
  const [editThreshold, setEditThreshold] = useState(String(defaultThreshold));
  const [editImageUrl, setEditImageUrl] = useState<string>('');
  const [savingEdit, setSavingEdit] = useState(false);

  const stats = useMemo(() => {
    const revenue = orders.reduce((sum, o) => sum + Number(o.total), 0);
    const count = orders.length;
    const avgTicket = count > 0 ? revenue / count : 0;
    const lowCount = products.filter((p) => p.stock <= p.low_stock_threshold).length;
    return { revenue, count, avgTicket, lowCount };
  }, [orders, products]);

  const filteredProducts = useMemo(() => {
    return products.filter((item) => {
      const q = searchQuery.trim().toLowerCase();
      const matchesSearch =
        !q ||
        item.name.toLowerCase().includes(q) ||
        item.sku.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q);
      if (!matchesSearch) return false;
      if (stockFilter === 'out') return item.stock === 0;
      if (stockFilter === 'low') return item.stock > 0 && item.stock <= item.low_stock_threshold;
      return true;
    });
  }, [products, searchQuery, stockFilter]);

  const weeklyBars = [
    { day: 'Mon', val: 42 },
    { day: 'Tue', val: 58 },
    { day: 'Wed', val: 51 },
    { day: 'Thu', val: 76 },
    { day: 'Fri', val: 92 },
    { day: 'Sat', val: 84 },
    { day: 'Sun', val: 68 },
  ];

  const handlePhotoChange = async (
    e: React.ChangeEvent<HTMLInputElement>,
    mode: 'new' | 'edit'
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingPhoto(true);
    try {
      const compressed = await readImageFileAsDataUrl(file);
      if (mode === 'new') {
        setNewImageUrl(compressed);
      } else {
        setEditImageUrl(compressed);
      }
    } finally {
      setUploadingPhoto(false);
    }
  };

  const handleCreateProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim() || !newSku.trim() || uploadingPhoto) return;
    await onAddProduct({
      sku: newSku.trim().toUpperCase(),
      name: newName.trim(),
      category: newCat,
      price: Math.max(0, Number(newPrice) || 0),
      stock: Math.max(0, Math.floor(Number(newStock) || 0)),
      low_stock_threshold: Math.max(0, Math.floor(Number(newThreshold) || defaultThreshold)),
      icon:
        newCat === 'Coffee'
          ? '☕'
          : newCat === 'Pastry'
          ? '🥐'
          : newCat === 'Cold Drinks'
          ? '🧊'
          : '🛍️',
      image_url: newImageUrl.trim() ? newImageUrl.trim() : null,
    });
    setNewName('');
    setNewSku('');
    setNewImageUrl('');
    setNewThreshold(String(defaultThreshold));
    setShowNewModal(false);
  };

  const openDetailedSettings = (item: Product) => {
    setEditingItem(item);
    setEditName(item.name);
    setEditSku(item.sku);
    setEditCat(item.category);
    setEditPrice(String(item.price));
    setEditStock(String(item.stock));
    setEditThreshold(String(item.low_stock_threshold));
    setEditImageUrl(item.image_url || '');
  };

  const handleSaveDetailedSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingItem || !onUpdateProduct || savingEdit || uploadingPhoto) return;
    setSavingEdit(true);
    try {
      await onUpdateProduct(editingItem.id, {
        name: editName.trim() || editingItem.name,
        sku: editSku.trim().toUpperCase() || editingItem.sku,
        category: editCat,
        price: Math.max(0, Number(editPrice) || 0),
        stock: Math.max(0, Math.floor(Number(editStock) || 0)),
        low_stock_threshold: Math.max(0, Math.floor(Number(editThreshold) || 0)),
        image_url: editImageUrl.trim() ? editImageUrl.trim() : null,
      });
      setEditingItem(null);
    } finally {
      setSavingEdit(false);
    }
  };

  const handleDeleteCurrentItem = async () => {
    if (!editingItem || !onDeleteProduct || savingEdit) return;
    setSavingEdit(true);
    try {
      await onDeleteProduct(editingItem.id);
      setEditingItem(null);
    } finally {
      setSavingEdit(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Top Header & KPI Cards */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
          <div>
            <h2 className="text-base font-bold text-slate-800">
              Real-time Sales Analytics & Inventory Stock Levels
            </h2>
            <p className="text-xs text-slate-500">
              Default low-stock alert: {defaultThreshold} units •{' '}
              {storeSettings.blockOutOfStockSales
                ? 'Out-of-stock checkout blocked'
                : 'Backorders permitted'}
            </p>
          </div>
          <button
            onClick={() => {
              setNewThreshold(String(defaultThreshold));
              setShowNewModal(true);
            }}
            className="px-3.5 py-2 rounded-xl bg-emerald-900 hover:bg-emerald-800 text-white text-xs font-semibold flex items-center gap-1.5"
          >
            <PlusCircle className="w-4 h-4" /> Add Product SKU
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="p-4 rounded-xl bg-[#f7faf8] border border-emerald-900/10">
            <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
              <span>Total Revenue</span>
              <TrendingUp className="w-4 h-4 text-emerald-700" />
            </div>
            <p className="text-2xl font-extrabold text-slate-900 mt-1.5">
              {formatGHS(stats.revenue)}
            </p>
            <p className="text-[11px] font-semibold text-emerald-700 mt-1">+14.2% vs last week</p>
          </div>

          <div className="p-4 rounded-xl bg-[#f7faf8] border border-emerald-900/10">
            <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
              <span>Orders Count</span>
              <ShoppingBag className="w-4 h-4 text-emerald-700" />
            </div>
            <p className="text-2xl font-extrabold text-slate-900 mt-1.5">{stats.count}</p>
            <p className="text-[11px] font-semibold text-emerald-700 mt-1">Completed checkouts</p>
          </div>

          <div className="p-4 rounded-xl bg-[#f7faf8] border border-emerald-900/10">
            <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
              <span>Average Ticket</span>
              <Receipt className="w-4 h-4 text-emerald-700" />
            </div>
            <p className="text-2xl font-extrabold text-slate-900 mt-1.5">
              {formatGHS(stats.avgTicket)}
            </p>
            <p className="text-[11px] font-semibold text-slate-500 mt-1">Per customer order</p>
          </div>

          <div className="p-4 rounded-xl bg-amber-50/60 border border-amber-200/70">
            <div className="flex items-center justify-between text-xs font-semibold text-amber-900">
              <span>Stock Alerts</span>
              <AlertTriangle className="w-4 h-4 text-amber-600" />
            </div>
            <p className="text-2xl font-extrabold text-amber-950 mt-1.5">{stats.lowCount}</p>
            <p className="text-[11px] font-semibold text-amber-700 mt-1">Items needing restock</p>
          </div>
        </div>

        {/* Daily Sales Velocity Chart */}
        <div className="mt-6 pt-5 border-t border-slate-100">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Daily Sales Velocity
            </h3>
            <span className="text-xs font-medium text-slate-400">Last 7 Days</span>
          </div>
          <div className="grid grid-cols-7 gap-3 items-end h-32 pt-4 px-2 bg-slate-50/70 rounded-xl border border-slate-100">
            {weeklyBars.map((bar) => (
              <div key={bar.day} className="flex flex-col items-center gap-1.5 h-full justify-end">
                <div
                  style={{ height: `${bar.val}%` }}
                  className="w-full max-w-[36px] rounded-t-lg bg-gradient-to-t from-emerald-900 to-emerald-600 transition-all"
                />
                <span className="text-[11px] font-semibold text-slate-500">{bar.day}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Inventory Stock Levels & Detailed Settings Table */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-4 sm:p-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
          <div>
            <h3 className="text-sm font-bold text-slate-800">
              Inventory Stock Levels & Detailed Settings
            </h3>
            <p className="text-[11px] text-slate-500">
              Configure item pricing, stock counts, alert thresholds, and photos per SKU
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search item or SKU..."
                className="pl-8 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-emerald-700"
              />
            </div>
            {(
              [
                { id: 'all', label: 'All' },
                { id: 'low', label: 'Low Stock' },
                { id: 'out', label: 'Out' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                onClick={() => setStockFilter(tab.id)}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition ${
                  stockFilter === tab.id
                    ? 'bg-emerald-900 text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200/70'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 text-[11px] font-bold uppercase text-slate-400">
                <th className="py-2.5 px-3">Item Name</th>
                <th className="py-2.5 px-3">SKU</th>
                <th className="py-2.5 px-3">Unit Price</th>
                <th className="py-2.5 px-3">Status</th>
                <th className="py-2.5 px-3">Stock / Alert</th>
                <th className="py-2.5 px-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {filteredProducts.map((item) => {
                const isOut = item.stock === 0;
                const isLow = item.stock > 0 && item.stock <= item.low_stock_threshold;
                const pct = Math.min(100, Math.round((item.stock / 100) * 100));
                return (
                  <tr key={item.id} className="hover:bg-slate-50/80">
                    <td className="py-3 px-3 font-semibold text-slate-800">
                      <div className="flex items-center gap-2.5">
                        {item.image_url ? (
                          <img
                            src={item.image_url}
                            alt={item.name}
                            className="w-8 h-8 rounded-lg object-cover border border-slate-200 shrink-0"
                          />
                        ) : (
                          <span className="w-8 h-8 rounded-lg bg-slate-100 flex items-center justify-center text-base shrink-0">
                            {item.icon}
                          </span>
                        )}
                        <div>
                          <p>{item.name}</p>
                          <p className="text-[10px] text-slate-400">{item.category}</p>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-3 text-slate-500 font-mono">{item.sku}</td>
                    <td className="py-3 px-3 font-bold text-emerald-900">
                      {formatGHS(item.price)}
                    </td>
                    <td className="py-3 px-3">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                          isOut
                            ? 'bg-rose-100 text-rose-700'
                            : isLow
                            ? 'bg-amber-100 text-amber-800'
                            : 'bg-emerald-100 text-emerald-800'
                        }`}
                      >
                        {isOut ? 'Out of Stock' : isLow ? 'Low Stock' : 'In Stock'}
                      </span>
                    </td>
                    <td className="py-3 px-3">
                      <div className="flex items-center gap-2.5">
                        <span className="font-bold text-slate-700 whitespace-nowrap">
                          {item.stock}{' '}
                          <span className="text-[10px] font-normal text-slate-400">
                            / alert {item.low_stock_threshold}
                          </span>
                        </span>
                        <div className="w-20 h-2 bg-slate-100 rounded-full overflow-hidden hidden sm:block">
                          <div
                            style={{ width: `${pct}%` }}
                            className={`h-full rounded-full ${
                              isOut ? 'bg-rose-500' : isLow ? 'bg-amber-500' : 'bg-emerald-700'
                            }`}
                          />
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-3 text-right">
                      <div className="inline-flex items-center justify-end gap-1.5">
                        <button
                          onClick={() => onRestockProduct(item.id, 25)}
                          className="px-2.5 py-1 rounded-lg border border-emerald-800/20 bg-emerald-50 hover:bg-emerald-100 text-emerald-900 font-semibold text-[11px] whitespace-nowrap"
                        >
                          +25 Restock
                        </button>
                        {onUpdateProduct && (
                          <button
                            onClick={() => openDetailedSettings(item)}
                            className="px-2.5 py-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 font-semibold text-[11px] inline-flex items-center gap-1 whitespace-nowrap"
                          >
                            <SlidersHorizontal className="w-3 h-3" /> Settings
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
      </div>

      {/* Add SKU Modal */}
      {showNewModal && (
        <div className="fixed inset-0 bg-slate-900/40 flex items-center justify-center p-4 z-50">
          <form
            onSubmit={handleCreateProduct}
            className="bg-white rounded-2xl max-w-md w-full p-6 shadow-xl space-y-4 max-h-[90vh] overflow-y-auto"
          >
            <h3 className="text-base font-bold text-slate-800">Add New Inventory Product</h3>

            {/* Item Photo Upload */}
            <div>
              <label className="text-xs font-semibold text-slate-600 block mb-1.5">
                Item Picture (Upload or Image URL)
              </label>
              <div className="flex items-center gap-3">
                <div className="w-16 h-16 rounded-xl border border-slate-200 bg-slate-50 flex items-center justify-center overflow-hidden shrink-0">
                  {newImageUrl ? (
                    <img src={newImageUrl} alt="Preview" className="w-full h-full object-cover" />
                  ) : (
                    <span className="text-2xl">📷</span>
                  )}
                </div>
                <div className="flex-1 space-y-1.5">
                  <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer">
                    <Upload className="w-3.5 h-3.5 text-emerald-800" />
                    <span>{uploadingPhoto ? 'Processing...' : 'Choose Photo'}</span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={(e) => handlePhotoChange(e, 'new')}
                      className="hidden"
                    />
                  </label>
                  {newImageUrl && (
                    <button
                      type="button"
                      onClick={() => setNewImageUrl('')}
                      className="ml-2 inline-flex items-center gap-1 text-[11px] font-semibold text-rose-600 hover:underline"
                    >
                      <X className="w-3 h-3" /> Remove
                    </button>
                  )}
                  <input
                    type="url"
                    placeholder="Or paste image URL (https://...)"
                    value={newImageUrl.startsWith('data:') ? '' : newImageUrl}
                    onChange={(e) => setNewImageUrl(e.target.value)}
                    className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg"
                  />
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-semibold text-slate-600">SKU Code</label>
                <input
                  required
                  placeholder="SKU0013"
                  value={newSku}
                  onChange={(e) => setNewSku(e.target.value)}
                  className="mt-1 w-full px-3 py-2 text-xs border border-slate-200 rounded-xl"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-600">Category</label>
                <select
                  value={newCat}
                  onChange={(e) => setNewCat(e.target.value as Product['category'])}
                  className="mt-1 w-full px-3 py-2 text-xs border border-slate-200 rounded-xl"
                >
                  <option value="Coffee">Coffee</option>
                  <option value="Pastry">Pastry</option>
                  <option value="Cold Drinks">Cold Drinks</option>
                  <option value="Merch">Merch</option>
                </select>
              </div>
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-600">Product Name</label>
              <input
                required
                placeholder="Hazelnut Cortado"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                className="mt-1 w-full px-3 py-2 text-xs border border-slate-200 rounded-xl"
              />
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="text-xs font-semibold text-slate-600">Price (₵)</label>
                <input
                  type="number"
                  step="0.01"
                  required
                  value={newPrice}
                  onChange={(e) => setNewPrice(e.target.value)}
                  className="mt-1 w-full px-3 py-2 text-xs border border-slate-200 rounded-xl"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-600">Initial Stock</label>
                <input
                  type="number"
                  required
                  value={newStock}
                  onChange={(e) => setNewStock(e.target.value)}
                  className="mt-1 w-full px-3 py-2 text-xs border border-slate-200 rounded-xl"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-600">Low Alert</label>
                <input
                  type="number"
                  min="0"
                  required
                  value={newThreshold}
                  onChange={(e) => setNewThreshold(e.target.value)}
                  className="mt-1 w-full px-3 py-2 text-xs border border-slate-200 rounded-xl"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowNewModal(false)}
                className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 text-xs font-semibold bg-emerald-900 text-white rounded-xl hover:bg-emerald-800"
              >
                Save Product
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Detailed Item Settings Modal */}
      {editingItem && (
        <div className="fixed inset-0 bg-slate-900/40 flex items-center justify-center p-4 z-50">
          <form
            onSubmit={handleSaveDetailedSettings}
            className="bg-white rounded-2xl max-w-md w-full p-6 shadow-xl space-y-4 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-800">Detailed Item Settings</h3>
              <button
                type="button"
                onClick={() => setEditingItem(null)}
                className="p-1 rounded-lg text-slate-400 hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div>
              <label className="text-xs font-semibold text-slate-600 block mb-1.5">
                Item Picture
              </label>
              <div className="flex items-center gap-3">
                <div className="w-16 h-16 rounded-xl border border-slate-200 bg-slate-50 flex items-center justify-center overflow-hidden shrink-0">
                  {editImageUrl ? (
                    <img src={editImageUrl} alt={editName} className="w-full h-full object-cover" />
                  ) : (
                    <span className="text-2xl">{editingItem.icon}</span>
                  )}
                </div>
                <div className="flex-1 space-y-1.5">
                  <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer">
                    <Upload className="w-3.5 h-3.5 text-emerald-800" />
                    <span>{uploadingPhoto ? 'Processing...' : 'Replace Photo'}</span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={(e) => handlePhotoChange(e, 'edit')}
                      className="hidden"
                    />
                  </label>
                  {editImageUrl && (
                    <button
                      type="button"
                      onClick={() => setEditImageUrl('')}
                      className="ml-2 inline-flex items-center gap-1 text-[11px] font-semibold text-rose-600 hover:underline"
                    >
                      <X className="w-3 h-3" /> Use Emoji
                    </button>
                  )}
                  <input
                    type="url"
                    placeholder="Or paste image URL (https://...)"
                    value={editImageUrl.startsWith('data:') ? '' : editImageUrl}
                    onChange={(e) => setEditImageUrl(e.target.value)}
                    className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg"
                  />
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-semibold text-slate-600">SKU Code</label>
                <input
                  required
                  value={editSku}
                  onChange={(e) => setEditSku(e.target.value)}
                  className="mt-1 w-full px-3 py-2 text-xs border border-slate-200 rounded-xl font-mono"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-600">Category</label>
                <select
                  value={editCat}
                  onChange={(e) => setEditCat(e.target.value as Product['category'])}
                  className="mt-1 w-full px-3 py-2 text-xs border border-slate-200 rounded-xl"
                >
                  <option value="Coffee">Coffee</option>
                  <option value="Pastry">Pastry</option>
                  <option value="Cold Drinks">Cold Drinks</option>
                  <option value="Merch">Merch</option>
                </select>
              </div>
            </div>

            <div>
              <label className="text-xs font-semibold text-slate-600">Product Name</label>
              <input
                required
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                className="mt-1 w-full px-3 py-2 text-xs border border-slate-200 rounded-xl"
              />
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="text-xs font-semibold text-slate-600">Price (₵)</label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  required
                  value={editPrice}
                  onChange={(e) => setEditPrice(e.target.value)}
                  className="mt-1 w-full px-3 py-2 text-xs border border-slate-200 rounded-xl"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-600">Stock Qty</label>
                <input
                  type="number"
                  min="0"
                  required
                  value={editStock}
                  onChange={(e) => setEditStock(e.target.value)}
                  className="mt-1 w-full px-3 py-2 text-xs border border-slate-200 rounded-xl"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-600">Low Alert</label>
                <input
                  type="number"
                  min="0"
                  required
                  value={editThreshold}
                  onChange={(e) => setEditThreshold(e.target.value)}
                  className="mt-1 w-full px-3 py-2 text-xs border border-slate-200 rounded-xl"
                />
              </div>
            </div>

            <div className="flex items-center justify-between pt-2">
              {onDeleteProduct ? (
                <button
                  type="button"
                  onClick={handleDeleteCurrentItem}
                  disabled={savingEdit}
                  className="px-3 py-2 text-xs font-semibold text-rose-600 hover:bg-rose-50 rounded-xl inline-flex items-center gap-1"
                >
                  <Trash2 className="w-3.5 h-3.5" /> Delete Item
                </button>
              ) : (
                <span />
              )}
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setEditingItem(null)}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingEdit}
                  className="px-4 py-2 text-xs font-semibold bg-emerald-900 text-white rounded-xl hover:bg-emerald-800 disabled:opacity-50"
                >
                  {savingEdit ? 'Saving...' : 'Save Settings'}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};

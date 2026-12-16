import React, { useEffect, useState } from 'react';
import {
  LayoutGrid,
  BarChart3,
  Users,
  Database,
  CloudOff,
  LogOut,
  ShieldCheck,
  Menu,
  X,
  Settings,
  UserCog,
  Download,
  Smartphone,
  ShoppingBag,
} from 'lucide-react';
import { Session } from '@supabase/supabase-js';
import { DerraFullLogo } from './components/BrandLogo';
import { CheckoutScreen } from './components/CheckoutScreen';
import { DashboardScreen } from './components/DashboardScreen';
import { LoyaltyScreen } from './components/LoyaltyScreen';
import { AuthScreen } from './components/AuthScreen';
import { ManagementPanel } from './components/ManagementPanel';
import { LoadingScreen } from './components/LoadingScreen';
import { isSupabaseConfigured, supabase } from './lib/supabase';
import { INITIAL_CUSTOMERS, INITIAL_ORDERS, INITIAL_PRODUCTS } from './lib/seedData';
import { CartItem, Customer, OrderRecord, PaymentMethod, Product } from './types/pos';
import {
  StoreSettings,
  formatGHS,
  loadStoreSettings,
} from './config/storeConfig';

type ExtendedTab = 'register' | 'dashboard' | 'loyalty' | 'staff' | 'settings';

interface StaffProfile {
  id: string;
  email: string;
  full_name: string;
  role: 'cashier' | 'manager';
}

export function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [authLoading, setAuthLoading] = useState<boolean>(!!supabase);
  const [dataLoading, setDataLoading] = useState<boolean>(false);
  const [staffProfile, setStaffProfile] = useState<StaffProfile | null>(null);

  const [activeTab, setActiveTab] = useState<ExtendedTab>('register');
  const [sidebarOpen, setSidebarOpen] = useState<boolean>(false);
  const [storeSettings, setStoreSettings] = useState<StoreSettings>(loadStoreSettings);
  const [installPrompt, setInstallPrompt] = useState<any>(null);

  const [products, setProducts] = useState<Product[]>(INITIAL_PRODUCTS);
  const [customers, setCustomers] = useState<Customer[]>(INITIAL_CUSTOMERS);
  const [orders, setOrders] = useState<OrderRecord[]>(INITIAL_ORDERS);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [selectedCustomerId, setSelectedCustomerId] = useState<string>('');
  const [discount, setDiscount] = useState<number>(0);

  // Capture PWA install prompt on Android / Chrome / Edge
  useEffect(() => {
    const handler = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e);
    };
    window.addEventListener('beforeinstallprompt', handler);
    return () => window.removeEventListener('beforeinstallprompt', handler);
  }, []);

  const handleInstallApp = async () => {
    if (!installPrompt) return;
    installPrompt.prompt();
    await installPrompt.userChoice;
    setInstallPrompt(null);
  };

  // Track Supabase Auth Session
  useEffect(() => {
    if (!supabase) {
      setAuthLoading(false);
      return;
    }

    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session);
      setAuthLoading(false);
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
      if (!nextSession) {
        setStaffProfile(null);
        setActiveTab('register');
      }
    });

    return () => subscription.unsubscribe();
  }, []);

  // Load Staff Profile & POS Data
  useEffect(() => {
    if (!supabase || !session?.user) return;

    const loadAll = async () => {
      setDataLoading(true);
      try {
        const [{ data: profileData }, { data: prodData }, { data: custData }, { data: ordData }] =
          await Promise.all([
            supabase.from('staff_profiles').select('*').eq('id', session.user.id).single(),
            supabase.from('products').select('*').order('sku'),
            supabase.from('customers').select('*').order('points', { ascending: false }),
            supabase
              .from('orders')
              .select('*, customers(full_name), order_items(product_name, unit_price, quantity, line_total)')
              .order('created_at', { ascending: false })
              .limit(50),
          ]);

        if (profileData) {
          setStaffProfile(profileData as StaffProfile);
        } else {
          setStaffProfile({
            id: session.user.id,
            email: session.user.email || '',
            full_name: session.user.user_metadata?.full_name || session.user.email?.split('@')[0] || 'Staff',
            role: 'cashier',
          });
        }

        if (prodData && prodData.length > 0) setProducts(prodData as Product[]);
        if (custData && custData.length > 0) setCustomers(custData as Customer[]);
        if (ordData) {
          const mapped: OrderRecord[] = ordData.map((o: any) => ({
            id: o.id,
            receipt_number: o.receipt_number,
            customer_id: o.customer_id,
            customer_name: o.customers?.full_name || 'Walk-in Guest',
            subtotal: Number(o.subtotal),
            discount: Number(o.discount),
            tax: Number(o.tax),
            total: Number(o.total),
            payment_method: o.payment_method,
            points_earned: o.points_earned,
            status: o.status,
            created_at: o.created_at,
            items: o.order_items || [],
          }));
          setOrders(mapped);
        }
      } finally {
        setDataLoading(false);
      }
    };

    loadAll();
  }, [session]);

  const handleSignOut = async () => {
    if (supabase) await supabase.auth.signOut();
  };

  const handleAddToCart = (product: Product) => {
    if (storeSettings.blockOutOfStockSales && product.stock <= 0) return;

    setCart((prev) => {
      const existing = prev.find((i) => i.product.id === product.id);
      if (existing) {
        if (storeSettings.blockOutOfStockSales && existing.quantity >= product.stock) {
          return prev;
        }
        return prev.map((i) =>
          i.product.id === product.id ? { ...i, quantity: i.quantity + 1 } : i
        );
      }
      return [...prev, { product, quantity: 1 }];
    });
  };

  const handleUpdateQty = (productId: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((item) => {
          if (item.product.id !== productId) return item;
          const nextQty = Math.max(0, item.quantity + delta);
          if (storeSettings.blockOutOfStockSales && delta > 0 && nextQty > item.product.stock) {
            return item;
          }
          return { ...item, quantity: nextQty };
        })
        .filter((item) => item.quantity > 0)
    );
  };

  const handleCompleteSale = async (method: PaymentMethod) => {
    const subtotal = cart.reduce((s, i) => s + i.product.price * i.quantity, 0);
    const effectiveDiscount = Math.min(discount, subtotal);
    const taxRate = (storeSettings.taxRatePercent || 0) / 100;
    const tax = Number(((subtotal - effectiveDiscount) * taxRate).toFixed(2));
    const total = Number(Math.max(0, subtotal - effectiveDiscount + tax).toFixed(2));
    const pointsEarned = Math.round(total * 10);
    const receiptNumber = `RCP-${Math.floor(1000 + Math.random() * 9000)}`;
    const customer = customers.find((c) => c.id === selectedCustomerId) || null;

    const lineItems = cart.map((c) => ({
      product_id: c.product.id,
      product_name: c.product.name,
      unit_price: c.product.price,
      quantity: c.quantity,
      line_total: Number((c.product.price * c.quantity).toFixed(2)),
    }));

    if (supabase) {
      await supabase.rpc('process_pos_checkout', {
        p_receipt_number: receiptNumber,
        p_customer_id: customer ? customer.id : null,
        p_subtotal: subtotal,
        p_discount: effectiveDiscount,
        p_tax: tax,
        p_total: total,
        p_payment_method: method,
        p_points_earned: pointsEarned,
        p_items: lineItems,
      });
    }

    setProducts((prev) =>
      prev.map((p) => {
        const sold = cart.find((c) => c.product.id === p.id);
        return sold ? { ...p, stock: Math.max(0, p.stock - sold.quantity) } : p;
      })
    );

    if (customer) {
      setCustomers((prev) =>
        prev.map((c) => {
          if (c.id !== customer.id) return c;
          const nextPts = c.points + pointsEarned;
          return {
            ...c,
            points: nextPts,
            stamps: Math.min(10, c.stamps + 1),
            tier: nextPts >= 5000 ? 'VIP Gold' : nextPts >= 1500 ? 'Silver' : 'Member',
          };
        })
      );
    }

    const newOrder: OrderRecord = {
      id: crypto.randomUUID(),
      receipt_number: receiptNumber,
      customer_id: customer?.id || null,
      customer_name: customer?.full_name || 'Walk-in Guest',
      subtotal,
      discount: effectiveDiscount,
      tax,
      total,
      payment_method: method,
      points_earned: pointsEarned,
      status: 'Completed',
      created_at: new Date().toISOString(),
      items: lineItems,
    };

    setOrders((prev) => [newOrder, ...prev]);
    setCart([]);
    setDiscount(0);
  };

  const handleRestockProduct = async (productId: string, addQty: number) => {
    const target = products.find((p) => p.id === productId);
    if (!target) return;
    const updatedStock = target.stock + addQty;
    if (supabase) {
      await supabase.from('products').update({ stock: updatedStock }).eq('id', productId);
    }
    setProducts((prev) =>
      prev.map((p) => (p.id === productId ? { ...p, stock: updatedStock } : p))
    );
  };

  const handleAddProduct = async (prod: Omit<Product, 'id'>) => {
    if (supabase) {
      const { data } = await supabase.from('products').insert(prod).select().single();
      if (data) {
        setProducts((prev) => [...prev, data as Product]);
        return;
      }
    }
    setProducts((prev) => [...prev, { ...prod, id: crypto.randomUUID() }]);
  };

  const handleUpdateProduct = async (productId: string, updates: Partial<Product>) => {
    if (supabase) {
      await supabase.from('products').update(updates).eq('id', productId);
    }
    setProducts((prev) =>
      prev.map((p) => (p.id === productId ? { ...p, ...updates } : p))
    );
    setCart((prev) =>
      prev.map((item) =>
        item.product.id === productId
          ? { ...item, product: { ...item.product, ...updates } }
          : item
      )
    );
  };

  const handleDeleteProduct = async (productId: string) => {
    if (supabase) {
      await supabase.from('products').delete().eq('id', productId);
    }
    setProducts((prev) => prev.filter((p) => p.id !== productId));
    setCart((prev) => prev.filter((item) => item.product.id !== productId));
  };

  const handleAddCustomer = async (
    cust: Omit<Customer, 'id' | 'tier' | 'points' | 'stamps'>
  ) => {
    const payload = { ...cust, tier: 'Member' as const, points: 100, stamps: 1 };
    if (supabase) {
      const { data } = await supabase.from('customers').insert(payload).select().single();
      if (data) {
        setCustomers((prev) => [data as Customer, ...prev]);
        return;
      }
    }
    setCustomers((prev) => [{ ...payload, id: crypto.randomUUID() }, ...prev]);
  };

  const handleExportSalesCSV = () => {
    const headers = ['Receipt', 'Date', 'Customer', 'Subtotal (GHS)', 'Discount (GHS)', 'Tax (GHS)', 'Total (GHS)', 'Method'];
    const rows = orders.map((o) => [
      o.receipt_number,
      new Date(o.created_at).toLocaleString(),
      `"${o.customer_name}"`,
      o.subtotal.toFixed(2),
      o.discount.toFixed(2),
      o.tax.toFixed(2),
      o.total.toFixed(2),
      o.payment_method,
    ]);
    const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `derra-pos-sales-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  if (authLoading) {
    return (
      <LoadingScreen
        message="Loading Derra POS..."
        subtext="Checking session & store access"
      />
    );
  }

  if (isSupabaseConfigured && !session) {
    return (
      <AuthScreen
        onAuthenticated={() => {
          supabase?.auth.getSession().then(({ data: { session } }) => setSession(session));
        }}
      />
    );
  }

  const isManager = !isSupabaseConfigured || staffProfile?.role === 'manager';
  const cartCount = cart.reduce((sum, i) => sum + i.quantity, 0);
  const cartTotal = cart.reduce((sum, i) => sum + i.product.price * i.quantity, 0);

  const navItems: { id: ExtendedTab; label: string; icon: React.ReactNode; managerOnly?: boolean }[] = [
    { id: 'register', label: 'Checkout Register', icon: <LayoutGrid className="w-4 h-4" /> },
    { id: 'dashboard', label: 'Sales & Inventory', icon: <BarChart3 className="w-4 h-4" />, managerOnly: true },
    { id: 'loyalty', label: 'Loyalty & Receipts', icon: <Users className="w-4 h-4" /> },
    { id: 'staff', label: 'Staff & Roles', icon: <UserCog className="w-4 h-4" />, managerOnly: true },
    { id: 'settings', label: 'Store & Receipt Setup', icon: <Settings className="w-4 h-4" />, managerOnly: true },
  ];

  const selectTab = (tab: ExtendedTab) => {
    setActiveTab(tab);
    setSidebarOpen(false);
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col lg:flex-row">
      {dataLoading && (
        <LoadingScreen
          message="Syncing Derra POS..."
          subtext="Refreshing products, orders & loyalty records"
        />
      )}

      {/* Mobile Backdrop */}
      {sidebarOpen && (
        <div
          onClick={() => setSidebarOpen(false)}
          className="fixed inset-0 bg-slate-950/50 z-40 lg:hidden"
        />
      )}

      {/* Comprehensive Left Sidebar */}
      <aside
        className={`fixed lg:sticky top-0 left-0 z-50 h-screen w-64 bg-emerald-950 text-white flex flex-col justify-between transition-transform duration-200 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        <div className="p-4 space-y-5 overflow-y-auto">
          <div className="flex items-center justify-between">
            <div className="bg-white rounded-xl px-2.5 py-1.5">
              <DerraFullLogo />
            </div>
            <button
              onClick={() => setSidebarOpen(false)}
              className="lg:hidden p-1.5 rounded-lg text-emerald-200 hover:bg-emerald-900"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Store Identity Summary */}
          <div className="bg-emerald-900/60 border border-emerald-800/80 rounded-xl p-3 text-xs">
            <p className="font-bold text-white truncate">{storeSettings.businessName}</p>
            <p className="text-emerald-200/80 text-[11px] truncate">{storeSettings.location}</p>
            <p className="text-emerald-300 text-[11px] mt-0.5">Currency: GHS (₵)</p>
          </div>

          {/* Primary Navigation */}
          <nav className="space-y-1">
            {navItems
              .filter((item) => !item.managerOnly || isManager)
              .map((item) => (
                <button
                  key={item.id}
                  onClick={() => selectTab(item.id)}
                  className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-semibold transition ${
                    activeTab === item.id
                      ? 'bg-emerald-500 text-emerald-950 shadow-sm'
                      : 'text-emerald-100 hover:bg-emerald-900/70'
                  }`}
                >
                  {item.icon}
                  <span>{item.label}</span>
                </button>
              ))}
          </nav>

          {/* Quick Actions in Sidebar */}
          <div className="pt-3 border-t border-emerald-900 space-y-1.5">
            <p className="px-2 text-[10px] font-bold uppercase tracking-wider text-emerald-400">
              Quick Tools
            </p>
            {isManager && (
              <button
                onClick={handleExportSalesCSV}
                className="w-full flex items-center gap-2.5 px-3.5 py-2 rounded-xl text-xs font-medium text-emerald-100 hover:bg-emerald-900/70 transition"
              >
                <Download className="w-4 h-4 text-emerald-300" />
                <span>Download Sales CSV</span>
              </button>
            )}
            {installPrompt && (
              <button
                onClick={handleInstallApp}
                className="w-full flex items-center gap-2.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-emerald-800 hover:bg-emerald-700 text-white transition"
              >
                <Smartphone className="w-4 h-4 text-emerald-300" />
                <span>Install Phone App</span>
              </button>
            )}
          </div>
        </div>

        {/* Bottom Profile & Status */}
        <div className="p-4 border-t border-emerald-900 space-y-2.5">
          {staffProfile && (
            <div className="flex items-center justify-between bg-emerald-900/60 px-3 py-2 rounded-xl">
              <div className="min-w-0">
                <p className="text-xs font-bold text-white truncate">{staffProfile.full_name}</p>
                <p className="text-[10px] uppercase tracking-wider text-emerald-300 flex items-center gap-1">
                  <ShieldCheck className="w-3 h-3" /> {staffProfile.role}
                </p>
              </div>
              {isSupabaseConfigured && session && (
                <button
                  onClick={handleSignOut}
                  title="Sign Out"
                  className="p-2 rounded-lg text-emerald-200 hover:bg-red-500/20 hover:text-red-200 transition"
                >
                  <LogOut className="w-4 h-4" />
                </button>
              )}
            </div>
          )}

          <div className="flex items-center justify-between text-[11px] px-1 text-emerald-200">
            <span className="flex items-center gap-1.5">
              {isSupabaseConfigured ? (
                <>
                  <Database className="w-3.5 h-3.5 text-emerald-400" /> Supabase Live
                </>
              ) : (
                <>
                  <CloudOff className="w-3.5 h-3.5 text-amber-400" /> Demo Mode
                </>
              )}
            </span>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 pb-16 lg:pb-0">
        {/* Mobile Top Header */}
        <header className="lg:hidden bg-white border-b border-slate-200 px-4 py-2.5 flex items-center justify-between sticky top-0 z-30">
          <button
            onClick={() => setSidebarOpen(true)}
            className="p-2 rounded-lg text-slate-700 hover:bg-slate-100"
            aria-label="Open menu"
          >
            <Menu className="w-5 h-5" />
          </button>
          <span className="font-bold text-sm text-emerald-950">{storeSettings.businessName}</span>
          {activeTab === 'register' && cartCount > 0 ? (
            <a
              href="#mobile-cart-section"
              className="px-2.5 py-1 rounded-full bg-emerald-900 text-white text-xs font-bold flex items-center gap-1"
            >
              <ShoppingBag className="w-3.5 h-3.5" /> {cartCount} · {formatGHS(cartTotal)}
            </a>
          ) : (
            <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-emerald-50 text-emerald-800">
              {staffProfile?.role || 'POS'}
            </span>
          )}
        </header>

        <main className="flex-1 max-w-[1400px] w-full mx-auto p-3 sm:p-6">
          {activeTab === 'register' && (
            <CheckoutScreen
              products={products}
              customers={customers}
              cart={cart}
              selectedCustomerId={selectedCustomerId}
              discount={discount}
              storeSettings={storeSettings}
              onSelectCustomer={setSelectedCustomerId}
              onSetDiscount={setDiscount}
              onAddToCart={handleAddToCart}
              onUpdateQty={handleUpdateQty}
              onClearCart={() => setCart([])}
              onCompleteSale={handleCompleteSale}
            />
          )}
          {activeTab === 'dashboard' && isManager && (
            <DashboardScreen
              products={products}
              orders={orders}
              storeSettings={storeSettings}
              onRestockProduct={handleRestockProduct}
              onAddProduct={handleAddProduct}
              onUpdateProduct={handleUpdateProduct}
              onDeleteProduct={handleDeleteProduct}
            />
          )}
          {activeTab === 'loyalty' && (
            <LoyaltyScreen
              customers={customers}
              orders={orders}
              storeSettings={storeSettings}
              onAddCustomer={handleAddCustomer}
            />
          )}
          {activeTab === 'staff' && isManager && (
            <ManagementPanel
              mode="staff"
              currentUserId={session?.user?.id}
              storeSettings={storeSettings}
              onUpdateSettings={setStoreSettings}
              canInstallApp={!!installPrompt}
              onTriggerInstall={handleInstallApp}
            />
          )}
          {activeTab === 'settings' && isManager && (
            <ManagementPanel
              mode="settings"
              currentUserId={session?.user?.id}
              storeSettings={storeSettings}
              onUpdateSettings={setStoreSettings}
              canInstallApp={!!installPrompt}
              onTriggerInstall={handleInstallApp}
            />
          )}
        </main>

        {/* Mobile Bottom Navigation Bar */}
        <nav className="lg:hidden fixed bottom-0 inset-x-0 bg-white border-t border-slate-200 flex items-center justify-around py-1.5 z-30">
          <button
            onClick={() => selectTab('register')}
            className={`flex flex-col items-center gap-0.5 text-[10px] font-semibold px-3 py-1 ${
              activeTab === 'register' ? 'text-emerald-900' : 'text-slate-500'
            }`}
          >
            <LayoutGrid className="w-4 h-4" /> Register
          </button>
          {isManager && (
            <button
              onClick={() => selectTab('dashboard')}
              className={`flex flex-col items-center gap-0.5 text-[10px] font-semibold px-3 py-1 ${
                activeTab === 'dashboard' ? 'text-emerald-900' : 'text-slate-500'
              }`}
            >
              <BarChart3 className="w-4 h-4" /> Inventory
            </button>
          )}
          <button
            onClick={() => selectTab('loyalty')}
            className={`flex flex-col items-center gap-0.5 text-[10px] font-semibold px-3 py-1 ${
              activeTab === 'loyalty' ? 'text-emerald-900' : 'text-slate-500'
            }`}
          >
            <Users className="w-4 h-4" /> Receipts
          </button>
          <button
            onClick={() => setSidebarOpen(true)}
            className="flex flex-col items-center gap-0.5 text-[10px] font-semibold px-3 py-1 text-slate-500"
          >
            <Menu className="w-4 h-4" /> More
          </button>
        </nav>
      </div>
    </div>
  );
}

export default App;

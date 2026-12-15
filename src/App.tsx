import React, { useEffect, useState } from 'react';
import { LayoutGrid, BarChart3, Users, Database, CloudOff, LogOut, ShieldCheck } from 'lucide-react';
import { Session } from '@supabase/supabase-js';
import { DerraFullLogo } from './components/BrandLogo';
import { CheckoutScreen } from './components/CheckoutScreen';
import { DashboardScreen } from './components/DashboardScreen';
import { LoyaltyScreen } from './components/LoyaltyScreen';
import { AuthScreen } from './components/AuthScreen';
import { isSupabaseConfigured, supabase } from './lib/supabase';
import { INITIAL_CUSTOMERS, INITIAL_ORDERS, INITIAL_PRODUCTS } from './lib/seedData';
import { CartItem, Customer, OrderRecord, PaymentMethod, Product, ScreenTab } from './types/pos';

interface StaffProfile {
  id: string;
  email: string;
  full_name: string;
  role: 'cashier' | 'manager';
}

export function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [authLoading, setAuthLoading] = useState<boolean>(!!supabase);
  const [staffProfile, setStaffProfile] = useState<StaffProfile | null>(null);

  const [activeTab, setActiveTab] = useState<ScreenTab>('register');
  const [products, setProducts] = useState<Product[]>(INITIAL_PRODUCTS);
  const [customers, setCustomers] = useState<Customer[]>(INITIAL_CUSTOMERS);
  const [orders, setOrders] = useState<OrderRecord[]>(INITIAL_ORDERS);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [selectedCustomerId, setSelectedCustomerId] = useState<string>('');
  const [discount, setDiscount] = useState<number>(0);

  // 1. Track Supabase Auth Session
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

  // 2. Load Staff Profile & POS Data when signed in
  useEffect(() => {
    if (!supabase || !session?.user) return;

    const loadAll = async () => {
      const [{ data: profileData }, { data: prodData }, { data: custData }, { data: ordData }] =
        await Promise.all([
          supabase.from('staff_profiles').select('*').eq('id', session.user.id).single(),
          supabase.from('products').select('*').order('sku'),
          supabase.from('customers').select('*').order('points', { ascending: false }),
          supabase
            .from('orders')
            .select('*, customers(full_name), order_items(product_name, unit_price, quantity, line_total)')
            .order('created_at', { ascending: false })
            .limit(30),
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
    };

    loadAll();
  }, [session]);

  const handleSignOut = async () => {
    if (supabase) {
      await supabase.auth.signOut();
    }
  };

  const handleAddToCart = (product: Product) => {
    setCart((prev) => {
      const existing = prev.find((i) => i.product.id === product.id);
      if (existing) {
        if (existing.quantity >= product.stock) return prev;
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
        .map((item) =>
          item.product.id === productId
            ? { ...item, quantity: Math.max(0, item.quantity + delta) }
            : item
        )
        .filter((item) => item.quantity > 0)
    );
  };

  const handleCompleteSale = async (method: PaymentMethod) => {
    const subtotal = cart.reduce((s, i) => s + i.product.price * i.quantity, 0);
    const effectiveDiscount = Math.min(discount, subtotal);
    const tax = Number(((subtotal - effectiveDiscount) * 0.08).toFixed(2));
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

  if (authLoading) {
    return (
      <div className="min-h-screen bg-slate-950 text-white flex items-center justify-center text-sm">
        Loading Derra POS...
      </div>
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

  return (
    <div className="min-h-screen flex flex-col">
      {/* Top Bar */}
      <header className="bg-white border-b border-slate-200/80 px-5 py-3 flex flex-wrap items-center justify-between gap-4 sticky top-0 z-30">
        <DerraFullLogo />

        {/* Navigation Switcher */}
        <nav className="flex items-center gap-1.5 bg-slate-100 p-1 rounded-xl">
          <button
            onClick={() => setActiveTab('register')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition ${
              activeTab === 'register'
                ? 'bg-emerald-900 text-white shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <LayoutGrid className="w-3.5 h-3.5" /> Fast Checkout Register
          </button>

          {isManager && (
            <button
              onClick={() => setActiveTab('dashboard')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition ${
                activeTab === 'dashboard'
                  ? 'bg-emerald-900 text-white shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <BarChart3 className="w-3.5 h-3.5" /> Sales & Inventory
            </button>
          )}

          <button
            onClick={() => setActiveTab('loyalty')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition ${
              activeTab === 'loyalty'
                ? 'bg-emerald-900 text-white shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Users className="w-3.5 h-3.5" /> Loyalty & Receipts
          </button>
        </nav>

        {/* Staff Info, Connection Badge & Sign Out */}
        <div className="flex items-center gap-2.5">
          {staffProfile && (
            <div className="hidden sm:flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-slate-100 text-slate-700 text-[11px] font-semibold">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-700" />
              <span>{staffProfile.full_name}</span>
              <span className="uppercase px-1.5 py-0.5 rounded bg-emerald-900 text-white text-[9px]">
                {staffProfile.role}
              </span>
            </div>
          )}

          <div
            className={`px-3 py-1.5 rounded-full text-[11px] font-semibold flex items-center gap-1.5 ${
              isSupabaseConfigured
                ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                : 'bg-amber-50 text-amber-800 border border-amber-200'
            }`}
          >
            {isSupabaseConfigured ? (
              <>
                <Database className="w-3.5 h-3.5" /> Supabase Live
              </>
            ) : (
              <>
                <CloudOff className="w-3.5 h-3.5" /> Demo Mode
              </>
            )}
          </div>

          {isSupabaseConfigured && session && (
            <button
              onClick={handleSignOut}
              title="Sign Out"
              className="px-3 py-1.5 rounded-full text-[11px] font-semibold bg-slate-100 hover:bg-red-50 text-slate-700 hover:text-red-700 border border-slate-200 flex items-center gap-1 transition"
            >
              <LogOut className="w-3.5 h-3.5" /> Sign Out
            </button>
          )}
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-[1400px] w-full mx-auto p-4 sm:p-6">
        {activeTab === 'register' && (
          <CheckoutScreen
            products={products}
            customers={customers}
            cart={cart}
            selectedCustomerId={selectedCustomerId}
            discount={discount}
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
            onRestockProduct={handleRestockProduct}
            onAddProduct={handleAddProduct}
          />
        )}
        {activeTab === 'loyalty' && (
          <LoyaltyScreen
            customers={customers}
            orders={orders}
            onAddCustomer={handleAddCustomer}
          />
        )}
      </main>
    </div>
  );
}

export default App;

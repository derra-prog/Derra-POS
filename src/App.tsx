import React, { useEffect, useMemo, useState } from 'react';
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
  Calculator,
  FileSpreadsheet,
  Plus,
  Trash2,
  Receipt,
  TrendingUp,
  Wallet,
  Send,
  CheckCircle2,
  UserPlus,
  KeyRound,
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

type ExtendedTab =
  | 'register'
  | 'dashboard'
  | 'accounting'
  | 'reports'
  | 'loyalty'
  | 'staff'
  | 'settings';

type ExtendedPaymentMethod = PaymentMethod | 'MoMo';
type ReportPeriod = 'all' | 'today' | '7d' | '30d';

interface StaffProfile {
  id: string;
  email: string;
  full_name: string;
  role: 'cashier' | 'manager';
}

interface ExpenseEntry {
  id: string;
  title: string;
  category:
    | 'Rent & Utilities'
    | 'Stock & Supplies'
    | 'Payroll'
    | 'Maintenance'
    | 'Marketing'
    | 'Other';
  amount: number;
  payment_method: ExtendedPaymentMethod;
  date: string;
  reference?: string;
}

interface AccountingConfig {
  taxLabel: string;
  fiscalStartMonth: string;
  lowStockThreshold: number;
  receiptFooter: string;
  autoPrintReceipt: boolean;
}

interface MomoPromptConfig {
  enabled: boolean;
  provider: 'MTN MoMo' | 'Telecel Cash' | 'AT Money';
  payeeNumber: string;
  merchantCode: string;
  webhookUrl: string;
  autoPromptOnMomo: boolean;
}

interface MomoPromptLog {
  id: string;
  phone: string;
  amount: number;
  reference: string;
  provider: string;
  status: 'Sent' | 'Confirmed' | 'Failed';
  created_at: string;
}

const EXPENSES_STORAGE_KEY = 'derra_pos_expenses_v1';
const ACCT_SETTINGS_KEY = 'derra_pos_accounting_cfg_v1';
const MOMO_SETTINGS_KEY = 'derra_pos_momo_cfg_v1';
const STAFF_ROSTER_KEY = 'derra_pos_staff_roster_v1';

const DEFAULT_ACCT_CONFIG: AccountingConfig = {
  taxLabel: 'VAT / Levy',
  fiscalStartMonth: 'January',
  lowStockThreshold: 5,
  receiptFooter: 'Thank you for shopping with us. Goods sold are subject to store policy.',
  autoPrintReceipt: false,
};

const DEFAULT_MOMO_CONFIG: MomoPromptConfig = {
  enabled: true,
  provider: 'MTN MoMo',
  payeeNumber: '',
  merchantCode: '',
  webhookUrl: '',
  autoPromptOnMomo: true,
};

function loadExpenses(): ExpenseEntry[] {
  try {
    const raw = localStorage.getItem(EXPENSES_STORAGE_KEY);
    if (raw) return JSON.parse(raw);
  } catch {
    // ignore storage errors
  }
  return [
    {
      id: 'exp-1',
      title: 'Monthly Shop Rent Allocation',
      category: 'Rent & Utilities',
      amount: 1200,
      payment_method: 'MoMo',
      date: new Date().toISOString().slice(0, 10),
      reference: 'EXP-1001',
    },
    {
      id: 'exp-2',
      title: 'Electricity & Internet Utility',
      category: 'Rent & Utilities',
      amount: 280,
      payment_method: 'Card',
      date: new Date().toISOString().slice(0, 10),
      reference: 'EXP-1002',
    },
  ];
}

function loadAcctConfig(): AccountingConfig {
  try {
    const raw = localStorage.getItem(ACCT_SETTINGS_KEY);
    if (raw) return { ...DEFAULT_ACCT_CONFIG, ...JSON.parse(raw) };
  } catch {
    // ignore storage errors
  }
  return DEFAULT_ACCT_CONFIG;
}

function loadMomoConfig(): MomoPromptConfig {
  try {
    const raw = localStorage.getItem(MOMO_SETTINGS_KEY);
    if (raw) return { ...DEFAULT_MOMO_CONFIG, ...JSON.parse(raw) };
  } catch {
    // ignore storage errors
  }
  return DEFAULT_MOMO_CONFIG;
}

function loadStaffRoster(): StaffProfile[] {
  try {
    const raw = localStorage.getItem(STAFF_ROSTER_KEY);
    if (raw) return JSON.parse(raw);
  } catch {
    // ignore storage errors
  }
  return [
    {
      id: 'staff-mgr-1',
      full_name: 'Store Manager',
      email: 'manager@derra.local',
      role: 'manager',
    },
    {
      id: 'staff-csh-1',
      full_name: 'Front Desk Cashier',
      email: 'cashier@derra.local',
      role: 'cashier',
    },
  ];
}

export function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [authLoading, setAuthLoading] = useState<boolean>(!!supabase);
  const [dataLoading, setDataLoading] = useState<boolean>(false);
  const [staffProfile, setStaffProfile] = useState<StaffProfile | null>(null);
  const [staffRoster, setStaffRoster] = useState<StaffProfile[]>(loadStaffRoster);

  const [activeTab, setActiveTab] = useState<ExtendedTab>('register');
  const [sidebarOpen, setSidebarOpen] = useState<boolean>(false);
  const [storeSettings, setStoreSettings] = useState<StoreSettings>(loadStoreSettings);
  const [acctConfig, setAcctConfig] = useState<AccountingConfig>(loadAcctConfig);
  const [momoConfig, setMomoConfig] = useState<MomoPromptConfig>(loadMomoConfig);
  const [installPrompt, setInstallPrompt] = useState<any>(null);

  const [products, setProducts] = useState<Product[]>(INITIAL_PRODUCTS);
  const [customers, setCustomers] = useState<Customer[]>(INITIAL_CUSTOMERS);
  const [orders, setOrders] = useState<OrderRecord[]>(INITIAL_ORDERS);
  const [expenses, setExpenses] = useState<ExpenseEntry[]>(loadExpenses);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [selectedCustomerId, setSelectedCustomerId] = useState<string>('');
  const [discount, setDiscount] = useState<number>(0);

  // Accounting & Reporting local form/filter states
  const [reportPeriod, setReportPeriod] = useState<ReportPeriod>('all');
  const [expTitle, setExpTitle] = useState<string>('');
  const [expCategory, setExpCategory] = useState<ExpenseEntry['category']>('Rent & Utilities');
  const [expAmount, setExpAmount] = useState<string>('');
  const [expMethod, setExpMethod] = useState<ExtendedPaymentMethod>('MoMo');
  const [expDate, setExpDate] = useState<string>(() => new Date().toISOString().slice(0, 10));
  const [expRef, setExpRef] = useState<string>('');
  const [acctSavedBanner, setAcctSavedBanner] = useState<string>('');

  // MoMo Payment Prompt Drawer / Tester state
  const [momoModalOpen, setMomoModalOpen] = useState<boolean>(false);
  const [momoPhone, setMomoPhone] = useState<string>('');
  const [momoAmount, setMomoAmount] = useState<string>('');
  const [momoRef, setMomoRef] = useState<string>('');
  const [momoSending, setMomoSending] = useState<boolean>(false);
  const [momoLogs, setMomoLogs] = useState<MomoPromptLog[]>([]);

  // Staff Account Management form states
  const [newStaffName, setNewStaffName] = useState<string>('');
  const [newStaffEmail, setNewStaffEmail] = useState<string>('');
  const [newStaffRole, setNewStaffRole] = useState<'cashier' | 'manager'>('cashier');
  const [staffBanner, setStaffBanner] = useState<string>('');

  useEffect(() => {
    try {
      localStorage.setItem(EXPENSES_STORAGE_KEY, JSON.stringify(expenses));
    } catch {
      // ignore storage errors
    }
  }, [expenses]);

  useEffect(() => {
    try {
      localStorage.setItem(ACCT_SETTINGS_KEY, JSON.stringify(acctConfig));
    } catch {
      // ignore storage errors
    }
  }, [acctConfig]);

  useEffect(() => {
    try {
      localStorage.setItem(MOMO_SETTINGS_KEY, JSON.stringify(momoConfig));
    } catch {
      // ignore storage errors
    }
  }, [momoConfig]);

  useEffect(() => {
    try {
      localStorage.setItem(STAFF_ROSTER_KEY, JSON.stringify(staffRoster));
    } catch {
      // ignore storage errors
    }
  }, [staffRoster]);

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
        const [
          { data: profileData },
          { data: rosterData },
          { data: prodData },
          { data: custData },
          { data: ordData },
        ] = await Promise.all([
          supabase.from('staff_profiles').select('*').eq('id', session.user.id).single(),
          supabase.from('staff_profiles').select('*').order('full_name'),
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
            full_name:
              session.user.user_metadata?.full_name ||
              session.user.email?.split('@')[0] ||
              'Staff',
            role: 'manager',
          });
        }

        if (rosterData && rosterData.length > 0) {
          setStaffRoster(rosterData as StaffProfile[]);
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

  const triggerMomoPrompt = async (phone: string, amount: number, reference: string) => {
    const cleanPhone = phone.replace(/\s+/g, '').trim();
    if (!cleanPhone || amount <= 0) return;

    setMomoSending(true);
    let status: MomoPromptLog['status'] = 'Sent';

    try {
      if (momoConfig.webhookUrl.trim()) {
        const res = await fetch(momoConfig.webhookUrl.trim(), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            provider: momoConfig.provider,
            payee_phone: cleanPhone,
            merchant_code: momoConfig.merchantCode || momoConfig.payeeNumber,
            amount,
            currency: 'GHS',
            reference,
          }),
        });
        status = res.ok ? 'Sent' : 'Failed';
      } else {
        // Local/edge simulation when webhook isn't configured yet
        await new Promise((r) => setTimeout(r, 450));
        status = 'Sent';
      }
    } catch {
      status = 'Failed';
    } finally {
      const log: MomoPromptLog = {
        id: crypto.randomUUID(),
        phone: cleanPhone,
        amount,
        reference: reference || `MOMO-${Math.floor(1000 + Math.random() * 9000)}`,
        provider: momoConfig.provider,
        status,
        created_at: new Date().toISOString(),
      };
      setMomoLogs((prev) => [log, ...prev.slice(0, 19)]);
      setMomoSending(false);
    }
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

  const handleCompleteSale = async (method: PaymentMethod | ExtendedPaymentMethod) => {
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

    if ((method === 'MoMo' || method === 'Mobile Money') && momoConfig.enabled && momoConfig.autoPromptOnMomo) {
      const targetPhone = (customer as any)?.phone || momoConfig.payeeNumber;
      if (targetPhone) {
        await triggerMomoPrompt(targetPhone, total, receiptNumber);
      }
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
      payment_method: method as PaymentMethod,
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

  const handleAddExpense = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = parseFloat(expAmount);
    if (!expTitle.trim() || isNaN(parsed) || parsed <= 0) return;

    const entry: ExpenseEntry = {
      id: crypto.randomUUID(),
      title: expTitle.trim(),
      category: expCategory,
      amount: Number(parsed.toFixed(2)),
      payment_method: expMethod,
      date: expDate || new Date().toISOString().slice(0, 10),
      reference: expRef.trim() || `EXP-${Math.floor(1000 + Math.random() * 9000)}`,
    };

    setExpenses((prev) => [entry, ...prev]);
    setExpTitle('');
    setExpAmount('');
    setExpRef('');
  };

  const handleDeleteExpense = (id: string) => {
    setExpenses((prev) => prev.filter((e) => e.id !== id));
  };

  const handleAddStaffMember = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newStaffName.trim() || !newStaffEmail.trim()) return;

    const member: StaffProfile = {
      id: crypto.randomUUID(),
      full_name: newStaffName.trim(),
      email: newStaffEmail.trim().toLowerCase(),
      role: newStaffRole,
    };

    if (supabase) {
      await supabase.from('staff_profiles').upsert(member);
    }

    setStaffRoster((prev) => [member, ...prev]);
    setNewStaffName('');
    setNewStaffEmail('');
    setStaffBanner(`Added ${member.full_name} as ${member.role}`);
    setTimeout(() => setStaffBanner(''), 3000);
  };

  const handleUpdateStaffRole = async (id: string, role: 'cashier' | 'manager') => {
    if (supabase) {
      await supabase.from('staff_profiles').update({ role }).eq('id', id);
    }
    setStaffRoster((prev) => prev.map((s) => (s.id === id ? { ...s, role } : s)));
    if (staffProfile?.id === id) {
      setStaffProfile({ ...staffProfile, role });
    }
  };

  const downloadCSV = (filename: string, headers: string[], rows: (string | number)[][]) => {
    const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    link.click();
    URL.revokeObjectURL(url);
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
    downloadCSV(`derra-pos-sales-${new Date().toISOString().slice(0, 10)}.csv`, headers, rows);
  };

  const handleExportExpensesCSV = () => {
    const headers = ['Reference', 'Date', 'Title', 'Category', 'Method', 'Amount (GHS)'];
    const rows = expenses.map((ex) => [
      ex.reference || '',
      ex.date,
      `"${ex.title}"`,
      `"${ex.category}"`,
      ex.payment_method,
      ex.amount.toFixed(2),
    ]);
    downloadCSV(`derra-pos-expenses-${new Date().toISOString().slice(0, 10)}.csv`, headers, rows);
  };

  const filteredOrders = useMemo(() => {
    if (reportPeriod === 'all') return orders;
    const now = Date.now();
    const days = reportPeriod === 'today' ? 1 : reportPeriod === '7d' ? 7 : 30;
    const cutoff = now - days * 24 * 60 * 60 * 1000;
    return orders.filter((o) => new Date(o.created_at).getTime() >= cutoff);
  }, [orders, reportPeriod]);

  const accountingSummary = useMemo(() => {
    const grossSales = orders.reduce((s, o) => s + Number(o.subtotal || 0), 0);
    const totalDiscounts = orders.reduce((s, o) => s + Number(o.discount || 0), 0);
    const totalTax = orders.reduce((s, o) => s + Number(o.tax || 0), 0);
    const totalRevenue = orders.reduce((s, o) => s + Number(o.total || 0), 0);
    const totalExpenses = expenses.reduce((s, e) => s + Number(e.amount || 0), 0);
    const netPosition = Number((totalRevenue - totalExpenses).toFixed(2));

    const byPayment: Record<string, number> = {};
    orders.forEach((o) => {
      const m = o.payment_method || 'Cash';
      byPayment[m] = (byPayment[m] || 0) + Number(o.total || 0);
    });

    const byCategory: Record<string, number> = {};
    expenses.forEach((e) => {
      byCategory[e.category] = (byCategory[e.category] || 0) + Number(e.amount || 0);
    });

    return {
      grossSales,
      totalDiscounts,
      totalTax,
      totalRevenue,
      totalExpenses,
      netPosition,
      byPayment,
      byCategory,
    };
  }, [orders, expenses]);

  const reportMetrics = useMemo(() => {
    const revenue = filteredOrders.reduce((s, o) => s + Number(o.total || 0), 0);
    const tax = filteredOrders.reduce((s, o) => s + Number(o.tax || 0), 0);
    const discounts = filteredOrders.reduce((s, o) => s + Number(o.discount || 0), 0);
    const count = filteredOrders.length;
    const avgOrder = count > 0 ? revenue / count : 0;

    const itemMap: Record<string, { name: string; qty: number; revenue: number }> = {};
    filteredOrders.forEach((o) => {
      (o.items || []).forEach((it) => {
        const key = it.product_name || 'Item';
        if (!itemMap[key]) itemMap[key] = { name: key, qty: 0, revenue: 0 };
        itemMap[key].qty += Number(it.quantity || 0);
        itemMap[key].revenue += Number(it.line_total || it.unit_price * it.quantity || 0);
      });
    });

    const topItems = Object.values(itemMap).sort((a, b) => b.revenue - a.revenue);
    return { revenue, tax, discounts, count, avgOrder, topItems };
  }, [filteredOrders]);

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

  const activeUser: StaffProfile = staffProfile || {
    id: session?.user?.id || 'demo-manager',
    email: session?.user?.email || 'manager@derra.local',
    full_name: session?.user?.user_metadata?.full_name || 'Derra Manager',
    role: 'manager',
  };

  const navItems: { id: ExtendedTab; label: string; icon: React.ReactNode; managerOnly?: boolean }[] = [
    { id: 'register', label: 'Checkout Register', icon: <LayoutGrid className="w-4 h-4" /> },
    { id: 'dashboard', label: 'Sales & Inventory', icon: <BarChart3 className="w-4 h-4" />, managerOnly: true },
    { id: 'accounting', label: 'Accounting Ledger', icon: <Calculator className="w-4 h-4" />, managerOnly: true },
    { id: 'reports', label: 'Financial Reports', icon: <FileSpreadsheet className="w-4 h-4" />, managerOnly: true },
    { id: 'loyalty', label: 'Loyalty & Receipts', icon: <Users className="w-4 h-4" /> },
    { id: 'staff', label: 'Staff & Roles', icon: <UserCog className="w-4 h-4" />, managerOnly: true },
    { id: 'settings', label: 'Store & Accounting Setup', icon: <Settings className="w-4 h-4" />, managerOnly: true },
  ];

  const selectTab = (tab: ExtendedTab) => {
    setActiveTab(tab);
    setSidebarOpen(false);
  };

  const openMomoPromptModal = () => {
    setMomoPhone(momoConfig.payeeNumber || '');
    setMomoAmount(cartTotal > 0 ? cartTotal.toFixed(2) : '');
    setMomoRef(`MOMO-${Math.floor(1000 + Math.random() * 9000)}`);
    setMomoModalOpen(true);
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
            <p className="text-emerald-300 text-[11px] mt-0.5">
              Currency: GHS (₵) · {acctConfig.taxLabel}: {storeSettings.taxRatePercent || 0}%
            </p>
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
            {momoConfig.enabled && (
              <button
                onClick={openMomoPromptModal}
                className="w-full flex items-center gap-2.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-emerald-900/80 hover:bg-emerald-800 text-emerald-100 transition"
              >
                <Send className="w-4 h-4 text-emerald-300" />
                <span>Send MoMo Prompt</span>
              </button>
            )}
            {isManager && (
              <>
                <button
                  onClick={handleExportSalesCSV}
                  className="w-full flex items-center gap-2.5 px-3.5 py-2 rounded-xl text-xs font-medium text-emerald-100 hover:bg-emerald-900/70 transition"
                >
                  <Download className="w-4 h-4 text-emerald-300" />
                  <span>Download Sales CSV</span>
                </button>
                <button
                  onClick={handleExportExpensesCSV}
                  className="w-full flex items-center gap-2.5 px-3.5 py-2 rounded-xl text-xs font-medium text-emerald-100 hover:bg-emerald-900/70 transition"
                >
                  <Receipt className="w-4 h-4 text-emerald-300" />
                  <span>Download Expenses CSV</span>
                </button>
              </>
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
          <div className="flex items-center justify-between bg-emerald-900/60 px-3 py-2 rounded-xl">
            <div className="min-w-0">
              <p className="text-xs font-bold text-white truncate">{activeUser.full_name}</p>
              <p className="text-[10px] uppercase tracking-wider text-emerald-300 flex items-center gap-1">
                <ShieldCheck className="w-3 h-3" /> {activeUser.role}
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
              {activeUser.role}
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

          {activeTab === 'accounting' && isManager && (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h1 className="text-xl font-bold text-slate-900">Accounting Ledger</h1>
                  <p className="text-xs text-slate-500">
                    Track gross sales, discounts, {acctConfig.taxLabel}, MoMo/payment channels, and operating expenses
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={handleExportSalesCSV}
                    className="px-3 py-2 rounded-xl bg-white border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 flex items-center gap-1.5"
                  >
                    <Download className="w-3.5 h-3.5" /> Sales CSV
                  </button>
                  <button
                    onClick={handleExportExpensesCSV}
                    className="px-3 py-2 rounded-xl bg-emerald-900 text-white text-xs font-semibold hover:bg-emerald-800 flex items-center gap-1.5"
                  >
                    <Download className="w-3.5 h-3.5" /> Expenses CSV
                  </button>
                </div>
              </div>

              {/* Financial KPI Strip */}
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                <div className="bg-white rounded-2xl border border-slate-200 p-4">
                  <div className="flex items-center justify-between text-xs text-slate-500 font-medium">
                    <span>Total Collected Revenue</span>
                    <TrendingUp className="w-4 h-4 text-emerald-600" />
                  </div>
                  <p className="text-xl font-bold text-slate-900 mt-1.5">
                    {formatGHS(accountingSummary.totalRevenue)}
                  </p>
                  <p className="text-[11px] text-slate-500 mt-1">
                    Gross: {formatGHS(accountingSummary.grossSales)} · Disc: -{formatGHS(accountingSummary.totalDiscounts)}
                  </p>
                </div>

                <div className="bg-white rounded-2xl border border-slate-200 p-4">
                  <div className="flex items-center justify-between text-xs text-slate-500 font-medium">
                    <span>{acctConfig.taxLabel} Collected</span>
                    <Receipt className="w-4 h-4 text-blue-600" />
                  </div>
                  <p className="text-xl font-bold text-slate-900 mt-1.5">
                    {formatGHS(accountingSummary.totalTax)}
                  </p>
                  <p className="text-[11px] text-slate-500 mt-1">
                    Effective Rate: {storeSettings.taxRatePercent || 0}%
                  </p>
                </div>

                <div className="bg-white rounded-2xl border border-slate-200 p-4">
                  <div className="flex items-center justify-between text-xs text-slate-500 font-medium">
                    <span>Operating Expenses</span>
                    <Wallet className="w-4 h-4 text-amber-600" />
                  </div>
                  <p className="text-xl font-bold text-slate-900 mt-1.5">
                    {formatGHS(accountingSummary.totalExpenses)}
                  </p>
                  <p className="text-[11px] text-slate-500 mt-1">
                    {expenses.length} recorded expense entries
                  </p>
                </div>

                <div className="bg-white rounded-2xl border border-slate-200 p-4">
                  <div className="flex items-center justify-between text-xs text-slate-500 font-medium">
                    <span>Net Cash Position</span>
                    <Calculator className="w-4 h-4 text-emerald-700" />
                  </div>
                  <p
                    className={`text-xl font-bold mt-1.5 ${
                      accountingSummary.netPosition >= 0 ? 'text-emerald-700' : 'text-red-600'
                    }`}
                  >
                    {formatGHS(accountingSummary.netPosition)}
                  </p>
                  <p className="text-[11px] text-slate-500 mt-1">
                    Revenue minus recorded expenses
                  </p>
                </div>
              </div>

              {/* Channel Breakdown + Record Expense */}
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
                  <h2 className="text-sm font-bold text-slate-900">Receipts by Payment Method</h2>
                  <div className="space-y-2.5">
                    {Object.keys(accountingSummary.byPayment).length === 0 ? (
                      <p className="text-xs text-slate-400">No sales recorded yet.</p>
                    ) : (
                      Object.entries(accountingSummary.byPayment).map(([method, amt]) => (
                        <div
                          key={method}
                          className="flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-100 text-xs"
                        >
                          <span className="font-semibold text-slate-700">{method}</span>
                          <span className="font-bold text-emerald-800">{formatGHS(amt)}</span>
                        </div>
                      ))
                    )}
                  </div>

                  <div className="pt-3 border-t border-slate-100 space-y-2">
                    <h3 className="text-xs font-bold text-slate-700">Expenses by Category</h3>
                    {Object.entries(accountingSummary.byCategory).map(([cat, amt]) => (
                      <div key={cat} className="flex items-center justify-between text-xs py-1">
                        <span className="text-slate-600">{cat}</span>
                        <span className="font-semibold text-slate-900">{formatGHS(amt)}</span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200 p-5 space-y-5">
                  <div>
                    <h2 className="text-sm font-bold text-slate-900">Record Expense Entry</h2>
                    <p className="text-xs text-slate-500">Log shop bills, stock purchases, or staff costs</p>
                  </div>

                  <form onSubmit={handleAddExpense} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
                    <input
                      type="text"
                      placeholder="Expense description"
                      value={expTitle}
                      onChange={(e) => setExpTitle(e.target.value)}
                      className="lg:col-span-2 px-3 py-2 rounded-xl border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-emerald-500"
                      required
                    />
                    <select
                      value={expCategory}
                      onChange={(e) => setExpCategory(e.target.value as ExpenseEntry['category'])}
                      className="px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    >
                      <option value="Rent & Utilities">Rent &amp; Utilities</option>
                      <option value="Stock & Supplies">Stock &amp; Supplies</option>
                      <option value="Payroll">Payroll</option>
                      <option value="Maintenance">Maintenance</option>
                      <option value="Marketing">Marketing</option>
                      <option value="Other">Other</option>
                    </select>
                    <input
                      type="number"
                      step="0.01"
                      min="0.01"
                      placeholder="Amount (₵)"
                      value={expAmount}
                      onChange={(e) => setExpAmount(e.target.value)}
                      className="px-3 py-2 rounded-xl border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-emerald-500"
                      required
                    />
                    <select
                      value={expMethod}
                      onChange={(e) => setExpMethod(e.target.value as ExtendedPaymentMethod)}
                      className="px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    >
                      <option value="MoMo">MoMo</option>
                      <option value="Cash">Cash</option>
                      <option value="Mobile Money">Mobile Money</option>
                      <option value="Card">Card</option>
                    </select>
                    <button
                      type="submit"
                      className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold flex items-center justify-center gap-1 transition"
                    >
                      <Plus className="w-3.5 h-3.5" /> Add
                    </button>
                  </form>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-medium text-slate-500 mb-1">
                        Expense Date
                      </label>
                      <input
                        type="date"
                        value={expDate}
                        onChange={(e) => setExpDate(e.target.value)}
                        className="w-full px-3 py-1.5 rounded-xl border border-slate-200 text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-slate-500 mb-1">
                        Voucher / Reference (Optional)
                      </label>
                      <input
                        type="text"
                        placeholder="e.g. VCH-204"
                        value={expRef}
                        onChange={(e) => setExpRef(e.target.value)}
                        className="w-full px-3 py-1.5 rounded-xl border border-slate-200 text-xs"
                      />
                    </div>
                  </div>

                  {/* Expense Table */}
                  <div className="overflow-x-auto border border-slate-100 rounded-xl">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="bg-slate-50 text-slate-500 border-b border-slate-100">
                          <th className="py-2.5 px-3 font-semibold">Ref</th>
                          <th className="py-2.5 px-3 font-semibold">Date</th>
                          <th className="py-2.5 px-3 font-semibold">Description</th>
                          <th className="py-2.5 px-3 font-semibold">Category</th>
                          <th className="py-2.5 px-3 font-semibold">Method</th>
                          <th className="py-2.5 px-3 font-semibold text-right">Amount</th>
                          <th className="py-2.5 px-3 font-semibold text-right">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {expenses.length === 0 ? (
                          <tr>
                            <td colSpan={7} className="py-6 text-center text-slate-400">
                              No expenses recorded yet.
                            </td>
                          </tr>
                        ) : (
                          expenses.map((ex) => (
                            <tr key={ex.id} className="hover:bg-slate-50/70">
                              <td className="py-2.5 px-3 font-mono text-slate-500">{ex.reference}</td>
                              <td className="py-2.5 px-3 text-slate-600">{ex.date}</td>
                              <td className="py-2.5 px-3 font-medium text-slate-900">{ex.title}</td>
                              <td className="py-2.5 px-3 text-slate-600">{ex.category}</td>
                              <td className="py-2.5 px-3 text-slate-600">{ex.payment_method}</td>
                              <td className="py-2.5 px-3 font-bold text-right text-slate-900">
                                {formatGHS(ex.amount)}
                              </td>
                              <td className="py-2.5 px-3 text-right">
                                <button
                                  onClick={() => handleDeleteExpense(ex.id)}
                                  title="Delete expense"
                                  className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 transition"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'reports' && isManager && (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h1 className="text-xl font-bold text-slate-900">Financial &amp; Tax Reports</h1>
                  <p className="text-xs text-slate-500">
                    Period performance, {acctConfig.taxLabel} breakdown, and product sales velocity
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {(['all', 'today', '7d', '30d'] as ReportPeriod[]).map((p) => (
                    <button
                      key={p}
                      onClick={() => setReportPeriod(p)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition ${
                        reportPeriod === p
                          ? 'bg-emerald-900 text-white'
                          : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      {p === 'all'
                        ? 'All Time'
                        : p === 'today'
                        ? 'Today'
                        : p === '7d'
                        ? 'Last 7 Days'
                        : 'Last 30 Days'}
                    </button>
                  ))}
                  <button
                    onClick={handleExportSalesCSV}
                    className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold flex items-center gap-1.5"
                  >
                    <Download className="w-3.5 h-3.5" /> Export Report CSV
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="bg-white rounded-2xl border border-slate-200 p-4">
                  <p className="text-xs text-slate-500 font-medium">Period Revenue</p>
                  <p className="text-xl font-bold text-slate-900 mt-1">{formatGHS(reportMetrics.revenue)}</p>
                  <p className="text-[11px] text-slate-500 mt-1">{reportMetrics.count} completed orders</p>
                </div>
                <div className="bg-white rounded-2xl border border-slate-200 p-4">
                  <p className="text-xs text-slate-500 font-medium">Average Basket Size</p>
                  <p className="text-xl font-bold text-slate-900 mt-1">{formatGHS(reportMetrics.avgOrder)}</p>
                  <p className="text-[11px] text-slate-500 mt-1">Per receipt transaction</p>
                </div>
                <div className="bg-white rounded-2xl border border-slate-200 p-4">
                  <p className="text-xs text-slate-500 font-medium">{acctConfig.taxLabel} Summary</p>
                  <p className="text-xl font-bold text-slate-900 mt-1">{formatGHS(reportMetrics.tax)}</p>
                  <p className="text-[11px] text-slate-500 mt-1">At {storeSettings.taxRatePercent || 0}% rate</p>
                </div>
                <div className="bg-white rounded-2xl border border-slate-200 p-4">
                  <p className="text-xs text-slate-500 font-medium">Discounts Granted</p>
                  <p className="text-xl font-bold text-amber-700 mt-1">{formatGHS(reportMetrics.discounts)}</p>
                  <p className="text-[11px] text-slate-500 mt-1">Promotional &amp; cart discounts</p>
                </div>
              </div>

              {/* Top Performing Products Table */}
              <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
                <h2 className="text-sm font-bold text-slate-900">Product Sales Performance</h2>
                <div className="overflow-x-auto border border-slate-100 rounded-xl">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-50 text-slate-500 border-b border-slate-100">
                        <th className="py-2.5 px-4 font-semibold">Item / Product</th>
                        <th className="py-2.5 px-4 font-semibold text-right">Units Sold</th>
                        <th className="py-2.5 px-4 font-semibold text-right">Revenue Generated</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {reportMetrics.topItems.length === 0 ? (
                        <tr>
                          <td colSpan={3} className="py-6 text-center text-slate-400">
                            No item sales found for this period.
                          </td>
                        </tr>
                      ) : (
                        reportMetrics.topItems.map((it) => (
                          <tr key={it.name} className="hover:bg-slate-50/70">
                            <td className="py-2.5 px-4 font-medium text-slate-900">{it.name}</td>
                            <td className="py-2.5 px-4 text-right text-slate-700">{it.qty}</td>
                            <td className="py-2.5 px-4 text-right font-bold text-emerald-800">
                              {formatGHS(it.revenue)}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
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
            <div className="space-y-6">
              <ManagementPanel
                mode="staff"
                currentUserId={session?.user?.id}
                storeSettings={storeSettings}
                onUpdateSettings={setStoreSettings}
                canInstallApp={!!installPrompt}
                onTriggerInstall={handleInstallApp}
              />

              {/* Active User Account Card */}
              <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="w-11 h-11 rounded-xl bg-emerald-900 text-white flex items-center justify-center font-bold text-sm">
                      {activeUser.full_name.slice(0, 1).toUpperCase()}
                    </div>
                    <div>
                      <h2 className="text-sm font-bold text-slate-900">User Account Profile</h2>
                      <p className="text-xs text-slate-500">{activeUser.email}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="px-3 py-1 rounded-full text-xs font-bold uppercase bg-emerald-50 text-emerald-800 border border-emerald-200">
                      {activeUser.role}
                    </span>
                    {isSupabaseConfigured && session && (
                      <button
                        onClick={handleSignOut}
                        className="px-3 py-1.5 rounded-xl bg-red-50 text-red-700 hover:bg-red-100 text-xs font-semibold flex items-center gap-1.5"
                      >
                        <LogOut className="w-3.5 h-3.5" /> Sign Out
                      </button>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                  <div className="p-3 rounded-xl bg-slate-50 border border-slate-100">
                    <span className="text-slate-500 flex items-center gap-1">
                      <KeyRound className="w-3.5 h-3.5" /> Account ID
                    </span>
                    <p className="font-mono text-slate-800 mt-1 truncate">{activeUser.id}</p>
                  </div>
                  <div className="p-3 rounded-xl bg-slate-50 border border-slate-100">
                    <span className="text-slate-500">Connection Mode</span>
                    <p className="font-semibold text-slate-800 mt-1">
                      {isSupabaseConfigured ? 'Supabase Authenticated' : 'Local Demo Workspace'}
                    </p>
                  </div>
                  <div className="p-3 rounded-xl bg-slate-50 border border-slate-100">
                    <span className="text-slate-500">MoMo Payee Number</span>
                    <p className="font-semibold text-slate-800 mt-1">
                      {momoConfig.payeeNumber || 'Not configured'}
                    </p>
                  </div>
                </div>
              </div>

              {/* Add & Manage Staff Accounts */}
              <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-sm font-bold text-slate-900">Staff Accounts &amp; Permissions</h2>
                    <p className="text-xs text-slate-500">
                      Add team members and switch between Cashier and Manager access
                    </p>
                  </div>
                  {staffBanner && (
                    <span className="text-xs font-semibold text-emerald-700 bg-emerald-50 px-3 py-1 rounded-full">
                      {staffBanner}
                    </span>
                  )}
                </div>

                <form onSubmit={handleAddStaffMember} className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                  <input
                    type="text"
                    placeholder="Full name"
                    value={newStaffName}
                    onChange={(e) => setNewStaffName(e.target.value)}
                    className="px-3 py-2 rounded-xl border border-slate-200 text-xs"
                    required
                  />
                  <input
                    type="email"
                    placeholder="staff@derra.com"
                    value={newStaffEmail}
                    onChange={(e) => setNewStaffEmail(e.target.value)}
                    className="px-3 py-2 rounded-xl border border-slate-200 text-xs"
                    required
                  />
                  <select
                    value={newStaffRole}
                    onChange={(e) => setNewStaffRole(e.target.value as 'cashier' | 'manager')}
                    className="px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white"
                  >
                    <option value="cashier">Cashier</option>
                    <option value="manager">Manager</option>
                  </select>
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-xl bg-emerald-900 hover:bg-emerald-800 text-white text-xs font-semibold flex items-center justify-center gap-1.5"
                  >
                    <UserPlus className="w-3.5 h-3.5" /> Add Staff
                  </button>
                </form>

                <div className="overflow-x-auto border border-slate-100 rounded-xl">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-50 text-slate-500 border-b border-slate-100">
                        <th className="py-2.5 px-4 font-semibold">Name</th>
                        <th className="py-2.5 px-4 font-semibold">Email</th>
                        <th className="py-2.5 px-4 font-semibold">Role</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {staffRoster.map((member) => (
                        <tr key={member.id} className="hover:bg-slate-50/70">
                          <td className="py-2.5 px-4 font-semibold text-slate-900">
                            {member.full_name}
                          </td>
                          <td className="py-2.5 px-4 text-slate-600">{member.email}</td>
                          <td className="py-2.5 px-4">
                            <select
                              value={member.role}
                              onChange={(e) =>
                                handleUpdateStaffRole(
                                  member.id,
                                  e.target.value as 'cashier' | 'manager'
                                )
                              }
                              className="px-2.5 py-1 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-700"
                            >
                              <option value="cashier">Cashier</option>
                              <option value="manager">Manager</option>
                            </select>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'settings' && isManager && (
            <div className="space-y-6">
              <ManagementPanel
                mode="settings"
                currentUserId={session?.user?.id}
                storeSettings={storeSettings}
                onUpdateSettings={setStoreSettings}
                canInstallApp={!!installPrompt}
                onTriggerInstall={handleInstallApp}
              />

              {/* MoMo Payment & Payee Prompt Settings */}
              <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-sm font-bold text-slate-900">
                      MoMo Payment &amp; Payee Prompt Settings
                    </h2>
                    <p className="text-xs text-slate-500">
                      Configure the payee/merchant number and webhook used to dispatch MoMo payment prompts
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={openMomoPromptModal}
                    className="px-3 py-1.5 rounded-xl bg-emerald-50 text-emerald-800 border border-emerald-200 text-xs font-semibold hover:bg-emerald-100 flex items-center gap-1.5"
                  >
                    <Send className="w-3.5 h-3.5" /> Test Prompt
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      MoMo Provider
                    </label>
                    <select
                      value={momoConfig.provider}
                      onChange={(e) =>
                        setMomoConfig({
                          ...momoConfig,
                          provider: e.target.value as MomoPromptConfig['provider'],
                        })
                      }
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white"
                    >
                      <option value="MTN MoMo">MTN MoMo</option>
                      <option value="Telecel Cash">Telecel Cash</option>
                      <option value="AT Money">AT Money</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Payee / Customer Prompt Number
                    </label>
                    <input
                      type="tel"
                      placeholder="e.g. 024XXXXXXX"
                      value={momoConfig.payeeNumber}
                      onChange={(e) =>
                        setMomoConfig({ ...momoConfig, payeeNumber: e.target.value })
                      }
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Merchant Code / Till ID
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. 123456"
                      value={momoConfig.merchantCode}
                      onChange={(e) =>
                        setMomoConfig({ ...momoConfig, merchantCode: e.target.value })
                      }
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Payment Prompt API / Edge Webhook URL
                  </label>
                  <input
                    type="url"
                    placeholder="https://your-project.supabase.co/functions/v1/momo-prompt"
                    value={momoConfig.webhookUrl}
                    onChange={(e) =>
                      setMomoConfig({ ...momoConfig, webhookUrl: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
                  />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  <div className="flex flex-wrap items-center gap-5">
                    <label className="flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={momoConfig.enabled}
                        onChange={(e) =>
                          setMomoConfig({ ...momoConfig, enabled: e.target.checked })
                        }
                        className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                      />
                      Enable MoMo payment mode
                    </label>

                    <label className="flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={momoConfig.autoPromptOnMomo}
                        onChange={(e) =>
                          setMomoConfig({ ...momoConfig, autoPromptOnMomo: e.target.checked })
                        }
                        className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                      />
                      Auto-send payment prompt on MoMo checkout
                    </label>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      localStorage.setItem(MOMO_SETTINGS_KEY, JSON.stringify(momoConfig));
                      setAcctSavedBanner('MoMo settings saved');
                      setTimeout(() => setAcctSavedBanner(''), 2500);
                    }}
                    className="px-4 py-2 rounded-xl bg-emerald-900 hover:bg-emerald-800 text-white text-xs font-semibold transition"
                  >
                    Save MoMo Settings
                  </button>
                </div>
              </div>

              {/* Additional Accounting & Receipt Preferences */}
              <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <div>
                    <h2 className="text-sm font-bold text-slate-900">
                      Accounting &amp; Receipt Preferences
                    </h2>
                    <p className="text-xs text-slate-500">
                      Configure tax labels, fiscal calendar start, stock alerts, and receipt notes
                    </p>
                  </div>
                  {acctSavedBanner && (
                    <span className="text-xs font-semibold text-emerald-700 bg-emerald-50 px-3 py-1 rounded-full">
                      {acctSavedBanner}
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Tax / Levy Label
                    </label>
                    <input
                      type="text"
                      value={acctConfig.taxLabel}
                      onChange={(e) => setAcctConfig({ ...acctConfig, taxLabel: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Fiscal Year Start Month
                    </label>
                    <select
                      value={acctConfig.fiscalStartMonth}
                      onChange={(e) =>
                        setAcctConfig({ ...acctConfig, fiscalStartMonth: e.target.value })
                      }
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white"
                    >
                      {[
                        'January',
                        'February',
                        'March',
                        'April',
                        'May',
                        'June',
                        'July',
                        'August',
                        'September',
                        'October',
                        'November',
                        'December',
                      ].map((m) => (
                        <option key={m} value={m}>
                          {m}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Low Stock Alert Threshold
                    </label>
                    <input
                      type="number"
                      min="0"
                      value={acctConfig.lowStockThreshold}
                      onChange={(e) =>
                        setAcctConfig({
                          ...acctConfig,
                          lowStockThreshold: Math.max(0, Number(e.target.value || 0)),
                        })
                      }
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Receipt Footer Message
                  </label>
                  <input
                    type="text"
                    value={acctConfig.receiptFooter}
                    onChange={(e) => setAcctConfig({ ...acctConfig, receiptFooter: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
                  />
                </div>

                <div className="flex items-center justify-between pt-1">
                  <label className="flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={acctConfig.autoPrintReceipt}
                      onChange={(e) =>
                        setAcctConfig({ ...acctConfig, autoPrintReceipt: e.target.checked })
                      }
                      className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                    />
                    Prompt receipt summary after completing sale
                  </label>

                  <button
                    type="button"
                    onClick={() => {
                      localStorage.setItem(ACCT_SETTINGS_KEY, JSON.stringify(acctConfig));
                      setAcctSavedBanner('Saved');
                      setTimeout(() => setAcctSavedBanner(''), 2500);
                    }}
                    className="px-4 py-2 rounded-xl bg-emerald-900 hover:bg-emerald-800 text-white text-xs font-semibold transition"
                  >
                    Save Accounting Preferences
                  </button>
                </div>
              </div>
            </div>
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

      {/* Send MoMo Payment Prompt Modal */}
      {momoModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 w-full max-w-md p-5 space-y-4 shadow-xl">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-slate-900">Send MoMo Payment Prompt</h3>
                <p className="text-xs text-slate-500">{momoConfig.provider} · GHS (₵)</p>
              </div>
              <button
                onClick={() => setMomoModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const amt = parseFloat(momoAmount);
                if (!momoPhone.trim() || isNaN(amt) || amt <= 0) return;
                await triggerMomoPrompt(momoPhone, amt, momoRef);
              }}
              className="space-y-3"
            >
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Payee Phone Number
                </label>
                <input
                  type="tel"
                  required
                  placeholder="024XXXXXXX"
                  value={momoPhone}
                  onChange={(e) => setMomoPhone(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Amount (₵)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    required
                    value={momoAmount}
                    onChange={(e) => setMomoAmount(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Reference
                  </label>
                  <input
                    type="text"
                    value={momoRef}
                    onChange={(e) => setMomoRef(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={momoSending}
                className="w-full py-2.5 rounded-xl bg-emerald-900 hover:bg-emerald-800 disabled:opacity-60 text-white text-xs font-semibold flex items-center justify-center gap-1.5"
              >
                <Send className="w-3.5 h-3.5" />
                {momoSending ? 'Sending Prompt...' : 'Dispatch Payment Prompt'}
              </button>
            </form>

            {momoLogs.length > 0 && (
              <div className="pt-2 border-t border-slate-100 space-y-2 max-h-40 overflow-y-auto">
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  Recent Prompts
                </p>
                {momoLogs.map((log) => (
                  <div
                    key={log.id}
                    className="flex items-center justify-between text-xs px-3 py-2 rounded-xl bg-slate-50 border border-slate-100"
                  >
                    <div>
                      <p className="font-semibold text-slate-800">
                        {log.phone} · {formatGHS(log.amount)}
                      </p>
                      <p className="text-[10px] text-slate-500">
                        {log.provider} · {log.reference}
                      </p>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold flex items-center gap-1 ${
                        log.status === 'Sent'
                          ? 'bg-emerald-50 text-emerald-700'
                          : 'bg-red-50 text-red-700'
                      }`}
                    >
                      <CheckCircle2 className="w-3 h-3" /> {log.status}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export default App;

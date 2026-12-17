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
  Banknote,
  PauseCircle,
  PlayCircle,
  Clock,
  Wifi,
  WifiOff,
  Printer,
  Share2,
  PackagePlus,
  ScanBarcode,
  AlertTriangle,
  RefreshCw,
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
  | 'shift'
  | 'debtors'
  | 'suppliers'
  | 'loyalty'
  | 'staff'
  | 'settings';

type ExtendedPaymentMethod = 'Cash' | 'MoMo' | 'Mobile Money' | 'Credit Tab' | PaymentMethod;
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

interface ParkedCart {
  id: string;
  label: string;
  items: CartItem[];
  customerId: string;
  discount: number;
  parkedAt: string;
}

interface DebtorEntry {
  id: string;
  customer_id: string | null;
  customer_name: string;
  phone?: string;
  receipt_number: string;
  total_amount: number;
  paid_amount: number;
  created_at: string;
}

interface SupplierPurchase {
  id: string;
  supplier_name: string;
  product_id: string;
  product_name: string;
  quantity: number;
  unit_cost: number;
  total_cost: number;
  date: string;
}

interface ShiftState {
  isOpen: boolean;
  openedAt: string | null;
  openedBy: string;
  openingFloat: number;
  closedAt: string | null;
  countedCash: number | null;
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
  payerConfirmChannel: 'SMS Receipt' | 'WhatsApp Receipt' | 'USSD / Wallet Push';
  payeeConfirmEnabled: boolean;
  payerConfirmEnabled: boolean;
}

interface MomoPromptLog {
  id: string;
  phone: string;
  amount: number;
  reference: string;
  provider: string;
  status: 'Sent' | 'Confirmed' | 'Failed';
  payerConfirmed: boolean;
  payeeConfirmed: boolean;
  created_at: string;
}

interface PaidReceiptModalData {
  order: OrderRecord;
  method: ExtendedPaymentMethod;
  tendered?: number;
  changeDue?: number;
  momoStatus?: 'Sent' | 'Confirmed' | 'Failed';
  momoRef?: string;
  payerPhone?: string;
}

const KEYS = {
  expenses: 'derra_pos_expenses_v2',
  acctCfg: 'derra_pos_accounting_cfg_v2',
  momoCfg: 'derra_pos_momo_cfg_v2',
  staff: 'derra_pos_staff_roster_v2',
  parked: 'derra_pos_parked_carts_v1',
  debtors: 'derra_pos_debtors_v1',
  suppliers: 'derra_pos_suppliers_v1',
  shift: 'derra_pos_shift_v1',
  offlineQueue: 'derra_pos_offline_queue_v1',
  costMap: 'derra_pos_cost_map_v1',
};

const DEFAULT_ACCT_CONFIG: AccountingConfig = {
  taxLabel: 'VAT / Levy',
  fiscalStartMonth: 'January',
  lowStockThreshold: 5,
  receiptFooter: 'Thank you for shopping with Derra®! Goods sold are subject to store policy.',
  autoPrintReceipt: false,
};

const DEFAULT_MOMO_CONFIG: MomoPromptConfig = {
  enabled: true,
  provider: 'MTN MoMo',
  payeeNumber: '',
  merchantCode: '',
  webhookUrl: '',
  autoPromptOnMomo: true,
  payerConfirmChannel: 'WhatsApp Receipt',
  payeeConfirmEnabled: true,
  payerConfirmEnabled: true,
};

const DEFAULT_SHIFT: ShiftState = {
  isOpen: true,
  openedAt: new Date().toISOString(),
  openedBy: 'Store Manager',
  openingFloat: 200,
  closedAt: null,
  countedCash: null,
};

function readJSON<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (raw) return JSON.parse(raw) as T;
  } catch {
    // ignore storage errors
  }
  return fallback;
}

function saveJSON(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore storage errors
  }
}

export function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [authLoading, setAuthLoading] = useState<boolean>(!!supabase);
  const [dataLoading, setDataLoading] = useState<boolean>(false);
  const [staffProfile, setStaffProfile] = useState<StaffProfile | null>(null);
  const [staffRoster, setStaffRoster] = useState<StaffProfile[]>(() =>
    readJSON(KEYS.staff, [
      { id: 'staff-mgr-1', full_name: 'Store Manager', email: 'manager@derra.local', role: 'manager' },
      { id: 'staff-csh-1', full_name: 'Front Desk Cashier', email: 'cashier@derra.local', role: 'cashier' },
    ])
  );

  const [activeTab, setActiveTab] = useState<ExtendedTab>('register');
  const [sidebarOpen, setSidebarOpen] = useState<boolean>(false);
  const [storeSettings, setStoreSettings] = useState<StoreSettings>(loadStoreSettings);
  const [acctConfig, setAcctConfig] = useState<AccountingConfig>(() =>
    readJSON(KEYS.acctCfg, DEFAULT_ACCT_CONFIG)
  );
  const [momoConfig, setMomoConfig] = useState<MomoPromptConfig>(() =>
    readJSON(KEYS.momoCfg, DEFAULT_MOMO_CONFIG)
  );
  const [installPrompt, setInstallPrompt] = useState<any>(null);

  const [isOnline, setIsOnline] = useState<boolean>(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [offlineQueue, setOfflineQueue] = useState<OrderRecord[]>(() =>
    readJSON(KEYS.offlineQueue, [])
  );

  const [products, setProducts] = useState<Product[]>(INITIAL_PRODUCTS);
  const [costMap, setCostMap] = useState<Record<string, number>>(() => readJSON(KEYS.costMap, {}));
  const [customers, setCustomers] = useState<Customer[]>(INITIAL_CUSTOMERS);
  const [orders, setOrders] = useState<OrderRecord[]>(INITIAL_ORDERS);
  const [expenses, setExpenses] = useState<ExpenseEntry[]>(() =>
    readJSON(KEYS.expenses, [
      {
        id: 'exp-1',
        title: 'Monthly Shop Rent Allocation',
        category: 'Rent & Utilities',
        amount: 1200,
        payment_method: 'MoMo',
        date: new Date().toISOString().slice(0, 10),
        reference: 'EXP-1001',
      },
    ])
  );
  const [parkedCarts, setParkedCarts] = useState<ParkedCart[]>(() => readJSON(KEYS.parked, []));
  const [debtors, setDebtors] = useState<DebtorEntry[]>(() => readJSON(KEYS.debtors, []));
  const [supplierLogs, setSupplierLogs] = useState<SupplierPurchase[]>(() =>
    readJSON(KEYS.suppliers, [])
  );
  const [shift, setShift] = useState<ShiftState>(() => readJSON(KEYS.shift, DEFAULT_SHIFT));

  const [cart, setCart] = useState<CartItem[]>([]);
  const [selectedCustomerId, setSelectedCustomerId] = useState<string>('');
  const [discount, setDiscount] = useState<number>(0);

  // Register Quick Controls (Barcode, Cash Tendered, MoMo Prompt)
  const [barcodeInput, setBarcodeInput] = useState<string>('');
  const [cashTendered, setCashTendered] = useState<string>('');
  const [checkoutPayerPhone, setCheckoutPayerPhone] = useState<string>('');
  const [paidModal, setPaidModal] = useState<PaidReceiptModalData | null>(null);

  // Accounting & Reporting states
  const [reportPeriod, setReportPeriod] = useState<ReportPeriod>('all');
  const [expTitle, setExpTitle] = useState<string>('');
  const [expCategory, setExpCategory] = useState<ExpenseEntry['category']>('Rent & Utilities');
  const [expAmount, setExpAmount] = useState<string>('');
  const [expMethod, setExpMethod] = useState<ExtendedPaymentMethod>('MoMo');
  const [expDate, setExpDate] = useState<string>(() => new Date().toISOString().slice(0, 10));
  const [expRef, setExpRef] = useState<string>('');
  const [savedBanner, setSavedBanner] = useState<string>('');

  // MoMo Prompt Modal & Logs
  const [momoModalOpen, setMomoModalOpen] = useState<boolean>(false);
  const [momoPhone, setMomoPhone] = useState<string>('');
  const [momoAmount, setMomoAmount] = useState<string>('');
  const [momoRef, setMomoRef] = useState<string>('');
  const [momoSending, setMomoSending] = useState<boolean>(false);
  const [momoLogs, setMomoLogs] = useState<MomoPromptLog[]>([]);

  // Shift Form
  const [floatInput, setFloatInput] = useState<string>(String(DEFAULT_SHIFT.openingFloat));
  const [countedCashInput, setCountedCashInput] = useState<string>('');

  // Supplier Form
  const [supName, setSupName] = useState<string>('');
  const [supProductId, setSupProductId] = useState<string>('');
  const [supQty, setSupQty] = useState<string>('10');
  const [supUnitCost, setSupUnitCost] = useState<string>('');

  // Staff Form
  const [newStaffName, setNewStaffName] = useState<string>('');
  const [newStaffEmail, setNewStaffEmail] = useState<string>('');
  const [newStaffRole, setNewStaffRole] = useState<'cashier' | 'manager'>('cashier');

  // Persist local state slices
  useEffect(() => saveJSON(KEYS.expenses, expenses), [expenses]);
  useEffect(() => saveJSON(KEYS.acctCfg, acctConfig), [acctConfig]);
  useEffect(() => saveJSON(KEYS.momoCfg, momoConfig), [momoConfig]);
  useEffect(() => saveJSON(KEYS.staff, staffRoster), [staffRoster]);
  useEffect(() => saveJSON(KEYS.parked, parkedCarts), [parkedCarts]);
  useEffect(() => saveJSON(KEYS.debtors, debtors), [debtors]);
  useEffect(() => saveJSON(KEYS.suppliers, supplierLogs), [supplierLogs]);
  useEffect(() => saveJSON(KEYS.shift, shift), [shift]);
  useEffect(() => saveJSON(KEYS.offlineQueue, offlineQueue), [offlineQueue]);
  useEffect(() => saveJSON(KEYS.costMap, costMap), [costMap]);

  // Network listeners for Offline Sync Queue
  useEffect(() => {
    const goOnline = () => setIsOnline(true);
    const goOffline = () => setIsOnline(false);
    window.addEventListener('online', goOnline);
    window.addEventListener('offline', goOffline);
    return () => {
      window.removeEventListener('online', goOnline);
      window.removeEventListener('offline', goOffline);
    };
  }, []);

  // PWA install prompt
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

  // Load Supabase Data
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
            .limit(100),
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
        if (rosterData && rosterData.length > 0) setStaffRoster(rosterData as StaffProfile[]);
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

  const showNotice = (msg: string) => {
    setSavedBanner(msg);
    setTimeout(() => setSavedBanner(''), 2800);
  };

  const handleSignOut = async () => {
    if (supabase) await supabase.auth.signOut();
  };

  const triggerMomoPrompt = async (
    phone: string,
    amount: number,
    reference: string
  ): Promise<MomoPromptLog> => {
    const cleanPhone = phone.replace(/\s+/g, '').trim();
    setMomoSending(true);
    let status: MomoPromptLog['status'] = 'Sent';

    try {
      if (momoConfig.webhookUrl.trim()) {
        const res = await fetch(momoConfig.webhookUrl.trim(), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            provider: momoConfig.provider,
            payer_phone: cleanPhone,
            payee_phone: momoConfig.payeeNumber,
            merchant_code: momoConfig.merchantCode || momoConfig.payeeNumber,
            payer_confirm_channel: momoConfig.payerConfirmChannel,
            notify_payee: momoConfig.payeeConfirmEnabled,
            notify_payer: momoConfig.payerConfirmEnabled,
            amount,
            currency: 'GHS',
            reference,
          }),
        });
        status = res.ok ? 'Sent' : 'Failed';
      } else {
        await new Promise((r) => setTimeout(r, 400));
        status = 'Sent';
      }
    } catch {
      status = 'Failed';
    } finally {
      setMomoSending(false);
    }

    const log: MomoPromptLog = {
      id: crypto.randomUUID(),
      phone: cleanPhone || momoConfig.payeeNumber || 'Unassigned',
      amount,
      reference: reference || `MOMO-${Math.floor(1000 + Math.random() * 9000)}`,
      provider: momoConfig.provider,
      status,
      payerConfirmed: momoConfig.payerConfirmEnabled && status !== 'Failed',
      payeeConfirmed: momoConfig.payeeConfirmEnabled && status !== 'Failed',
      created_at: new Date().toISOString(),
    };
    setMomoLogs((prev) => [log, ...prev.slice(0, 29)]);
    return log;
  };

  const handleConfirmMomoLog = (id: string) => {
    setMomoLogs((prev) =>
      prev.map((l) =>
        l.id === id
          ? { ...l, status: 'Confirmed', payerConfirmed: true, payeeConfirmed: true }
          : l
      )
    );
    if (paidModal && paidModal.momoRef) {
      setPaidModal({ ...paidModal, momoStatus: 'Confirmed' });
    }
  };

  const handleAddToCart = (product: Product) => {
    if (storeSettings.blockOutOfStockSales && product.stock <= 0) return;
    setCart((prev) => {
      const existing = prev.find((i) => i.product.id === product.id);
      if (existing) {
        if (storeSettings.blockOutOfStockSales && existing.quantity >= product.stock) return prev;
        return prev.map((i) =>
          i.product.id === product.id ? { ...i, quantity: i.quantity + 1 } : i
        );
      }
      return [...prev, { product, quantity: 1 }];
    });
  };

  const handleBarcodeSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const q = barcodeInput.trim().toLowerCase();
    if (!q) return;
    const match = products.find(
      (p) =>
        (p.sku && p.sku.toLowerCase() === q) ||
        p.name.toLowerCase() === q ||
        p.name.toLowerCase().includes(q)
    );
    if (match) {
      handleAddToCart(match);
      showNotice(`Added ${match.name}`);
      setBarcodeInput('');
    } else {
      showNotice('No matching SKU/product found');
    }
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

  const handleParkCart = () => {
    if (cart.length === 0) return;
    const customer = customers.find((c) => c.id === selectedCustomerId);
    const parked: ParkedCart = {
      id: crypto.randomUUID(),
      label: customer?.full_name || `Parked #${parkedCarts.length + 1}`,
      items: cart,
      customerId: selectedCustomerId,
      discount,
      parkedAt: new Date().toISOString(),
    };
    setParkedCarts((prev) => [parked, ...prev]);
    setCart([]);
    setDiscount(0);
    showNotice(`Cart parked as "${parked.label}"`);
  };

  const handleResumeCart = (parked: ParkedCart) => {
    setCart(parked.items);
    setSelectedCustomerId(parked.customerId);
    setDiscount(parked.discount);
    setParkedCarts((prev) => prev.filter((p) => p.id !== parked.id));
  };

  const syncOfflineQueue = async () => {
    if (!supabase || offlineQueue.length === 0 || !isOnline) return;
    let synced = 0;
    const remaining: OrderRecord[] = [];
    for (const o of offlineQueue) {
      const { error } = await supabase.rpc('process_pos_checkout', {
        p_receipt_number: o.receipt_number,
        p_customer_id: o.customer_id,
        p_subtotal: o.subtotal,
        p_discount: o.discount,
        p_tax: o.tax,
        p_total: o.total,
        p_payment_method: o.payment_method,
        p_points_earned: o.points_earned,
        p_items: o.items,
      });
      if (error) remaining.push(o);
      else synced += 1;
    }
    setOfflineQueue(remaining);
    showNotice(`Synced ${synced} offline sale(s)`);
  };

  const handleCompleteSale = async (method: ExtendedPaymentMethod) => {
    if (cart.length === 0) return;
    const normalizedMethod: ExtendedPaymentMethod =
      method === 'Card' || method === 'Mobile Money' ? 'MoMo' : method;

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

    const newOrder: OrderRecord = {
      id: crypto.randomUUID(),
      receipt_number: receiptNumber,
      customer_id: customer?.id || null,
      customer_name: customer?.full_name || 'Walk-in Guest',
      subtotal,
      discount: effectiveDiscount,
      tax,
      total,
      payment_method: normalizedMethod as PaymentMethod,
      points_earned: pointsEarned,
      status: 'Completed',
      created_at: new Date().toISOString(),
      items: lineItems,
    };

    if (supabase && isOnline) {
      await supabase.rpc('process_pos_checkout', {
        p_receipt_number: receiptNumber,
        p_customer_id: customer ? customer.id : null,
        p_subtotal: subtotal,
        p_discount: effectiveDiscount,
        p_tax: tax,
        p_total: total,
        p_payment_method: normalizedMethod,
        p_points_earned: pointsEarned,
        p_items: lineItems,
      });
    } else if (!isOnline) {
      setOfflineQueue((prev) => [newOrder, ...prev]);
    }

    let momoStatus: PaidReceiptModalData['momoStatus'];
    const targetPhone = checkoutPayerPhone.trim() || (customer as any)?.phone || momoConfig.payeeNumber;
    if (normalizedMethod === 'MoMo' && momoConfig.enabled && momoConfig.autoPromptOnMomo) {
      const log = await triggerMomoPrompt(targetPhone, total, receiptNumber);
      momoStatus = log.status;
    }

    if (normalizedMethod === 'Credit Tab') {
      const debt: DebtorEntry = {
        id: crypto.randomUUID(),
        customer_id: customer?.id || null,
        customer_name: customer?.full_name || 'Walk-in Guest',
        phone: targetPhone || '',
        receipt_number: receiptNumber,
        total_amount: total,
        paid_amount: 0,
        created_at: new Date().toISOString(),
      };
      setDebtors((prev) => [debt, ...prev]);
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

    const tenderedNum = parseFloat(cashTendered);
    const effectiveTendered =
      normalizedMethod === 'Cash' && !isNaN(tenderedNum) && tenderedNum > 0 ? tenderedNum : total;
    const changeDue = Math.max(0, Number((effectiveTendered - total).toFixed(2)));

    setOrders((prev) => [newOrder, ...prev]);
    setCart([]);
    setDiscount(0);
    setCashTendered('');
    setCheckoutPayerPhone('');

    setPaidModal({
      order: newOrder,
      method: normalizedMethod,
      tendered: normalizedMethod === 'Cash' ? effectiveTendered : undefined,
      changeDue: normalizedMethod === 'Cash' ? changeDue : undefined,
      momoStatus,
      momoRef: normalizedMethod === 'MoMo' ? receiptNumber : undefined,
      payerPhone: targetPhone || undefined,
    });
  };

  const shareReceiptWhatsApp = (data: PaidReceiptModalData) => {
    const o = data.order;
    const lines = [
      `*${storeSettings.businessName}*`,
      `Receipt: ${o.receipt_number}`,
      `Date: ${new Date(o.created_at).toLocaleString()}`,
      `Payment: ${data.method}`,
      '------------------------',
      ...(o.items || []).map(
        (it) => `${it.quantity}x ${it.product_name} = ${formatGHS(it.line_total || it.unit_price * it.quantity)}`
      ),
      '------------------------',
      `Total: *${formatGHS(o.total)}*`,
      data.method === 'Cash' && data.changeDue !== undefined
        ? `Cash Paid: ${formatGHS(data.tendered || o.total)} | Change: ${formatGHS(data.changeDue)}`
        : '',
      acctConfig.receiptFooter,
    ].filter(Boolean);

    const url = `https://wa.me/${(data.payerPhone || '').replace(/\D/g, '')}?text=${encodeURIComponent(
      lines.join('\n')
    )}`;
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  const handleRestockProduct = async (productId: string, addQty: number) => {
    const target = products.find((p) => p.id === productId);
    if (!target) return;
    const updatedStock = target.stock + addQty;
    if (supabase) await supabase.from('products').update({ stock: updatedStock }).eq('id', productId);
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
    if (supabase) await supabase.from('products').update(updates).eq('id', productId);
    setProducts((prev) => prev.map((p) => (p.id === productId ? { ...p, ...updates } : p)));
    setCart((prev) =>
      prev.map((item) =>
        item.product.id === productId ? { ...item, product: { ...item.product, ...updates } } : item
      )
    );
  };

  const handleDeleteProduct = async (productId: string) => {
    if (supabase) await supabase.from('products').delete().eq('id', productId);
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
    setExpenses((prev) => [
      {
        id: crypto.randomUUID(),
        title: expTitle.trim(),
        category: expCategory,
        amount: Number(parsed.toFixed(2)),
        payment_method: expMethod,
        date: expDate || new Date().toISOString().slice(0, 10),
        reference: expRef.trim() || `EXP-${Math.floor(1000 + Math.random() * 9000)}`,
      },
      ...prev,
    ]);
    setExpTitle('');
    setExpAmount('');
    setExpRef('');
  };

  const handleRecordSupplierPurchase = async (e: React.FormEvent) => {
    e.preventDefault();
    const prod = products.find((p) => p.id === supProductId);
    const qty = parseInt(supQty, 10);
    const unitCost = parseFloat(supUnitCost);
    if (!supName.trim() || !prod || isNaN(qty) || qty <= 0 || isNaN(unitCost) || unitCost <= 0) {
      return;
    }
    const totalCost = Number((qty * unitCost).toFixed(2));
    const entry: SupplierPurchase = {
      id: crypto.randomUUID(),
      supplier_name: supName.trim(),
      product_id: prod.id,
      product_name: prod.name,
      quantity: qty,
      unit_cost: unitCost,
      total_cost: totalCost,
      date: new Date().toISOString().slice(0, 10),
    };
    setSupplierLogs((prev) => [entry, ...prev]);
    setCostMap((prev) => ({ ...prev, [prod.id]: unitCost }));
    await handleRestockProduct(prod.id, qty);
    setExpenses((prev) => [
      {
        id: crypto.randomUUID(),
        title: `Restock: ${qty}x ${prod.name} (${supName.trim()})`,
        category: 'Stock & Supplies',
        amount: totalCost,
        payment_method: 'MoMo',
        date: entry.date,
        reference: `PO-${Math.floor(1000 + Math.random() * 9000)}`,
      },
      ...prev,
    ]);
    setSupName('');
    setSupUnitCost('');
    showNotice(`Restocked ${qty}x ${prod.name} & logged expense`);
  };

  const handleDebtRepayment = (debtId: string, amount: number) => {
    setDebtors((prev) =>
      prev.map((d) =>
        d.id === debtId
          ? { ...d, paid_amount: Math.min(d.total_amount, Number((d.paid_amount + amount).toFixed(2))) }
          : d
      )
    );
    showNotice(`Recorded repayment of ${formatGHS(amount)}`);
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
    if (supabase) await supabase.from('staff_profiles').upsert(member);
    setStaffRoster((prev) => [member, ...prev]);
    setNewStaffName('');
    setNewStaffEmail('');
    showNotice(`Added ${member.full_name} as ${member.role}`);
  };

  const handleUpdateStaffRole = async (id: string, role: 'cashier' | 'manager') => {
    if (supabase) await supabase.from('staff_profiles').update({ role }).eq('id', id);
    setStaffRoster((prev) => prev.map((s) => (s.id === id ? { ...s, role } : s)));
    if (staffProfile?.id === id) setStaffProfile({ ...staffProfile, role });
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
    downloadCSV(
      `derra-pos-sales-${new Date().toISOString().slice(0, 10)}.csv`,
      ['Receipt', 'Date', 'Customer', 'Subtotal (GHS)', 'Discount (GHS)', 'Tax (GHS)', 'Total (GHS)', 'Method'],
      orders.map((o) => [
        o.receipt_number,
        new Date(o.created_at).toLocaleString(),
        `"${o.customer_name}"`,
        o.subtotal.toFixed(2),
        o.discount.toFixed(2),
        o.tax.toFixed(2),
        o.total.toFixed(2),
        o.payment_method,
      ])
    );
  };

  const handleExportExpensesCSV = () => {
    downloadCSV(
      `derra-pos-expenses-${new Date().toISOString().slice(0, 10)}.csv`,
      ['Reference', 'Date', 'Title', 'Category', 'Method', 'Amount (GHS)'],
      expenses.map((ex) => [
        ex.reference || '',
        ex.date,
        `"${ex.title}"`,
        `"${ex.category}"`,
        ex.payment_method,
        ex.amount.toFixed(2),
      ])
    );
  };

  const filteredOrders = useMemo(() => {
    if (reportPeriod === 'all') return orders;
    const days = reportPeriod === 'today' ? 1 : reportPeriod === '7d' ? 7 : 30;
    const cutoff = Date.now() - days * 24 * 60 * 60 * 1000;
    return orders.filter((o) => new Date(o.created_at).getTime() >= cutoff);
  }, [orders, reportPeriod]);

  const accountingSummary = useMemo(() => {
    const grossSales = orders.reduce((s, o) => s + Number(o.subtotal || 0), 0);
    const totalDiscounts = orders.reduce((s, o) => s + Number(o.discount || 0), 0);
    const totalTax = orders.reduce((s, o) => s + Number(o.tax || 0), 0);
    const totalRevenue = orders.reduce((s, o) => s + Number(o.total || 0), 0);
    const totalExpenses = expenses.reduce((s, e) => s + Number(e.amount || 0), 0);

    let estimatedCOGS = 0;
    orders.forEach((o) => {
      (o.items || []).forEach((it) => {
        const p = products.find((x) => x.name === it.product_name);
        const unitCost = p && costMap[p.id] ? costMap[p.id] : Number(it.unit_price) * 0.65;
        estimatedCOGS += unitCost * Number(it.quantity || 0);
      });
    });

    const grossProfit = Number((totalRevenue - estimatedCOGS).toFixed(2));
    const netPosition = Number((totalRevenue - totalExpenses).toFixed(2));

    const byPayment: Record<string, number> = {};
    orders.forEach((o) => {
      const m = o.payment_method === 'Card' || o.payment_method === 'Mobile Money' ? 'MoMo' : o.payment_method || 'Cash';
      byPayment[m] = (byPayment[m] || 0) + Number(o.total || 0);
    });

    const byCategory: Record<string, number> = {};
    expenses.forEach((e) => {
      byCategory[e.category] = (byCategory[e.category] || 0) + Number(e.amount || 0);
    });

    const cashSales = byPayment['Cash'] || 0;
    const cashExpenses = expenses
      .filter((e) => e.payment_method === 'Cash')
      .reduce((s, e) => s + e.amount, 0);
    const expectedDrawerCash = Number((shift.openingFloat + cashSales - cashExpenses).toFixed(2));

    return {
      grossSales,
      totalDiscounts,
      totalTax,
      totalRevenue,
      totalExpenses,
      estimatedCOGS,
      grossProfit,
      netPosition,
      byPayment,
      byCategory,
      cashSales,
      cashExpenses,
      expectedDrawerCash,
    };
  }, [orders, expenses, products, costMap, shift.openingFloat]);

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
    return { revenue, tax, discounts, count, avgOrder, topItems: Object.values(itemMap).sort((a, b) => b.revenue - a.revenue) };
  }, [filteredOrders]);

  if (authLoading) {
    return <LoadingScreen message="Loading Derra POS..." subtext="Checking session & store access" />;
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
  const cartSubtotal = cart.reduce((sum, i) => sum + i.product.price * i.quantity, 0);
  const cartEffectiveDisc = Math.min(discount, cartSubtotal);
  const cartTax = Number(((cartSubtotal - cartEffectiveDisc) * ((storeSettings.taxRatePercent || 0) / 100)).toFixed(2));
  const cartGrandTotal = Number(Math.max(0, cartSubtotal - cartEffectiveDisc + cartTax).toFixed(2));

  const activeUser: StaffProfile = staffProfile || {
    id: session?.user?.id || 'demo-manager',
    email: session?.user?.email || 'manager@derra.local',
    full_name: session?.user?.user_metadata?.full_name || 'Derra Manager',
    role: 'manager',
  };

  const navItems: { id: ExtendedTab; label: string; icon: React.ReactNode; managerOnly?: boolean }[] = [
    { id: 'register', label: 'Checkout Register', icon: <LayoutGrid className="w-4 h-4" /> },
    { id: 'shift', label: 'Shift & Cash Drawer', icon: <Clock className="w-4 h-4" /> },
    { id: 'dashboard', label: 'Sales & Inventory', icon: <BarChart3 className="w-4 h-4" />, managerOnly: true },
    { id: 'suppliers', label: 'Suppliers & Restocks', icon: <PackagePlus className="w-4 h-4" />, managerOnly: true },
    { id: 'debtors', label: 'Credit Tabs & Debtors', icon: <Wallet className="w-4 h-4" /> },
    { id: 'accounting', label: 'Accounting Ledger', icon: <Calculator className="w-4 h-4" />, managerOnly: true },
    { id: 'reports', label: 'Financial Reports', icon: <FileSpreadsheet className="w-4 h-4" />, managerOnly: true },
    { id: 'loyalty', label: 'Loyalty & Receipts', icon: <Users className="w-4 h-4" /> },
    { id: 'staff', label: 'Staff & User Account', icon: <UserCog className="w-4 h-4" />, managerOnly: true },
    { id: 'settings', label: 'Store, MoMo & Tax Setup', icon: <Settings className="w-4 h-4" />, managerOnly: true },
  ];

  const selectTab = (tab: ExtendedTab) => {
    setActiveTab(tab);
    setSidebarOpen(false);
  };

  const openMomoPromptModal = () => {
    setMomoPhone(checkoutPayerPhone || momoConfig.payeeNumber || '');
    setMomoAmount(cartGrandTotal > 0 ? cartGrandTotal.toFixed(2) : '');
    setMomoRef(`MOMO-${Math.floor(1000 + Math.random() * 9000)}`);
    setMomoModalOpen(true);
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col lg:flex-row">
      {dataLoading && (
        <LoadingScreen message="Syncing Derra POS..." subtext="Refreshing products, orders & loyalty records" />
      )}

      {sidebarOpen && (
        <div onClick={() => setSidebarOpen(false)} className="fixed inset-0 bg-slate-950/50 z-40 lg:hidden" />
      )}

      {/* Left Sidebar */}
      <aside
        className={`fixed lg:sticky top-0 left-0 z-50 h-screen w-64 bg-emerald-950 text-white flex flex-col justify-between transition-transform duration-200 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        <div className="p-4 space-y-4 overflow-y-auto">
          <div className="flex items-center justify-between">
            <div className="bg-white rounded-xl px-2.5 py-1.5">
              <DerraFullLogo />
            </div>
            <button onClick={() => setSidebarOpen(false)} className="lg:hidden p-1.5 rounded-lg text-emerald-200 hover:bg-emerald-900">
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="bg-emerald-900/60 border border-emerald-800/80 rounded-xl p-3 text-xs space-y-1">
            <p className="font-bold text-white truncate">{storeSettings.businessName}</p>
            <p className="text-emerald-200/80 text-[11px] truncate">{storeSettings.location}</p>
            <div className="flex items-center justify-between text-[10px] pt-1 text-emerald-300">
              <span>{momoConfig.provider}</span>
              <span className="flex items-center gap-1">
                {isOnline ? <Wifi className="w-3 h-3 text-emerald-400" /> : <WifiOff className="w-3 h-3 text-amber-400" />}
                {isOnline ? 'Online' : 'Offline'}
              </span>
            </div>
          </div>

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

          <div className="pt-3 border-t border-emerald-900 space-y-1.5">
            <p className="px-2 text-[10px] font-bold uppercase tracking-wider text-emerald-400">Quick Tools</p>
            {momoConfig.enabled && (
              <button
                onClick={openMomoPromptModal}
                className="w-full flex items-center gap-2.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-emerald-900/80 hover:bg-emerald-800 text-emerald-100 transition"
              >
                <Send className="w-4 h-4 text-emerald-300" />
                <span>Send MoMo Prompt</span>
              </button>
            )}
            {offlineQueue.length > 0 && isOnline && (
              <button
                onClick={syncOfflineQueue}
                className="w-full flex items-center gap-2.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-amber-500 text-amber-950 hover:bg-amber-400 transition"
              >
                <RefreshCw className="w-4 h-4" />
                <span>Sync {offlineQueue.length} Offline Sale(s)</span>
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

        <div className="p-4 border-t border-emerald-900 space-y-2">
          <div className="flex items-center justify-between bg-emerald-900/60 px-3 py-2 rounded-xl">
            <div className="min-w-0">
              <p className="text-xs font-bold text-white truncate">{activeUser.full_name}</p>
              <p className="text-[10px] uppercase tracking-wider text-emerald-300 flex items-center gap-1">
                <ShieldCheck className="w-3 h-3" /> {activeUser.role}
              </p>
            </div>
            {isSupabaseConfigured && session && (
              <button onClick={handleSignOut} title="Sign Out" className="p-2 rounded-lg text-emerald-200 hover:bg-red-500/20 hover:text-red-200">
                <LogOut className="w-4 h-4" />
              </button>
            )}
          </div>
          <div className="text-[11px] px-1 text-emerald-200 flex items-center gap-1.5">
            {isSupabaseConfigured ? (
              <>
                <Database className="w-3.5 h-3.5 text-emerald-400" /> Supabase Live
              </>
            ) : (
              <>
                <CloudOff className="w-3.5 h-3.5 text-amber-400" /> Demo Mode
              </>
            )}
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0 pb-16 lg:pb-0">
        <header className="lg:hidden bg-white border-b border-slate-200 px-4 py-2.5 flex items-center justify-between sticky top-0 z-30">
          <button onClick={() => setSidebarOpen(true)} className="p-2 rounded-lg text-slate-700 hover:bg-slate-100" aria-label="Open menu">
            <Menu className="w-5 h-5" />
          </button>
          <span className="font-bold text-sm text-emerald-950">{storeSettings.businessName}</span>
          {activeTab === 'register' && cartCount > 0 ? (
            <span className="px-2.5 py-1 rounded-full bg-emerald-900 text-white text-xs font-bold flex items-center gap-1">
              <ShoppingBag className="w-3.5 h-3.5" /> {cartCount} · {formatGHS(cartGrandTotal)}
            </span>
          ) : (
            <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-emerald-50 text-emerald-800">{activeUser.role}</span>
          )}
        </header>

        {savedBanner && (
          <div className="mx-3 sm:mx-6 mt-3 px-4 py-2 rounded-xl bg-emerald-900 text-white text-xs font-semibold flex items-center gap-2 shadow-sm">
            <CheckCircle2 className="w-4 h-4 text-emerald-300" /> {savedBanner}
          </div>
        )}

        <main className="flex-1 max-w-[1400px] w-full mx-auto p-3 sm:p-6">
          {activeTab === 'register' && (
            <div className="space-y-4">
              {/* Top Quick-Scan & Hold Cart Toolbar */}
              <div className="bg-white rounded-2xl border border-slate-200 p-3 flex flex-wrap items-center justify-between gap-3">
                <form onSubmit={handleBarcodeSubmit} className="flex items-center gap-2 flex-1 min-w-[220px]">
                  <ScanBarcode className="w-4 h-4 text-emerald-700 shrink-0" />
                  <input
                    type="text"
                    placeholder="Scan barcode or type SKU + Enter..."
                    value={barcodeInput}
                    onChange={(e) => setBarcodeInput(e.target.value)}
                    className="w-full px-3 py-1.5 rounded-xl border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </form>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleParkCart}
                    disabled={cart.length === 0}
                    className="px-3 py-1.5 rounded-xl bg-amber-50 text-amber-800 border border-amber-200 text-xs font-semibold disabled:opacity-40 flex items-center gap-1.5"
                  >
                    <PauseCircle className="w-3.5 h-3.5" /> Hold Cart
                  </button>
                  {parkedCarts.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => handleResumeCart(p)}
                      className="px-3 py-1.5 rounded-xl bg-blue-50 text-blue-800 border border-blue-200 text-xs font-semibold flex items-center gap-1"
                    >
                      <PlayCircle className="w-3.5 h-3.5" /> Resume {p.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Express Payment Bar: MoMo (replaces Card) & Cash with PAID ✓ */}
              <div className="bg-white rounded-2xl border border-emerald-200 p-4 shadow-sm">
                <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
                  <div>
                    <h2 className="text-sm font-bold text-slate-900">Express Checkout — MoMo &amp; Cash</h2>
                    <p className="text-[11px] text-slate-500">
                      Cart Total: <strong className="text-emerald-800">{formatGHS(cartGrandTotal)}</strong> ({cartCount} items)
                      · Card replaced by <strong>{momoConfig.provider}</strong>
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type="tel"
                      placeholder="Payer MoMo No. (optional)"
                      value={checkoutPayerPhone}
                      onChange={(e) => setCheckoutPayerPhone(e.target.value)}
                      className="px-3 py-1.5 rounded-xl border border-slate-200 text-xs w-44"
                    />
                    <input
                      type="number"
                      step="0.01"
                      placeholder="Cash tendered (₵)"
                      value={cashTendered}
                      onChange={(e) => setCashTendered(e.target.value)}
                      className="px-3 py-1.5 rounded-xl border border-slate-200 text-xs w-36"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <button
                    type="button"
                    disabled={cart.length === 0 || momoSending}
                    onClick={() => handleCompleteSale('MoMo')}
                    className="py-2.5 px-4 rounded-xl bg-amber-400 hover:bg-amber-500 disabled:opacity-40 text-slate-950 font-bold text-xs flex items-center justify-center gap-2 shadow-sm transition"
                  >
                    <Smartphone className="w-4 h-4" />
                    Pay with MoMo ({momoConfig.provider})
                  </button>
                  <button
                    type="button"
                    disabled={cart.length === 0}
                    onClick={() => handleCompleteSale('Cash')}
                    className="py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 text-white font-bold text-xs flex items-center justify-center gap-2 shadow-sm transition"
                  >
                    <Banknote className="w-4 h-4" />
                    Pay with Cash (PAID ✓)
                  </button>
                  <button
                    type="button"
                    disabled={cart.length === 0}
                    onClick={() => handleCompleteSale('Credit Tab')}
                    className="py-2.5 px-4 rounded-xl bg-slate-800 hover:bg-slate-900 disabled:opacity-40 text-white font-bold text-xs flex items-center justify-center gap-2 shadow-sm transition"
                  >
                    <Wallet className="w-4 h-4" />
                    Put on Credit Tab
                  </button>
                </div>
              </div>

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
                onCompleteSale={(m) => handleCompleteSale(m === 'Card' ? 'MoMo' : m)}
              />
            </div>
          )}

          {activeTab === 'shift' && (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h1 className="text-xl font-bold text-slate-900">Shift &amp; Cash Drawer (Z-Report)</h1>
                  <p className="text-xs text-slate-500">
                    Reconcile physical cash against float, Cash sales, and Cash expenses
                  </p>
                </div>
                <button
                  onClick={() => window.print()}
                  className="px-3.5 py-2 rounded-xl bg-emerald-900 text-white text-xs font-semibold flex items-center gap-1.5"
                >
                  <Printer className="w-3.5 h-3.5" /> Print Z-Report
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="bg-white rounded-2xl border border-slate-200 p-4">
                  <p className="text-xs text-slate-500 font-medium">Opening Cash Float</p>
                  <p className="text-xl font-bold text-slate-900 mt-1">{formatGHS(shift.openingFloat)}</p>
                </div>
                <div className="bg-white rounded-2xl border border-slate-200 p-4">
                  <p className="text-xs text-slate-500 font-medium">Cash Sales Collected</p>
                  <p className="text-xl font-bold text-emerald-700 mt-1">{formatGHS(accountingSummary.cashSales)}</p>
                </div>
                <div className="bg-white rounded-2xl border border-slate-200 p-4">
                  <p className="text-xs text-slate-500 font-medium">Cash Expenses Paid</p>
                  <p className="text-xl font-bold text-amber-700 mt-1">-{formatGHS(accountingSummary.cashExpenses)}</p>
                </div>
                <div className="bg-white rounded-2xl border border-emerald-200 p-4">
                  <p className="text-xs text-slate-500 font-medium">Expected Cash in Drawer</p>
                  <p className="text-xl font-bold text-emerald-900 mt-1">
                    {formatGHS(accountingSummary.expectedDrawerCash)}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
                  <h2 className="text-sm font-bold text-slate-900">Open New Shift</h2>
                  <div className="flex gap-2">
                    <input
                      type="number"
                      step="0.01"
                      value={floatInput}
                      onChange={(e) => setFloatInput(e.target.value)}
                      placeholder="Starting float (₵)"
                      className="flex-1 px-3 py-2 rounded-xl border border-slate-200 text-xs"
                    />
                    <button
                      onClick={() => {
                        setShift({
                          isOpen: true,
                          openedAt: new Date().toISOString(),
                          openedBy: activeUser.full_name,
                          openingFloat: Math.max(0, parseFloat(floatInput) || 0),
                          closedAt: null,
                          countedCash: null,
                        });
                        showNotice('Shift opened with float');
                      }}
                      className="px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-semibold"
                    >
                      Open Shift
                    </button>
                  </div>
                </div>

                <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
                  <h2 className="text-sm font-bold text-slate-900">Close Shift &amp; Count Drawer</h2>
                  <div className="flex gap-2">
                    <input
                      type="number"
                      step="0.01"
                      value={countedCashInput}
                      onChange={(e) => setCountedCashInput(e.target.value)}
                      placeholder="Physical counted cash (₵)"
                      className="flex-1 px-3 py-2 rounded-xl border border-slate-200 text-xs"
                    />
                    <button
                      onClick={() => {
                        const c = parseFloat(countedCashInput);
                        if (isNaN(c)) return;
                        setShift({ ...shift, isOpen: false, closedAt: new Date().toISOString(), countedCash: c });
                        showNotice('Shift closed — Z-Report updated');
                      }}
                      className="px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-semibold"
                    >
                      Close Shift
                    </button>
                  </div>
                  {shift.countedCash !== null && (
                    <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs flex justify-between">
                      <span>Variance (Counted − Expected)</span>
                      <strong
                        className={
                          shift.countedCash - accountingSummary.expectedDrawerCash >= 0
                            ? 'text-emerald-700'
                            : 'text-red-600'
                        }
                      >
                        {formatGHS(shift.countedCash - accountingSummary.expectedDrawerCash)}
                      </strong>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {activeTab === 'suppliers' && isManager && (
            <div className="space-y-6">
              <div>
                <h1 className="text-xl font-bold text-slate-900">Suppliers &amp; Purchase Orders</h1>
                <p className="text-xs text-slate-500">
                  Log incoming stock with unit cost to automatically update inventory, margins, and expenses
                </p>
              </div>

              <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
                <form onSubmit={handleRecordSupplierPurchase} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                  <input
                    type="text"
                    placeholder="Supplier name"
                    value={supName}
                    onChange={(e) => setSupName(e.target.value)}
                    className="px-3 py-2 rounded-xl border border-slate-200 text-xs"
                    required
                  />
                  <select
                    value={supProductId}
                    onChange={(e) => setSupProductId(e.target.value)}
                    className="px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white"
                    required
                  >
                    <option value="">Select product...</option>
                    {products.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} (Stock: {p.stock})
                      </option>
                    ))}
                  </select>
                  <input
                    type="number"
                    min="1"
                    placeholder="Qty"
                    value={supQty}
                    onChange={(e) => setSupQty(e.target.value)}
                    className="px-3 py-2 rounded-xl border border-slate-200 text-xs"
                    required
                  />
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    placeholder="Unit Cost (₵)"
                    value={supUnitCost}
                    onChange={(e) => setSupUnitCost(e.target.value)}
                    className="px-3 py-2 rounded-xl border border-slate-200 text-xs"
                    required
                  />
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-xl bg-emerald-900 text-white text-xs font-semibold flex items-center justify-center gap-1.5"
                  >
                    <PackagePlus className="w-3.5 h-3.5" /> Record Restock
                  </button>
                </form>

                <div className="overflow-x-auto border border-slate-100 rounded-xl">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-50 text-slate-500 border-b border-slate-100">
                        <th className="py-2.5 px-3 font-semibold">Date</th>
                        <th className="py-2.5 px-3 font-semibold">Supplier</th>
                        <th className="py-2.5 px-3 font-semibold">Product</th>
                        <th className="py-2.5 px-3 font-semibold text-right">Qty</th>
                        <th className="py-2.5 px-3 font-semibold text-right">Unit Cost</th>
                        <th className="py-2.5 px-3 font-semibold text-right">Total Cost</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {supplierLogs.length === 0 ? (
                        <tr>
                          <td colSpan={6} className="py-6 text-center text-slate-400">
                            No supplier restocks recorded yet.
                          </td>
                        </tr>
                      ) : (
                        supplierLogs.map((s) => (
                          <tr key={s.id}>
                            <td className="py-2.5 px-3 text-slate-600">{s.date}</td>
                            <td className="py-2.5 px-3 font-semibold text-slate-900">{s.supplier_name}</td>
                            <td className="py-2.5 px-3 text-slate-700">{s.product_name}</td>
                            <td className="py-2.5 px-3 text-right">{s.quantity}</td>
                            <td className="py-2.5 px-3 text-right">{formatGHS(s.unit_cost)}</td>
                            <td className="py-2.5 px-3 text-right font-bold text-emerald-800">
                              {formatGHS(s.total_cost)}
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

          {activeTab === 'debtors' && (
            <div className="space-y-6">
              <div>
                <h1 className="text-xl font-bold text-slate-900">Credit Sales &amp; Debtors Ledger</h1>
                <p className="text-xs text-slate-500">Track customer credit tabs and log partial or full repayments</p>
              </div>
              <div className="bg-white rounded-2xl border border-slate-200 p-5 overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50 text-slate-500 border-b border-slate-100">
                      <th className="py-2.5 px-3 font-semibold">Receipt</th>
                      <th className="py-2.5 px-3 font-semibold">Customer</th>
                      <th className="py-2.5 px-3 font-semibold text-right">Total Tab</th>
                      <th className="py-2.5 px-3 font-semibold text-right">Paid</th>
                      <th className="py-2.5 px-3 font-semibold text-right">Balance Due</th>
                      <th className="py-2.5 px-3 font-semibold text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {debtors.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="py-6 text-center text-slate-400">
                          No open credit tabs.
                        </td>
                      </tr>
                    ) : (
                      debtors.map((d) => {
                        const bal = Math.max(0, Number((d.total_amount - d.paid_amount).toFixed(2)));
                        return (
                          <tr key={d.id}>
                            <td className="py-2.5 px-3 font-mono text-slate-600">{d.receipt_number}</td>
                            <td className="py-2.5 px-3 font-semibold text-slate-900">{d.customer_name}</td>
                            <td className="py-2.5 px-3 text-right">{formatGHS(d.total_amount)}</td>
                            <td className="py-2.5 px-3 text-right text-emerald-700">{formatGHS(d.paid_amount)}</td>
                            <td className="py-2.5 px-3 text-right font-bold text-red-600">{formatGHS(bal)}</td>
                            <td className="py-2.5 px-3 text-right">
                              {bal > 0 ? (
                                <button
                                  onClick={() => handleDebtRepayment(d.id, bal)}
                                  className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white text-[11px] font-semibold"
                                >
                                  Mark Paid
                                </button>
                              ) : (
                                <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[10px] font-bold">
                                  SETTLED ✓
                                </span>
                              )}
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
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
                    Revenue, estimated COGS, Gross Profit, {acctConfig.taxLabel}, MoMo/Cash channels, and expenses
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button onClick={handleExportSalesCSV} className="px-3 py-2 rounded-xl bg-white border border-slate-200 text-xs font-semibold text-slate-700 flex items-center gap-1.5">
                    <Download className="w-3.5 h-3.5" /> Sales CSV
                  </button>
                  <button onClick={handleExportExpensesCSV} className="px-3 py-2 rounded-xl bg-emerald-900 text-white text-xs font-semibold flex items-center gap-1.5">
                    <Download className="w-3.5 h-3.5" /> Expenses CSV
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                <div className="bg-white rounded-2xl border border-slate-200 p-4">
                  <div className="flex items-center justify-between text-xs text-slate-500 font-medium">
                    <span>Total Revenue</span>
                    <TrendingUp className="w-4 h-4 text-emerald-600" />
                  </div>
                  <p className="text-xl font-bold text-slate-900 mt-1.5">{formatGHS(accountingSummary.totalRevenue)}</p>
                  <p className="text-[11px] text-slate-500 mt-1">Disc: -{formatGHS(accountingSummary.totalDiscounts)}</p>
                </div>
                <div className="bg-white rounded-2xl border border-slate-200 p-4">
                  <div className="flex items-center justify-between text-xs text-slate-500 font-medium">
                    <span>Est. Gross Profit</span>
                    <Calculator className="w-4 h-4 text-emerald-700" />
                  </div>
                  <p className="text-xl font-bold text-emerald-700 mt-1.5">{formatGHS(accountingSummary.grossProfit)}</p>
                  <p className="text-[11px] text-slate-500 mt-1">COGS: {formatGHS(accountingSummary.estimatedCOGS)}</p>
                </div>
                <div className="bg-white rounded-2xl border border-slate-200 p-4">
                  <div className="flex items-center justify-between text-xs text-slate-500 font-medium">
                    <span>Operating Expenses</span>
                    <Wallet className="w-4 h-4 text-amber-600" />
                  </div>
                  <p className="text-xl font-bold text-slate-900 mt-1.5">{formatGHS(accountingSummary.totalExpenses)}</p>
                  <p className="text-[11px] text-slate-500 mt-1">{expenses.length} recorded entries</p>
                </div>
                <div className="bg-white rounded-2xl border border-slate-200 p-4">
                  <div className="flex items-center justify-between text-xs text-slate-500 font-medium">
                    <span>Net Cash Position</span>
                    <Receipt className="w-4 h-4 text-blue-600" />
                  </div>
                  <p className={`text-xl font-bold mt-1.5 ${accountingSummary.netPosition >= 0 ? 'text-emerald-700' : 'text-red-600'}`}>
                    {formatGHS(accountingSummary.netPosition)}
                  </p>
                  <p className="text-[11px] text-slate-500 mt-1">{acctConfig.taxLabel}: {formatGHS(accountingSummary.totalTax)}</p>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
                  <h2 className="text-sm font-bold text-slate-900">Receipts by Payment Method</h2>
                  <div className="space-y-2">
                    {Object.entries(accountingSummary.byPayment).map(([method, amt]) => (
                      <div key={method} className="flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-100 text-xs">
                        <span className="font-semibold text-slate-700">{method}</span>
                        <span className="font-bold text-emerald-800">{formatGHS(amt)}</span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
                  <h2 className="text-sm font-bold text-slate-900">Record Expense Entry</h2>
                  <form onSubmit={handleAddExpense} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
                    <input
                      type="text"
                      placeholder="Description"
                      value={expTitle}
                      onChange={(e) => setExpTitle(e.target.value)}
                      className="lg:col-span-2 px-3 py-2 rounded-xl border border-slate-200 text-xs"
                      required
                    />
                    <select
                      value={expCategory}
                      onChange={(e) => setExpCategory(e.target.value as ExpenseEntry['category'])}
                      className="px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white"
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
                      className="px-3 py-2 rounded-xl border border-slate-200 text-xs"
                      required
                    />
                    <select
                      value={expMethod}
                      onChange={(e) => setExpMethod(e.target.value as ExtendedPaymentMethod)}
                      className="px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white"
                    >
                      <option value="MoMo">MoMo</option>
                      <option value="Cash">Cash</option>
                    </select>
                    <button type="submit" className="px-3.5 py-2 rounded-xl bg-emerald-600 text-white text-xs font-semibold flex items-center justify-center gap-1">
                      <Plus className="w-3.5 h-3.5" /> Add
                    </button>
                  </form>

                  <div className="overflow-x-auto border border-slate-100 rounded-xl">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="bg-slate-50 text-slate-500 border-b border-slate-100">
                          <th className="py-2.5 px-3 font-semibold">Date</th>
                          <th className="py-2.5 px-3 font-semibold">Description</th>
                          <th className="py-2.5 px-3 font-semibold">Method</th>
                          <th className="py-2.5 px-3 font-semibold text-right">Amount</th>
                          <th className="py-2.5 px-3 font-semibold text-right">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {expenses.map((ex) => (
                          <tr key={ex.id}>
                            <td className="py-2.5 px-3 text-slate-600">{ex.date}</td>
                            <td className="py-2.5 px-3 font-medium text-slate-900">{ex.title}</td>
                            <td className="py-2.5 px-3 text-slate-600">{ex.payment_method}</td>
                            <td className="py-2.5 px-3 font-bold text-right">{formatGHS(ex.amount)}</td>
                            <td className="py-2.5 px-3 text-right">
                              <button onClick={() => setExpenses((p) => p.filter((x) => x.id !== ex.id))} className="p-1 text-slate-400 hover:text-red-600">
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </td>
                          </tr>
                        ))}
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
                <h1 className="text-xl font-bold text-slate-900">Financial &amp; Tax Reports</h1>
                <div className="flex flex-wrap items-center gap-2">
                  {(['all', 'today', '7d', '30d'] as ReportPeriod[]).map((p) => (
                    <button
                      key={p}
                      onClick={() => setReportPeriod(p)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-semibold ${
                        reportPeriod === p ? 'bg-emerald-900 text-white' : 'bg-white border border-slate-200 text-slate-600'
                      }`}
                    >
                      {p === 'all' ? 'All Time' : p === 'today' ? 'Today' : p === '7d' ? 'Last 7 Days' : 'Last 30 Days'}
                    </button>
                  ))}
                  <button onClick={handleExportSalesCSV} className="px-3 py-1.5 rounded-xl bg-emerald-600 text-white text-xs font-semibold flex items-center gap-1.5">
                    <Download className="w-3.5 h-3.5" /> Export CSV
                  </button>
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
                <div className="bg-white rounded-2xl border border-slate-200 p-4">
                  <p className="text-xs text-slate-500">Revenue</p>
                  <p className="text-xl font-bold mt-1">{formatGHS(reportMetrics.revenue)}</p>
                </div>
                <div className="bg-white rounded-2xl border border-slate-200 p-4">
                  <p className="text-xs text-slate-500">Avg Basket</p>
                  <p className="text-xl font-bold mt-1">{formatGHS(reportMetrics.avgOrder)}</p>
                </div>
                <div className="bg-white rounded-2xl border border-slate-200 p-4">
                  <p className="text-xs text-slate-500">{acctConfig.taxLabel}</p>
                  <p className="text-xl font-bold mt-1">{formatGHS(reportMetrics.tax)}</p>
                </div>
                <div className="bg-white rounded-2xl border border-slate-200 p-4">
                  <p className="text-xs text-slate-500">Discounts</p>
                  <p className="text-xl font-bold text-amber-700 mt-1">{formatGHS(reportMetrics.discounts)}</p>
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
                      <button onClick={handleSignOut} className="px-3 py-1.5 rounded-xl bg-red-50 text-red-700 text-xs font-semibold flex items-center gap-1.5">
                        <LogOut className="w-3.5 h-3.5" /> Sign Out
                      </button>
                    )}
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                  <div className="p-3 rounded-xl bg-slate-50 border border-slate-100">
                    <span className="text-slate-500 flex items-center gap-1"><KeyRound className="w-3.5 h-3.5" /> Account ID</span>
                    <p className="font-mono text-slate-800 mt-1 truncate">{activeUser.id}</p>
                  </div>
                  <div className="p-3 rounded-xl bg-slate-50 border border-slate-100">
                    <span className="text-slate-500">Mode</span>
                    <p className="font-semibold text-slate-800 mt-1">{isSupabaseConfigured ? 'Supabase Auth' : 'Local Demo'}</p>
                  </div>
                  <div className="p-3 rounded-xl bg-slate-50 border border-slate-100">
                    <span className="text-slate-500">Payee MoMo No.</span>
                    <p className="font-semibold text-slate-800 mt-1">{momoConfig.payeeNumber || 'Not set'}</p>
                  </div>
                </div>
              </div>

              <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
                <h2 className="text-sm font-bold text-slate-900">Staff Accounts &amp; Roles</h2>
                <form onSubmit={handleAddStaffMember} className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                  <input type="text" placeholder="Full name" value={newStaffName} onChange={(e) => setNewStaffName(e.target.value)} className="px-3 py-2 rounded-xl border border-slate-200 text-xs" required />
                  <input type="email" placeholder="staff@derra.com" value={newStaffEmail} onChange={(e) => setNewStaffEmail(e.target.value)} className="px-3 py-2 rounded-xl border border-slate-200 text-xs" required />
                  <select value={newStaffRole} onChange={(e) => setNewStaffRole(e.target.value as 'cashier' | 'manager')} className="px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white">
                    <option value="cashier">Cashier</option>
                    <option value="manager">Manager</option>
                  </select>
                  <button type="submit" className="px-4 py-2 rounded-xl bg-emerald-900 text-white text-xs font-semibold flex items-center justify-center gap-1.5">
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
                      {staffRoster.map((m) => (
                        <tr key={m.id}>
                          <td className="py-2.5 px-4 font-semibold text-slate-900">{m.full_name}</td>
                          <td className="py-2.5 px-4 text-slate-600">{m.email}</td>
                          <td className="py-2.5 px-4">
                            <select
                              value={m.role}
                              onChange={(e) => handleUpdateStaffRole(m.id, e.target.value as 'cashier' | 'manager')}
                              className="px-2.5 py-1 rounded-lg border border-slate-200 bg-white text-xs font-semibold"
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

              {/* Dual Payee & Payer MoMo Confirmation Settings */}
              <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-sm font-bold text-slate-900">MoMo Payment &amp; Dual Confirmation Settings</h2>
                    <p className="text-xs text-slate-500">
                      Ensure both the <strong>payee (merchant)</strong> and <strong>payer (customer)</strong> receive confirmation
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={openMomoPromptModal}
                    className="px-3 py-1.5 rounded-xl bg-amber-100 text-amber-900 border border-amber-300 text-xs font-semibold flex items-center gap-1.5"
                  >
                    <Send className="w-3.5 h-3.5" /> Test MoMo Prompt
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Provider</label>
                    <select
                      value={momoConfig.provider}
                      onChange={(e) => setMomoConfig({ ...momoConfig, provider: e.target.value as MomoPromptConfig['provider'] })}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white"
                    >
                      <option value="MTN MoMo">MTN MoMo</option>
                      <option value="Telecel Cash">Telecel Cash</option>
                      <option value="AT Money">AT Money</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Payee Number (Merchant)</label>
                    <input
                      type="tel"
                      placeholder="055XXXXXXX"
                      value={momoConfig.payeeNumber}
                      onChange={(e) => setMomoConfig({ ...momoConfig, payeeNumber: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Merchant Code / Till</label>
                    <input
                      type="text"
                      placeholder="123456"
                      value={momoConfig.merchantCode}
                      onChange={(e) => setMomoConfig({ ...momoConfig, merchantCode: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Payer Confirmation Channel</label>
                    <select
                      value={momoConfig.payerConfirmChannel}
                      onChange={(e) =>
                        setMomoConfig({
                          ...momoConfig,
                          payerConfirmChannel: e.target.value as MomoPromptConfig['payerConfirmChannel'],
                        })
                      }
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white"
                    >
                      <option value="WhatsApp Receipt">WhatsApp Receipt</option>
                      <option value="SMS Receipt">SMS Receipt</option>
                      <option value="USSD / Wallet Push">USSD / Wallet Push</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Payment Prompt Webhook URL</label>
                  <input
                    type="url"
                    placeholder="https://your-project.supabase.co/functions/v1/momo-prompt"
                    value={momoConfig.webhookUrl}
                    onChange={(e) => setMomoConfig({ ...momoConfig, webhookUrl: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
                  />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  <div className="flex flex-wrap gap-5 text-xs font-medium text-slate-700">
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input type="checkbox" checked={momoConfig.payeeConfirmEnabled} onChange={(e) => setMomoConfig({ ...momoConfig, payeeConfirmEnabled: e.target.checked })} />
                      Notify Payee on success
                    </label>
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input type="checkbox" checked={momoConfig.payerConfirmEnabled} onChange={(e) => setMomoConfig({ ...momoConfig, payerConfirmEnabled: e.target.checked })} />
                      Confirm Payer on success
                    </label>
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input type="checkbox" checked={momoConfig.autoPromptOnMomo} onChange={(e) => setMomoConfig({ ...momoConfig, autoPromptOnMomo: e.target.checked })} />
                      Auto-prompt on MoMo checkout
                    </label>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      saveJSON(KEYS.momoCfg, momoConfig);
                      showNotice('MoMo dual confirmation settings saved');
                    }}
                    className="px-4 py-2 rounded-xl bg-emerald-900 text-white text-xs font-semibold"
                  >
                    Save MoMo Settings
                  </button>
                </div>
              </div>
            </div>
          )}
        </main>

        {/* Mobile Bottom Navigation */}
        <nav className="lg:hidden fixed bottom-0 inset-x-0 bg-white border-t border-slate-200 flex items-center justify-around py-1.5 z-30">
          <button onClick={() => selectTab('register')} className={`flex flex-col items-center gap-0.5 text-[10px] font-semibold px-3 py-1 ${activeTab === 'register' ? 'text-emerald-900' : 'text-slate-500'}`}>
            <LayoutGrid className="w-4 h-4" /> Register
          </button>
          <button onClick={() => selectTab('shift')} className={`flex flex-col items-center gap-0.5 text-[10px] font-semibold px-3 py-1 ${activeTab === 'shift' ? 'text-emerald-900' : 'text-slate-500'}`}>
            <Clock className="w-4 h-4" /> Shift
          </button>
          <button onClick={() => selectTab('loyalty')} className={`flex flex-col items-center gap-0.5 text-[10px] font-semibold px-3 py-1 ${activeTab === 'loyalty' ? 'text-emerald-900' : 'text-slate-500'}`}>
            <Users className="w-4 h-4" /> Receipts
          </button>
          <button onClick={() => setSidebarOpen(true)} className="flex flex-col items-center gap-0.5 text-[10px] font-semibold px-3 py-1 text-slate-500">
            <Menu className="w-4 h-4" /> More
          </button>
        </nav>
      </div>

      {/* PAID ✓ Confirmation Sticker Modal (Cash / MoMo / Credit) */}
      {paidModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl border border-slate-200 w-full max-w-sm p-6 text-center space-y-4 shadow-2xl">
            <div className="mx-auto w-20 h-20 rounded-full bg-emerald-100 border-4 border-emerald-500 flex flex-col items-center justify-center text-emerald-700">
              <CheckCircle2 className="w-10 h-10" />
            </div>

            <div>
              <span className="inline-block px-4 py-1 rounded-full bg-emerald-600 text-white font-black text-sm tracking-widest uppercase">
                {paidModal.method === 'Cash'
                  ? 'PAID ✓'
                  : paidModal.method === 'Credit Tab'
                  ? 'ON TAB'
                  : paidModal.momoStatus === 'Confirmed'
                  ? 'MOMO PAID ✓'
                  : 'MOMO SENT'}
              </span>
              <h3 className="text-lg font-bold text-slate-900 mt-2">{formatGHS(paidModal.order.total)}</h3>
              <p className="text-xs text-slate-500 font-mono">{paidModal.order.receipt_number}</p>
            </div>

            {paidModal.method === 'Cash' && paidModal.changeDue !== undefined && (
              <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs flex justify-between">
                <span>Tendered: <strong>{formatGHS(paidModal.tendered || paidModal.order.total)}</strong></span>
                <span>Change: <strong className="text-emerald-800">{formatGHS(paidModal.changeDue)}</strong></span>
              </div>
            )}

            {paidModal.method === 'MoMo' && (
              <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-left space-y-1">
                <p className="font-bold text-amber-900">{momoConfig.provider} Dual Confirmation</p>
                <p className="text-amber-800">• Payee Alert: {momoConfig.payeeConfirmEnabled ? 'Enabled ✓' : 'Off'}</p>
                <p className="text-amber-800">• Payer ({momoConfig.payerConfirmChannel}): {momoConfig.payerConfirmEnabled ? 'Enabled ✓' : 'Off'}</p>
              </div>
            )}

            <div className="grid grid-cols-2 gap-2 pt-1">
              <button
                onClick={() => window.print()}
                className="py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold flex items-center justify-center gap-1.5"
              >
                <Printer className="w-3.5 h-3.5" /> Print
              </button>
              <button
                onClick={() => shareReceiptWhatsApp(paidModal)}
                className="py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold flex items-center justify-center gap-1.5"
              >
                <Share2 className="w-3.5 h-3.5" /> WhatsApp
              </button>
            </div>

            <button
              onClick={() => setPaidModal(null)}
              className="w-full py-2.5 rounded-xl bg-emerald-950 text-white text-xs font-bold"
            >
              Start Next Sale
            </button>
          </div>
        </div>
      )}

      {/* Send MoMo Prompt Modal */}
      {momoModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 w-full max-w-md p-5 space-y-4 shadow-xl">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-slate-900">Send MoMo Payment Prompt</h3>
                <p className="text-xs text-slate-500">{momoConfig.provider} · Dual Confirmation Enabled</p>
              </div>
              <button onClick={() => setMomoModalOpen(false)} className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100">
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
              <input type="tel" required placeholder="Payer Phone (024XXXXXXX)" value={momoPhone} onChange={(e) => setMomoPhone(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs" />
              <div className="grid grid-cols-2 gap-3">
                <input type="number" step="0.01" min="0.01" required placeholder="Amount (₵)" value={momoAmount} onChange={(e) => setMomoAmount(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs" />
                <input type="text" placeholder="Ref" value={momoRef} onChange={(e) => setMomoRef(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs" />
              </div>
              <button type="submit" disabled={momoSending} className="w-full py-2.5 rounded-xl bg-amber-400 hover:bg-amber-500 text-slate-950 text-xs font-bold flex items-center justify-center gap-1.5">
                <Send className="w-3.5 h-3.5" /> {momoSending ? 'Sending...' : 'Dispatch Prompt'}
              </button>
            </form>

            {momoLogs.length > 0 && (
              <div className="pt-2 border-t border-slate-100 space-y-2 max-h-48 overflow-y-auto">
                {momoLogs.map((log) => (
                  <div key={log.id} className="flex items-center justify-between text-xs px-3 py-2 rounded-xl bg-slate-50 border border-slate-100">
                    <div>
                      <p className="font-semibold text-slate-800">{log.phone} · {formatGHS(log.amount)}</p>
                      <p className="text-[10px] text-slate-500">{log.reference} · {log.status}</p>
                    </div>
                    {log.status !== 'Confirmed' ? (
                      <button
                        onClick={() => handleConfirmMomoLog(log.id)}
                        className="px-2 py-1 rounded-lg bg-emerald-600 text-white text-[10px] font-bold"
                      >
                        Confirm ✓
                      </button>
                    ) : (
                      <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[10px] font-bold">
                        PAID ✓
                      </span>
                    )}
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

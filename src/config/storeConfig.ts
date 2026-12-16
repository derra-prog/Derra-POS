export interface StoreSettings {
  businessName: string;
  tagline: string;
  location: string;
  phone: string;
  taxRatePercent: number;
  receiptFooter: string;
  defaultLowStockThreshold: number;
  blockOutOfStockSales: boolean;
  showTaxOnReceipt: boolean;
  showLoyaltyPointsOnReceipt: boolean;
  receiptPaperWidth: '80mm' | '58mm';
}

export const DEFAULT_STORE_SETTINGS: StoreSettings = {
  businessName: 'Derra POS',
  tagline: 'Fast & Reliable Point of Sale',
  location: 'Ashaiman, Greater Accra, Ghana',
  phone: '0555057204',
  taxRatePercent: 8,
  receiptFooter: 'Thank you for your patronage! Goods sold are not returnable without receipt.',
  defaultLowStockThreshold: 15,
  blockOutOfStockSales: true,
  showTaxOnReceipt: true,
  showLoyaltyPointsOnReceipt: true,
  receiptPaperWidth: '80mm',
};

const STORAGE_KEY = 'derra_pos_store_settings_v1';

export function loadStoreSettings(): StoreSettings {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_STORE_SETTINGS;
    return { ...DEFAULT_STORE_SETTINGS, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_STORE_SETTINGS;
  }
}

export function saveStoreSettings(settings: StoreSettings): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
}

export function formatGHS(amount: number): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  return `₵${safe.toFixed(2)}`;
}

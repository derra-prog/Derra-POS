export type Category = 'All' | 'Coffee' | 'Pastry' | 'Cold Drinks' | 'Merch';
export type PaymentMethod = 'Card' | 'Cash' | 'QR';
export type ScreenTab = 'register' | 'dashboard' | 'loyalty';

export interface Product {
  id: string;
  sku: string;
  name: string;
  category: Category;
  price: number;
  stock: number;
  low_stock_threshold: number;
  icon: string;
  image_url?: string | null;
}

export interface CartItem {
  product: Product;
  quantity: number;
}

export interface Customer {
  id: string;
  full_name: string;
  phone: string;
  email: string;
  tier: 'Member' | 'Silver' | 'VIP Gold';
  points: number;
  stamps: number;
}

export interface OrderRecord {
  id: string;
  receipt_number: string;
  customer_id: string | null;
  customer_name?: string;
  subtotal: number;
  discount: number;
  tax: number;
  total: number;
  payment_method: PaymentMethod;
  points_earned: number;
  status: string;
  created_at: string;
  items: {
    product_name: string;
    unit_price: number;
    quantity: number;
    line_total: number;
  }[];
}

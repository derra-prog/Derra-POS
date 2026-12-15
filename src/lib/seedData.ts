import { Customer, OrderRecord, Product } from '../types/pos';

export const INITIAL_PRODUCTS: Product[] = [
  { id: '1', sku: 'SKU0001', name: 'Artisan Espresso', category: 'Coffee', price: 3.5, stock: 120, low_stock_threshold: 20, icon: '☕' },
  { id: '2', sku: 'SKU0002', name: 'Velvet Cappuccino', category: 'Coffee', price: 4.5, stock: 85, low_stock_threshold: 20, icon: '🥛' },
  { id: '3', sku: 'SKU0003', name: 'Caramel Macchiato', category: 'Coffee', price: 5.0, stock: 64, low_stock_threshold: 15, icon: '🍮' },
  { id: '4', sku: 'SKU0004', name: 'Iced Vanilla Latte', category: 'Cold Drinks', price: 4.75, stock: 11, low_stock_threshold: 15, icon: '🧊' },
  { id: '5', sku: 'SKU0005', name: 'Cold Brew Tonic', category: 'Cold Drinks', price: 5.25, stock: 42, low_stock_threshold: 15, icon: '🥤' },
  { id: '6', sku: 'SKU0006', name: 'Matcha Oat Freeze', category: 'Cold Drinks', price: 5.5, stock: 0, low_stock_threshold: 15, icon: '🍵' },
  { id: '7', sku: 'SKU0007', name: 'Butter Croissant', category: 'Pastry', price: 3.25, stock: 38, low_stock_threshold: 12, icon: '🥐' },
  { id: '8', sku: 'SKU0008', name: 'Almond Tart Slice', category: 'Pastry', price: 4.25, stock: 9, low_stock_threshold: 12, icon: '🍰' },
  { id: '9', sku: 'SKU0009', name: 'Cinnamon Brioche', category: 'Pastry', price: 3.75, stock: 29, low_stock_threshold: 10, icon: '🥯' },
  { id: '10', sku: 'SKU0010', name: 'Derra Ceramic Mug', category: 'Merch', price: 16.0, stock: 24, low_stock_threshold: 8, icon: '🏺' },
  { id: '11', sku: 'SKU0011', name: 'House Roast Beans 250g', category: 'Merch', price: 14.5, stock: 50, low_stock_threshold: 10, icon: '🫘' },
  { id: '12', sku: 'SKU0012', name: 'Insulated Tumbler', category: 'Merch', price: 22.0, stock: 18, low_stock_threshold: 8, icon: '🧉' }
];

export const INITIAL_CUSTOMERS: Customer[] = [
  { id: 'c1', full_name: 'Kwame Mensah', phone: '+233 55 505 7204', email: 'kwame.mensah@example.com', tier: 'VIP Gold', points: 10000, stamps: 8 },
  { id: 'c2', full_name: 'Amina Yussif', phone: '+233 24 412 8890', email: 'amina.yussif@example.com', tier: 'Silver', points: 2450, stamps: 5 },
  { id: 'c3', full_name: 'Daniel Osei', phone: '+233 20 881 3341', email: 'daniel.osei@example.com', tier: 'Member', points: 620, stamps: 2 }
];

export const INITIAL_ORDERS: OrderRecord[] = [
  {
    id: 'o1',
    receipt_number: 'RCP-1042',
    customer_id: 'c1',
    customer_name: 'Kwame Mensah',
    subtotal: 24.5,
    discount: 2.0,
    tax: 1.8,
    total: 24.3,
    payment_method: 'Card',
    points_earned: 243,
    status: 'Completed',
    created_at: new Date(Date.now() - 1000 * 60 * 35).toISOString(),
    items: [
      { product_name: 'Velvet Cappuccino', unit_price: 4.5, quantity: 2, line_total: 9.0 },
      { product_name: 'House Roast Beans 250g', unit_price: 14.5, quantity: 1, line_total: 14.5 }
    ]
  },
  {
    id: 'o2',
    receipt_number: 'RCP-1041',
    customer_id: 'c2',
    customer_name: 'Amina Yussif',
    subtotal: 12.25,
    discount: 0,
    tax: 0.98,
    total: 13.23,
    payment_method: 'QR',
    points_earned: 132,
    status: 'Completed',
    created_at: new Date(Date.now() - 1000 * 60 * 140).toISOString(),
    items: [
      { product_name: 'Caramel Macchiato', unit_price: 5.0, quantity: 1, line_total: 5.0 },
      { product_name: 'Butter Croissant', unit_price: 3.25, quantity: 1, line_total: 3.25 },
      { product_name: 'Almond Tart Slice', unit_price: 4.0, quantity: 1, line_total: 4.0 }
    ]
  }
];

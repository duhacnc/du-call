export type DebtType = 'cod' | 'ship' | 'advance';
export type DebtStatus = 'unpaid' | 'partial' | 'paid';
export type PaymentMethod = 'cash' | 'transfer';
export type ZaloTemplateTone = 'gentle' | 'remind' | 'overdue';
export type ActiveTab = 'ledger' | 'gomdon' | 'returns' | 'cod' | 'settings';
export type DebtFilter = 'active' | 'overdue' | 'paid' | 'all';
export type ReturnReason =
  | 'no_answer'
  | 'refused'
  | 'wrong_address'
  | 'rescheduled'
  | 'damaged'
  | 'other';

export const FIELD_LIMITS = {
  id: 128,
  shipperName: 80,
  shipperPhone: 20,
  bankBin: 12,
  bankName: 80,
  accountNumber: 32,
  accountName: 80,
  zaloTemplate: 600,
  customerName: 100,
  customerPhone: 20,
  address: 180,
  trackingCode: 60,
  itemName: 120,
  dueDate: 20,
  note: 300,
  paymentNote: 200,
  shiftDate: 20,
  courierName: 40,
  locationLabel: 160,
  fileName: 120,
  zoneCode: 4,
  zoneName: 60,
  zoneKeywords: 300,
  maxAmount: 1_000_000_000,
  maxOrderCount: 10_000,
  maxDurationSec: 3600,
  maxReturnPhotos: 12,
} as const;

export const ID_PATTERN = /^[a-zA-Z0-9_-]+$/;

export type ScannedCodeSource = 'barcode' | 'qr' | 'handwritten' | 'manual';

export interface ScannedCodeItem {
  code: string;
  courierName: string;
  source: ScannedCodeSource;
  scannedAt: string; // ISO string
}

export interface PaymentEntry {
  id: string;
  ownerId: string;
  debtId: string;
  amount: number;
  method: PaymentMethod;
  note: string;
  createdAt: string; // ISO string in UI/local state
}

export interface DebtRecord {
  id: string;
  ownerId: string;
  customerName: string;
  customerPhone: string;
  address: string;
  trackingCode: string;
  itemName?: string;
  hasItemPhoto?: boolean;
  amount: number;
  paidAmount: number;
  debtType: DebtType;
  status: DebtStatus;
  dueDate: string; // YYYY-MM-DD or ''
  note: string;
  createdAt: string;
  updatedAt: string;
  payments?: PaymentEntry[];
}

export type ReturnVideoCategory = 'recovery' | 'inspection';

export interface ReturnParcelRecord {
  id: string;
  ownerId: string;
  trackingCode: string;
  courierName: string;
  customerName: string;
  customerPhone: string;
  videoCategory?: ReturnVideoCategory;
  reason: ReturnReason;
  note: string;
  durationSec: number;
  videoSizeBytes: number;
  videoMimeType: string;
  hasLocalVideo: boolean;
  photoCount?: number;
  locationLabel?: string;
  fileName?: string;
  recordedAt: string; // ISO string
  createdAt: string;
}

export interface DeliveryZone {
  id: string;
  ownerId: string;
  code: string; // e.g. 'A', 'B', 'C'
  name: string; // e.g. 'Bản Cọ'
  keywords: string[]; // lowercase/normalized address matching keywords
  sortOrder: number;
  createdAt: string;
}

export type GroupedOrderStatus = 'pending' | 'delivered';
export type GroupedOrderSource = 'screen_scan' | 'screenshot_ai' | 'paste' | 'manual' | 'barcode';

export interface GroupedOrder {
  id: string;
  ownerId: string;
  zoneId: string;
  orderDate: string; // YYYY-MM-DD
  trackingCode: string;
  courierName: string;
  customerName: string;
  customerPhone: string;
  address: string;
  codAmount: number;
  status: GroupedOrderStatus;
  source: GroupedOrderSource;
  note: string;
  createdAt: string;
  deliveredAt?: string;
}

export interface CodShift {
  id: string;
  ownerId: string;
  shiftDate: string; // YYYY-MM-DD
  orderCount: number;
  totalCodDue: number;
  cashCollected: number;
  transferCollected: number;
  debtOffset: number;
  expenses: number;
  difference: number;
  note: string;
  createdAt: string;
}

export interface UserSettings {
  ownerId: string;
  shipperName: string;
  shipperPhone: string;
  bankBin: string;
  bankName: string;
  accountNumber: string;
  accountName: string;
  zaloGentleTemplate: string;
  zaloRemindTemplate: string;
  zaloOverdueTemplate: string;
  updatedAt: string;
}

export interface CustomerSummary {
  key: string;
  customerName: string;
  customerPhone: string;
  address: string;
  totalRemaining: number;
  totalDebt: number;
  totalPaid: number;
  activeOrderCount: number;
  overdueOrderCount: number;
  totalOrderCount: number;
  nearestDueDate: string;
  debts: DebtRecord[];
}

export interface CodCalculation {
  cashToRemit: number; // totalCodDue - transferCollected - debtOffset - expenses
  totalAccounted: number; // cashCollected + transferCollected + debtOffset + expenses
  difference: number; // totalAccounted - totalCodDue (0 = cân bằng, >0 = dư, <0 = thiếu)
}

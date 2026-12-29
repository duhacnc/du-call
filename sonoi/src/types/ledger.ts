export type PaymentStatus = 'unpaid' | 'qr' | 'transferred' | 'cash';

export interface DebtOrder {
  id: string;
  dateKey: string; // YYYY-MM-DD
  customerName: string;
  location: string; // Khu vực / thôn / địa chỉ (VD: Yên Định)
  phone: string;
  orderCode: string;
  orderCount: number; // Số đơn (VD: 2 đơn)
  amount: number; // Tổng tiền đơn (VNĐ, VD: 168000)
  paidAmount: number; // Số tiền đã thanh toán (VNĐ); dư nợ = max(0, amount - paidAmount)
  status: PaymentStatus;
  note: string;
  voiceTranscript?: string; // Câu nói gốc nếu nhập bằng mic bong bóng
  source: 'voice' | 'manual';
  createdAt: string; // ISO timestamp
  updatedAt: string; // ISO timestamp
  paidAt?: string; // ISO timestamp when paid
}

export interface ParsedVoiceOrder {
  rawText: string;
  customerName: string;
  location: string;
  orderCount: number;
  amount: number;
  status: PaymentStatus;
  note: string;
  confidence: 'high' | 'medium' | 'low';
}

export interface DailySummary {
  dateKey: string;
  totalEntries: number;
  totalOrderCount: number;
  totalAmount: number;
  unpaidEntries: number;
  unpaidAmount: number; // Tổng dư nợ chưa thu
  qrEntries: number;
  qrAmount: number; // Khách quét QR công ty
  transferredEntries: number;
  transferredAmount: number; // Tổng đã chuyển khoản
  cashEntries: number;
  cashAmount: number; // Tổng tiền mặt
  collectedAmount: number; // Đã CK + Tiền mặt
  collectedEntries: number;
}

export interface SettledDayRecord {
  dateKey: string;
  settledAt: string;
  note: string;
  expectedSubmit: number;
}

export type ActiveTab = 'today' | 'reconcile' | 'history';

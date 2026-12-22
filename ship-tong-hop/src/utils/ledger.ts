import {
  FIELD_LIMITS,
  type CodCalculation,
  type CustomerSummary,
  type DebtFilter,
  type DebtRecord,
  type DebtStatus,
  type DebtType,
  type UserSettings,
  type ZaloTemplateTone,
} from '../types';

export const DEFAULT_ZALO_TEMPLATES = {
  gentle:
    'Chào {ten}, mình là {shipper} giao hàng. Đơn {ma_don} còn {so_tien}. Khi nào tiện {ten} chuyển giúp mình nhé!\n{ngan_hang}',
  remind:
    'Chào {ten}, nhờ {ten} thanh toán giúp khoản nợ giao hàng {so_tien} ({so_don}). Chuyển khoản xong báo mình gạch sổ nha. Cảm ơn {ten}!\n{ngan_hang}',
  overdue:
    '{ten} ơi, khoản nợ giao hàng {so_tien} ({so_don}) đã quá hạn {han_tra}. Mình cần chốt tiền COD về bưu cục nên {ten} chuyển sớm giúp mình nhé!\n{ngan_hang}',
};

export const DEBT_TYPE_LABELS: Record<DebtType, string> = {
  cod: 'Thu hộ COD',
  ship: 'Tiền ship',
  advance: 'Ứng trước',
};

export const DEBT_STATUS_LABELS: Record<DebtStatus, string> = {
  unpaid: 'Chưa trả',
  partial: 'Trả một phần',
  paid: 'Đã trả đủ',
};

export function formatVnd(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.round(amount) : 0;
  return `${new Intl.NumberFormat('vi-VN').format(safe)} ₫`;
}

export function formatPlainNumber(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.round(amount) : 0;
  return new Intl.NumberFormat('vi-VN').format(safe);
}

export function parseCurrencyInput(raw: string): number {
  const digits = raw.replace(/[^\d]/g, '');
  if (!digits) return 0;
  const val = Number.parseInt(digits, 10);
  if (!Number.isFinite(val) || val < 0) return 0;
  return Math.min(val, FIELD_LIMITS.maxAmount);
}

export function getTodayIso(now: Date = new Date()): string {
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function formatDateVi(isoDate: string): string {
  if (!isoDate) return 'Không hẹn';
  const match = isoDate.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return isoDate;
  return `${match[3]}/${match[2]}/${match[1]}`;
}

export function formatShortDateVi(isoDate: string): string {
  if (!isoDate) return '';
  const match = isoDate.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return isoDate;
  return `${match[3]}/${match[2]}`;
}

export function normalizeVnPhone(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('84') && digits.length >= 10) {
    return `0${digits.slice(2)}`;
  }
  return digits;
}

export function buildZaloLink(phone: string): string {
  const normalized = normalizeVnPhone(phone);
  if (!normalized || normalized.length < 9) return '';
  return `https://zalo.me/${normalized}`;
}

export function buildTelLink(phone: string): string {
  const normalized = normalizeVnPhone(phone);
  if (!normalized || normalized.length < 9) return '';
  return `tel:${normalized}`;
}

export function computeRemaining(debt: Pick<DebtRecord, 'amount' | 'paidAmount'>): number {
  return Math.max(0, Math.round(debt.amount - debt.paidAmount));
}

export function deriveDebtStatus(amount: number, paidAmount: number): DebtStatus {
  if (paidAmount <= 0) return 'unpaid';
  if (paidAmount >= amount) return 'paid';
  return 'partial';
}

export function isDebtOverdue(
  debt: Pick<DebtRecord, 'status' | 'dueDate'>,
  todayIso: string = getTodayIso(),
): boolean {
  if (debt.status === 'paid' || !debt.dueDate) return false;
  return debt.dueDate.slice(0, 10) < todayIso;
}

export function getDaysOverdue(
  dueDate: string,
  todayIso: string = getTodayIso(),
): number {
  if (!dueDate) return 0;
  const due = new Date(`${dueDate.slice(0, 10)}T00:00:00Z`).getTime();
  const today = new Date(`${todayIso.slice(0, 10)}T00:00:00Z`).getTime();
  if (!Number.isFinite(due) || !Number.isFinite(today) || due >= today) return 0;
  return Math.floor((today - due) / 86_400_000);
}

export function filterDebts(
  debts: DebtRecord[],
  filter: DebtFilter,
  searchQuery: string,
  todayIso: string = getTodayIso(),
): DebtRecord[] {
  const q = searchQuery.trim().toLowerCase();
  const qDigits = searchQuery.replace(/\D/g, '');

  return debts.filter((debt) => {
    if (filter === 'active' && debt.status === 'paid') return false;
    if (filter === 'paid' && debt.status !== 'paid') return false;
    if (filter === 'overdue' && !isDebtOverdue(debt, todayIso)) return false;

    if (!q) return true;
    const phoneDigits = normalizeVnPhone(debt.customerPhone);
    return (
      debt.customerName.toLowerCase().includes(q) ||
      debt.trackingCode.toLowerCase().includes(q) ||
      (debt.itemName || '').toLowerCase().includes(q) ||
      debt.address.toLowerCase().includes(q) ||
      debt.note.toLowerCase().includes(q) ||
      (qDigits.length >= 2 && phoneDigits.includes(qDigits))
    );
  });
}

export function aggregateCustomers(
  debts: DebtRecord[],
  todayIso: string = getTodayIso(),
): CustomerSummary[] {
  const groups = new Map<string, CustomerSummary>();

  for (const debt of debts) {
    const phoneKey = normalizeVnPhone(debt.customerPhone);
    const key = phoneKey || `name:${debt.customerName.trim().toLowerCase()}`;
    const remaining = computeRemaining(debt);
    const overdue = isDebtOverdue(debt, todayIso);

    const existing = groups.get(key);
    if (!existing) {
      groups.set(key, {
        key,
        customerName: debt.customerName,
        customerPhone: phoneKey || debt.customerPhone,
        address: debt.address,
        totalRemaining: remaining,
        totalDebt: debt.amount,
        totalPaid: debt.paidAmount,
        activeOrderCount: debt.status !== 'paid' ? 1 : 0,
        overdueOrderCount: overdue ? 1 : 0,
        totalOrderCount: 1,
        nearestDueDate: debt.status !== 'paid' ? debt.dueDate : '',
        debts: [debt],
      });
    } else {
      existing.totalRemaining += remaining;
      existing.totalDebt += debt.amount;
      existing.totalPaid += debt.paidAmount;
      if (debt.status !== 'paid') {
        existing.activeOrderCount += 1;
        if (
          debt.dueDate &&
          (!existing.nearestDueDate || debt.dueDate < existing.nearestDueDate)
        ) {
          existing.nearestDueDate = debt.dueDate;
        }
      }
      if (overdue) existing.overdueOrderCount += 1;
      existing.totalOrderCount += 1;
      if (!existing.address && debt.address) existing.address = debt.address;
      existing.debts.push(debt);
    }
  }

  return Array.from(groups.values()).sort((a, b) => {
    if (b.totalRemaining !== a.totalRemaining) {
      return b.totalRemaining - a.totalRemaining;
    }
    return b.overdueOrderCount - a.overdueOrderCount;
  });
}

export interface GroupedDebtCustomer {
  key: string;
  customerName: string;
  customerPhone: string;
  normalizedPhone: string;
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

export function normalizeCustomerNameKey(name: string): string {
  return name.trim().replace(/\s+/g, ' ').toLowerCase();
}

/**
 * Groups debt records into customer buckets strictly when BOTH
 * normalized customer name and normalized phone number match.
 */
export function groupDebtsByCustomer(
  debts: DebtRecord[],
  todayIso: string = getTodayIso(),
): GroupedDebtCustomer[] {
  const groups = new Map<string, GroupedDebtCustomer>();

  for (const debt of debts) {
    const nameKey = normalizeCustomerNameKey(debt.customerName);
    const phoneKey = normalizeVnPhone(debt.customerPhone);
    const key = `${nameKey}::${phoneKey}`;
    const remaining = computeRemaining(debt);
    const overdue = isDebtOverdue(debt, todayIso);

    const existing = groups.get(key);
    if (!existing) {
      groups.set(key, {
        key,
        customerName: debt.customerName.trim(),
        customerPhone: debt.customerPhone.trim(),
        normalizedPhone: phoneKey,
        address: debt.address,
        totalRemaining: remaining,
        totalDebt: debt.amount,
        totalPaid: debt.paidAmount,
        activeOrderCount: debt.status !== 'paid' ? 1 : 0,
        overdueOrderCount: overdue ? 1 : 0,
        totalOrderCount: 1,
        nearestDueDate: debt.status !== 'paid' ? debt.dueDate : '',
        debts: [debt],
      });
    } else {
      existing.totalRemaining += remaining;
      existing.totalDebt += debt.amount;
      existing.totalPaid += debt.paidAmount;
      if (debt.status !== 'paid') {
        existing.activeOrderCount += 1;
        if (
          debt.dueDate &&
          (!existing.nearestDueDate || debt.dueDate < existing.nearestDueDate)
        ) {
          existing.nearestDueDate = debt.dueDate;
        }
      }
      if (overdue) existing.overdueOrderCount += 1;
      existing.totalOrderCount += 1;
      if (!existing.address && debt.address) existing.address = debt.address;
      existing.debts.push(debt);
    }
  }

  return Array.from(groups.values());
}

export interface GroupPaymentAllocation {
  debt: DebtRecord;
  appliedAmount: number;
  nextPaidAmount: number;
  nextRemaining: number;
  nextStatus: DebtStatus;
}

/**
 * Allocates a customer-level payment (full or partial) oldest-first across
 * unpaid/partial orders, returning exact remaining debt after collection.
 */
export function allocateGroupPayment(
  debts: DebtRecord[],
  paymentAmount: number,
): {
  allocations: GroupPaymentAllocation[];
  totalApplied: number;
  totalRemainingBefore: number;
  totalRemainingAfter: number;
} {
  const active = debts
    .filter((d) => d.status !== 'paid' && computeRemaining(d) > 0)
    .slice()
    .sort((a, b) => {
      const dueA = a.dueDate || '9999-12-31';
      const dueB = b.dueDate || '9999-12-31';
      if (dueA !== dueB) return dueA.localeCompare(dueB);
      return a.createdAt.localeCompare(b.createdAt);
    });

  const totalRemainingBefore = active.reduce((sum, d) => sum + computeRemaining(d), 0);
  let pool = Math.max(0, Math.min(Math.round(paymentAmount), totalRemainingBefore));
  const allocations: GroupPaymentAllocation[] = [];

  for (const debt of active) {
    if (pool <= 0) break;
    const rem = computeRemaining(debt);
    const applied = Math.min(rem, pool);
    const nextPaidAmount = Math.min(debt.amount, debt.paidAmount + applied);
    const nextRemaining = Math.max(0, debt.amount - nextPaidAmount);
    allocations.push({
      debt,
      appliedAmount: applied,
      nextPaidAmount,
      nextRemaining,
      nextStatus: deriveDebtStatus(debt.amount, nextPaidAmount),
    });
    pool -= applied;
  }

  const totalApplied = allocations.reduce((sum, a) => sum + a.appliedAmount, 0);
  return {
    allocations,
    totalApplied,
    totalRemainingBefore,
    totalRemainingAfter: Math.max(0, totalRemainingBefore - totalApplied),
  };
}

export function calculateCodReconciliation(input: {
  totalCodDue: number;
  cashCollected: number;
  transferCollected: number;
  debtOffset: number;
  expenses: number;
}): CodCalculation {
  const totalCodDue = Math.max(0, Math.round(input.totalCodDue));
  const cashCollected = Math.max(0, Math.round(input.cashCollected));
  const transferCollected = Math.max(0, Math.round(input.transferCollected));
  const debtOffset = Math.max(0, Math.round(input.debtOffset));
  const expenses = Math.max(0, Math.round(input.expenses));

  const cashToRemit = Math.max(
    0,
    totalCodDue - transferCollected - debtOffset - expenses,
  );
  const totalAccounted =
    cashCollected + transferCollected + debtOffset + expenses;
  const difference = totalAccounted - totalCodDue;

  return {
    cashToRemit,
    totalAccounted,
    difference,
  };
}

export function formatBankSummary(settings: UserSettings): string {
  if (!settings.accountNumber.trim()) {
    return 'Nhắn mình để nhận số tài khoản chuyển nhé.';
  }
  const bankLabel = settings.bankName || 'Ngân hàng';
  const holder = settings.accountName ? ` - ${settings.accountName.toUpperCase()}` : '';
  return `STK: ${settings.accountNumber} (${bankLabel}${holder})`;
}

export function renderZaloReminderMessage(params: {
  tone: ZaloTemplateTone;
  settings: UserSettings;
  customerName: string;
  remainingAmount: number;
  debts: DebtRecord[];
  dueDate?: string;
}): string {
  const { tone, settings, customerName, remainingAmount, debts, dueDate } = params;
  const template =
    tone === 'gentle'
      ? settings.zaloGentleTemplate || DEFAULT_ZALO_TEMPLATES.gentle
      : tone === 'remind'
        ? settings.zaloRemindTemplate || DEFAULT_ZALO_TEMPLATES.remind
        : settings.zaloOverdueTemplate || DEFAULT_ZALO_TEMPLATES.overdue;

  const activeDebts = debts.filter((d) => d.status !== 'paid');
  const orderCodes = activeDebts
    .map((d) => d.trackingCode || formatShortDateVi(d.createdAt))
    .filter(Boolean);
  const orderCountLabel =
    activeDebts.length > 1
      ? `${activeDebts.length} đơn: ${orderCodes.slice(0, 3).join(', ')}`
      : orderCodes[0] || 'đơn giao hàng';

  const nearestDue = dueDate || activeDebts.find((d) => d.dueDate)?.dueDate || '';
  const replacements: Record<string, string> = {
    '{ten}': customerName.trim() || 'bạn',
    '{shipper}': settings.shipperName.trim() || 'shipper',
    '{so_tien}': formatVnd(remainingAmount),
    '{ma_don}': orderCodes[0] || 'giao hàng',
    '{so_don}': orderCountLabel,
    '{han_tra}': nearestDue ? formatDateVi(nearestDue) : 'đã hẹn',
    '{ngan_hang}': formatBankSummary(settings),
  };

  let output = template;
  for (const [token, value] of Object.entries(replacements)) {
    output = output.split(token).join(value);
  }
  return output.trim();
}

export interface DebtValidationResult {
  valid: boolean;
  errors: Record<string, string>;
}

export function validateDebtForm(input: {
  customerName: string;
  customerPhone: string;
  address: string;
  trackingCode: string;
  itemName?: string;
  amount: number;
  note: string;
}): DebtValidationResult {
  const errors: Record<string, string> = {};
  const name = input.customerName.trim();
  if (!name) {
    errors.customerName = 'Vui lòng nhập tên khách hàng.';
  } else if (name.length > FIELD_LIMITS.customerName) {
    errors.customerName = `Tên tối đa ${FIELD_LIMITS.customerName} ký tự.`;
  }

  const rawPhone = input.customerPhone.trim();
  if (rawPhone) {
    const digits = rawPhone.replace(/\D/g, '');
    if (digits.length < 9 || digits.length > 12) {
      errors.customerPhone = 'Số điện thoại cần 9–12 chữ số.';
    }
  }

  if (input.address.trim().length > FIELD_LIMITS.address) {
    errors.address = `Địa chỉ tối đa ${FIELD_LIMITS.address} ký tự.`;
  }

  if (input.trackingCode.trim().length > FIELD_LIMITS.trackingCode) {
    errors.trackingCode = `Mã đơn tối đa ${FIELD_LIMITS.trackingCode} ký tự.`;
  }

  if ((input.itemName || '').trim().length > FIELD_LIMITS.itemName) {
    errors.itemName = `Tên đơn tối đa ${FIELD_LIMITS.itemName} ký tự.`;
  }

  if (!Number.isFinite(input.amount) || input.amount <= 0) {
    errors.amount = 'Số tiền nợ phải lớn hơn 0 ₫.';
  } else if (input.amount > FIELD_LIMITS.maxAmount) {
    errors.amount = 'Số tiền vượt giới hạn cho phép.';
  }

  if (input.note.trim().length > FIELD_LIMITS.note) {
    errors.note = `Ghi chú tối đa ${FIELD_LIMITS.note} ký tự.`;
  }

  return { valid: Object.keys(errors).length === 0, errors };
}

export function sanitizeCsvCell(value: string | number): string {
  const str = String(value ?? '');
  const escaped = str.replace(/"/g, '""');
  const needsPrefix = /^[=+\-@\t\r]/.test(str);
  return `"${needsPrefix ? `'${escaped}` : escaped}"`;
}

export function debtsToCsv(debts: DebtRecord[]): string {
  const header = [
    'Mã đơn',
    'Tên đơn hàng',
    'Khách hàng',
    'Số điện thoại',
    'Địa chỉ',
    'Loại nợ',
    'Tổng tiền',
    'Đã trả',
    'Còn nợ',
    'Trạng thái',
    'Hẹn trả',
    'Ghi chú',
  ];
  const rows = debts.map((d) => [
    d.trackingCode,
    d.itemName || '',
    d.customerName,
    d.customerPhone,
    d.address,
    DEBT_TYPE_LABELS[d.debtType],
    d.amount,
    d.paidAmount,
    computeRemaining(d),
    DEBT_STATUS_LABELS[d.status],
    d.dueDate,
    d.note,
  ]);
  return [header, ...rows]
    .map((row) => row.map(sanitizeCsvCell).join(','))
    .join('\n');
}

export function createSafeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  const ts = Date.now().toString(36);
  return `${prefix}_${ts}_${rand}`.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
}

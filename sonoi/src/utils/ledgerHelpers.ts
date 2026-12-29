import { DailySummary, DebtOrder, PaymentStatus } from '../types/ledger';

export const STATUS_META: Record<
  PaymentStatus,
  {
    label: string;
    shortLabel: string;
    description: string;
  }
> = {
  unpaid: {
    label: 'Chờ chuyển khoản',
    shortLabel: 'Chờ CK',
    description: 'Đợi khách chuyển khoản / ghi nợ',
  },
  qr: {
    label: 'Trả QR công ty',
    shortLabel: 'QR cty',
    description: 'Khách quét mã QR của công ty',
  },
  transferred: {
    label: 'Đã chuyển khoản',
    shortLabel: 'Đã CK',
    description: 'Khách đã chuyển tiền vào tài khoản ngân hàng',
  },
  cash: {
    label: 'Trả tiền mặt',
    shortLabel: 'Tiền mặt',
    description: 'Khách thanh toán tiền mặt trực tiếp',
  },
};

export const QUICK_NOTE_CHIPS = [
  'Chờ chuyển khoản',
  'Hẹn tối CK',
  'Gửi bảo vệ / lễ tân',
  'Đã giao, chờ bill',
  'Khách quen',
];

export const QUICK_AMOUNT_INCREMENTS = [
  { label: '+10k', value: 10000 },
  { label: '+20k', value: 20000 },
  { label: '+50k', value: 50000 },
  { label: '+100k', value: 100000 },
  { label: '+200k', value: 200000 },
  { label: '+500k', value: 500000 },
];

export function getRemainingDebt(order: DebtOrder): number {
  if (order.status !== 'unpaid') return 0;
  return Math.max(0, order.amount - (order.paidAmount || 0));
}

export function getTodayDateKey(offsetDays = 0): string {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function formatVnd(amount: number): string {
  return new Intl.NumberFormat('vi-VN').format(Math.round(amount)) + 'đ';
}

export function formatVndCompact(amount: number): string {
  if (amount === 0) return '0đ';
  if (Math.abs(amount) >= 1_000_000) {
    const tr = amount / 1_000_000;
    const formatted = Number.isInteger(tr) ? tr.toString() : tr.toFixed(2).replace(/\.?0+$/, '');
    return `${formatted}tr`;
  }
  if (Math.abs(amount) >= 1_000) {
    const k = Math.round(amount / 1_000);
    return `${k}k`;
  }
  return `${amount}đ`;
}

export function formatTimeShort(iso: string): string {
  try {
    const d = new Date(iso);
    return d.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
  } catch {
    return '';
  }
}

export function formatDateVietnamese(dateKey: string): string {
  const today = getTodayDateKey(0);
  const yesterday = getTodayDateKey(-1);
  const [y, m, d] = dateKey.split('-');
  if (!y || !m || !d) return dateKey;
  if (dateKey === today) return `Hôm nay, ${d}/${m}`;
  if (dateKey === yesterday) return `Hôm qua, ${d}/${m}`;

  const dateObj = new Date(Number(y), Number(m) - 1, Number(d));
  const weekdays = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
  const wd = weekdays[dateObj.getDay()];
  return `${wd}, ${d}/${m}/${y}`;
}

export function calculateDailySummary(orders: DebtOrder[], dateKey: string): DailySummary {
  const dayOrders = orders.filter((o) => o.dateKey === dateKey);
  let totalOrderCount = 0;
  let totalAmount = 0;
  let unpaidEntries = 0;
  let unpaidAmount = 0;
  let qrEntries = 0;
  let qrAmount = 0;
  let transferredEntries = 0;
  let transferredAmount = 0;
  let cashEntries = 0;
  let cashAmount = 0;

  for (const order of dayOrders) {
    totalOrderCount += order.orderCount || 1;
    totalAmount += order.amount;
    if (order.status === 'unpaid') {
      unpaidEntries += 1;
      unpaidAmount += getRemainingDebt(order);
    } else if (order.status === 'qr') {
      qrEntries += 1;
      qrAmount += order.amount;
    } else if (order.status === 'transferred') {
      transferredEntries += 1;
      transferredAmount += order.amount;
    } else {
      cashEntries += 1;
      cashAmount += order.amount;
    }
  }

  return {
    dateKey,
    totalEntries: dayOrders.length,
    totalOrderCount,
    totalAmount,
    unpaidEntries,
    unpaidAmount,
    qrEntries,
    qrAmount,
    transferredEntries,
    transferredAmount,
    cashEntries,
    cashAmount,
    collectedAmount: qrAmount + transferredAmount + cashAmount,
    collectedEntries: qrEntries + transferredEntries + cashEntries,
  };
}

export function normalizeVietnameseSearch(str: string): string {
  return str
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .trim();
}

export function buildCustomerReminderText(order: DebtOrder): string {
  const time = formatTimeShort(order.createdAt);
  const countPart = order.orderCount > 1 ? `${order.orderCount} đơn ` : 'đơn ';
  const locPart = order.location ? ` (${order.location})` : '';
  return `Dạ em shipper giao ${countPart}lúc ${time} tổng ${formatVnd(order.amount)} cho ${order.customerName}${locPart}. Tối nay em chốt sổ đối soát ngân hàng, anh/chị nhớ chuyển khoản giúp em với ạ. Em cảm ơn!`;
}

export function buildEndOfDayReport(
  orders: DebtOrder[],
  summary: DailySummary,
  expectedSubmit?: number
): string {
  const lines: string[] = [];
  lines.push(`CHỐT SỔ SHIPPER — ${formatDateVietnamese(summary.dateKey).toUpperCase()}`);
  lines.push(`--------------------------------`);
  lines.push(
    `Tổng sổ: ${summary.totalEntries} khách (${summary.totalOrderCount} đơn) — ${formatVnd(summary.totalAmount)}`
  );
  lines.push(
    `• Trả QR công ty: ${summary.qrEntries} khách — ${formatVnd(summary.qrAmount)}`
  );
  lines.push(
    `• Đã chuyển khoản (khớp app NH): ${summary.transferredEntries} khách — ${formatVnd(summary.transferredAmount)}`
  );
  lines.push(
    `• Trả tiền mặt: ${summary.cashEntries} khách — ${formatVnd(summary.cashAmount)}`
  );
  lines.push(
    `• Tổng đã thu (QR cty + CK + Tiền mặt): ${formatVnd(summary.collectedAmount)}`
  );
  lines.push(
    `• DƯ NỢ CÒN LẠI / CHỜ CK: ${summary.unpaidEntries} khách — ${formatVnd(summary.unpaidAmount)}`
  );

  if (expectedSubmit && expectedSubmit > 0) {
    const diff = summary.collectedAmount - expectedSubmit;
    lines.push(`--------------------------------`);
    lines.push(`Phải nộp kho: ${formatVnd(expectedSubmit)}`);
    lines.push(
      diff >= 0
        ? `Chênh lệch đã thu: Đủ / Dư ${formatVnd(diff)}`
        : `Chênh lệch đã thu: Thiếu ${formatVnd(Math.abs(diff))}`
    );
  }

  const unpaidOrders = orders.filter((o) => o.dateKey === summary.dateKey && o.status === 'unpaid');
  if (unpaidOrders.length > 0) {
    lines.push(`--------------------------------`);
    lines.push(`DANH SÁCH CÒN DƯ NỢ (CHỜ CK):`);
    unpaidOrders.forEach((o, i) => {
      const loc = o.location ? ` - ${o.location}` : '';
      const cnt = o.orderCount > 1 ? ` (${o.orderCount} đơn)` : '';
      lines.push(`${i + 1}. ${o.customerName}${loc}${cnt} — Nợ ${formatVnd(getRemainingDebt(o))}`);
    });
  }

  return lines.join('\n');
}

export function parseNumericInput(raw: string): number {
  const digits = raw.replace(/[^\d]/g, '');
  if (!digits) return 0;
  return parseInt(digits, 10);
}

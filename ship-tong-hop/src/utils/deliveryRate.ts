/** Tỷ lệ ký nhận theo ngày, cộng dồn theo tháng (người dùng tự nhập, chỉ để theo dõi). */

export interface DeliveryDay {
  /** YYYY-MM-DD */
  date: string;
  total: number;
  delivered: number;
  issues: number;
}

export const DELIVERY_RATE_TARGET = 0.9;
export const DELIVERY_RATE_KEY = 'sonoshipper_delivery_rates_v1';

export function monthKey(date: string): string {
  return date.slice(0, 7);
}

export function daysOfMonth(days: DeliveryDay[], month: string): DeliveryDay[] {
  return days.filter((d) => monthKey(d.date) === month).sort((a, b) => a.date.localeCompare(b.date));
}

export interface MonthStats {
  total: number;
  delivered: number;
  issues: number;
  dayCount: number;
  /** 0..1, null khi chưa có đơn */
  rate: number | null;
  /** Số đơn ký nhận liên tiếp (không hụt đơn nào) cần thêm để đạt đủ 90%; 0 nếu đã đạt */
  neededToTarget: number;
}

export function monthStats(days: DeliveryDay[], month: string): MonthStats {
  const list = daysOfMonth(days, month);
  const total = list.reduce((a, d) => a + d.total, 0);
  const delivered = list.reduce((a, d) => a + d.delivered, 0);
  const issues = list.reduce((a, d) => a + d.issues, 0);
  const rate = total > 0 ? delivered / total : null;
  // (S + x) / (T + x) >= 0.9  <=>  x >= 9T - 10S
  const needed = total > 0 ? Math.max(0, Math.ceil(9 * total - 10 * delivered)) : 0;
  return { total, delivered, issues, dayCount: list.length, rate, neededToTarget: needed };
}

export function dayRate(d: { total: number; delivered: number }): number | null {
  return d.total > 0 ? d.delivered / d.total : null;
}

/** 0.8977 -> "89,8%" (làm tròn xuống 1 số lẻ để không báo đạt khi chưa đạt) */
export function formatPercent(rate: number | null): string {
  if (rate == null) return '--';
  const v = Math.floor(rate * 1000 + 1e-9) / 10;
  return `${v.toFixed(1).replace('.', ',')}%`;
}

export function upsertDay(days: DeliveryDay[], day: DeliveryDay): DeliveryDay[] {
  return [...days.filter((d) => d.date !== day.date), day].sort((a, b) => a.date.localeCompare(b.date));
}

export function removeDay(days: DeliveryDay[], date: string): DeliveryDay[] {
  return days.filter((d) => d.date !== date);
}

export function sanitizeDays(raw: unknown): DeliveryDay[] {
  if (!Array.isArray(raw)) return [];
  const out: DeliveryDay[] = [];
  for (const r of raw) {
    if (!r || typeof r !== 'object') continue;
    const o = r as Record<string, unknown>;
    const date = typeof o.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(o.date) ? o.date : null;
    const n = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.floor(v) : 0);
    if (date) out.push({ date, total: n(o.total), delivered: n(o.delivered), issues: n(o.issues) });
  }
  return out;
}

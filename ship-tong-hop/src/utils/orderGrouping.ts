import type { DeliveryZone, GroupedOrder, GroupedOrderSource } from '../types';
import { detectCourierName, normalizeTrackingCode } from './returnParcel';

export function normalizeVietnameseText(input: string): string {
  return input
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function formatVietnameseHeaderDate(date: Date = new Date()): string {
  const days = ['Chủ nhật', 'Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7'];
  const dayName = days[date.getDay()] || 'Hôm nay';
  const dd = String(date.getDate()).padStart(2, '0');
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  return `${dayName}, ${dd}/${mm}`;
}

export function formatCompactVnd(amount: number): string {
  const safe = Math.round(Number.isFinite(amount) ? amount : 0);
  return `${safe.toLocaleString('vi-VN')}đ`;
}

export function matchZoneForAddress(
  address: string,
  zones: DeliveryZone[],
  suggestedZoneName = '',
): DeliveryZone | null {
  if (zones.length === 0) return null;

  const normSuggested = normalizeVietnameseText(suggestedZoneName);
  if (normSuggested) {
    const bySuggestion = zones.find(
      (z) =>
        normalizeVietnameseText(z.name) === normSuggested ||
        normalizeVietnameseText(z.code) === normSuggested ||
        normSuggested.includes(normalizeVietnameseText(z.name)),
    );
    if (bySuggestion) return bySuggestion;
  }

  const normAddr = normalizeVietnameseText(address);
  if (!normAddr) return null;

  // Prefer longer/more specific keyword matches first
  let bestZone: DeliveryZone | null = null;
  let bestLen = 0;

  for (const zone of zones) {
    const candidates = [zone.name, ...(zone.keywords || [])];
    for (const rawKw of candidates) {
      const kw = normalizeVietnameseText(rawKw);
      if (kw.length < 2) continue;
      if (normAddr.includes(kw) && kw.length > bestLen) {
        bestLen = kw.length;
        bestZone = zone;
      }
    }
  }

  return bestZone;
}

export interface ZoneSummary {
  zone: DeliveryZone;
  totalCount: number;
  pendingCount: number;
  deliveredCount: number;
  remainingCod: number;
  totalCod: number;
  isComplete: boolean;
  orders: GroupedOrder[];
}

export function buildZoneSummaries(
  zones: DeliveryZone[],
  orders: GroupedOrder[],
): {
  summaries: ZoneSummary[];
  unassignedOrders: GroupedOrder[];
  activeZoneId: string | null;
  totalPending: number;
  totalOrders: number;
  totalRemainingCod: number;
} {
  const sortedZones = [...zones].sort((a, b) => a.sortOrder - b.sortOrder);
  const zoneIds = new Set(sortedZones.map((z) => z.id));

  const buckets = new Map<string, GroupedOrder[]>();
  for (const z of sortedZones) buckets.set(z.id, []);
  const unassignedOrders: GroupedOrder[] = [];

  for (const order of orders) {
    if (zoneIds.has(order.zoneId)) {
      buckets.get(order.zoneId)!.push(order);
    } else {
      unassignedOrders.push(order);
    }
  }

  let totalPending = 0;
  let totalOrders = orders.length;
  let totalRemainingCod = 0;
  let activeZoneId: string | null = null;

  const summaries: ZoneSummary[] = sortedZones.map((zone) => {
    const zoneOrders = (buckets.get(zone.id) || []).sort((a, b) => {
      if (a.status !== b.status) return a.status === 'pending' ? -1 : 1;
      return a.createdAt.localeCompare(b.createdAt);
    });
    let pendingCount = 0;
    let deliveredCount = 0;
    let remainingCod = 0;
    let totalCod = 0;

    for (const o of zoneOrders) {
      totalCod += o.codAmount;
      if (o.status === 'delivered') {
        deliveredCount += 1;
      } else {
        pendingCount += 1;
        remainingCod += o.codAmount;
      }
    }

    totalPending += pendingCount;
    totalRemainingCod += remainingCod;
    const isComplete = zoneOrders.length > 0 && pendingCount === 0;

    if (!activeZoneId && pendingCount > 0) {
      activeZoneId = zone.id;
    }

    return {
      zone,
      totalCount: zoneOrders.length,
      pendingCount,
      deliveredCount,
      remainingCod,
      totalCod,
      isComplete,
      orders: zoneOrders,
    };
  });

  return {
    summaries,
    unassignedOrders,
    activeZoneId,
    totalPending,
    totalOrders,
    totalRemainingCod,
  };
}

export function formatZoneStatusLine(summary: ZoneSummary): string {
  if (summary.totalCount === 0) return 'Chưa có đơn nào';
  if (summary.isComplete) return 'Xong khu này';
  const prefix =
    summary.deliveredCount === 0
      ? 'Chưa giao đơn nào'
      : `${summary.deliveredCount} đã giao`;
  return `${prefix} · còn thu ${formatCompactVnd(summary.remainingCod)}`;
}

export interface ParsedImportedOrder {
  trackingCode: string;
  courierName: string;
  customerName: string;
  customerPhone: string;
  address: string;
  codAmount: number;
  suggestedZoneId: string;
  source: GroupedOrderSource;
}

export function parseCodAmountText(raw: string): number {
  const cleaned = raw.trim().toLowerCase();
  if (!cleaned) return 0;
  const kMatch = cleaned.match(/(\d+(?:[.,]\d+)?)\s*k\b/);
  if (kMatch) {
    const val = Number(kMatch[1].replace(',', '.'));
    return Number.isFinite(val) ? Math.round(val * 1000) : 0;
  }
  const digits = cleaned.replace(/[^\d]/g, '');
  if (!digits) return 0;
  const n = Number(digits);
  return Number.isFinite(n) ? Math.min(1_000_000_000, n) : 0;
}

/**
 * Fast client-side parser for pasted order lines from spreadsheets, Zalo messages, or 3rd-party apps.
 * Supports tab/pipe/semicolon-separated rows like:
 *   JT88241092 | Chị Hoa | 0978223344 | Bản Cọ | 165879
 * Or simple freeform lines containing tracking codes, VN phone numbers, COD amounts, and addresses.
 */
export function parsePastedOrdersText(
  rawText: string,
  zones: DeliveryZone[],
  fallbackZoneId: string,
): ParsedImportedOrder[] {
  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length >= 3);

  const results: ParsedImportedOrder[] = [];
  const seenCodes = new Set<string>();

  for (const line of lines) {
    const hasDelim = /[|\t;]/.test(line);
    let trackingCode = '';
    let customerName = '';
    let customerPhone = '';
    let address = '';
    let codAmount = 0;

    if (hasDelim) {
      const parts = line.split(/[|\t;]/).map((p) => p.trim()).filter(Boolean);
      const codePart = parts.find((p) => /^[A-Z0-9._-]{6,25}$/i.test(p) && !/^0\d{8,10}$/.test(p));
      if (codePart) trackingCode = normalizeTrackingCode(codePart);

      const phonePart = parts.find((p) => /^(?:\+84|0)\d{8,10}$/.test(p.replace(/[\s.-]/g, '')));
      if (phonePart) customerPhone = phonePart.replace(/[^\d]/g, '');

      const amountPart = [...parts]
        .reverse()
        .find((p) => p !== codePart && p !== phonePart && /\d/.test(p) && /(?:đ|d|vnd|k)?$/i.test(p.replace(/[.,\s]/g, '')));
      if (amountPart && /^[\d.,\s]+(?:đ|d|vnd|k)?$/i.test(amountPart)) {
        codAmount = parseCodAmountText(amountPart);
      }

      const remaining = parts.filter(
        (p) => p !== codePart && p !== phonePart && p !== amountPart,
      );
      if (remaining.length >= 2) {
        customerName = remaining[0];
        address = remaining.slice(1).join(', ');
      } else if (remaining.length === 1) {
        address = remaining[0];
      }
    } else {
      let rest = line;
      const codeMatch = rest.match(/\b((?:SPXVN|JT|GHN|VTP|VT|NJV|SPE)[A-Z0-9._-]{4,22}|\d{10,14})\b/i);
      if (codeMatch) {
        trackingCode = normalizeTrackingCode(codeMatch[1]);
        rest = rest.replace(codeMatch[0], ' ');
      }
      const phoneMatch = rest.match(/\b(0[35789][\d\s.-]{8,11})\b/);
      if (phoneMatch) {
        const digits = phoneMatch[1].replace(/\D/g, '');
        if (digits.length >= 9 && digits.length <= 11) {
          customerPhone = digits;
          rest = rest.replace(phoneMatch[0], ' ');
        }
      }
      const codMatch = rest.match(/(\d{1,3}(?:[.,]\d{3})+|\d+\s*k|\d+\s*(?:đ|vnd))\b/i);
      if (codMatch) {
        codAmount = parseCodAmountText(codMatch[1]);
        rest = rest.replace(codMatch[0], ' ');
      }
      address = rest.replace(/\s*[-–,]\s*/g, ', ').replace(/^,\s*|,\s*$/g, '').replace(/\s+/g, ' ').trim();
    }

    if (!trackingCode && !address && !customerName && !customerPhone) continue;
    if (trackingCode && seenCodes.has(trackingCode)) continue;
    if (trackingCode) seenCodes.add(trackingCode);

    const matched = matchZoneForAddress(`${address} ${customerName}`, zones);
    results.push({
      trackingCode: trackingCode || '',
      courierName: trackingCode ? detectCourierName(trackingCode) : 'Khác',
      customerName: customerName.slice(0, 100),
      customerPhone: customerPhone.slice(0, 20),
      address: address.slice(0, 180),
      codAmount,
      suggestedZoneId: matched?.id || fallbackZoneId,
      source: 'paste',
    });
  }

  return results;
}

export function formatOrdersTrackingCodesForCopy(orders: GroupedOrder[]): string {
  const seen = new Set<string>();
  const codes: string[] = [];
  for (const o of orders) {
    const code = normalizeTrackingCode(o.trackingCode);
    if (code && !seen.has(code)) {
      seen.add(code);
      codes.push(code);
    }
  }
  return codes.join('\n');
}

export function suggestNextZoneCode(zones: DeliveryZone[]): string {
  const used = new Set(zones.map((z) => z.code.toUpperCase()));
  const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  for (const ch of letters) {
    if (!used.has(ch)) return ch;
  }
  return String(zones.length + 1);
}

export function buildReturnPhotoFileName(
  trackingCode: string,
  index: number,
  takenAt: Date | string = new Date(),
): string {
  const safeCode =
    normalizeTrackingCode(trackingCode).replace(/[^A-Z0-9_-]/g, '-') || 'CHUA_CO_MA';
  const d = takenAt instanceof Date ? takenAt : new Date(takenAt);
  const valid = Number.isNaN(d.getTime()) ? new Date() : d;
  const day = String(valid.getDate()).padStart(2, '0');
  const month = String(valid.getMonth() + 1).padStart(2, '0');
  const year = valid.getFullYear();
  const h = String(valid.getHours()).padStart(2, '0');
  const m = String(valid.getMinutes()).padStart(2, '0');
  const s = String(valid.getSeconds()).padStart(2, '0');
  return `${safeCode}_${day}-${month}-${year}_${h}-${m}-${s}_anh${index + 1}.jpg`;
}

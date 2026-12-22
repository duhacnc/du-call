import {
  FIELD_LIMITS,
  type ReturnParcelRecord,
  type ReturnReason,
  type ReturnVideoCategory,
  type ScannedCodeItem,
  type ScannedCodeSource,
} from '../types';

export const RETURN_VIDEO_CATEGORY_LABELS: Record<ReturnVideoCategory, string> = {
  recovery: 'Hàng thu hồi',
  inspection: 'Hàng đồng kiểm',
};

export function resolveReturnVideoCategory(
  parcel: Pick<ReturnParcelRecord, 'videoCategory'>,
): ReturnVideoCategory {
  return parcel.videoCategory === 'inspection' ? 'inspection' : 'recovery';
}

export const RETURN_REASON_LABELS: Record<ReturnReason, string> = {
  no_answer: 'Không nghe máy',
  refused: 'Từ chối nhận',
  wrong_address: 'Sai địa chỉ',
  rescheduled: 'Khách hẹn lại',
  damaged: 'Hư hỏng / móp méo',
  other: 'Lý do khác',
};

export const RETURN_REASON_OPTIONS: ReturnReason[] = [
  'no_answer',
  'refused',
  'wrong_address',
  'rescheduled',
  'damaged',
  'other',
];

/**
 * Normalizes scanned or manually entered barcode/QR text into a clean tracking code.
 * Handles common shipping label QR payloads that embed URLs or extra whitespace.
 */
export function normalizeTrackingCode(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';

  // Extract order code from URL query strings like ?code=JT123456 or path segments
  if (/^https?:\/\//i.test(trimmed)) {
    try {
      const parsed = new URL(trimmed);
      const paramCode =
        parsed.searchParams.get('code') ||
        parsed.searchParams.get('billcode') ||
        parsed.searchParams.get('tracking') ||
        parsed.searchParams.get('order_id');
      if (paramCode) {
        return paramCode.trim().toUpperCase().replace(/[^A-Z0-9._-]/g, '').slice(0, FIELD_LIMITS.trackingCode);
      }
      const lastSeg = parsed.pathname.split('/').filter(Boolean).pop();
      if (lastSeg && lastSeg.length >= 6) {
        return lastSeg.trim().toUpperCase().replace(/[^A-Z0-9._-]/g, '').slice(0, FIELD_LIMITS.trackingCode);
      }
    } catch {
      // Fall through to plain cleanup
    }
  }

  return trimmed
    .split(/[\r\n\t]+/)[0]
    .replace(/\s+/g, '')
    .toUpperCase()
    .replace(/[^A-Z0-9._-]/g, '')
    .slice(0, FIELD_LIMITS.trackingCode);
}

/**
 * Guesses common Vietnamese express courier names from tracking code prefix.
 */
export function detectCourierName(code: string): string {
  const c = normalizeTrackingCode(code);
  if (!c) return '';
  if (c.startsWith('JT') || /^8\d{11}$/.test(c)) return 'J&T Express';
  if (c.startsWith('SPXVN') || c.startsWith('SPE')) return 'SPX Express';
  if (c.startsWith('GHN') || /^G[A-Z0-9]{7,}$/.test(c)) return 'GHN';
  if (c.startsWith('S') && c.includes('.')) return 'GHTK';
  if (c.startsWith('VT') || c.startsWith('VTP')) return 'Viettel Post';
  if (c.startsWith('EB') || c.startsWith('EM') || c.startsWith('RR')) return 'VNPost';
  if (c.startsWith('NJV') || c.startsWith('NINJA')) return 'Ninja Van';
  return 'Khác';
}

export function formatDurationSec(seconds: number): string {
  const safe = Math.max(0, Math.floor(Number.isFinite(seconds) ? seconds : 0));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 KB';
  if (bytes < 1024 * 1024) {
    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(1).replace('.', ',')} MB`;
}

export function formatWatermarkTimestamp(date: Date = new Date()): string {
  const day = String(date.getDate()).padStart(2, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const year = date.getFullYear();
  const h = String(date.getHours()).padStart(2, '0');
  const m = String(date.getMinutes()).padStart(2, '0');
  const s = String(date.getSeconds()).padStart(2, '0');
  return `${day}/${month}/${year} ${h}:${m}:${s}`;
}

export function formatDateTimeVi(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return formatWatermarkTimestamp(d);
}

export function filterReturnParcels(
  items: ReturnParcelRecord[],
  categoryFilter: ReturnVideoCategory | 'all',
  searchQuery: string,
): ReturnParcelRecord[] {
  const q = searchQuery.trim().toLowerCase();
  const digits = searchQuery.replace(/\D/g, '');
  return items.filter((item) => {
    if (categoryFilter !== 'all' && resolveReturnVideoCategory(item) !== categoryFilter) {
      return false;
    }
    if (!q) return true;
    return (
      item.trackingCode.toLowerCase().includes(q) ||
      item.customerName.toLowerCase().includes(q) ||
      item.courierName.toLowerCase().includes(q) ||
      (item.locationLabel || '').toLowerCase().includes(q) ||
      (item.fileName || '').toLowerCase().includes(q) ||
      item.note.toLowerCase().includes(q) ||
      (digits.length >= 2 && item.customerPhone.replace(/\D/g, '').includes(digits))
    );
  });
}

export function formatReturnVideoShareText(parcel: ReturnParcelRecord): string {
  const categoryLabel = RETURN_VIDEO_CATEGORY_LABELS[resolveReturnVideoCategory(parcel)];
  const lines = [
    `Video ${categoryLabel.toLowerCase()} — Mã vận đơn: ${parcel.trackingCode}`,
    `Thời gian: ${formatDateTimeVi(parcel.recordedAt)}`,
  ];
  if (parcel.courierName) lines.push(`Hãng vận chuyển: ${parcel.courierName}`);
  if (parcel.locationLabel) lines.push(`Địa điểm: ${parcel.locationLabel}`);
  if (parcel.customerName || parcel.customerPhone) {
    lines.push(
      `Khách: ${[parcel.customerName, parcel.customerPhone].filter(Boolean).join(' · ')}`,
    );
  }
  if (parcel.note) lines.push(`Ghi chú: ${parcel.note}`);
  return lines.join('\n');
}

export function validateReturnParcelInput(input: {
  trackingCode: string;
  customerName: string;
  customerPhone: string;
  note: string;
}): { valid: boolean; errors: Record<string, string> } {
  const errors: Record<string, string> = {};
  const code = normalizeTrackingCode(input.trackingCode);
  if (!code || code.length < 3) {
    errors.trackingCode = 'Vui lòng quét hoặc nhập mã vận đơn (ít nhất 3 ký tự).';
  }
  if (input.customerName.trim().length > FIELD_LIMITS.customerName) {
    errors.customerName = `Tên khách tối đa ${FIELD_LIMITS.customerName} ký tự.`;
  }
  const phoneDigits = input.customerPhone.replace(/\D/g, '');
  if (input.customerPhone.trim() && (phoneDigits.length < 9 || phoneDigits.length > 12)) {
    errors.customerPhone = 'Số điện thoại cần 9–12 chữ số.';
  }
  if (input.note.trim().length > FIELD_LIMITS.note) {
    errors.note = `Ghi chú tối đa ${FIELD_LIMITS.note} ký tự.`;
  }
  return { valid: Object.keys(errors).length === 0, errors };
}

export function pickSupportedVideoMimeType(
  isSupported: (mime: string) => boolean = (m) =>
    typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(m),
): string {
  const candidates = [
    'video/webm;codecs=vp9,opus',
    'video/webm;codecs=vp8,opus',
    'video/webm;codecs=vp8',
    'video/webm',
    'video/mp4',
  ];
  return candidates.find((mime) => isSupported(mime)) || '';
}

/**
 * Formats a safe download/archive filename as "{trackingCode}_{DD-MM-YYYY}_{HH-mm-ss}".
 */
export function buildReturnVideoFileName(
  trackingCode: string,
  recordedAt: Date | string = new Date(),
  extension?: string,
): string {
  const safeCode =
    normalizeTrackingCode(trackingCode).replace(/[^A-Z0-9_-]/g, '-') || 'CHUA_CO_MA';
  const dateObj = recordedAt instanceof Date ? recordedAt : new Date(recordedAt);
  const validDate = Number.isNaN(dateObj.getTime()) ? new Date() : dateObj;

  const day = String(validDate.getDate()).padStart(2, '0');
  const month = String(validDate.getMonth() + 1).padStart(2, '0');
  const year = validDate.getFullYear();
  const h = String(validDate.getHours()).padStart(2, '0');
  const m = String(validDate.getMinutes()).padStart(2, '0');
  const s = String(validDate.getSeconds()).padStart(2, '0');

  const base = `${safeCode}_${day}-${month}-${year}_${h}-${m}-${s}`.slice(
    0,
    FIELD_LIMITS.fileName - 6,
  );
  if (!extension) return base;
  const cleanExt = extension.replace(/^\.+/, '').toLowerCase() || 'webm';
  return `${base}.${cleanExt}`;
}

export function formatCoordinatesLabel(lat: number, lng: number): string {
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return '';
  return `${lat.toFixed(5)}, ${lng.toFixed(5)}`;
}

export const SCANNED_SOURCE_LABELS: Record<ScannedCodeSource, string> = {
  barcode: 'Mã vạch',
  qr: 'QR',
  handwritten: 'Viết tay',
  manual: 'Nhập tay',
};

export function appendUniqueScannedCode(
  list: ScannedCodeItem[],
  rawCode: string,
  source: ScannedCodeSource = 'barcode',
  scannedAt: string = new Date().toISOString(),
): {
  added: boolean;
  duplicate: boolean;
  code: string;
  item?: ScannedCodeItem;
  nextList: ScannedCodeItem[];
} {
  const code = normalizeTrackingCode(rawCode);
  if (!code || code.length < 3) {
    return { added: false, duplicate: false, code: '', nextList: list };
  }
  const exists = list.some((entry) => entry.code.toUpperCase() === code.toUpperCase());
  if (exists) {
    return { added: false, duplicate: true, code, nextList: list };
  }
  const item: ScannedCodeItem = {
    code,
    courierName: detectCourierName(code),
    source,
    scannedAt,
  };
  return { added: true, duplicate: false, code, item, nextList: [item, ...list] };
}

export function removeScannedCode(
  list: ScannedCodeItem[],
  code: string,
): ScannedCodeItem[] {
  const target = normalizeTrackingCode(code);
  return list.filter((entry) => entry.code.toUpperCase() !== target.toUpperCase());
}

export function formatScannedBatchForCopy(list: ScannedCodeItem[]): string {
  return list.map((item) => item.code).join('\n');
}

export interface OcrCodeCandidate {
  code: string;
  source?: string;
  confidence?: 'high' | 'medium' | 'low';
  alternatives?: string[];
}

/**
 * Normalizes, deduplicates, and ranks OCR tracking codes (digits-only, letters-only, or alphanumeric),
 * prioritizing handwritten ink codes and higher confidence readings.
 */
export function rankAndDedupeOcrCodes(candidates: OcrCodeCandidate[]): Array<{
  code: string;
  source: string;
  confidence: 'high' | 'medium' | 'low';
  alternatives: string[];
}> {
  const confScore = (c?: string) => (c === 'high' ? 3 : c === 'medium' ? 2 : 1);
  const srcScore = (s?: string) => (s === 'handwritten' ? 2 : 1);

  const sorted = [...candidates].sort((a, b) => {
    const scoreDiff =
      confScore(b.confidence) * 10 +
      srcScore(b.source) -
      (confScore(a.confidence) * 10 + srcScore(a.source));
    return scoreDiff;
  });

  const seen = new Set<string>();
  const out: Array<{
    code: string;
    source: string;
    confidence: 'high' | 'medium' | 'low';
    alternatives: string[];
  }> = [];

  for (const item of sorted) {
    const code = normalizeTrackingCode(item.code || '');
    if (!code || code.length < 3 || seen.has(code)) continue;
    seen.add(code);
    const alts: string[] = [];
    for (const rawAlt of item.alternatives || []) {
      const alt = normalizeTrackingCode(rawAlt);
      if (alt && alt.length >= 3 && alt !== code && !alts.includes(alt)) {
        alts.push(alt);
      }
      if (alts.length >= 3) break;
    }
    const conf =
      item.confidence === 'high' || item.confidence === 'medium' || item.confidence === 'low'
        ? item.confidence
        : 'medium';
    out.push({
      code,
      source: item.source || 'handwritten',
      confidence: conf,
      alternatives: alts,
    });
  }

  return out;
}


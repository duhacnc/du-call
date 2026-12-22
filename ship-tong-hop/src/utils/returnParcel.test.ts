import test from 'node:test';
import assert from 'node:assert/strict';
import {
  appendUniqueScannedCode,
  buildReturnVideoFileName,
  detectCourierName,
  filterReturnParcels,
  formatCoordinatesLabel,
  formatDurationSec,
  formatFileSize,
  formatReturnVideoShareText,
  formatScannedBatchForCopy,
  formatWatermarkTimestamp,
  normalizeTrackingCode,
  pickSupportedVideoMimeType,
  rankAndDedupeOcrCodes,
  removeScannedCode,
  resolveReturnVideoCategory,
  validateReturnParcelInput,
} from './returnParcel';
import type { ReturnParcelRecord, ScannedCodeItem } from '../types';

const sampleReturns: ReturnParcelRecord[] = [
  {
    id: 'r1',
    ownerId: 'local',
    trackingCode: 'JT88241092',
    courierName: 'J&T Express',
    customerName: 'Chị Lan',
    customerPhone: '0912345678',
    videoCategory: 'recovery',
    reason: 'no_answer',
    note: 'Gọi 3 lần không nghe máy',
    durationSec: 24,
    videoSizeBytes: 1_850_000,
    videoMimeType: 'video/webm',
    hasLocalVideo: false,
    locationLabel: '125 Lê Văn Sỹ, Q.3, TP.HCM',
    fileName: 'JT88241092_21-12-2026_08-30-00',
    recordedAt: '2026-12-21T08:30:00.000Z',
    createdAt: '2026-12-21T08:30:00.000Z',
  },
  {
    id: 'r2',
    ownerId: 'local',
    trackingCode: 'SPXVN05912345',
    courierName: 'SPX Express',
    customerName: 'Anh Huy',
    customerPhone: '0987654321',
    videoCategory: 'inspection',
    reason: 'refused',
    note: 'Khách báo không đặt hàng',
    durationSec: 18,
    videoSizeBytes: 920_000,
    videoMimeType: 'video/webm',
    hasLocalVideo: false,
    locationLabel: '42 Phan Đăng Lưu, Phú Nhuận',
    fileName: 'SPXVN05912345_20-12-2026_15-10-00',
    recordedAt: '2026-12-20T15:10:00.000Z',
    createdAt: '2026-12-20T15:10:00.000Z',
  },
];

test('normalizes plain and URL-based tracking codes cleanly', () => {
  assert.equal(normalizeTrackingCode(' jt 8824-1092 \n extra '), 'JT8824-1092');
  assert.equal(
    normalizeTrackingCode('https://jtexpress.vn/track?billcode=jt88991122'),
    'JT88991122',
  );
  assert.equal(
    normalizeTrackingCode('https://spx.vn/SPXVN099887766'),
    'SPXVN099887766',
  );
  assert.equal(normalizeTrackingCode('   '), '');
});

test('detects common Vietnamese courier names from tracking prefix', () => {
  assert.equal(detectCourierName('JT88241092'), 'J&T Express');
  assert.equal(detectCourierName('802123456789'), 'J&T Express');
  assert.equal(detectCourierName('SPXVN05912345'), 'SPX Express');
  assert.equal(detectCourierName('GHN99881122'), 'GHN');
  assert.equal(detectCourierName('S12345.HN1.9999'), 'GHTK');
  assert.equal(detectCourierName('VTP123456'), 'Viettel Post');
  assert.equal(detectCourierName('ABC123'), 'Khác');
});

test('formats video duration, file size, and watermark timestamp', () => {
  assert.equal(formatDurationSec(0), '00:00');
  assert.equal(formatDurationSec(75), '01:15');
  assert.equal(formatFileSize(512_000), '500 KB');
  assert.equal(formatFileSize(2_621_440), '2,5 MB');
  assert.equal(
    formatWatermarkTimestamp(new Date(2026, 11, 21, 9, 5, 7)),
    '21/12/2026 09:05:07',
  );
});

test('builds return video filenames as {trackingCode}_{date}_{time}', () => {
  const dt = new Date(2026, 11, 21, 9, 5, 7);
  assert.equal(
    buildReturnVideoFileName('jt 88241092', dt),
    'JT88241092_21-12-2026_09-05-07',
  );
  assert.equal(
    buildReturnVideoFileName('SPXVN05912345', dt, 'mp4'),
    'SPXVN05912345_21-12-2026_09-05-07.mp4',
  );
  assert.equal(
    buildReturnVideoFileName('S123.HN1.9', dt, '.webm'),
    'S123-HN1-9_21-12-2026_09-05-07.webm',
  );
  assert.equal(formatCoordinatesLabel(10.776889, 106.700806), '10.77689, 106.70081');
});

test('deduplicates, removes, and formats continuous batch scanned codes', () => {
  let list: ScannedCodeItem[] = [];
  const first = appendUniqueScannedCode(list, 'jt88241092', 'barcode', '2026-12-21T08:00:00Z');
  assert.equal(first.added, true);
  assert.equal(first.duplicate, false);
  list = first.nextList;

  const dup = appendUniqueScannedCode(list, ' JT 88241092 ', 'qr', '2026-12-21T08:00:05Z');
  assert.equal(dup.added, false);
  assert.equal(dup.duplicate, true);
  assert.equal(dup.nextList.length, 1);

  const second = appendUniqueScannedCode(list, 'SPXVN05912345', 'handwritten', '2026-12-21T08:00:10Z');
  assert.equal(second.added, true);
  list = second.nextList;

  assert.equal(formatScannedBatchForCopy(list), 'SPXVN05912345\nJT88241092');
  const afterRemove = removeScannedCode(list, 'jt88241092');
  assert.equal(afterRemove.length, 1);
  assert.equal(afterRemove[0].code, 'SPXVN05912345');
});

test('filters return parcels by video category, location, and search query', () => {
  assert.equal(resolveReturnVideoCategory({}), 'recovery');
  assert.equal(resolveReturnVideoCategory(sampleReturns[1]), 'inspection');
  assert.equal(filterReturnParcels(sampleReturns, 'all', '').length, 2);
  assert.equal(filterReturnParcels(sampleReturns, 'recovery', '').length, 1);
  assert.equal(filterReturnParcels(sampleReturns, 'inspection', '').length, 1);
  assert.equal(filterReturnParcels(sampleReturns, 'all', 'SPXVN').length, 1);
  assert.equal(filterReturnParcels(sampleReturns, 'all', 'Lê Văn Sỹ').length, 1);
  assert.equal(filterReturnParcels(sampleReturns, 'recovery', 'SPXVN').length, 0);

  const shareText = formatReturnVideoShareText(sampleReturns[1]);
  assert.ok(shareText.includes('hàng đồng kiểm'));
  assert.ok(shareText.includes('SPXVN05912345'));
  assert.ok(shareText.includes('42 Phan Đăng Lưu, Phú Nhuận'));
});

test('validates return parcel input strictly', () => {
  const bad = validateReturnParcelInput({
    trackingCode: 'a',
    customerName: '',
    customerPhone: '123',
    note: '',
  });
  assert.equal(bad.valid, false);
  assert.ok(bad.errors.trackingCode);
  assert.ok(bad.errors.customerPhone);

  const ok = validateReturnParcelInput({
    trackingCode: 'JT88241092',
    customerName: 'Chị Lan',
    customerPhone: '0912345678',
    note: 'Không nghe máy',
  });
  assert.equal(ok.valid, true);
});

test('picks best supported MediaRecorder MIME type', () => {
  assert.equal(
    pickSupportedVideoMimeType((m) => m === 'video/mp4'),
    'video/mp4',
  );
  assert.equal(
    pickSupportedVideoMimeType((m) => m.startsWith('video/webm')),
    'video/webm;codecs=vp9,opus',
  );
  assert.equal(pickSupportedVideoMimeType(() => false), '');
});

test('ranks and deduplicates handwritten ink OCR codes across numeric, alpha, and alphanumeric formats', () => {
  const ranked = rankAndDedupeOcrCodes([
    { code: 'ab', source: 'handwritten', confidence: 'high' }, // too short (< 3 chars), dropped
    { code: '123456', source: 'printed', confidence: 'medium' },
    { code: 'JT88B0', source: 'handwritten', confidence: 'high', alternatives: ['JT8880', 'JT88BO', 'jt88b0', 'JT888O', 'EXTRA'] },
    { code: 'jt 88b0', source: 'printed', confidence: 'low' }, // duplicate
    { code: 'ABCDEF', source: 'handwritten', confidence: 'medium' },
    { code: '908', source: 'handwritten', confidence: 'low' },
  ]);

  assert.equal(ranked.length, 4);
  assert.equal(ranked[0].code, 'JT88B0');
  assert.equal(ranked[0].source, 'handwritten');
  assert.equal(ranked[0].confidence, 'high');
  assert.deepEqual(ranked[0].alternatives, ['JT8880', 'JT88BO', 'JT888O']);

  // Medium confidence handwritten ranks above medium confidence printed
  assert.equal(ranked[1].code, 'ABCDEF');
  assert.equal(ranked[2].code, '123456');
  // 3-char digits-only code accepted
  assert.equal(ranked[3].code, '908');
});


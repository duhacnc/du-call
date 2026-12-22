import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildReturnPhotoFileName,
  buildZoneSummaries,
  formatCompactVnd,
  formatOrdersTrackingCodesForCopy,
  formatVietnameseHeaderDate,
  formatZoneStatusLine,
  matchZoneForAddress,
  parseCodAmountText,
  parsePastedOrdersText,
  suggestNextZoneCode,
} from './orderGrouping';
import type { DeliveryZone, GroupedOrder } from '../types';

const zones: DeliveryZone[] = [
  { id: 'z_b', ownerId: 'local', code: 'B', name: 'Đồng Đình', keywords: ['đồng đình', 'dong dinh'], sortOrder: 1, createdAt: '2026-12-20T00:00:00Z' },
  { id: 'z_c', ownerId: 'local', code: 'C', name: 'Bản Cọ', keywords: ['bản cọ', 'ban co'], sortOrder: 2, createdAt: '2026-12-20T00:00:00Z' },
  { id: 'z_d', ownerId: 'local', code: 'D', name: 'Trung Tâm', keywords: ['trung tâm', 'tổ 1'], sortOrder: 3, createdAt: '2026-12-20T00:00:00Z' },
];

const orders: GroupedOrder[] = [
  {
    id: 'o1', ownerId: 'local', zoneId: 'z_b', orderDate: '2026-12-20',
    trackingCode: 'JT1', courierName: 'J&T Express', customerName: 'A', customerPhone: '0911111111',
    address: 'Đồng Đình', codAmount: 100000, status: 'delivered', source: 'manual', note: '', createdAt: '2026-12-20T01:00:00Z',
  },
  {
    id: 'o2', ownerId: 'local', zoneId: 'z_c', orderDate: '2026-12-20',
    trackingCode: 'JT2', courierName: 'J&T Express', customerName: 'B', customerPhone: '0922222222',
    address: 'Bản Cọ', codAmount: 280879, status: 'pending', source: 'manual', note: '', createdAt: '2026-12-20T02:00:00Z',
  },
  {
    id: 'o3', ownerId: 'local', zoneId: 'z_d', orderDate: '2026-12-20',
    trackingCode: 'JT3', courierName: 'J&T Express', customerName: 'C', customerPhone: '0933333333',
    address: 'Trung Tâm', codAmount: 120000, status: 'delivered', source: 'manual', note: '', createdAt: '2026-12-20T03:00:00Z',
  },
  {
    id: 'o4', ownerId: 'local', zoneId: 'z_d', orderDate: '2026-12-20',
    trackingCode: 'JT4', courierName: 'J&T Express', customerName: 'D', customerPhone: '0944444444',
    address: 'Tổ 1 Trung Tâm', codAmount: 555782, status: 'pending', source: 'manual', note: '', createdAt: '2026-12-20T04:00:00Z',
  },
];

test('matches zones by Vietnamese accent-insensitive keywords and suggested name', () => {
  assert.equal(matchZoneForAddress('Số 12 thôn ban co', zones)?.id, 'z_c');
  assert.equal(matchZoneForAddress('Ngõ 4 To 1', zones)?.id, 'z_d');
  assert.equal(matchZoneForAddress('không rõ địa chỉ', zones, 'Đồng Đình')?.id, 'z_b');
  assert.equal(matchZoneForAddress('ở nơi khác', zones), null);
});

test('builds zone summaries, active zone pointer, and status lines accurately', () => {
  const res = buildZoneSummaries(zones, orders);
  assert.equal(res.activeZoneId, 'z_c');
  assert.equal(res.totalPending, 2);
  assert.equal(res.totalOrders, 4);
  assert.equal(res.totalRemainingCod, 280879 + 555782);

  assert.equal(res.summaries[0].isComplete, true);
  assert.equal(formatZoneStatusLine(res.summaries[0]), 'Xong khu này');
  assert.equal(formatZoneStatusLine(res.summaries[1]), 'Chưa giao đơn nào · còn thu 280.879đ');
  assert.equal(formatZoneStatusLine(res.summaries[2]), '1 đã giao · còn thu 555.782đ');
});

test('parses pasted delimited and freeform Vietnamese delivery order lines', () => {
  const raw = [
    'JT88241092 | Chị Hoa | 0978223344 | Bản Cọ | 280.879đ',
    'SPXVN05922410 0912345678 Tổ 1 Trung Tâm 150k',
    'JT88241092 | Trùng mã | 0978223344 | Bản Cọ | 100000',
  ].join('\n');

  const parsed = parsePastedOrdersText(raw, zones, 'z_b');
  assert.equal(parsed.length, 2);
  assert.equal(parsed[0].trackingCode, 'JT88241092');
  assert.equal(parsed[0].suggestedZoneId, 'z_c');
  assert.equal(parsed[0].codAmount, 280879);
  assert.equal(parsed[0].customerName, 'Chị Hoa');
  assert.equal(parsed[1].trackingCode, 'SPXVN05922410');
  assert.equal(parsed[1].suggestedZoneId, 'z_d');
  assert.equal(parsed[1].codAmount, 150000);
});

test('formats COD amounts, tracking copy lists, dates, next zone codes, and return photo names', () => {
  assert.equal(parseCodAmountText('280.879đ'), 280879);
  assert.equal(parseCodAmountText('150k'), 150000);
  assert.equal(formatCompactVnd(555782), '555.782đ');
  assert.equal(formatOrdersTrackingCodesForCopy(orders), 'JT1\nJT2\nJT3\nJT4');
  assert.equal(formatVietnameseHeaderDate(new Date(2026, 11, 20)), 'Chủ nhật, 20/12');
  assert.equal(suggestNextZoneCode(zones), 'A');
  assert.equal(
    buildReturnPhotoFileName('jt 88241092', 0, new Date(2026, 11, 21, 19, 15, 3)),
    'JT88241092_21-12-2026_19-15-03_anh1.jpg',
  );
});

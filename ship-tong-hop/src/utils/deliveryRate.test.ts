import test from 'node:test';
import assert from 'node:assert/strict';
import { formatPercent, monthStats, removeDay, upsertDay, type DeliveryDay } from './deliveryRate.ts';

test('cần thêm 25 đơn liên tiếp như mẫu', () => {
  const days: DeliveryDay[] = [{ date: '2026-12-18', total: 1705, delivered: 1532, issues: 175 }];
  const s = monthStats(days, '2026-12');
  assert.equal(s.neededToTarget, 25);
  assert.equal(formatPercent(s.rate), '89,8%');
  // thêm đúng 25 đơn thì đạt >= 90%
  assert.ok((1532 + 25) / (1705 + 25) >= 0.9);
  assert.ok((1532 + 24) / (1705 + 24) < 0.9);
});

test('đã đạt thì không cần thêm', () => {
  const s = monthStats([{ date: '2026-12-01', total: 10, delivered: 10, issues: 0 }], '2026-12');
  assert.equal(s.neededToTarget, 0);
  assert.equal(formatPercent(s.rate), '100,0%');
});

test('cộng dồn nhiều ngày, chỉ trong tháng', () => {
  const days: DeliveryDay[] = [
    { date: '2026-11-30', total: 100, delivered: 10, issues: 0 },
    { date: '2026-12-01', total: 50, delivered: 45, issues: 2 },
    { date: '2026-12-02', total: 50, delivered: 40, issues: 1 },
  ];
  const s = monthStats(days, '2026-12');
  assert.equal(s.total, 100);
  assert.equal(s.delivered, 85);
  assert.equal(s.issues, 3);
  assert.equal(s.dayCount, 2);
});

test('lưu đè và xóa ngày', () => {
  let d: DeliveryDay[] = [];
  d = upsertDay(d, { date: '2026-12-02', total: 5, delivered: 4, issues: 0 });
  d = upsertDay(d, { date: '2026-12-02', total: 6, delivered: 5, issues: 0 });
  assert.equal(d.length, 1);
  assert.equal(d[0].total, 6);
  assert.equal(removeDay(d, '2026-12-02').length, 0);
});

test('chưa có đơn thì không có tỷ lệ', () => {
  assert.equal(formatPercent(monthStats([], '2026-12').rate), '--');
});

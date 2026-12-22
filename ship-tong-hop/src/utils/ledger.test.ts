import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_ZALO_TEMPLATES,
  aggregateCustomers,
  allocateGroupPayment,
  buildZaloLink,
  calculateCodReconciliation,
  computeRemaining,
  debtsToCsv,
  deriveDebtStatus,
  filterDebts,
  formatVnd,
  getDaysOverdue,
  groupDebtsByCustomer,
  isDebtOverdue,
  normalizeVnPhone,
  parseCurrencyInput,
  renderZaloReminderMessage,
  validateDebtForm,
} from './ledger';
import { buildVietQrPayload, crc16Ccitt, stripVietnameseDiacritics } from './vietqr';
import type { DebtRecord, UserSettings } from '../types';

const sampleSettings: UserSettings = {
  ownerId: 'demo',
  shipperName: 'Minh Quân',
  shipperPhone: '0909123456',
  bankBin: '970422',
  bankName: 'MBBank',
  accountNumber: '0909123456',
  accountName: 'NGUYEN MINH QUAN',
  zaloGentleTemplate: DEFAULT_ZALO_TEMPLATES.gentle,
  zaloRemindTemplate: DEFAULT_ZALO_TEMPLATES.remind,
  zaloOverdueTemplate: DEFAULT_ZALO_TEMPLATES.overdue,
  updatedAt: '2026-12-21T00:00:00.000Z',
};

const sampleDebts: DebtRecord[] = [
  {
    id: 'd1',
    ownerId: 'demo',
    customerName: 'Chị Lan Tiệm Tạp Hóa',
    customerPhone: '0912345678',
    address: '125 Lê Văn Sỹ, Q.3',
    trackingCode: 'JT880112',
    itemName: 'Thùng sữa tươi Vinamilk 12 hộp',
    amount: 320000,
    paidAmount: 0,
    debtType: 'cod',
    status: 'unpaid',
    dueDate: '2026-12-18',
    note: 'Khách hẹn tối chuyển khoản',
    createdAt: '2026-12-17T08:00:00.000Z',
    updatedAt: '2026-12-17T08:00:00.000Z',
  },
  {
    id: 'd2',
    ownerId: 'demo',
    customerName: 'Chị Lan Tiệm Tạp Hóa',
    customerPhone: '+84 912 345 678',
    address: '125 Lê Văn Sỹ, Q.3',
    trackingCode: 'JT880145',
    amount: 180000,
    paidAmount: 80000,
    debtType: 'ship',
    status: 'partial',
    dueDate: '2026-12-22',
    note: 'Đã đưa trước 80k tiền mặt',
    createdAt: '2026-12-19T10:00:00.000Z',
    updatedAt: '2026-12-20T09:00:00.000Z',
  },
  {
    id: 'd3',
    ownerId: 'demo',
    customerName: 'Anh Hoàng Sửa Xe',
    customerPhone: '0987654321',
    address: '42 Phan Đăng Lưu, Phú Nhuận',
    trackingCode: 'JT880199',
    amount: 150000,
    paidAmount: 150000,
    debtType: 'advance',
    status: 'paid',
    dueDate: '2026-12-15',
    note: 'Đã chuyển đủ',
    createdAt: '2026-12-14T08:00:00.000Z',
    updatedAt: '2026-12-15T12:00:00.000Z',
  },
];

test('formats and parses VND currency values safely', () => {
  assert.equal(formatVnd(320000), '320.000 ₫');
  assert.equal(parseCurrencyInput('1.250.000 ₫'), 1250000);
  assert.equal(parseCurrencyInput(''), 0);
});

test('normalizes Vietnamese phone numbers and builds Zalo links', () => {
  assert.equal(normalizeVnPhone('+84 912 345 678'), '0912345678');
  assert.equal(buildZaloLink('0912 345 678'), 'https://zalo.me/0912345678');
  assert.equal(buildZaloLink('123'), '');
});

test('derives debt status and remaining balance accurately', () => {
  assert.equal(deriveDebtStatus(200000, 0), 'unpaid');
  assert.equal(deriveDebtStatus(200000, 50000), 'partial');
  assert.equal(deriveDebtStatus(200000, 200000), 'paid');
  assert.equal(computeRemaining({ amount: 180000, paidAmount: 80000 }), 100000);
  assert.equal(computeRemaining({ amount: 100000, paidAmount: 120000 }), 0);
});

test('detects overdue debts and counts days overdue', () => {
  assert.equal(isDebtOverdue(sampleDebts[0], '2026-12-21'), true);
  assert.equal(isDebtOverdue(sampleDebts[1], '2026-12-21'), false);
  assert.equal(isDebtOverdue(sampleDebts[2], '2026-12-21'), false);
  assert.equal(getDaysOverdue('2026-12-18', '2026-12-21'), 3);
});

test('filters debts by status tab and search query', () => {
  assert.equal(filterDebts(sampleDebts, 'active', '', '2026-12-21').length, 2);
  assert.equal(filterDebts(sampleDebts, 'overdue', '', '2026-12-21').length, 1);
  assert.equal(filterDebts(sampleDebts, 'paid', '', '2026-12-21').length, 1);
  assert.equal(filterDebts(sampleDebts, 'all', '0912345', '2026-12-21').length, 2);
  assert.equal(filterDebts(sampleDebts, 'all', 'JT880199', '2026-12-21').length, 1);
  assert.equal(filterDebts(sampleDebts, 'all', 'Vinamilk', '2026-12-21').length, 1);
});

test('aggregates multiple orders for the same customer phone', () => {
  const grouped = aggregateCustomers(sampleDebts, '2026-12-21');
  assert.equal(grouped.length, 2);
  assert.equal(grouped[0].customerName, 'Chị Lan Tiệm Tạp Hóa');
  assert.equal(grouped[0].totalRemaining, 420000);
  assert.equal(grouped[0].activeOrderCount, 2);
  assert.equal(grouped[0].overdueOrderCount, 1);
});

test('calculates daily COD settlement reconciliation accurately', () => {
  const balanced = calculateCodReconciliation({
    totalCodDue: 2500000,
    cashCollected: 1200000,
    transferCollected: 800000,
    debtOffset: 420000,
    expenses: 80000,
  });
  assert.equal(balanced.cashToRemit, 1200000);
  assert.equal(balanced.difference, 0);

  const short = calculateCodReconciliation({
    totalCodDue: 2500000,
    cashCollected: 1100000,
    transferCollected: 800000,
    debtOffset: 420000,
    expenses: 80000,
  });
  assert.equal(short.difference, -100000);
});

test('renders Zalo reminder message with VietQR bank details', () => {
  const msg = renderZaloReminderMessage({
    tone: 'overdue',
    settings: sampleSettings,
    customerName: 'Chị Lan',
    remainingAmount: 420000,
    debts: [sampleDebts[0], sampleDebts[1]],
    dueDate: '2026-12-18',
  });
  assert.match(msg, /Chị Lan/);
  assert.match(msg, /420\.000 ₫/);
  assert.match(msg, /18\/12\/2026/);
  assert.match(msg, /MBBank/);
});

test('validates debt form and rejects empty/invalid inputs', () => {
  const bad = validateDebtForm({
    customerName: '   ',
    customerPhone: '123',
    address: '',
    trackingCode: '',
    amount: 0,
    note: '',
  });
  assert.equal(bad.valid, false);
  assert.ok(bad.errors.customerName);
  assert.ok(bad.errors.customerPhone);
  assert.ok(bad.errors.amount);

  const good = validateDebtForm({
    customerName: 'Anh Tuấn',
    customerPhone: '0901234567',
    address: 'Q.1',
    trackingCode: 'JT123456',
    itemName: 'Combo 2 áo thun cotton',
    amount: 250000,
    note: '',
  });
  assert.equal(good.valid, true);

  const longItemName = validateDebtForm({
    customerName: 'Anh Tuấn',
    customerPhone: '0901234567',
    address: 'Q.1',
    trackingCode: 'JT123456',
    itemName: 'A'.repeat(121),
    amount: 250000,
    note: '',
  });
  assert.equal(longItemName.valid, false);
  assert.ok(longItemName.errors.itemName);
});

test('generates valid EMVCo VietQR payload with matching CRC16', () => {
  const payload = buildVietQrPayload({
    bankBin: '970422',
    accountNumber: '0909123456',
    amount: 420000,
    purpose: 'Tra no don JT880112',
  });
  assert.ok(payload.startsWith('00020101021238'));
  assert.ok(payload.includes('A000000727'));
  assert.ok(payload.includes('970422'));
  assert.ok(payload.includes('5303704'));
  assert.ok(payload.includes('5406420000'));
  const withoutCrc = payload.slice(0, -4);
  const crc = payload.slice(-4);
  assert.equal(crc, crc16Ccitt(withoutCrc));
  assert.equal(stripVietnameseDiacritics('Trả nợ chị Lan'), 'Tra no chi Lan');
});

test('neutralizes spreadsheet formula prefixes in CSV export', () => {
  const csv = debtsToCsv([
    {
      ...sampleDebts[0],
      customerName: '=CMD()',
    },
  ]);
  assert.ok(csv.includes('"\'=CMD()"'));
  assert.ok(csv.includes('"Tên đơn hàng"'));
  assert.ok(csv.includes('"Thùng sữa tươi Vinamilk 12 hộp"'));
});

test('groups debts strictly when BOTH customer name and phone match', () => {
  const debtsWithDiffNameSamePhone: DebtRecord[] = [
    ...sampleDebts,
    {
      ...sampleDebts[0],
      id: 'd4',
      customerName: 'Anh Nam (cùng số)',
      trackingCode: 'JT999888',
      amount: 90000,
      paidAmount: 0,
      status: 'unpaid',
    },
    {
      ...sampleDebts[0],
      id: 'd5',
      customerName: '  chị lan   tiệm tạp hóa ',
      customerPhone: '0912345678',
      trackingCode: 'JT999777',
      amount: 50000,
      paidAmount: 0,
      status: 'unpaid',
    },
  ];

  const grouped = groupDebtsByCustomer(debtsWithDiffNameSamePhone, '2026-12-21');
  assert.equal(grouped.length, 3);
  const chiLan = grouped.find((g) => g.customerName.includes('Chị Lan'));
  assert.ok(chiLan);
  assert.equal(chiLan.totalOrderCount, 3);
  assert.equal(chiLan.totalRemaining, 470000);
  // Different name with same phone must remain a separate group
  const anhNam = grouped.find((g) => g.customerName.includes('Anh Nam'));
  assert.ok(anhNam);
  assert.equal(anhNam.totalOrderCount, 1);
});

test('allocates full and partial payments oldest-first across grouped orders', () => {
  const activeOrders = [sampleDebts[1], sampleDebts[0]]; // d2 due 12/22 (rem 100k), d1 due 12/18 (rem 320k)

  // Partial payment 200k should apply to d1 (older dueDate) first, leaving 120k on d1 + 100k on d2 = 220k
  const partial = allocateGroupPayment(activeOrders, 200000);
  assert.equal(partial.totalRemainingBefore, 420000);
  assert.equal(partial.totalApplied, 200000);
  assert.equal(partial.totalRemainingAfter, 220000);
  assert.equal(partial.allocations.length, 1);
  assert.equal(partial.allocations[0].debt.id, 'd1');
  assert.equal(partial.allocations[0].nextRemaining, 120000);
  assert.equal(partial.allocations[0].nextStatus, 'partial');

  // Partial payment 350k clears d1 (320k) completely and takes 30k from d2 (leaving 70k)
  const spill = allocateGroupPayment(activeOrders, 350000);
  assert.equal(spill.totalApplied, 350000);
  assert.equal(spill.totalRemainingAfter, 70000);
  assert.equal(spill.allocations.length, 2);
  assert.equal(spill.allocations[0].debt.id, 'd1');
  assert.equal(spill.allocations[0].nextStatus, 'paid');
  assert.equal(spill.allocations[1].debt.id, 'd2');
  assert.equal(spill.allocations[1].nextRemaining, 70000);
  assert.equal(spill.allocations[1].nextStatus, 'partial');

  // Full payment clears all active orders
  const full = allocateGroupPayment(activeOrders, 420000);
  assert.equal(full.totalApplied, 420000);
  assert.equal(full.totalRemainingAfter, 0);
  assert.ok(full.allocations.every((a) => a.nextStatus === 'paid'));
});

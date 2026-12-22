import { DEFAULT_ZALO_TEMPLATES, getTodayIso } from '../utils/ledger';
import type { CodShift, DebtRecord, UserSettings } from '../types';

function offsetDateIso(daysOffset: number): string {
  const d = new Date();
  d.setDate(d.getDate() + daysOffset);
  return getTodayIso(d);
}

export function createDefaultSettings(ownerId = 'local'): UserSettings {
  return {
    ownerId,
    shipperName: 'Nguyễn Minh Quân',
    shipperPhone: '0909 456 789',
    bankBin: '970422',
    bankName: 'MBBank',
    accountNumber: '0909456789',
    accountName: 'NGUYEN MINH QUAN',
    zaloGentleTemplate: DEFAULT_ZALO_TEMPLATES.gentle,
    zaloRemindTemplate: DEFAULT_ZALO_TEMPLATES.remind,
    zaloOverdueTemplate: DEFAULT_ZALO_TEMPLATES.overdue,
    updatedAt: new Date().toISOString(),
  };
}

export function createSeedDebts(ownerId = 'local'): DebtRecord[] {
  const dMinus4 = `${offsetDateIso(-4)}T09:15:00.000Z`;
  const dMinus3 = `${offsetDateIso(-3)}T14:20:00.000Z`;
  const dMinus1 = `${offsetDateIso(-1)}T16:40:00.000Z`;
  const todayMorning = `${offsetDateIso(0)}T08:30:00.000Z`;

  return [
    {
      id: 'seed_debt_1',
      ownerId,
      customerName: 'Chị Lan — Tạp hóa Cô Lan',
      customerPhone: '0912345678',
      address: '125 Lê Văn Sỹ, Phường 13, Q.3',
      trackingCode: 'JT88241092',
      itemName: 'Thùng sữa tươi Vinamilk 12 hộp',
      amount: 450000,
      paidAmount: 0,
      debtType: 'cod',
      status: 'unpaid',
      dueDate: offsetDateIso(-2),
      note: 'Nhận giúp hàng xóm, hẹn cuối ngày chuyển khoản.',
      createdAt: dMinus4,
      updatedAt: dMinus4,
      payments: [],
    },
    {
      id: 'seed_debt_2',
      ownerId,
      customerName: 'Chị Lan — Tạp hóa Cô Lan',
      customerPhone: '0912345678',
      address: '125 Lê Văn Sỹ, Phường 13, Q.3',
      trackingCode: 'JT88245518',
      itemName: 'Áo khoác gió nam size L',
      amount: 210000,
      paidAmount: 100000,
      debtType: 'cod',
      status: 'partial',
      dueDate: offsetDateIso(1),
      note: 'Đã đưa trước 100k tiền mặt, còn 110k gửi kèm đơn sau.',
      createdAt: dMinus1,
      updatedAt: todayMorning,
      payments: [
        {
          id: 'seed_pay_1',
          ownerId,
          debtId: 'seed_debt_2',
          amount: 100000,
          method: 'cash',
          note: 'Thu tại quầy',
          createdAt: todayMorning,
        },
      ],
    },
    {
      id: 'seed_debt_3',
      ownerId,
      customerName: 'Anh Huy — Tiệm Sửa Xe',
      customerPhone: '0987654321',
      address: '42 Phan Đăng Lưu, Phú Nhuận',
      trackingCode: 'JT88239811',
      itemName: 'Bộ má phanh trước Wave RSX',
      amount: 320000,
      paidAmount: 0,
      debtType: 'advance',
      status: 'unpaid',
      dueDate: offsetDateIso(-1),
      note: 'Ứng trước tiền phụ tùng giúp anh Huy.',
      createdAt: dMinus3,
      updatedAt: dMinus3,
      payments: [],
    },
    {
      id: 'seed_debt_4',
      ownerId,
      customerName: 'Trà Sữa Mây Nhỏ',
      customerPhone: '0938112233',
      address: '88 Nguyễn Đình Chiểu, Q.1',
      trackingCode: 'JT88250104',
      itemName: 'Phí giao 5 đơn nội quận',
      amount: 165000,
      paidAmount: 0,
      debtType: 'ship',
      status: 'unpaid',
      dueDate: offsetDateIso(0),
      note: 'Phí giao 5 đơn nội quận trong sáng.',
      createdAt: todayMorning,
      updatedAt: todayMorning,
      payments: [],
    },
    {
      id: 'seed_debt_5',
      ownerId,
      customerName: 'Chú Bảy — Gạo Quê',
      customerPhone: '0903778899',
      address: '214 Trường Chinh, Tân Bình',
      trackingCode: 'JT88231207',
      itemName: 'Bao gạo ST25 10kg',
      amount: 280000,
      paidAmount: 280000,
      debtType: 'cod',
      status: 'paid',
      dueDate: offsetDateIso(-2),
      note: 'Chuyển khoản MBBank đủ.',
      createdAt: dMinus4,
      updatedAt: dMinus1,
      payments: [
        {
          id: 'seed_pay_2',
          ownerId,
          debtId: 'seed_debt_5',
          amount: 280000,
          method: 'transfer',
          note: 'Nhận CK MBBank',
          createdAt: dMinus1,
        },
      ],
    },
  ];
}

export function createSeedCodShifts(ownerId = 'local'): CodShift[] {
  return [
    {
      id: 'seed_shift_1',
      ownerId,
      shiftDate: offsetDateIso(-1),
      orderCount: 42,
      totalCodDue: 6850000,
      cashCollected: 3420000,
      transferCollected: 2890000,
      debtOffset: 450000,
      expenses: 90000,
      difference: 0,
      note: 'Khớp sổ 100%, xăng 70k + gửi xe 20k.',
      createdAt: `${offsetDateIso(-1)}T19:30:00.000Z`,
    },
    {
      id: 'seed_shift_2',
      ownerId,
      shiftDate: offsetDateIso(-2),
      orderCount: 38,
      totalCodDue: 5400000,
      cashCollected: 2800000,
      transferCollected: 2210000,
      debtOffset: 320000,
      expenses: 70000,
      difference: 0,
      note: 'Nộp đủ bưu cục ca chiều.',
      createdAt: `${offsetDateIso(-2)}T19:15:00.000Z`,
    },
  ];
}

export function createSeedReturnParcels(ownerId = 'local'): import('../types').ReturnParcelRecord[] {
  const dMinus1 = offsetDateIso(-1);
  const dToday = offsetDateIso(0);
  const formatSeedFileDate = (isoDate: string) => {
    const [y, m, d] = isoDate.split('-');
    return `${d}-${m}-${y}`;
  };
  return [
    {
      id: 'seed_ret_1',
      ownerId,
      trackingCode: 'JT88240119',
      courierName: 'J&T Express',
      customerName: 'Anh Thắng — Q.Tân Bình',
      customerPhone: '0971234567',
      videoCategory: 'recovery',
      reason: 'no_answer',
      note: 'Thu hồi đơn khách không nghe máy, đã quay đủ 4 mặt kiện hàng nguyên seal.',
      durationSec: 22,
      videoSizeBytes: 0,
      videoMimeType: '',
      hasLocalVideo: false,
      locationLabel: '214 Trường Chinh, Tân Bình, TP.HCM',
      fileName: `JT88240119_${formatSeedFileDate(dMinus1)}_16-20-00`,
      recordedAt: `${dMinus1}T16:20:00.000Z`,
      createdAt: `${dMinus1}T16:20:00.000Z`,
    },
    {
      id: 'seed_ret_2',
      ownerId,
      trackingCode: 'SPXVN05922410',
      courierName: 'SPX Express',
      customerName: 'Chị Ngọc — Phú Nhuận',
      customerPhone: '0932998877',
      videoCategory: 'inspection',
      reason: 'other',
      note: 'Video đồng kiểm mở kiện cùng khách, đủ số lượng và nguyên vẹn.',
      durationSec: 17,
      videoSizeBytes: 0,
      videoMimeType: '',
      hasLocalVideo: false,
      locationLabel: '42 Phan Đăng Lưu, Phú Nhuận, TP.HCM',
      fileName: `SPXVN05922410_${formatSeedFileDate(dToday)}_09-10-00`,
      recordedAt: `${dToday}T09:10:00.000Z`,
      createdAt: `${dToday}T09:10:00.000Z`,
    },
  ];
}

export function createSeedZones(ownerId = 'local'): import('../types').DeliveryZone[] {
  const now = new Date().toISOString();
  return [
    {
      id: 'zone_dong_dinh',
      ownerId,
      code: 'B',
      name: 'Đồng Đình',
      keywords: ['đồng đình', 'dong dinh'],
      sortOrder: 1,
      createdAt: now,
    },
    {
      id: 'zone_ban_co',
      ownerId,
      code: 'C',
      name: 'Bản Cọ',
      keywords: ['bản cọ', 'ban co'],
      sortOrder: 2,
      createdAt: now,
    },
    {
      id: 'zone_trung_tam',
      ownerId,
      code: 'D',
      name: 'Trung Tâm',
      keywords: ['trung tâm', 'trung tam', 'chợ trung tâm', 'tổ 1', 'tổ 2'],
      sortOrder: 3,
      createdAt: now,
    },
    {
      id: 'zone_nam_hong',
      ownerId,
      code: 'E',
      name: 'Nam Hồng',
      keywords: ['nam hồng', 'nam hong'],
      sortOrder: 4,
      createdAt: now,
    },
    {
      id: 'zone_ban_chieng',
      ownerId,
      code: 'F',
      name: 'Bản Chiềng',
      keywords: ['bản chiềng', 'ban chieng'],
      sortOrder: 5,
      createdAt: now,
    },
    {
      id: 'zone_lien_hop',
      ownerId,
      code: 'G',
      name: 'Liên Hợp',
      keywords: ['liên hợp', 'lien hop'],
      sortOrder: 6,
      createdAt: now,
    },
  ];
}

export function createSeedGroupedOrders(ownerId = 'local'): import('../types').GroupedOrder[] {
  const today = offsetDateIso(0);
  const now = new Date().toISOString();
  const make = (
    id: string,
    zoneId: string,
    trackingCode: string,
    courierName: string,
    customerName: string,
    customerPhone: string,
    address: string,
    codAmount: number,
    status: 'pending' | 'delivered' = 'pending',
  ): import('../types').GroupedOrder => ({
    id,
    ownerId,
    zoneId,
    orderDate: today,
    trackingCode,
    courierName,
    customerName,
    customerPhone,
    address,
    codAmount,
    status,
    source: 'manual',
    note: '',
    createdAt: now,
    deliveredAt: status === 'delivered' ? now : undefined,
  });

  return [
    // Đồng Đình: 0/2 (xong khu này)
    make('go_1', 'zone_dong_dinh', 'SPXVN05910112', 'SPX Express', 'Chị Mai', '0912001122', 'Thôn Đồng Đình, gần nhà văn hóa', 120000, 'delivered'),
    make('go_2', 'zone_dong_dinh', 'JT88101134', 'J&T Express', 'Anh Đức', '0987001133', 'Ngã ba Đồng Đình', 0, 'delivered'),
    // Bản Cọ: 2/2 (280.879đ)
    make('go_3', 'zone_ban_co', 'JT88241092', 'J&T Express', 'Chị Hoa', '0978223344', 'Bản Cọ, gần trường tiểu học', 165879),
    make('go_4', 'zone_ban_co', 'SPXVN05922410', 'SPX Express', 'Anh Bình', '0933445566', 'Số 14 Bản Cọ', 115000),
    // Trung Tâm: 3/4 (1 đã giao · còn thu 555.782đ)
    make('go_5', 'zone_trung_tam', 'GHN88231100', 'GHN', 'Cô Lan', '0914556677', 'Chợ Trung Tâm, dãy B', 180000, 'delivered'),
    make('go_6', 'zone_trung_tam', 'JT88245518', 'J&T Express', 'Anh Minh', '0981223311', 'Đường Trung Tâm, tổ 1', 215782),
    make('go_7', 'zone_trung_tam', 'VTP55667788', 'Viettel Post', 'Chị Thảo', '0905112299', 'Tổ 2, khu Trung Tâm', 190000),
    make('go_8', 'zone_trung_tam', 'SPXVN05988123', 'SPX Express', 'Anh Tuấn', '0966778899', 'Đối diện UBND Trung Tâm', 150000),
    // Nam Hồng: 2/2 (278.655đ)
    make('go_9', 'zone_nam_hong', 'JT88299001', 'J&T Express', 'Chị Hương', '0944556622', 'Khu Nam Hồng, ngõ 3', 148655),
    make('go_10', 'zone_nam_hong', 'GHN99001122', 'GHN', 'Anh Dũng', '0977889900', 'Cuối dốc Nam Hồng', 130000),
    // Bản Chiềng: 2/2 (960.149đ)
    make('go_11', 'zone_ban_chieng', 'SPXVN05933001', 'SPX Express', 'Anh Sơn', '0919334455', 'Đầu Bản Chiềng', 510149),
    make('go_12', 'zone_ban_chieng', 'JT88330022', 'J&T Express', 'Chị Vân', '0988445566', 'Tạp hóa Bản Chiềng', 450000),
    // Liên Hợp: 3/3 (1.353.974đ)
    make('go_13', 'zone_lien_hop', 'VTP99112233', 'Viettel Post', 'Anh Hải', '0932114477', 'Xã Liên Hợp, xóm 1', 623974),
    make('go_14', 'zone_lien_hop', 'JT88445566', 'J&T Express', 'Chị Ngân', '0975667788', 'Gần trạm y tế Liên Hợp', 410000),
    make('go_15', 'zone_lien_hop', 'SPXVN05944556', 'SPX Express', 'Chú Hùng', '0909332211', 'Cầu sắt Liên Hợp', 320000),
  ];
}

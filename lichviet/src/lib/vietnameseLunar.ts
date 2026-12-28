/**
 * Vietnamese Lunar-Solar Calendar Astronomy Engine (UTC+7 Hanoi Standard)
 * Based on the Ho Ngoc Duc / Jean Meeus astronomical algorithms.
 */

export interface SolarDate {
  day: number;
  month: number;
  year: number;
}

export interface LunarDate {
  day: number;
  month: number;
  year: number;
  leap: boolean;
  jd: number;
}

export interface AuspiciousHour {
  chi: string;
  timeRange: string;
  startHour: number;
  endHour: number;
  canChi: string;
  isHoangDao: boolean;
}

export interface DayTrucInfo {
  name: string;
  rating: 'tot' | 'binh' | 'xau';
  goodFor: string[];
  avoidFor: string[];
}

export interface HolidayItem {
  name: string;
  kind: 'solar' | 'lunar';
  isMajor: boolean;
  /** Official statutory public day off in Vietnam (Bộ luật Lao động) */
  isDayOff?: boolean;
  daysOffLabel?: string;
  day: number;
  month: number;
}

export interface UpcomingHolidayItem {
  name: string;
  kind: 'solar' | 'lunar';
  isMajor: boolean;
  isDayOff: boolean;
  daysOffLabel?: string;
  solar: SolarDate;
  lunarLabel: string;
  daysRemaining: number;
}

export interface MoonPhaseInfo {
  /** 0 = New Moon (Mùng 1), 0.5 = Full Moon (Rằm), 1 = Next New Moon */
  phase: number;
  illuminationPct: number;
  label: string;
}

export interface Star28Info {
  name: string;
  rating: 'tot' | 'xau';
  note: string;
}

export interface NextSolarTermInfo {
  name: string;
  solar: SolarDate;
  daysUntil: number;
}

export interface DayDetailInfo {
  solar: SolarDate;
  lunar: LunarDate;
  lunarMonthLength: number;
  jd: number;
  weekdayIndex: number; // 0 = Sunday ... 6 = Saturday
  weekdayName: string;
  yearCanChi: string;
  monthCanChi: string;
  dayCanChi: string;
  dayCanIndex: number;
  dayChiIndex: number;
  yearZodiac: string;
  dayNapAm: string;
  yearNapAm: string;
  solarTerm: string;
  nextSolarTerm: NextSolarTermInfo;
  dayStatus: 'hoang_dao' | 'hac_dao' | 'binh_thuong';
  dayStarName: string;
  star28: Star28Info;
  banhTo: { canNote: string; chiNote: string };
  moonPhase: MoonPhaseInfo;
  truc: DayTrucInfo;
  hyThan: string;
  taiThan: string;
  xungTuoi: string;
  tamHop: string;
  hours: AuspiciousHour[];
  hoangDaoHours: AuspiciousHour[];
  holidays: HolidayItem[];
  season: 'spring' | 'summer' | 'autumn' | 'winter';
  seasonLabel: string;
  quote: { text: string; author: string };
}

export const CAN = ['Giáp', 'Ất', 'Bính', 'Đinh', 'Mậu', 'Kỷ', 'Canh', 'Tân', 'Nhâm', 'Quý'] as const;
export const CHI = ['Tý', 'Sửu', 'Dần', 'Mão', 'Thìn', 'Tỵ', 'Ngọ', 'Mùi', 'Thân', 'Dậu', 'Tuất', 'Hợi'] as const;
export const ZODIAC_ANIMALS = [
  'Chuột (Tý)',
  'Trâu (Sửu)',
  'Hổ (Dần)',
  'Mèo (Mão)',
  'Rồng (Thìn)',
  'Rắn (Tỵ)',
  'Ngựa (Ngọ)',
  'Dê (Mùi)',
  'Khỉ (Thân)',
  'Gà (Dậu)',
  'Chó (Tuất)',
  'Lợn (Hợi)',
] as const;

export const WEEKDAYS_VI = [
  'Chủ Nhật',
  'Thứ Hai',
  'Thứ Ba',
  'Thứ Tư',
  'Thứ Năm',
  'Thứ Sáu',
  'Thứ Bảy',
] as const;

export const WEEKDAYS_SHORT_VI = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'] as const;

export const LUNAR_MONTH_NAMES = [
  '',
  'Tháng Giêng',
  'Tháng Hai',
  'Tháng Ba',
  'Tháng Tư',
  'Tháng Năm',
  'Tháng Sáu',
  'Tháng Bảy',
  'Tháng Tám',
  'Tháng Chín',
  'Tháng Mười',
  'Tháng Một',
  'Tháng Chạp',
] as const;

const SOLAR_TERMS_24 = [
  'Xuân Phân',
  'Thanh Minh',
  'Cốc Vũ',
  'Lập Hạ',
  'Tiểu Mãn',
  'Mang Chủng',
  'Hạ Chí',
  'Tiểu Thử',
  'Đại Thử',
  'Lập Thu',
  'Xử Thử',
  'Bạch Lộ',
  'Thu Phân',
  'Hàn Lộ',
  'Sương Giáng',
  'Lập Đông',
  'Tiểu Tuyết',
  'Đại Tuyết',
  'Đông Chí',
  'Tiểu Hàn',
  'Đại Hàn',
  'Lập Xuân',
  'Vũ Thủy',
  'Kinh Trập',
] as const;

const HOUR_RANGES: Array<{ chi: string; range: string; start: number; end: number }> = [
  { chi: 'Tý', range: '23:00 – 01:00', start: 23, end: 1 },
  { chi: 'Sửu', range: '01:00 – 03:00', start: 1, end: 3 },
  { chi: 'Dần', range: '03:00 – 05:00', start: 3, end: 5 },
  { chi: 'Mão', range: '05:00 – 07:00', start: 5, end: 7 },
  { chi: 'Thìn', range: '07:00 – 09:00', start: 7, end: 9 },
  { chi: 'Tỵ', range: '09:00 – 11:00', start: 9, end: 11 },
  { chi: 'Ngọ', range: '11:00 – 13:00', start: 11, end: 13 },
  { chi: 'Mùi', range: '13:00 – 15:00', start: 13, end: 15 },
  { chi: 'Thân', range: '15:00 – 17:00', start: 15, end: 17 },
  { chi: 'Dậu', range: '17:00 – 19:00', start: 17, end: 19 },
  { chi: 'Tuất', range: '19:00 – 21:00', start: 19, end: 21 },
  { chi: 'Hợi', range: '21:00 – 23:00', start: 21, end: 23 },
];

// 30 pairs of Ngũ Hành Nạp Âm (60-year cycle, 2 consecutive years share 1 Nạp Âm)
const NAP_AM_30 = [
  'Hải Trung Kim',
  'Lư Trung Hỏa',
  'Đại Lâm Mộc',
  'Lộ Bàng Thổ',
  'Kiếm Phong Kim',
  'Sơn Đầu Hỏa',
  'Giản Hạ Thủy',
  'Thành Đầu Thổ',
  'Bạch Lạp Kim',
  'Dương Liễu Mộc',
  'Tuyền Trung Thủy',
  'Ốc Thượng Thổ',
  'Tích Lịch Hỏa',
  'Tùng Bách Mộc',
  'Trường Lưu Thủy',
  'Sa Trung Kim',
  'Sơn Hạ Hỏa',
  'Bình Địa Mộc',
  'Bích Thượng Thổ',
  'Kim Bạch Kim',
  'Phúc Đăng Hỏa',
  'Thiên Hà Thủy',
  'Đại Trạch Thổ',
  'Thoa Xuyến Kim',
  'Tang Đố Mộc',
  'Đại Khê Thủy',
  'Sa Trung Thổ',
  'Thiên Thượng Hỏa',
  'Thạch Lựu Mộc',
  'Đại Hải Thủy',
] as const;

const TWELVE_STARS = [
  { name: 'Thanh Long', status: 'hoang_dao' as const },
  { name: 'Minh Đường', status: 'hoang_dao' as const },
  { name: 'Thiên Hình', status: 'hac_dao' as const },
  { name: 'Chu Tước', status: 'hac_dao' as const },
  { name: 'Kim Quỹ', status: 'hoang_dao' as const },
  { name: 'Bảo Quang', status: 'hoang_dao' as const },
  { name: 'Bạch Hổ', status: 'hac_dao' as const },
  { name: 'Ngọc Đường', status: 'hoang_dao' as const },
  { name: 'Thiên Lao', status: 'hac_dao' as const },
  { name: 'Huyền Vũ', status: 'hac_dao' as const },
  { name: 'Tư Mệnh', status: 'hoang_dao' as const },
  { name: 'Câu Trận', status: 'hac_dao' as const },
];

// Starting Chi index of Thanh Long for each lunar month (index 0 = month 1)
const THANH_LONG_START_CHI = [0, 2, 4, 6, 8, 10, 0, 2, 4, 6, 8, 10];

// Auspicious hour indices (0..11) by dayChi % 6
const HOANG_DAO_HOURS_BY_CHI: number[][] = [
  [0, 1, 3, 6, 8, 9], // Tý, Ngọ
  [2, 3, 5, 8, 10, 11], // Sửu, Mùi
  [0, 1, 4, 5, 7, 10], // Dần, Thân
  [0, 2, 3, 6, 7, 9], // Mão, Dậu
  [2, 4, 5, 8, 9, 11], // Thìn, Tuất
  [1, 4, 6, 7, 10, 11], // Tỵ, Hợi
];

const TRUC_LIST: DayTrucInfo[] = [
  {
    name: 'Trực Kiến',
    rating: 'tot',
    goodFor: ['Xuất hành', 'Khai trương', 'Gặp gỡ đối tác', 'Khởi công nhỏ'],
    avoidFor: ['Động thổ lớn', 'Chôn cất'],
  },
  {
    name: 'Trực Trừ',
    rating: 'tot',
    goodFor: ['Dọn dẹp nhà cửa', 'Cầu an', 'Chữa bệnh', 'Ký kết'],
    avoidFor: ['Khai trương lớn', 'Xuất hành xa'],
  },
  {
    name: 'Trực Mãn',
    rating: 'tot',
    goodFor: ['Cưới hỏi', 'Khai trương', 'Nhập trạch', 'Giao dịch tài chính'],
    avoidFor: ['Kiện tụng', 'Chôn cất'],
  },
  {
    name: 'Trực Bình',
    rating: 'binh',
    goodFor: ['Sửa chữa nhà cửa', 'Lợp mái', 'Công việc thường nhật'],
    avoidFor: ['Khai trương lớn', 'Tranh chấp'],
  },
  {
    name: 'Trực Định',
    rating: 'tot',
    goodFor: ['Cưới hỏi', 'Ký hợp đồng', 'Giao dịch', 'Nhập học'],
    avoidFor: ['Kiện tụng', 'Xuất hành đường thủy'],
  },
  {
    name: 'Trực Chấp',
    rating: 'binh',
    goodFor: ['Khởi công', 'Xây dựng', 'Tế tự', 'Tuyển dụng'],
    avoidFor: ['Chuyển nhà', 'Xuất hành xa'],
  },
  {
    name: 'Trực Phá',
    rating: 'xau',
    goodFor: ['Tháo dỡ công trình cũ', 'Chữa bệnh', 'Dọn kho'],
    avoidFor: ['Cưới hỏi', 'Khai trương', 'Nhập trạch', 'Ký kết'],
  },
  {
    name: 'Trực Nguy',
    rating: 'xau',
    goodFor: ['Cúng bái', 'Nghỉ ngơi', 'Lập kế hoạch nội bộ'],
    avoidFor: ['Leo núi', 'Đi xa', 'Động thổ', 'Cưới hỏi'],
  },
  {
    name: 'Trực Thành',
    rating: 'tot',
    goodFor: ['Khai trương', 'Cưới hỏi', 'Nhập trạch', 'Ký hợp đồng', 'Xuất hành'],
    avoidFor: ['Kiện tụng', 'Tranh cãi'],
  },
  {
    name: 'Trực Thu',
    rating: 'binh',
    goodFor: ['Thu hoạch', 'Thu hồi công nợ', 'Cất giữ tài sản'],
    avoidFor: ['Xuất hành xa', 'Khởi công mới'],
  },
  {
    name: 'Trực Khai',
    rating: 'tot',
    goodFor: ['Khai trương', 'Động thổ', 'Nhập trạch', 'Xuất hành', 'Cưới hỏi'],
    avoidFor: ['An táng', 'Phá dỡ'],
  },
  {
    name: 'Trực Bế',
    rating: 'xau',
    goodFor: ['Đắp đê', 'Sửa tường rào', 'Tổng kết cuối kỳ'],
    avoidFor: ['Khai trương', 'Cưới hỏi', 'Xuất hành', 'Chữa mắt'],
  },
];

// Directions by day Can (0=Giáp .. 9=Quý)
const HY_THAN_BY_CAN = [
  'Đông Bắc',
  'Tây Bắc',
  'Tây Nam',
  'Chính Nam',
  'Đông Nam',
  'Đông Bắc',
  'Tây Bắc',
  'Tây Nam',
  'Chính Nam',
  'Đông Nam',
];

const TAI_THAN_BY_CAN = [
  'Đông Nam',
  'Đông Nam',
  'Chính Đông',
  'Chính Đông',
  'Chính Bắc',
  'Chính Nam',
  'Tây Nam',
  'Tây Nam',
  'Chính Tây',
  'Tây Bắc',
];

const TAM_HOP_GROUPS = [
  'Thân – Tý – Thìn',
  'Tỵ – Dậu – Sửu',
  'Dần – Ngọ – Tuất',
  'Hợi – Mão – Mùi',
];

export const SOLAR_HOLIDAYS: HolidayItem[] = [
  { day: 1, month: 1, name: 'Tết Dương Lịch', kind: 'solar', isMajor: true, isDayOff: true, daysOffLabel: 'Nghỉ lễ 1 ngày' },
  { day: 3, month: 2, name: 'Ngày thành lập Đảng CSVN', kind: 'solar', isMajor: false },
  { day: 14, month: 2, name: 'Lễ Tình Nhân (Valentine)', kind: 'solar', isMajor: false },
  { day: 27, month: 2, name: 'Ngày Thầy thuốc Việt Nam', kind: 'solar', isMajor: false },
  { day: 8, month: 3, name: 'Ngày Quốc tế Phụ nữ', kind: 'solar', isMajor: true },
  { day: 26, month: 3, name: 'Ngày thành lập Đoàn TNCS HCM', kind: 'solar', isMajor: false },
  { day: 30, month: 4, name: 'Ngày Giải phóng miền Nam', kind: 'solar', isMajor: true, isDayOff: true, daysOffLabel: 'Nghỉ lễ 1 ngày' },
  { day: 1, month: 5, name: 'Ngày Quốc tế Lao động', kind: 'solar', isMajor: true, isDayOff: true, daysOffLabel: 'Nghỉ lễ 1 ngày' },
  { day: 19, month: 5, name: 'Ngày sinh Chủ tịch Hồ Chí Minh', kind: 'solar', isMajor: false },
  { day: 1, month: 6, name: 'Ngày Quốc tế Thiếu nhi', kind: 'solar', isMajor: false },
  { day: 28, month: 6, name: 'Ngày Gia đình Việt Nam', kind: 'solar', isMajor: false },
  { day: 27, month: 7, name: 'Ngày Thương binh Liệt sĩ', kind: 'solar', isMajor: false },
  { day: 19, month: 8, name: 'Cách mạng Tháng Tám thành công', kind: 'solar', isMajor: false },
  { day: 2, month: 9, name: 'Quốc khánh nước CHXHCN Việt Nam', kind: 'solar', isMajor: true, isDayOff: true, daysOffLabel: 'Nghỉ lễ 2 ngày' },
  { day: 10, month: 10, name: 'Ngày Giải phóng Thủ đô', kind: 'solar', isMajor: false },
  { day: 13, month: 10, name: 'Ngày Doanh nhân Việt Nam', kind: 'solar', isMajor: false },
  { day: 20, month: 10, name: 'Ngày Phụ nữ Việt Nam', kind: 'solar', isMajor: true },
  { day: 20, month: 11, name: 'Ngày Nhà giáo Việt Nam', kind: 'solar', isMajor: true },
  { day: 22, month: 12, name: 'Ngày thành lập QĐND Việt Nam', kind: 'solar', isMajor: false },
  { day: 24, month: 12, name: 'Đêm Giáng sinh', kind: 'solar', isMajor: false },
  { day: 25, month: 12, name: 'Lễ Giáng sinh', kind: 'solar', isMajor: false },
];

export const LUNAR_HOLIDAYS: HolidayItem[] = [
  { day: 1, month: 1, name: 'Mùng 1 Tết Nguyên Đán', kind: 'lunar', isMajor: true, isDayOff: true, daysOffLabel: 'Nghỉ Tết 5 ngày' },
  { day: 2, month: 1, name: 'Mùng 2 Tết Nguyên Đán', kind: 'lunar', isMajor: true, isDayOff: true, daysOffLabel: 'Nghỉ Tết Nguyên Đán' },
  { day: 3, month: 1, name: 'Mùng 3 Tết Nguyên Đán', kind: 'lunar', isMajor: true, isDayOff: true, daysOffLabel: 'Nghỉ Tết Nguyên Đán' },
  { day: 15, month: 1, name: 'Tết Nguyên Tiêu (Rằm Tháng Giêng)', kind: 'lunar', isMajor: true },
  { day: 3, month: 3, name: 'Tết Hàn Thực', kind: 'lunar', isMajor: false },
  { day: 10, month: 3, name: 'Giỗ Tổ Hùng Vương', kind: 'lunar', isMajor: true, isDayOff: true, daysOffLabel: 'Nghỉ lễ 1 ngày' },
  { day: 15, month: 4, name: 'Lễ Phật Đản', kind: 'lunar', isMajor: true },
  { day: 5, month: 5, name: 'Tết Đoan Ngọ', kind: 'lunar', isMajor: true },
  { day: 7, month: 7, name: 'Lễ Thất Tịch', kind: 'lunar', isMajor: false },
  { day: 15, month: 7, name: 'Lễ Vu Lan (Rằm Tháng Bảy)', kind: 'lunar', isMajor: true },
  { day: 15, month: 8, name: 'Tết Trung Thu', kind: 'lunar', isMajor: true },
  { day: 9, month: 9, name: 'Tết Trùng Cửu', kind: 'lunar', isMajor: false },
  { day: 10, month: 10, name: 'Tết Cơm Mới (Trùng Thập)', kind: 'lunar', isMajor: false },
  { day: 23, month: 12, name: 'Tiễn Ông Công Ông Táo', kind: 'lunar', isMajor: true },
];

const DAILY_QUOTES: Array<{ text: string; author: string }> = [
  { text: 'Có công mài sắt, có ngày nên kim.', author: 'Tục ngữ Việt Nam' },
  { text: 'Một cây làm chẳng nên non, ba cây chụm lại nên hòn núi cao.', author: 'Ca dao Việt Nam' },
  { text: 'Uống nước nhớ nguồn, ăn quả nhớ kẻ trồng cây.', author: 'Tục ngữ Việt Nam' },
  { text: 'Đi một ngày đàng, học một sàng khôn.', author: 'Tục ngữ Việt Nam' },
  { text: 'Lời nói chẳng mất tiền mua, lựa lời mà nói cho vừa lòng nhau.', author: 'Ca dao Việt Nam' },
  { text: 'Lá lành đùm lá rách.', author: 'Tục ngữ Việt Nam' },
  { text: 'Thương người như thể thương thân.', author: 'Tục ngữ Việt Nam' },
  { text: 'Gần bùn mà chẳng hôi tanh mùi bùn.', author: 'Ca dao Việt Nam' },
  { text: 'Tiên học lễ, hậu học văn.', author: 'Cổ ngữ' },
  { text: 'Đoàn kết, đoàn kết, đại đoàn kết. Thành công, thành công, đại thành công.', author: 'Hồ Chí Minh' },
  { text: 'Học ăn, học nói, học gói, học mở.', author: 'Tục ngữ Việt Nam' },
  { text: 'Thuận vợ thuận chồng, tát biển Đông cũng cạn.', author: 'Ca dao Việt Nam' },
  { text: 'Chớ thấy sóng cả mà ngã tay chèo.', author: 'Tục ngữ Việt Nam' },
  { text: 'Cái nết đánh chết cái đẹp.', author: 'Tục ngữ Việt Nam' },
  { text: 'Nhất tự vi sư, bán tự vi sư.', author: 'Cổ ngữ' },
  { text: 'Gieo nhân nào, gặt quả nấy.', author: 'Tục ngữ Việt Nam' },
  { text: 'Ở hiền gặp lành, ăn ngay nói thật mọi tật mọi lành.', author: 'Tục ngữ Việt Nam' },
  { text: 'Tốt gỗ hơn tốt nước sơn.', author: 'Tục ngữ Việt Nam' },
  { text: 'Dù ai đi ngược về xuôi, nhớ ngày Giỗ Tổ mùng mười tháng ba.', author: 'Ca dao Việt Nam' },
  { text: 'An cư lạc nghiệp.', author: 'Thành ngữ Việt Nam' },
  { text: 'Kính lão đắc thọ.', author: 'Thành ngữ Việt Nam' },
  { text: 'Chữ tâm kia mới bằng ba chữ tài.', author: 'Nguyễn Du' },
  { text: 'Sông sâu tĩnh lặng, lúa chín cúi đầu.', author: 'Ngạn ngữ phương Đông' },
  { text: 'Hạnh phúc không phải là đích đến, mà là từng bước đi an yên mỗi ngày.', author: 'Thiền sư Thích Nhất Hạnh' },
];

const PI = Math.PI;

function INT(d: number): number {
  return Math.floor(d);
}

export function jdFromDate(dd: number, mm: number, yy: number): number {
  const a = INT((14 - mm) / 12);
  const y = yy + 4800 - a;
  const m = mm + 12 * a - 3;
  let jd =
    dd +
    INT((153 * m + 2) / 5) +
    365 * y +
    INT(y / 4) -
    INT(y / 100) +
    INT(y / 400) -
    32045;
  if (jd < 2299161) {
    jd = dd + INT((153 * m + 2) / 5) + 365 * y + INT(y / 4) - 32083;
  }
  return jd;
}

export function jdToDate(jd: number): SolarDate {
  let a: number;
  let b: number;
  let c: number;
  if (jd > 2299160) {
    a = jd + 32044;
    b = INT((4 * a + 3) / 146097);
    c = a - INT((b * 146097) / 4);
  } else {
    b = 0;
    c = jd + 32082;
  }
  const d = INT((4 * c + 3) / 1461);
  const e = c - INT((1461 * d) / 4);
  const m = INT((5 * e + 2) / 153);
  const day = e - INT((153 * m + 2) / 5) + 1;
  const month = m + 3 - 12 * INT(m / 10);
  const year = b * 100 + d - 4800 + INT(m / 10);
  return { day, month, year };
}

function newMoon(k: number): number {
  const T = k / 1236.85;
  const T2 = T * T;
  const T3 = T2 * T;
  const dr = PI / 180;
  let Jd1 = 2415020.75933 + 29.53058868 * k + 0.0001178 * T2 - 0.000000155 * T3;
  Jd1 += 0.00033 * Math.sin((166.56 + 132.87 * T - 0.009173 * T2) * dr);
  const M = 359.2242 + 29.10535608 * k - 0.0000333 * T2 - 0.00000347 * T3;
  const Mpr = 306.0253 + 385.81691806 * k + 0.0107306 * T2 + 0.00001236 * T3;
  const F = 21.2964 + 390.67050646 * k - 0.0016528 * T2 - 0.00000239 * T3;
  let C1 = (0.1734 - 0.000393 * T) * Math.sin(M * dr) + 0.0021 * Math.sin(2 * dr * M);
  C1 -= 0.4068 * Math.sin(Mpr * dr) + 0.0161 * Math.sin(dr * 2 * Mpr);
  C1 -= 0.0004 * Math.sin(dr * 3 * Mpr);
  C1 += 0.0104 * Math.sin(dr * 2 * F) - 0.0051 * Math.sin(dr * (M + Mpr));
  C1 -= 0.0074 * Math.sin(dr * (M - Mpr)) + 0.0004 * Math.sin(dr * (2 * F + M));
  C1 -= 0.0004 * Math.sin(dr * (2 * F - M)) - 0.0006 * Math.sin(dr * (2 * F + Mpr));
  C1 += 0.001 * Math.sin(dr * (2 * F - Mpr)) + 0.0005 * Math.sin(dr * (2 * Mpr + M));
  let deltat: number;
  if (T < -11) {
    deltat = 0.001 + 0.000839 * T + 0.0002261 * T2 - 0.00000845 * T3 - 0.000000081 * T * T3;
  } else {
    deltat = -0.000278 + 0.000265 * T + 0.000262 * T2;
  }
  return Jd1 + C1 - deltat;
}

function getNewMoonDay(k: number, timeZone = 7): number {
  return INT(newMoon(k) + 0.5 + timeZone / 24);
}

function sunLongitudeRadians(jdn: number): number {
  const T = (jdn - 2451545.0) / 36525;
  const T2 = T * T;
  const dr = PI / 180;
  const M = 357.5291 + 35999.0503 * T - 0.0001559 * T2 - 0.00000048 * T * T2;
  const L0 = 280.46645 + 36000.76983 * T + 0.0003032 * T2;
  let DL = (1.9146 - 0.004817 * T - 0.000014 * T2) * Math.sin(dr * M);
  DL += (0.019993 - 0.000101 * T) * Math.sin(dr * 2 * M) + 0.00029 * Math.sin(dr * 3 * M);
  let L = (L0 + DL) * dr;
  L -= PI * 2 * INT(L / (PI * 2));
  return L;
}

function getSunLongitudeSector(dayNumber: number, timeZone = 7): number {
  return INT((sunLongitudeRadians(dayNumber - 0.5 - timeZone / 24) / PI) * 6);
}

export function getSolarTermName(jd: number, timeZone = 7): string {
  const deg = (sunLongitudeRadians(jd + 0.5 - timeZone / 24) * 180) / PI;
  const idx = INT(deg / 15) % 24;
  return SOLAR_TERMS_24[idx];
}

function getLunarMonth11(yy: number, timeZone = 7): number {
  const off = jdFromDate(31, 12, yy) - 2415021;
  const k = INT(off / 29.530588853);
  let nm = getNewMoonDay(k, timeZone);
  const sunLong = getSunLongitudeSector(nm, timeZone);
  if (sunLong >= 9) {
    nm = getNewMoonDay(k - 1, timeZone);
  }
  return nm;
}

function getLeapMonthOffset(a11: number, timeZone = 7): number {
  const k = INT((a11 - 2415021.076998695) / 29.530588853 + 0.5);
  let last = 0;
  let i = 1;
  let arc = getSunLongitudeSector(getNewMoonDay(k + i, timeZone), timeZone);
  do {
    last = arc;
    i++;
    arc = getSunLongitudeSector(getNewMoonDay(k + i, timeZone), timeZone);
  } while (arc !== last && i < 14);
  return i - 1;
}

export function convertSolar2Lunar(dd: number, mm: number, yy: number, timeZone = 7): LunarDate {
  const dayNumber = jdFromDate(dd, mm, yy);
  const k = INT((dayNumber - 2415021.076998695) / 29.530588853);
  let monthStart = getNewMoonDay(k + 1, timeZone);
  if (monthStart > dayNumber) {
    monthStart = getNewMoonDay(k, timeZone);
  }
  let a11 = getLunarMonth11(yy, timeZone);
  let b11 = a11;
  let lunarYear: number;
  if (a11 >= monthStart) {
    lunarYear = yy;
    a11 = getLunarMonth11(yy - 1, timeZone);
  } else {
    lunarYear = yy + 1;
    b11 = getLunarMonth11(yy + 1, timeZone);
  }
  const lunarDay = dayNumber - monthStart + 1;
  const diff = INT((monthStart - a11) / 29);
  let lunarLeap = false;
  let lunarMonth = diff + 11;
  if (b11 - a11 > 365) {
    const leapMonthDiff = getLeapMonthOffset(a11, timeZone);
    if (diff >= leapMonthDiff) {
      lunarMonth = diff + 10;
      if (diff === leapMonthDiff) {
        lunarLeap = true;
      }
    }
  }
  if (lunarMonth > 12) {
    lunarMonth -= 12;
  }
  if (lunarMonth >= 11 && diff < 4) {
    lunarYear -= 1;
  }
  return {
    day: lunarDay,
    month: lunarMonth,
    year: lunarYear,
    leap: lunarLeap,
    jd: dayNumber,
  };
}

export function convertLunar2Solar(
  lunarDay: number,
  lunarMonth: number,
  lunarYear: number,
  lunarLeap: boolean,
  timeZone = 7,
): SolarDate | null {
  let a11: number;
  let b11: number;
  if (lunarMonth < 11) {
    a11 = getLunarMonth11(lunarYear - 1, timeZone);
    b11 = getLunarMonth11(lunarYear, timeZone);
  } else {
    a11 = getLunarMonth11(lunarYear, timeZone);
    b11 = getLunarMonth11(lunarYear + 1, timeZone);
  }
  let off = lunarMonth - 11;
  if (off < 0) off += 12;
  if (b11 - a11 > 365) {
    const leapOff = getLeapMonthOffset(a11, timeZone);
    let leapMonth = leapOff - 2;
    if (leapMonth < 0) leapMonth += 12;
    if (lunarLeap && lunarMonth !== leapMonth) {
      return null;
    }
    if (lunarLeap || off >= leapOff) {
      off += 1;
    }
  } else if (lunarLeap) {
    return null;
  }
  const k = INT(0.5 + (a11 - 2415021.076998695) / 29.530588853);
  const monthStart = getNewMoonDay(k + off, timeZone);
  const nextMonthStart = getNewMoonDay(k + off + 1, timeZone);
  const monthLen = nextMonthStart - monthStart;
  if (lunarDay < 1 || lunarDay > monthLen) {
    return null;
  }
  return jdToDate(monthStart + lunarDay - 1);
}

export function getLunarLeapMonthForYear(lunarYear: number, timeZone = 7): number | null {
  const a11 = getLunarMonth11(lunarYear - 1, timeZone);
  const b11 = getLunarMonth11(lunarYear, timeZone);
  if (b11 - a11 > 365) {
    const leapOff = getLeapMonthOffset(a11, timeZone);
    let leapMonth = leapOff - 2;
    if (leapMonth < 0) leapMonth += 12;
    return leapMonth === 0 ? 12 : leapMonth;
  }
  const b11Next = getLunarMonth11(lunarYear + 1, timeZone);
  if (b11Next - b11 > 365) {
    const leapOff = getLeapMonthOffset(b11, timeZone);
    let leapMonth = leapOff - 2;
    if (leapMonth < 0) leapMonth += 12;
    if (leapMonth >= 11) return leapMonth;
  }
  return null;
}

export function getLunarMonthLength(
  lunarMonth: number,
  lunarYear: number,
  lunarLeap = false,
  timeZone = 7,
): number {
  const startSolar = convertLunar2Solar(1, lunarMonth, lunarYear, lunarLeap, timeZone);
  if (!startSolar) return 29;
  const startJd = jdFromDate(startSolar.day, startSolar.month, startSolar.year);
  const day30 = jdToDate(startJd + 29);
  const check = convertSolar2Lunar(day30.day, day30.month, day30.year, timeZone);
  return check.month === lunarMonth && check.leap === lunarLeap ? 30 : 29;
}

function getSexagenaryIndex(canIdx: number, chiIdx: number): number {
  // Solve x ≡ canIdx (mod 10), x ≡ chiIdx (mod 12) for 0 <= x < 60
  for (let x = 0; x < 60; x++) {
    if (x % 10 === canIdx && x % 12 === chiIdx) return x;
  }
  return 0;
}

export function getYearCanChi(lunarYear: number): {
  canChi: string;
  zodiac: string;
  napAm: string;
} {
  const canIdx = ((lunarYear + 6) % 10 + 10) % 10;
  const chiIdx = ((lunarYear + 8) % 12 + 12) % 12;
  const sexagenary = getSexagenaryIndex(canIdx, chiIdx);
  return {
    canChi: `${CAN[canIdx]} ${CHI[chiIdx]}`,
    zodiac: ZODIAC_ANIMALS[chiIdx],
    napAm: NAP_AM_30[Math.floor(sexagenary / 2)],
  };
}

export function getTodayVietnam(): SolarDate {
  // Always respect Vietnam UTC+7 civil date
  const now = new Date();
  const vnStr = now.toLocaleDateString('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' });
  const [y, m, d] = vnStr.split('-').map(Number);
  if (y && m && d) return { day: d, month: m, year: y };
  return { day: now.getDate(), month: now.getMonth() + 1, year: now.getFullYear() };
}

export function getDaysInSolarMonth(month: number, year: number): number {
  return new Date(year, month, 0).getDate();
}

// 28 Stars (Nhị Thập Bát Tú) traditional Vietnamese cycle
const STARS_28: Star28Info[] = [
  { name: 'Sao Giác (Giác Mộc Giao)', rating: 'tot', note: 'Tốt cho cưới hỏi, xuất hành, xây dựng.' },
  { name: 'Sao Cang (Cang Kim Long)', rating: 'xau', note: 'Nên thận trọng việc cưới hỏi, động thổ.' },
  { name: 'Sao Đê (Đê Thổ Lạc)', rating: 'xau', note: 'Hợp công việc thường ngày, tránh khởi công lớn.' },
  { name: 'Sao Phòng (Phòng Nhật Thố)', rating: 'tot', note: 'Đại cát cho cưới hỏi, khởi công, nhập trạch.' },
  { name: 'Sao Tâm (Tâm Nguyệt Hồ)', rating: 'xau', note: 'Hợp tế lễ, nghỉ ngơi; tránh khởi sự lớn.' },
  { name: 'Sao Vĩ (Vĩ Hỏa Hổ)', rating: 'tot', note: 'Cát tinh cho xây dựng, cưới hỏi, mở cửa hàng.' },
  { name: 'Sao Cơ (Cơ Thủy Báo)', rating: 'tot', note: 'Thuận lợi khởi công, xuất hành, giao dịch.' },
  { name: 'Sao Đẩu (Đẩu Mộc Giải)', rating: 'tot', note: 'Tốt cho xây dựng, cưới hỏi, khai trương.' },
  { name: 'Sao Ngưu (Ngưu Kim Ngưu)', rating: 'xau', note: 'Nên tránh xuất hành xa và cưới hỏi.' },
  { name: 'Sao Nữ (Nữ Thổ Bức)', rating: 'xau', note: 'Hợp công việc nội bộ, tránh tranh tụng.' },
  { name: 'Sao Hư (Hư Nhật Thử)', rating: 'xau', note: 'Thích hợp tổng kết, dọn dẹp; tránh khởi tạo mới.' },
  { name: 'Sao Nguy (Nguy Nguyệt Yến)', rating: 'xau', note: 'Hợp lễ bái, tu sửa nhỏ; tránh leo cao đi xa.' },
  { name: 'Sao Thất (Thất Hỏa Trư)', rating: 'tot', note: 'Đại cát cho xây nhà, cưới hỏi, nhập trạch.' },
  { name: 'Sao Bích (Bích Thủy Du)', rating: 'tot', note: 'Rất tốt cho khai trương, học hành, cưới hỏi.' },
  { name: 'Sao Khuê (Khuê Mộc Lang)', rating: 'xau', note: 'Hợp việc nhỏ, tránh khai trương lớn.' },
  { name: 'Sao Lâu (Lâu Kim Cẩu)', rating: 'tot', note: 'Thuận lợi cưới hỏi, khởi công, xuất hành.' },
  { name: 'Sao Vị (Vị Thổ Trĩ)', rating: 'tot', note: 'Cát tinh cho dựng nhà, cưới hỏi, giao thương.' },
  { name: 'Sao Mão (Mão Nhật Kê)', rating: 'xau', note: 'Hợp tu sửa nhẹ, tránh mở cửa lớn.' },
  { name: 'Sao Tất (Tất Nguyệt Ô)', rating: 'tot', note: 'Rất tốt cho khai trương, cưới hỏi, động thổ.' },
  { name: 'Sao Chủy (Chủy Hỏa Hầu)', rating: 'xau', note: 'Không hợp khởi công hay cưới hỏi.' },
  { name: 'Sao Sâm (Sâm Thủy Viên)', rating: 'tot', note: 'Thuận lợi khởi công, xuất hành, cầu tài.' },
  { name: 'Sao Tỉnh (Tỉnh Mộc Hãn)', rating: 'tot', note: 'Tốt cho xây dựng, khai trương, làm thủy lợi.' },
  { name: 'Sao Quỷ (Quỷ Kim Dương)', rating: 'xau', note: 'Hợp tế tự, tránh cưới hỏi và xuất hành.' },
  { name: 'Sao Liễu (Liễu Thổ Chướng)', rating: 'xau', note: 'Nên giữ nhịp việc cũ, tránh khởi sự lớn.' },
  { name: 'Sao Tinh (Tinh Nhật Mã)', rating: 'xau', note: 'Hợp xây dựng nhỏ, tránh cưới hỏi.' },
  { name: 'Sao Trương (Trương Nguyệt Lộc)', rating: 'tot', note: 'Đại cát cho cưới hỏi, khai trương, nhập trạch.' },
  { name: 'Sao Dực (Dực Hỏa Xà)', rating: 'xau', note: 'Nên hạn chế xuất hành xa và khởi công.' },
  { name: 'Sao Chẩn (Chẩn Thủy Dẫn)', rating: 'tot', note: 'Rất tốt cho xuất hành, cưới hỏi, nhập học.' },
];

const BANH_TO_CAN = [
  'Giáp: Không nên mở kho, xuất tiền bạc lớn',
  'Ất: Không nên gieo trồng dễ kém năng suất',
  'Bính: Không nên sửa bếp, động đến lửa lớn',
  'Đinh: Không nên cắt tóc, sửa sang diện mạo lớn',
  'Mậu: Không nên nhận ruộng đất mới',
  'Kỷ: Không nên phá vỡ giấy tờ, khế ước cũ',
  'Canh: Không nên dệt may, sửa khung lớn',
  'Tân: Không nên pha trộn tương, ủ men',
  'Nhâm: Không nên khơi thông cống rãnh lớn',
  'Quý: Không nên kiện tụng dễ kéo dài',
];

const BANH_TO_CHI = [
  'Tý: Không nên xem bói hay quyết định vội',
  'Sửu: Không nên đội mũ, làm lễ trưởng thành',
  'Dần: Không nên tế lễ lớn vào giờ sáng sớm',
  'Mão: Không nên đào giếng, khơi nguồn nước',
  'Thìn: Không nên khóc lóc, giữ tâm an hòa',
  'Tỵ: Không nên đi xa mà thiếu chuẩn bị',
  'Ngọ: Không nên lợp mái nhà dễ hư hỏng',
  'Mùi: Không nên uống thuốc lạ không rõ nguồn',
  'Thân: Không nên kê lại giường ngủ',
  'Dậu: Không nên tổ chức tiệc rượu linh đình',
  'Tuất: Không nên ăn uống quá độ',
  'Hợi: Không nên vội vàng cưới hỏi khi chưa chọn giờ',
];

export function getNextSolarTerm(jd: number, timeZone = 7): NextSolarTermInfo {
  const currentName = getSolarTermName(jd, timeZone);
  for (let offset = 1; offset <= 20; offset++) {
    const candidateName = getSolarTermName(jd + offset, timeZone);
    if (candidateName !== currentName) {
      return {
        name: candidateName,
        solar: jdToDate(jd + offset),
        daysUntil: offset,
      };
    }
  }
  return {
    name: currentName,
    solar: jdToDate(jd + 15),
    daysUntil: 15,
  };
}

function getMoonPhaseInfo(lunarDay: number, monthLength: number): MoonPhaseInfo {
  // Exact normalized phase across the synodic month (0 = New Moon, 0.5 = Full Moon)
  const phase = Math.max(0, Math.min(0.999, (lunarDay - 1) / monthLength));
  const illuminationPct = Math.round(((1 - Math.cos(phase * 2 * Math.PI)) / 2) * 100);

  let label = 'Trăng khuyết';
  if (lunarDay === 1) label = 'Trăng Sóc (Mùng 1)';
  else if (lunarDay <= 6) label = 'Trăng lưỡi liềm đầu tháng';
  else if (lunarDay <= 9) label = 'Trăng Thượng huyền';
  else if (lunarDay <= 13) label = 'Trăng khuyết đầu tháng';
  else if (lunarDay <= 16) label = 'Trăng Tròn (Rằm)';
  else if (lunarDay <= 21) label = 'Trăng khuyết cuối tháng';
  else if (lunarDay <= 24) label = 'Trăng Hạ huyền';
  else label = 'Trăng tàn cuối tháng';

  return { phase, illuminationPct, label };
}

export interface BirthYearCompatibility {
  birthYearCanChi: string;
  birthZodiac: string;
  relation: 'hop' | 'binh' | 'xung';
  label: string;
}

const LUC_HOP_MAP: Record<number, number> = {
  0: 1,
  1: 0,
  2: 11,
  11: 2,
  3: 10,
  10: 3,
  4: 9,
  9: 4,
  5: 8,
  8: 5,
  6: 7,
  7: 6,
};

export function checkBirthYearCompatibility(
  birthYear: number,
  detail: DayDetailInfo,
): BirthYearCompatibility {
  const yearInfo = getYearCanChi(birthYear);
  const birthChi = ((birthYear + 8) % 12 + 12) % 12;
  const dayChi = detail.dayChiIndex;

  if ((birthChi + 6) % 12 === dayChi) {
    return {
      birthYearCanChi: yearInfo.canChi,
      birthZodiac: yearInfo.zodiac,
      relation: 'xung',
      label: `Xung tuổi ${yearInfo.canChi}`,
    };
  }
  if (birthChi % 4 === dayChi % 4 && birthChi !== dayChi) {
    return {
      birthYearCanChi: yearInfo.canChi,
      birthZodiac: yearInfo.zodiac,
      relation: 'hop',
      label: `Tam hợp tuổi ${yearInfo.canChi}`,
    };
  }
  if (LUC_HOP_MAP[birthChi] === dayChi) {
    return {
      birthYearCanChi: yearInfo.canChi,
      birthZodiac: yearInfo.zodiac,
      relation: 'hop',
      label: `Lục hợp tuổi ${yearInfo.canChi}`,
    };
  }
  return {
    birthYearCanChi: yearInfo.canChi,
    birthZodiac: yearInfo.zodiac,
    relation: 'binh',
    label: `Bình hòa với tuổi ${yearInfo.canChi}`,
  };
}

export function getDayDetail(day: number, month: number, year: number): DayDetailInfo {
  const lunar = convertSolar2Lunar(day, month, year, 7);
  const jd = lunar.jd;
  const lunarMonthLength = getLunarMonthLength(lunar.month, lunar.year, lunar.leap, 7);

  // Weekday: (jd + 1) % 7 => 0 = Sunday, 1 = Monday ... 6 = Saturday
  const weekdayIndex = (jd + 1) % 7;
  const weekdayName = WEEKDAYS_VI[weekdayIndex];

  // Year Can Chi & Nap Am
  const yearInfo = getYearCanChi(lunar.year);

  // Month Can Chi
  const monthCanIdx = ((lunar.year * 12 + lunar.month + 3) % 10 + 10) % 10;
  const monthChiIdx = (lunar.month + 1) % 12;
  const monthCanChi = `${CAN[monthCanIdx]} ${CHI[monthChiIdx]}`;

  // Day Can Chi & Nap Am
  const dayCanIdx = (jd + 9) % 10;
  const dayChiIdx = (jd + 1) % 12;
  const dayCanChi = `${CAN[dayCanIdx]} ${CHI[dayChiIdx]}`;
  const daySexagenary = getSexagenaryIndex(dayCanIdx, dayChiIdx);
  const dayNapAm = NAP_AM_30[Math.floor(daySexagenary / 2)];

  // Solar term (Tiết khí) & next solar term countdown
  const solarTerm = getSolarTermName(jd, 7);
  const nextSolarTerm = getNextSolarTerm(jd, 7);

  // Day Hoàng Đạo / Hắc Đạo via 12-star Thanh Long wheel
  const thanhLongStart = THANH_LONG_START_CHI[(lunar.month - 1) % 12];
  const starIdx = (dayChiIdx - thanhLongStart + 12) % 12;
  const star = TWELVE_STARS[starIdx];

  // 28 Stars (calibrated so JD 2451545 = 2000-01-01 maps accurately to Vietnamese 28-star wheel)
  const star28 = STARS_28[((jd + 11) % 28 + 28) % 28];

  // Bành Tổ Bách Kỵ
  const banhTo = {
    canNote: BANH_TO_CAN[dayCanIdx],
    chiNote: BANH_TO_CHI[dayChiIdx],
  };

  // Astronomical Moon Phase
  const moonPhase = getMoonPhaseInfo(lunar.day, lunarMonthLength);

  // 12 Trực
  const trucIdx = (dayChiIdx - monthChiIdx + 12) % 12;
  const truc = TRUC_LIST[trucIdx];

  // Directions & Age conflicts
  const hyThan = HY_THAN_BY_CAN[dayCanIdx];
  const taiThan = TAI_THAN_BY_CAN[dayCanIdx];
  const xungChiIdx = (dayChiIdx + 6) % 12;
  const xungCanIdx = (dayCanIdx + 6) % 10;
  const xungTuoi = `${CAN[xungCanIdx]} ${CHI[xungChiIdx]}`;
  const tamHop = TAM_HOP_GROUPS[dayChiIdx % 4];

  // 12 Hours of the day
  const startHourCan = (dayCanIdx % 5) * 2;
  const auspiciousSet = new Set(HOANG_DAO_HOURS_BY_CHI[dayChiIdx % 6]);
  const hours: AuspiciousHour[] = HOUR_RANGES.map((hr, idx) => ({
    chi: hr.chi,
    timeRange: hr.range,
    startHour: hr.start,
    endHour: hr.end,
    canChi: `${CAN[(startHourCan + idx) % 10]} ${hr.chi}`,
    isHoangDao: auspiciousSet.has(idx),
  }));
  const hoangDaoHours = hours.filter((h) => h.isHoangDao);

  // Holidays
  const holidays: HolidayItem[] = [];
  for (const h of SOLAR_HOLIDAYS) {
    if (h.day === day && h.month === month) holidays.push(h);
  }
  if (!lunar.leap) {
    for (const h of LUNAR_HOLIDAYS) {
      if (h.day === lunar.day && h.month === lunar.month) holidays.push(h);
    }
    if (lunar.month === 12 && lunar.day === lunarMonthLength) {
      holidays.push({
        day: lunar.day,
        month: 12,
        name: 'Tất Niên — Đêm Giao Thừa',
        kind: 'lunar',
        isMajor: true,
        isDayOff: true,
        daysOffLabel: 'Nghỉ Tết Nguyên Đán',
      });
    }
  }

  // Season by Lunar Month (Xuân: 1-3, Hạ: 4-6, Thu: 7-9, Đông: 10-12)
  let season: 'spring' | 'summer' | 'autumn' | 'winter' = 'spring';
  let seasonLabel = 'Mùa Xuân';
  if (lunar.month >= 4 && lunar.month <= 6) {
    season = 'summer';
    seasonLabel = 'Mùa Hạ';
  } else if (lunar.month >= 7 && lunar.month <= 9) {
    season = 'autumn';
    seasonLabel = 'Mùa Thu';
  } else if (lunar.month >= 10) {
    season = 'winter';
    seasonLabel = 'Mùa Đông';
  }

  const quote = DAILY_QUOTES[((jd % DAILY_QUOTES.length) + DAILY_QUOTES.length) % DAILY_QUOTES.length];

  return {
    solar: { day, month, year },
    lunar,
    lunarMonthLength,
    jd,
    weekdayIndex,
    weekdayName,
    yearCanChi: yearInfo.canChi,
    monthCanChi,
    dayCanChi,
    dayCanIndex: dayCanIdx,
    dayChiIndex: dayChiIdx,
    yearZodiac: yearInfo.zodiac,
    dayNapAm,
    yearNapAm: yearInfo.napAm,
    solarTerm,
    nextSolarTerm,
    dayStatus: star.status,
    dayStarName: star.name,
    star28,
    banhTo,
    moonPhase,
    truc,
    hyThan,
    taiThan,
    xungTuoi,
    tamHop,
    hours,
    hoangDaoHours,
    holidays,
    season,
    seasonLabel,
    quote,
  };
}

export function getNextTetCountdown(from: SolarDate): {
  daysRemaining: number;
  tetSolar: SolarDate;
  tetLunarYear: number;
  tetCanChi: string;
} {
  const fromJd = jdFromDate(from.day, from.month, from.year);
  const currentLunar = convertSolar2Lunar(from.day, from.month, from.year, 7);
  let targetLunarYear = currentLunar.year;
  let tetSolar = convertLunar2Solar(1, 1, targetLunarYear, false, 7);
  let tetJd = tetSolar ? jdFromDate(tetSolar.day, tetSolar.month, tetSolar.year) : fromJd;

  if (tetJd < fromJd) {
    targetLunarYear += 1;
    tetSolar = convertLunar2Solar(1, 1, targetLunarYear, false, 7);
    tetJd = tetSolar ? jdFromDate(tetSolar.day, tetSolar.month, tetSolar.year) : fromJd;
  }

  const finalSolar = tetSolar ?? { day: 1, month: 2, year: targetLunarYear };
  return {
    daysRemaining: Math.max(0, tetJd - fromJd),
    tetSolar: finalSolar,
    tetLunarYear: targetLunarYear,
    tetCanChi: getYearCanChi(targetLunarYear).canChi,
  };
}

export function formatSolarKey(day: number, month: number, year: number): string {
  return `${year}-${month.toString().padStart(2, '0')}-${day.toString().padStart(2, '0')}`;
}

/**
 * Returns chronological upcoming Vietnamese public days off and cultural holidays
 * starting from `from` (inclusive of today when daysRemaining === 0).
 */
export function getUpcomingHolidaysAndDaysOff(
  from: SolarDate,
  onlyDaysOff = false,
  limit = 8,
): UpcomingHolidayItem[] {
  const fromJd = jdFromDate(from.day, from.month, from.year);
  const items: Array<UpcomingHolidayItem & { jd: number }> = [];

  for (const yearOffset of [0, 1]) {
    const y = from.year + yearOffset;

    for (const h of SOLAR_HOLIDAYS) {
      if (onlyDaysOff && !h.isDayOff) continue;
      const jd = jdFromDate(h.day, h.month, y);
      if (jd < fromJd || jd > fromJd + 370) continue;
      const lunar = convertSolar2Lunar(h.day, h.month, y, 7);
      items.push({
        name: h.name,
        kind: 'solar',
        isMajor: h.isMajor,
        isDayOff: Boolean(h.isDayOff),
        daysOffLabel: h.daysOffLabel,
        solar: { day: h.day, month: h.month, year: y },
        lunarLabel: `${lunar.day}/${lunar.month} ÂL`,
        daysRemaining: jd - fromJd,
        jd,
      });
    }

    for (const h of LUNAR_HOLIDAYS) {
      // Avoid listing Mùng 2 & Mùng 3 separately in compact reminder list (keep Mùng 1 Tết as anchor)
      if (h.month === 1 && (h.day === 2 || h.day === 3)) continue;
      if (onlyDaysOff && !h.isDayOff) continue;
      const solar = convertLunar2Solar(h.day, h.month, y, false, 7);
      if (!solar) continue;
      const jd = jdFromDate(solar.day, solar.month, solar.year);
      if (jd < fromJd || jd > fromJd + 370) continue;
      items.push({
        name: h.name,
        kind: 'lunar',
        isMajor: h.isMajor,
        isDayOff: Boolean(h.isDayOff),
        daysOffLabel: h.daysOffLabel,
        solar,
        lunarLabel: `${h.day}/${h.month} ÂL`,
        daysRemaining: jd - fromJd,
        jd,
      });
    }
  }

  items.sort((a, b) => a.jd - b.jd);
  // Deduplicate by name + solar key
  const seen = new Set<string>();
  const unique: UpcomingHolidayItem[] = [];
  for (const item of items) {
    const key = `${item.name}-${item.solar.year}-${item.solar.month}-${item.solar.day}`;
    if (seen.has(key)) continue;
    seen.add(key);
    unique.push({
      name: item.name,
      kind: item.kind,
      isMajor: item.isMajor,
      isDayOff: item.isDayOff,
      daysOffLabel: item.daysOffLabel,
      solar: item.solar,
      lunarLabel: item.lunarLabel,
      daysRemaining: item.daysRemaining,
    });
    if (unique.length >= limit) break;
  }

  return unique;
}


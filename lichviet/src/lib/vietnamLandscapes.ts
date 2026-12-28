export type LandscapeRegion = 'all' | 'bac' | 'trung' | 'nam' | 'tuquy';

export interface VietnamLandscape {
  id: string;
  name: string;
  location: string;
  region: Exclude<LandscapeRegion, 'all'>;
  regionLabel: string;
  caption: string;
  src: string;
  /** Subtle scale crop for legacy framed art assets */
  zoom?: number;
}

export const VIETNAM_LANDSCAPES: VietnamLandscape[] = [
  {
    id: 'halong',
    name: 'Vịnh Hạ Long',
    location: 'Quảng Ninh · Di sản Thiên nhiên Thế giới',
    region: 'bac',
    regionLabel: 'Miền Bắc',
    caption: 'Bình minh rực rỡ trên vịnh di sản nghìn đảo đá vôi',
    src: '/src/assets/images/vietnam_scenic_halong_1798432571786.jpg',
  },
  {
    id: 'sapa',
    name: 'Ruộng bậc thang Mù Cang Chải',
    location: 'Yên Bái – Sa Pa · Tây Bắc',
    region: 'bac',
    regionLabel: 'Miền Bắc',
    caption: 'Mùa vàng lúa chín uốn lượn giữa biển mây đại ngàn',
    src: '/src/assets/images/vietnam_scenic_sapa_1798432572722.jpg',
  },
  {
    id: 'trangan',
    name: 'Tràng An – Tam Cốc',
    location: 'Ninh Bình · Cố đô Hoa Lư',
    region: 'bac',
    regionLabel: 'Miền Bắc',
    caption: 'Dòng Ngô Đồng xanh ngọc uốn quanh núi đá và đồng lúa chín',
    src: '/src/assets/images/vietnam_scenic_trangan_1798432573031.jpg',
  },
  {
    id: 'hoian',
    name: 'Phố cổ Hội An',
    location: 'Quảng Nam · Sông Hoài',
    region: 'trung',
    regionLabel: 'Miền Trung',
    caption: 'Đèn lồng rực rỡ soi bóng phố cổ và Chùa Cầu lúc chạng vạng',
    src: '/src/assets/images/vietnam_scenic_hoian_1798432574123.jpg',
  },
  {
    id: 'hue',
    name: 'Chùa Thiên Mụ & Sông Hương',
    location: 'Thừa Thiên Huế · Cố đô',
    region: 'trung',
    regionLabel: 'Miền Trung',
    caption: 'Hoàng hôn trầm mặc buông xuống tháp Phước Duyên bên dòng Hương Giang',
    src: '/src/assets/images/vietnam_scenic_hue_1798432576432.jpg',
  },
  {
    id: 'mekong',
    name: 'Đầm sen Đồng Tháp Mười',
    location: 'Đồng Tháp · Miền Tây Nam Bộ',
    region: 'nam',
    regionLabel: 'Miền Nam',
    caption: 'Sớm mai thanh bình trên vùng sông nước ngập tràn sắc sen hồng',
    src: '/src/assets/images/vietnam_scenic_mekong_1798432575250.jpg',
  },
  {
    id: 'tuquy-xuan',
    name: 'Hoa Đào Non Nước',
    location: 'Tranh lụa Mùa Xuân Việt Nam',
    region: 'tuquy',
    regionLabel: 'Tranh Tứ Quý',
    caption: 'Sắc đào thắm đón xuân sang trên nền núi non hùng vĩ',
    src: '/src/assets/images/vietnam_spring_art_1798393193385.jpg',
    zoom: 1.14,
  },
  {
    id: 'tuquy-ha',
    name: 'Hương Sen Mùa Hạ',
    location: 'Tranh lụa Mùa Hạ Việt Nam',
    region: 'tuquy',
    regionLabel: 'Tranh Tứ Quý',
    caption: 'Hồ sen tinh khiết tỏa hương trong nắng sớm thanh bình',
    src: '/src/assets/images/vietnam_summer_art_1798393196337.jpg',
    zoom: 1.14,
  },
  {
    id: 'tuquy-thu',
    name: 'Trăng Rằm Thu Việt',
    location: 'Tranh sơn mài Mùa Thu Việt Nam',
    region: 'tuquy',
    regionLabel: 'Tranh Tứ Quý',
    caption: 'Vầng trăng rằm in bóng nước êm đềm dưới hàng liễu rủ',
    src: '/src/assets/images/vietnam_autumn_art_1798393194576.jpg',
    zoom: 1.14,
  },
  {
    id: 'tuquy-dong',
    name: 'Mai Trắng Sương Sớm',
    location: 'Tranh thủy mặc Mùa Đông Việt Nam',
    region: 'tuquy',
    regionLabel: 'Tranh Tứ Quý',
    caption: 'Cành mai trắng điểm sương bên mái ngói cổ tĩnh tại',
    src: '/src/assets/images/vietnam_winter_art_1798393195320.jpg',
    zoom: 1.14,
  },
];

export type BlocBackdropStyle = 'full_scenic' | 'classic_paper';

export interface BackdropPreference {
  /** 'auto' rotates across scenic Vietnam photography each day; otherwise landscape id */
  selectedId: 'auto' | string;
  blocStyle: BlocBackdropStyle;
  holidayReminderDays: 1 | 3 | 7;
  reminderEnabled: boolean;
}

const PREF_KEY = 'lich_viet_bloc_pref_v2';

const DEFAULT_PREF: BackdropPreference = {
  selectedId: 'auto',
  blocStyle: 'full_scenic',
  holidayReminderDays: 7,
  reminderEnabled: true,
};

export function loadBackdropPreference(): BackdropPreference {
  try {
    const raw = window.localStorage.getItem(PREF_KEY);
    if (!raw) return DEFAULT_PREF;
    const parsed = JSON.parse(raw) as Partial<BackdropPreference>;
    return {
      selectedId: typeof parsed.selectedId === 'string' ? parsed.selectedId : 'auto',
      blocStyle: parsed.blocStyle === 'classic_paper' ? 'classic_paper' : 'full_scenic',
      holidayReminderDays:
        parsed.holidayReminderDays === 1 ||
        parsed.holidayReminderDays === 3 ||
        parsed.holidayReminderDays === 7
          ? parsed.holidayReminderDays
          : 7,
      reminderEnabled: typeof parsed.reminderEnabled === 'boolean' ? parsed.reminderEnabled : true,
    };
  } catch {
    return DEFAULT_PREF;
  }
}

export function saveBackdropPreference(pref: BackdropPreference): void {
  try {
    window.localStorage.setItem(PREF_KEY, JSON.stringify(pref));
  } catch {
    // Ignore storage quota errors
  }
}

/**
 * Resolves the active Vietnam scenic landscape for a given Julian Day.
 * In 'auto' mode, rotates daily through the 6 real scenic Vietnam landmarks first
 * so every bloc sheet opens with a fresh iconic Vietnamese landscape.
 */
export function resolveLandscapeForDay(jd: number, selectedId: 'auto' | string): VietnamLandscape {
  if (selectedId !== 'auto') {
    const found = VIETNAM_LANDSCAPES.find((item) => item.id === selectedId);
    if (found) return found;
  }
  const scenicPool = VIETNAM_LANDSCAPES.slice(0, 6);
  const idx = ((jd % scenicPool.length) + scenicPool.length) % scenicPool.length;
  return scenicPool[idx];
}

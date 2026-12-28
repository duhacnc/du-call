import type { LunarDate, SolarDate } from './vietnameseLunar';

export type CalendarEventType = 'gio' | 'sinhnhat' | 'le' | 'congviec';

export interface PersonalCalendarEvent {
  id: string;
  title: string;
  calendarType: 'lunar' | 'solar';
  day: number;
  month: number;
  year?: number; // Optional when repeatYearly is true
  repeatYearly: boolean;
  category: CalendarEventType;
  note?: string;
  createdAt: number;
}

const LS_EVENTS = 'lichviet.personalEvents.v1';
const LS_THEME = 'lichviet.theme.v1';

export const EVENT_CATEGORY_LABELS: Record<CalendarEventType, string> = {
  gio: 'Ngày giỗ / Cúng lễ',
  sinhnhat: 'Sinh nhật',
  le: 'Kỷ niệm gia đình',
  congviec: 'Công việc / Hẹn quan trọng',
};

const DEFAULT_STARTER_EVENTS: PersonalCalendarEvent[] = [
  {
    id: 'starter-ram-thang-gieng',
    title: 'Cúng Rằm & Đi lễ cầu an đầu năm',
    calendarType: 'lunar',
    day: 15,
    month: 1,
    repeatYearly: true,
    category: 'gio',
    note: 'Chuẩn bị hương hoa, mâm cúng gia tiên ngày Rằm Tháng Giêng.',
    createdAt: 1,
  },
  {
    id: 'starter-ong-tao',
    title: 'Chuẩn bị lễ tiễn Ông Công Ông Táo',
    calendarType: 'lunar',
    day: 23,
    month: 12,
    repeatYearly: true,
    category: 'gio',
    note: 'Cúng trước 12 giờ trưa ngày 23 tháng Chạp.',
    createdAt: 2,
  },
];

export function loadPersonalEvents(): PersonalCalendarEvent[] {
  try {
    const raw = localStorage.getItem(LS_EVENTS);
    if (!raw) return DEFAULT_STARTER_EVENTS;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as PersonalCalendarEvent[]) : DEFAULT_STARTER_EVENTS;
  } catch {
    return DEFAULT_STARTER_EVENTS;
  }
}

export function savePersonalEvents(events: PersonalCalendarEvent[]): void {
  try {
    localStorage.setItem(LS_EVENTS, JSON.stringify(events));
  } catch {
    // ignore quota errors
  }
}

export function getEventsForDate(
  events: PersonalCalendarEvent[],
  solar: SolarDate,
  lunar: LunarDate,
): PersonalCalendarEvent[] {
  return events.filter((ev) => {
    if (ev.calendarType === 'lunar') {
      if (lunar.leap) return false;
      const matchDayMonth = ev.day === lunar.day && ev.month === lunar.month;
      if (!matchDayMonth) return false;
      return ev.repeatYearly || !ev.year || ev.year === lunar.year;
    }
    const matchDayMonth = ev.day === solar.day && ev.month === solar.month;
    if (!matchDayMonth) return false;
    return ev.repeatYearly || !ev.year || ev.year === solar.year;
  });
}

export function loadThemeMode(): 'light' | 'dark' {
  try {
    const saved = localStorage.getItem(LS_THEME);
    if (saved === 'dark' || saved === 'light') return saved;
  } catch {
    // ignore
  }
  return 'light';
}

export function saveThemeMode(mode: 'light' | 'dark'): void {
  try {
    localStorage.setItem(LS_THEME, mode);
  } catch {
    // ignore
  }
}

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bell,
  BellOff,
  BookOpen,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Clock,
  Compass,
  Download,
  Image as ImageIcon,
  Layers,
  LayoutGrid,
  Loader2,
  MapPin,
  Plus,
  Sparkles,
  Star,
} from 'lucide-react';
import {
  EVENT_CATEGORY_LABELS,
  type PersonalCalendarEvent,
} from '../../lib/calendarEvents';
import { exportDailyLeafPng } from '../../lib/exportLeafCard';
import {
  LUNAR_MONTH_NAMES,
  getUpcomingHolidaysAndDaysOff,
  type DayDetailInfo,
  type SolarDate,
} from '../../lib/vietnameseLunar';
import {
  VIETNAM_LANDSCAPES,
  resolveLandscapeForDay,
  type BackdropPreference,
  type LandscapeRegion,
} from '../../lib/vietnamLandscapes';
import { MoonPhaseSvg } from './MoonPhaseSvg';

interface DailySheetViewProps {
  detail: DayDetailInfo;
  today: SolarDate;
  dayEvents: PersonalCalendarEvent[];
  tetCountdown: {
    daysRemaining: number;
    tetSolar: SolarDate;
    tetLunarYear: number;
    tetCanChi: string;
  };
  backdropPref: BackdropPreference;
  onUpdateBackdropPref: (next: BackdropPreference) => void;
  onStepDay: (delta: number) => void;
  onSelectDate: (date: SolarDate) => void;
  onJumpToday: () => void;
  onOpenMonthView: () => void;
  onOpenAddEvent: () => void;
  onOpenVanKhan: () => void;
  onOpenWidgetStudio: () => void;
}

function getVietnamClockParts(): { hours: number; minutes: number; seconds: number; text: string } {
  const now = new Date();
  const text = now.toLocaleTimeString('en-GB', {
    timeZone: 'Asia/Ho_Chi_Minh',
    hour12: false,
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
  const [h, m, s] = text.split(':').map(Number);
  return {
    hours: Number.isFinite(h) ? h : 12,
    minutes: Number.isFinite(m) ? m : 0,
    seconds: Number.isFinite(s) ? s : 0,
    text,
  };
}

export function DailySheetView({
  detail,
  today,
  dayEvents,
  tetCountdown,
  backdropPref,
  onUpdateBackdropPref,
  onStepDay,
  onSelectDate,
  onJumpToday,
  onOpenMonthView,
  onOpenAddEvent,
  onOpenVanKhan,
  onOpenWidgetStudio,
}: DailySheetViewProps) {
  const [showAllHours, setShowAllHours] = useState(false);
  const [artFailed, setArtFailed] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [clock, setClock] = useState(() => getVietnamClockParts());
  const [regionFilter, setRegionFilter] = useState<LandscapeRegion>('all');
  const [onlyDaysOff, setOnlyDaysOff] = useState(false);
  const [flipDirection, setFlipDirection] = useState<'next' | 'prev'>('next');
  const [notifStatus, setNotifStatus] = useState<string>('');
  const prevJdRef = useRef<number>(detail.jd);

  useEffect(() => {
    if (detail.jd !== prevJdRef.current) {
      setFlipDirection(detail.jd > prevJdRef.current ? 'next' : 'prev');
      prevJdRef.current = detail.jd;
    }
  }, [detail.jd]);

  useEffect(() => {
    const id = window.setInterval(() => setClock(getVietnamClockParts()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const activeLandscape = useMemo(
    () => resolveLandscapeForDay(detail.jd, backdropPref.selectedId),
    [detail.jd, backdropPref.selectedId],
  );

  useEffect(() => {
    setArtFailed(false);
  }, [activeLandscape.id]);

  // Keyboard arrow navigation for tearing daily bloc leaves
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.key === 'ArrowLeft') onStepDay(-1);
      if (e.key === 'ArrowRight') onStepDay(1);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onStepDay]);

  const upcomingHolidays = useMemo(
    () => getUpcomingHolidaysAndDaysOff(today, onlyDaysOff, 6),
    [today, onlyDaysOff],
  );

  const nextOfficialDayOff = useMemo(
    () => getUpcomingHolidaysAndDaysOff(today, true, 1)[0] ?? null,
    [today],
  );

  const imminentReminders = useMemo(() => {
    if (!backdropPref.reminderEnabled) return [];
    const all = getUpcomingHolidaysAndDaysOff(today, false, 8);
    return all.filter((item) => item.daysRemaining <= backdropPref.holidayReminderDays);
  }, [today, backdropPref.reminderEnabled, backdropPref.holidayReminderDays]);

  const filteredLandscapes = useMemo(() => {
    if (regionFilter === 'all') return VIETNAM_LANDSCAPES;
    return VIETNAM_LANDSCAPES.filter((item) => item.region === regionFilter);
  }, [regionFilter]);

  const isToday =
    detail.solar.day === today.day &&
    detail.solar.month === today.month &&
    detail.solar.year === today.year;

  const hasStatutoryDayOff = detail.holidays.some((h) => h.isDayOff);
  const isRedDay =
    detail.weekdayIndex === 0 || detail.holidays.some((h) => h.isMajor || h.isDayOff);
  const isFullScenic = backdropPref.blocStyle === 'full_scenic';

  const visibleHours = showAllHours ? detail.hours : detail.hoangDaoHours;

  const isCurrentHourSlot = (startHour: number, endHour: number) => {
    if (!isToday) return false;
    if (startHour === 23) return clock.hours === 23 || clock.hours < 1;
    return clock.hours >= startHour && clock.hours < endHour;
  };

  const liveHourInfo = detail.hours.find((h) => isCurrentHourSlot(h.startHour, h.endHour));
  const currentTimePct = ((clock.hours * 60 + clock.minutes) / (24 * 60)) * 100;
  const isoSelected = `${detail.solar.year}-${String(detail.solar.month).padStart(2, '0')}-${String(detail.solar.day).padStart(2, '0')}`;

  const handleDateInputChange = (val: string) => {
    const m = val.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!m) return;
    const y = Number(m[1]);
    if (y < 1900 || y > 2100) return;
    onSelectDate({ year: y, month: Number(m[2]), day: Number(m[3]) });
  };

  const handleExportPng = async () => {
    if (isExporting) return;
    setIsExporting(true);
    try {
      await exportDailyLeafPng(detail, activeLandscape, backdropPref.blocStyle);
    } finally {
      setIsExporting(false);
    }
  };

  const handleToggleBrowserNotification = async () => {
    const nextEnabled = !backdropPref.reminderEnabled;
    onUpdateBackdropPref({ ...backdropPref, reminderEnabled: nextEnabled });
    if (!nextEnabled) {
      setNotifStatus('Đã tắt nhắc ngày lễ trên màn hình.');
      return;
    }
    if (typeof window !== 'undefined' && 'Notification' in window) {
      try {
        const perm =
          Notification.permission === 'granted'
            ? 'granted'
            : await Notification.requestPermission();
        if (perm === 'granted' && nextOfficialDayOff) {
          new Notification('Lịch Việt — Nhắc ngày nghỉ lễ', {
            body: `${nextOfficialDayOff.name} (${nextOfficialDayOff.solar.day}/${nextOfficialDayOff.solar.month}/${nextOfficialDayOff.solar.year}) — còn ${nextOfficialDayOff.daysRemaining} ngày.`,
            icon: '/pwa-192x192.png',
          });
          setNotifStatus('Đã bật nhắc ngày nghỉ lễ Việt Nam.');
        } else {
          setNotifStatus('Đã bật thanh nhắc ngày lễ trực tiếp trong ứng dụng.');
        }
      } catch {
        setNotifStatus('Đã bật thanh nhắc ngày lễ trực tiếp trong ứng dụng.');
      }
    }
  };

  const timelineBlocks: Array<{ label: string; widthPct: number; isHoangDao: boolean }> = [
    { label: `Tý (00–01h)`, widthPct: (1 / 24) * 100, isHoangDao: detail.hours[0].isHoangDao },
    ...detail.hours.slice(1).map((h) => ({
      label: `${h.canChi} (${h.timeRange})`,
      widthPct: (2 / 24) * 100,
      isHoangDao: h.isHoangDao,
    })),
    { label: `Tý (23–24h)`, widthPct: (1 / 24) * 100, isHoangDao: detail.hours[0].isHoangDao },
  ];

  return (
    <div className="space-y-6">
      {/* Inline Imminent Holiday / Official Day-Off Reminder Strip (Zero Popups) */}
      {imminentReminders.length > 0 && (
        <div
          className="lv-surface border rounded-2xl px-4 sm:px-5 py-3 flex flex-wrap items-center justify-between gap-3"
          style={{
            borderColor: 'var(--lv-vermilion)',
            backgroundColor: 'var(--lv-vermilion-soft)',
          }}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <Bell className="w-4 h-4 lv-vermilion shrink-0" />
            <p className="text-xs sm:text-sm leading-snug">
              <span className="font-semibold lv-vermilion">
                {imminentReminders[0].isDayOff ? 'Nhắc ngày nghỉ lễ Việt Nam: ' : 'Sắp đến ngày lễ: '}
              </span>
              <span className="font-semibold">{imminentReminders[0].name}</span>
              <span className="lv-muted">
                {' '}
                · {imminentReminders[0].solar.day}/{imminentReminders[0].solar.month}/
                {imminentReminders[0].solar.year} ({imminentReminders[0].lunarLabel})
                {imminentReminders[0].daysOffLabel ? ` · ${imminentReminders[0].daysOffLabel}` : ''}
              </span>
            </p>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            <span className="text-xs font-mono font-semibold tabular-nums lv-vermilion">
              {imminentReminders[0].daysRemaining === 0
                ? 'Hôm nay'
                : `Còn ${imminentReminders[0].daysRemaining} ngày`}
            </span>
            <button
              type="button"
              onClick={() => onSelectDate(imminentReminders[0].solar)}
              className="text-xs font-semibold underline cursor-pointer whitespace-nowrap"
            >
              Xem tờ lịch
            </button>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* LEFT COLUMN (7 cols): Authentic Vietnamese Tear-Off Lịch Bloc Quyển + Vietnam Scenic Picker */}
        <div className="lg:col-span-7 space-y-5">
          {/* Physical Lịch Bloc Quyển Shell with Stacked Pages Underneath */}
          <div className="relative">
            <article
              key={`${detail.solar.year}-${detail.solar.month}-${detail.solar.day}`}
              className={`relative border rounded-2xl overflow-hidden shadow-sm ${
                flipDirection === 'next' ? 'lv-bloc-next' : 'lv-bloc-prev'
              }`}
              style={{
                borderColor: isFullScenic ? 'rgba(180, 130, 60, 0.35)' : 'var(--lv-border)',
                backgroundColor: isFullScenic ? '#1a1410' : 'var(--lv-surface)',
              }}
            >
              {/* TOP NẸP LỊCH BLOC (Lacquered Crimson Binding Spine with Brass Rivets) */}
              <div
                className="relative px-4 sm:px-6 py-3 flex items-center justify-between gap-3 text-amber-50 border-b-2"
                style={{
                  background: 'linear-gradient(90deg, #881616 0%, #B91C1C 50%, #7F1D1D 100%)',
                  borderColor: '#D99B26',
                }}
              >
                {/* Left Brass Rivet + Year */}
                <div className="flex items-center gap-2.5 min-w-0">
                  <span
                    aria-hidden="true"
                    className="w-3.5 h-3.5 rounded-full shrink-0 border border-amber-900/70 shadow-inner"
                    style={{
                      background:
                        'radial-gradient(circle at 35% 35%, #FEF3C7 0%, #D97706 70%, #78350F 100%)',
                    }}
                  />
                  <span className="text-xs font-semibold tracking-wide truncate">
                    Lịch Bloc Việt Nam
                  </span>
                </div>

                {/* Center Lunar Year & Solar Term */}
                <div className="hidden sm:flex items-center gap-2 text-xs text-amber-100/95 font-medium whitespace-nowrap">
                  <span>Năm {detail.yearCanChi}</span>
                  <span aria-hidden="true" className="opacity-60">·</span>
                  <span>Tiết {detail.solarTerm}</span>
                </div>

                {/* Right Quick Controls + Brass Rivet */}
                <div className="flex items-center gap-2 shrink-0">
                  <label
                    title="Chọn nhanh ngày bất kỳ"
                    className="relative w-8 h-8 rounded-lg bg-black/25 hover:bg-black/40 text-amber-50 flex items-center justify-center cursor-pointer transition-colors"
                  >
                    <Calendar className="w-3.5 h-3.5 pointer-events-none" />
                    <input
                      type="date"
                      aria-label="Chọn nhanh ngày bất kỳ"
                      value={isoSelected}
                      min="1900-01-01"
                      max="2100-12-31"
                      onChange={(e) => handleDateInputChange(e.target.value)}
                      className="absolute inset-0 opacity-0 cursor-pointer"
                    />
                  </label>
                  <span
                    aria-hidden="true"
                    className="w-3.5 h-3.5 rounded-full shrink-0 border border-amber-900/70 shadow-inner"
                    style={{
                      background:
                        'radial-gradient(circle at 35% 35%, #FEF3C7 0%, #D97706 70%, #78350F 100%)',
                    }}
                  />
                </div>
              </div>

              {/* Tear-off Perforation Strip (Răng cưa xé tờ lịch) */}
              <div
                aria-hidden="true"
                className="h-2.5 w-full lv-bloc-perforation"
                style={{
                  backgroundColor: isFullScenic ? 'rgba(20, 14, 10, 0.85)' : 'var(--lv-surface)',
                }}
              />

              {/* BLOC SHEET BODY — Full Scenic Backdrop OR Classic Paper with Scenic Header */}
              <div className="relative">
                {isFullScenic && (
                  <div className="absolute inset-0 overflow-hidden pointer-events-none">
                    {!artFailed ? (
                      <img
                        src={activeLandscape.src}
                        alt={`${activeLandscape.name} — ${activeLandscape.location}`}
                        referrerPolicy="no-referrer"
                        onError={() => setArtFailed(true)}
                        style={{
                          transform: activeLandscape.zoom
                            ? `scale(${activeLandscape.zoom})`
                            : undefined,
                        }}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="w-full h-full bg-gradient-to-br from-stone-900 via-red-950 to-amber-950" />
                    )}
                    {/* Calibrated multi-stop scrim so Vietnam landscape glows while bloc typography maintains high WCAG contrast */}
                    <div
                      className="absolute inset-0"
                      style={{
                        background:
                          'linear-gradient(180deg, rgba(16,12,9,0.58) 0%, rgba(16,12,9,0.34) 36%, rgba(16,12,9,0.68) 72%, rgba(16,12,9,0.9) 100%)',
                      }}
                    />
                  </div>
                )}

                {/* Classic Mode Top Scenic Panorama */}
                {!isFullScenic && (
                  <div className="relative h-52 sm:h-60 overflow-hidden bg-stone-900">
                    {!artFailed ? (
                      <img
                        src={activeLandscape.src}
                        alt={`${activeLandscape.name} — ${activeLandscape.location}`}
                        referrerPolicy="no-referrer"
                        onError={() => setArtFailed(true)}
                        style={{
                          transform: activeLandscape.zoom
                            ? `scale(${activeLandscape.zoom})`
                            : undefined,
                        }}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="w-full h-full bg-gradient-to-br from-stone-800 via-stone-700 to-amber-950" />
                    )}
                    <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-black/10" />
                    <div className="absolute bottom-3.5 inset-x-5 flex items-end justify-between gap-3 text-white">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 text-xs text-amber-200 font-medium">
                          <MapPin className="w-3.5 h-3.5 shrink-0" />
                          <span className="truncate">{activeLandscape.name}</span>
                        </div>
                        <p className="text-[11px] text-white/80 truncate mt-0.5">
                          {activeLandscape.location}
                        </p>
                      </div>
                      <span className="text-[11px] text-white/80 whitespace-nowrap shrink-0">
                        {activeLandscape.regionLabel}
                      </span>
                    </div>
                  </div>
                )}

                {/* PRINTED BLOC LEAF CONTENT */}
                <div
                  className={`relative z-10 p-5 sm:p-7 space-y-5 ${
                    isFullScenic ? 'text-white' : ''
                  }`}
                >
                  {/* Row 1: Classic Lịch Bloc Header (Solar Month/Year + Scenic Credit + Leaf Flip Buttons) */}
                  <div
                    className="flex items-center justify-between gap-3 pb-3.5 border-b"
                    style={{
                      borderColor: isFullScenic ? 'rgba(255, 255, 255, 0.22)' : 'var(--lv-border)',
                    }}
                  >
                    <div className="min-w-0">
                      <h1 className="font-serif text-xl sm:text-2xl font-bold tracking-tight">
                        Tháng {detail.solar.month}, {detail.solar.year}
                      </h1>
                      <p
                        className={`text-xs mt-0.5 truncate ${
                          isFullScenic ? 'text-amber-100/85' : 'lv-muted'
                        }`}
                      >
                        {isFullScenic
                          ? `${activeLandscape.name} · ${activeLandscape.regionLabel}`
                          : `Dương lịch${isToday ? ' · Hôm nay' : ''} · ${detail.seasonLabel}`}
                      </p>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => onStepDay(-1)}
                        aria-label="Tờ lịch hôm trước"
                        className={`w-10 h-10 rounded-xl flex items-center justify-center cursor-pointer transition-colors ${
                          isFullScenic
                            ? 'bg-black/40 hover:bg-black/60 text-white border border-white/20 backdrop-blur-xs'
                            : 'lv-subtle border hover:opacity-90'
                        }`}
                      >
                        <ChevronLeft className="w-5 h-5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onStepDay(1)}
                        aria-label="Xé sang tờ hôm sau"
                        className={`w-10 h-10 rounded-xl flex items-center justify-center cursor-pointer transition-colors ${
                          isFullScenic
                            ? 'bg-black/40 hover:bg-black/60 text-white border border-white/20 backdrop-blur-xs'
                            : 'lv-subtle border hover:opacity-90'
                        }`}
                      >
                        <ChevronRight className="w-5 h-5" />
                      </button>
                    </div>
                  </div>

                  {/* Row 2: Authentic 3-Zone Lịch Bloc Centerpiece (Left Almanac · Giant Solar Day · Right Almanac) */}
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-center py-2">
                    {/* Left Printed Margin Column (Desktop) */}
                    <div
                      className={`hidden sm:flex sm:col-span-3 flex-col gap-3 text-xs pr-3 border-r ${
                        isFullScenic ? 'text-amber-50/90' : ''
                      }`}
                      style={{
                        borderColor: isFullScenic
                          ? 'rgba(255, 255, 255, 0.2)'
                          : 'var(--lv-border)',
                      }}
                    >
                      <div>
                        <div className={isFullScenic ? 'text-amber-200/80 text-[11px]' : 'lv-muted text-[11px]'}>
                          Ngũ hành ngày
                        </div>
                        <div className="font-semibold mt-0.5">{detail.dayNapAm}</div>
                      </div>
                      <div>
                        <div className={isFullScenic ? 'text-amber-200/80 text-[11px]' : 'lv-muted text-[11px]'}>
                          Trực trong ngày
                        </div>
                        <div className="font-semibold mt-0.5">{detail.truc.name}</div>
                      </div>
                      <div>
                        <div className={isFullScenic ? 'text-amber-200/80 text-[11px]' : 'lv-muted text-[11px]'}>
                          Hỷ Thần / Tài Thần
                        </div>
                        <div className="font-semibold mt-0.5">
                          {detail.hyThan} · {detail.taiThan}
                        </div>
                      </div>
                    </div>

                    {/* Center Monumental Solar Day Numeral — Unmistakably Lịch Bloc */}
                    <div className="sm:col-span-6 text-center">
                      <div
                        className={`text-sm sm:text-base font-bold tracking-wider ${
                          isRedDay
                            ? isFullScenic
                              ? 'text-amber-300'
                              : 'lv-vermilion'
                            : isFullScenic
                              ? 'text-white/90'
                              : 'lv-muted'
                        }`}
                      >
                        {detail.weekdayName}
                        {isToday ? ' · Hôm nay' : ''}
                      </div>

                      <div
                        className={`font-serif text-[6.75rem] sm:text-[8.5rem] font-bold leading-[0.92] tabular-nums my-2 select-none ${
                          isRedDay && !isFullScenic ? 'lv-vermilion' : ''
                        }`}
                        style={
                          isFullScenic
                            ? {
                                color: isRedDay ? '#FEF08A' : '#FFFFFF',
                                textShadow: '0 6px 26px rgba(0, 0, 0, 0.55)',
                              }
                            : undefined
                        }
                      >
                        {detail.solar.day}
                      </div>

                      <div
                        className={`text-xs font-semibold tabular-nums ${
                          detail.dayStatus === 'hoang_dao'
                            ? isFullScenic
                              ? 'text-amber-300'
                              : 'lv-gold'
                            : isFullScenic
                              ? 'text-white/80'
                              : 'lv-muted'
                        }`}
                      >
                        {detail.dayStatus === 'hoang_dao'
                          ? `Ngày Hoàng Đạo · Sao ${detail.dayStarName}`
                          : `Ngày Hắc Đạo · Sao ${detail.dayStarName}`}
                      </div>
                    </div>

                    {/* Right Printed Margin Column (Desktop) */}
                    <div
                      className={`hidden sm:flex sm:col-span-3 flex-col gap-3 text-xs pl-3 border-l text-right ${
                        isFullScenic ? 'text-amber-50/90' : ''
                      }`}
                      style={{
                        borderColor: isFullScenic
                          ? 'rgba(255, 255, 255, 0.2)'
                          : 'var(--lv-border)',
                      }}
                    >
                      <div>
                        <div className={isFullScenic ? 'text-amber-200/80 text-[11px]' : 'lv-muted text-[11px]'}>
                          Tiết khí
                        </div>
                        <div className="font-semibold mt-0.5">{detail.solarTerm}</div>
                      </div>
                      <div>
                        <div className={isFullScenic ? 'text-amber-200/80 text-[11px]' : 'lv-muted text-[11px]'}>
                          Tuổi xung
                        </div>
                        <div className="font-semibold mt-0.5">{detail.xungTuoi}</div>
                      </div>
                      <div>
                        <div className={isFullScenic ? 'text-amber-200/80 text-[11px]' : 'lv-muted text-[11px]'}>
                          Sao nhị thập bát tú
                        </div>
                        <div className="font-semibold mt-0.5 truncate">
                          {detail.star28.name.split(' (')[0]}
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Row 3: Classic Framed Lunar Date Seal Box (Ô Âm Lịch Đặc Trưng Của Tờ Lịch Bloc) */}
                  <div
                    className="rounded-xl p-4 sm:p-5 border"
                    style={{
                      backgroundColor: isFullScenic
                        ? 'rgba(18, 13, 10, 0.62)'
                        : 'var(--lv-surface-subtle)',
                      borderColor: isFullScenic
                        ? 'rgba(253, 230, 138, 0.4)'
                        : 'var(--lv-border)',
                      backdropFilter: isFullScenic ? 'blur(8px)' : undefined,
                    }}
                  >
                    <div className="flex items-center justify-between gap-4">
                      <div className="min-w-0">
                        <div
                          className={`text-[11px] font-medium ${
                            isFullScenic ? 'text-amber-200/85' : 'lv-muted'
                          }`}
                        >
                          Âm lịch chuẩn Việt Nam · {detail.moonPhase.label} ({detail.moonPhase.illuminationPct}%)
                        </div>
                        <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5 mt-1">
                          <span
                            className={`font-serif text-3xl sm:text-4xl font-bold tabular-nums ${
                              isFullScenic ? 'text-amber-300' : 'lv-vermilion'
                            }`}
                          >
                            {detail.lunar.day}
                          </span>
                          <span className="text-base sm:text-lg font-semibold">
                            {LUNAR_MONTH_NAMES[detail.lunar.month]}
                            {detail.lunar.leap ? ' (Nhuận)' : ''}
                          </span>
                          <span
                            className={`text-xs ${
                              isFullScenic ? 'text-white/75' : 'lv-muted'
                            }`}
                          >
                            ({detail.lunarMonthLength === 30 ? 'Tháng đủ' : 'Tháng thiếu'})
                          </span>
                        </div>
                        <div
                          className={`text-xs mt-1.5 ${
                            isFullScenic ? 'text-white/85' : 'lv-muted'
                          }`}
                        >
                          Ngày <strong className="font-semibold">{detail.dayCanChi}</strong>
                          <span className="mx-1.5" aria-hidden="true">·</span>
                          Tháng <strong className="font-semibold">{detail.monthCanChi}</strong>
                          <span className="mx-1.5" aria-hidden="true">·</span>
                          Năm <strong className="font-semibold">{detail.yearCanChi}</strong>
                        </div>
                      </div>
                      <div className="shrink-0">
                        <MoonPhaseSvg phase={detail.moonPhase.phase} size={46} />
                      </div>
                    </div>
                  </div>

                  {/* Row 4: Official Vietnamese Holiday / Day-Off & Personal Events on Leaf */}
                  {(detail.holidays.length > 0 || dayEvents.length > 0) && (
                    <div
                      className="rounded-xl px-4 py-3 border space-y-2"
                      style={{
                        backgroundColor: hasStatutoryDayOff
                          ? isFullScenic
                            ? 'rgba(185, 28, 28, 0.72)'
                            : 'var(--lv-vermilion-soft)'
                          : isFullScenic
                            ? 'rgba(20, 14, 10, 0.56)'
                            : 'var(--lv-surface-subtle)',
                        borderColor: hasStatutoryDayOff
                          ? isFullScenic
                            ? 'rgba(253, 230, 138, 0.55)'
                            : 'var(--lv-vermilion)'
                          : isFullScenic
                            ? 'rgba(255, 255, 255, 0.2)'
                            : 'var(--lv-border)',
                      }}
                    >
                      {detail.holidays.map((h) => (
                        <div
                          key={`${h.kind}-${h.name}`}
                          className="flex flex-wrap items-baseline justify-between gap-2"
                        >
                          <span
                            className={`text-sm font-bold ${
                              isFullScenic ? 'text-amber-200' : 'lv-vermilion'
                            }`}
                          >
                            {h.name}
                          </span>
                          <span
                            className={`text-xs font-medium ${
                              isFullScenic ? 'text-white/90' : 'lv-muted'
                            }`}
                          >
                            {h.isDayOff
                              ? `${h.daysOffLabel ?? 'Nghỉ lễ chính thức'}`
                              : h.kind === 'lunar'
                                ? 'Lễ truyền thống Âm lịch'
                                : 'Ngày lễ Dương lịch'}
                          </span>
                        </div>
                      ))}
                      {dayEvents.map((ev) => (
                        <div key={ev.id} className="flex items-baseline justify-between gap-3">
                          <div className="min-w-0">
                            <span className="text-sm font-semibold">{ev.title}</span>
                            {ev.note && (
                              <p
                                className={`text-xs mt-0.5 ${
                                  isFullScenic ? 'text-white/80' : 'lv-muted'
                                }`}
                              >
                                {ev.note}
                              </p>
                            )}
                          </div>
                          <span
                            className={`text-xs shrink-0 ${
                              isFullScenic ? 'text-amber-200' : 'lv-gold'
                            }`}
                          >
                            {EVENT_CATEGORY_LABELS[ev.category]}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Row 5: Traditional Vietnamese Ca Dao Quote */}
                  <blockquote
                    className="pt-3.5 border-t text-center space-y-1"
                    style={{
                      borderColor: isFullScenic ? 'rgba(255, 255, 255, 0.2)' : 'var(--lv-border)',
                    }}
                  >
                    <p className="font-serif italic text-base sm:text-lg leading-relaxed text-balance">
                      “{detail.quote.text}”
                    </p>
                    <footer
                      className={`text-xs ${
                        isFullScenic ? 'text-amber-100/80' : 'lv-muted'
                      }`}
                    >
                      — {detail.quote.author}
                    </footer>
                  </blockquote>

                  {/* Row 6: Tactile Tear-Off & Leaf Actions Bar */}
                  <div
                    className="pt-4 border-t flex flex-wrap items-center justify-between gap-2.5"
                    style={{
                      borderColor: isFullScenic ? 'rgba(255, 255, 255, 0.2)' : 'var(--lv-border)',
                    }}
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => void handleExportPng()}
                        disabled={isExporting}
                        className="min-h-[42px] px-4 rounded-xl text-xs font-semibold text-white inline-flex items-center gap-2 cursor-pointer whitespace-nowrap transition-opacity hover:opacity-92 disabled:opacity-60"
                        style={{ backgroundColor: '#B91C1C' }}
                      >
                        {isExporting ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                          <Download className="w-4 h-4" />
                        )}
                        <span>Tải tờ lịch ảnh</span>
                      </button>

                      <button
                        type="button"
                        onClick={onOpenWidgetStudio}
                        className={`min-h-[42px] px-3.5 rounded-xl text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap border transition-colors ${
                          isFullScenic
                            ? 'bg-black/40 hover:bg-black/55 text-white border-white/25'
                            : 'lv-subtle hover:opacity-90'
                        }`}
                      >
                        <LayoutGrid className="w-3.5 h-3.5" />
                        <span>Tạo Widget / Icon</span>
                      </button>

                      <button
                        type="button"
                        onClick={onOpenAddEvent}
                        className={`min-h-[42px] px-3.5 rounded-xl text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap border transition-colors ${
                          isFullScenic
                            ? 'bg-black/40 hover:bg-black/55 text-white border-white/25'
                            : 'lv-subtle hover:opacity-90'
                        }`}
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Ngày giỗ</span>
                      </button>

                      <button
                        type="button"
                        onClick={onOpenVanKhan}
                        className={`min-h-[42px] px-3.5 rounded-xl text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap border transition-colors ${
                          isFullScenic
                            ? 'bg-black/40 hover:bg-black/55 text-white border-white/25'
                            : 'lv-subtle hover:opacity-90'
                        }`}
                      >
                        <BookOpen className="w-3.5 h-3.5" />
                        <span>Văn khấn</span>
                      </button>
                    </div>

                    <div className="flex items-center gap-2">
                      {!isToday && (
                        <button
                          type="button"
                          onClick={onJumpToday}
                          className={`text-xs font-semibold hover:underline cursor-pointer min-h-[40px] px-2 whitespace-nowrap ${
                            isFullScenic ? 'text-amber-300' : 'lv-vermilion'
                          }`}
                        >
                          Về hôm nay
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={onOpenMonthView}
                        className={`text-xs font-medium hover:underline cursor-pointer min-h-[40px] px-2 whitespace-nowrap ${
                          isFullScenic ? 'text-white/85' : 'lv-muted'
                        }`}
                      >
                        Lịch tháng {detail.solar.month}
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </article>

            {/* Stacked Bloc Paper Edges Underneath (Visualizing the 365-Leaf Wall Calendar Book) */}
            <div
              aria-hidden="true"
              className="mx-3 h-2 border-x border-b rounded-b-xl lv-surface opacity-90"
            />
            <div
              aria-hidden="true"
              className="mx-6 h-1.5 border-x border-b rounded-b-lg lv-subtle opacity-75"
            />
          </div>

          {/* VIETNAM SCENIC LANDSCAPE COLLECTION PICKER (Bộ Ảnh Phong Cảnh Việt Nam) */}
          <section className="lv-surface border rounded-2xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <ImageIcon className="w-4 h-4 lv-vermilion shrink-0" />
                  <h2 className="font-serif text-base sm:text-lg font-semibold">
                    Bộ ảnh nền Phong cảnh Việt Nam
                  </h2>
                </div>
                <p className="text-xs lv-muted mt-0.5">
                  {backdropPref.selectedId === 'auto'
                    ? `Đang tự động đổi cảnh theo từng tờ lịch · Hôm nay: ${activeLandscape.name}`
                    : `Đang cố định nền: ${activeLandscape.name} (${activeLandscape.location})`}
                </p>
              </div>

              {/* Bloc Display Style Toggle */}
              <div className="flex items-center gap-1 p-1 rounded-xl lv-subtle border">
                <button
                  type="button"
                  onClick={() =>
                    onUpdateBackdropPref({ ...backdropPref, blocStyle: 'full_scenic' })
                  }
                  className={`min-h-[34px] px-3 rounded-lg text-xs font-medium cursor-pointer whitespace-nowrap transition-colors ${
                    isFullScenic ? 'text-white shadow-xs' : 'lv-muted'
                  }`}
                  style={isFullScenic ? { backgroundColor: 'var(--lv-vermilion)' } : undefined}
                >
                  Ảnh nền toàn tờ
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onUpdateBackdropPref({ ...backdropPref, blocStyle: 'classic_paper' })
                  }
                  className={`min-h-[34px] px-3 rounded-lg text-xs font-medium cursor-pointer whitespace-nowrap transition-colors ${
                    !isFullScenic ? 'text-white shadow-xs' : 'lv-muted'
                  }`}
                  style={!isFullScenic ? { backgroundColor: 'var(--lv-vermilion)' } : undefined}
                >
                  Giấy bloc cổ điển
                </button>
              </div>
            </div>

            {/* Region Filter Row */}
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: 'all', label: 'Tất cả (10)' },
                  { id: 'bac', label: 'Miền Bắc' },
                  { id: 'trung', label: 'Miền Trung' },
                  { id: 'nam', label: 'Miền Nam' },
                  { id: 'tuquy', label: 'Tranh Tứ Quý' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setRegionFilter(tab.id)}
                  className={`min-h-[34px] px-3 rounded-lg text-xs font-medium border cursor-pointer whitespace-nowrap transition-colors ${
                    regionFilter === tab.id ? 'lv-vermilion font-semibold' : 'lv-muted lv-subtle'
                  }`}
                  style={
                    regionFilter === tab.id
                      ? {
                          borderColor: 'var(--lv-vermilion)',
                          backgroundColor: 'var(--lv-vermilion-soft)',
                        }
                      : undefined
                  }
                >
                  {tab.label}
                </button>
              ))}

              <button
                type="button"
                onClick={() => onUpdateBackdropPref({ ...backdropPref, selectedId: 'auto' })}
                className={`min-h-[34px] px-3 rounded-lg text-xs font-medium border cursor-pointer whitespace-nowrap inline-flex items-center gap-1.5 ml-auto transition-colors ${
                  backdropPref.selectedId === 'auto'
                    ? 'lv-gold font-semibold'
                    : 'lv-muted lv-subtle'
                }`}
                style={
                  backdropPref.selectedId === 'auto'
                    ? {
                        borderColor: 'var(--lv-gold)',
                        backgroundColor: 'var(--lv-gold-soft)',
                      }
                    : undefined
                }
              >
                <Layers className="w-3.5 h-3.5" />
                <span>Tự động đổi mỗi ngày</span>
              </button>
            </div>

            {/* Horizontal Scenic Thumbnail Strip */}
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-2.5">
              {filteredLandscapes.map((scene) => {
                const isSelected = activeLandscape.id === scene.id;
                return (
                  <button
                    key={scene.id}
                    type="button"
                    onClick={() =>
                      onUpdateBackdropPref({ ...backdropPref, selectedId: scene.id })
                    }
                    className="group relative aspect-[16/10] rounded-xl overflow-hidden border text-left cursor-pointer transition-transform active:scale-[0.98]"
                    style={{
                      borderColor: isSelected ? 'var(--lv-vermilion)' : 'var(--lv-border)',
                      boxShadow: isSelected ? '0 0 0 2px var(--lv-vermilion)' : undefined,
                    }}
                  >
                    <img
                      src={scene.src}
                      alt={scene.name}
                      referrerPolicy="no-referrer"
                      loading="lazy"
                      className="w-full h-full object-cover transition-transform duration-200 group-hover:scale-105"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent" />
                    <div className="absolute bottom-1.5 inset-x-2 text-white">
                      <div className="text-[11px] font-semibold leading-tight truncate">
                        {scene.name}
                      </div>
                      <div className="text-[10px] text-white/75 truncate">{scene.regionLabel}</div>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>
        </div>

        {/* RIGHT COLUMN (5 cols): Holiday & Day-Off Reminders, Live Clock, Almanac & Countdowns */}
        <div className="lg:col-span-5 space-y-6">
          {/* DEDICATED VIETNAMESE OFFICIAL DAYS OFF & HOLIDAY REMINDERS CARD */}
          <section className="lv-surface border rounded-2xl p-6 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <Bell className="w-4 h-4 lv-vermilion shrink-0" />
                  <h2 className="font-serif text-lg font-semibold">
                    Nhắc ngày nghỉ &amp; Lễ Việt Nam
                  </h2>
                </div>
                <p className="text-xs lv-muted mt-0.5">
                  Nghỉ lễ chính thức theo Bộ luật Lao động &amp; Lễ truyền thống
                </p>
              </div>
              <button
                type="button"
                onClick={() => void handleToggleBrowserNotification()}
                className="min-h-[36px] px-3 rounded-xl border text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap lv-subtle"
                style={
                  backdropPref.reminderEnabled
                    ? { borderColor: 'var(--lv-vermilion)', color: 'var(--lv-vermilion)' }
                    : undefined
                }
              >
                {backdropPref.reminderEnabled ? (
                  <Bell className="w-3.5 h-3.5" />
                ) : (
                  <BellOff className="w-3.5 h-3.5" />
                )}
                <span>{backdropPref.reminderEnabled ? 'Đang nhắc' : 'Đã tắt'}</span>
              </button>
            </div>

            {notifStatus && <p className="text-xs lv-jade">{notifStatus}</p>}

            {/* Next Statutory Day Off Hero Strip */}
            {nextOfficialDayOff && (
              <button
                type="button"
                onClick={() => onSelectDate(nextOfficialDayOff.solar)}
                className="w-full text-left p-4 rounded-xl border flex items-center justify-between gap-3 cursor-pointer transition-opacity hover:opacity-92"
                style={{
                  borderColor: 'var(--lv-vermilion)',
                  backgroundColor: 'var(--lv-vermilion-soft)',
                }}
              >
                <div className="min-w-0 space-y-0.5">
                  <div className="text-[11px] font-semibold lv-vermilion">
                    Kỳ nghỉ lễ chính thức gần nhất · {nextOfficialDayOff.daysOffLabel}
                  </div>
                  <div className="font-serif text-base font-bold truncate">
                    {nextOfficialDayOff.name}
                  </div>
                  <div className="text-xs lv-muted tabular-nums">
                    {nextOfficialDayOff.solar.day}/{nextOfficialDayOff.solar.month}/
                    {nextOfficialDayOff.solar.year} · {nextOfficialDayOff.lunarLabel}
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <div className="font-serif text-3xl font-bold tabular-nums lv-vermilion leading-none">
                    {nextOfficialDayOff.daysRemaining}
                  </div>
                  <div className="text-[11px] lv-muted mt-1">
                    {nextOfficialDayOff.daysRemaining === 0 ? 'hôm nay' : 'ngày nữa'}
                  </div>
                </div>
              </button>
            )}

            {/* Filter & Reminder Lead-Time Bar */}
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-1 p-0.5 rounded-lg lv-subtle border">
                <button
                  type="button"
                  onClick={() => setOnlyDaysOff(false)}
                  className={`px-2.5 py-1 rounded-md font-medium cursor-pointer whitespace-nowrap ${
                    !onlyDaysOff ? 'text-white' : 'lv-muted'
                  }`}
                  style={!onlyDaysOff ? { backgroundColor: 'var(--lv-vermilion)' } : undefined}
                >
                  Tất cả lễ
                </button>
                <button
                  type="button"
                  onClick={() => setOnlyDaysOff(true)}
                  className={`px-2.5 py-1 rounded-md font-medium cursor-pointer whitespace-nowrap ${
                    onlyDaysOff ? 'text-white' : 'lv-muted'
                  }`}
                  style={onlyDaysOff ? { backgroundColor: 'var(--lv-vermilion)' } : undefined}
                >
                  Chỉ ngày nghỉ lễ
                </button>
              </div>

              <div className="flex items-center gap-1 lv-muted">
                <span>Nhắc trước:</span>
                {([1, 3, 7] as const).map((days) => (
                  <button
                    key={days}
                    type="button"
                    onClick={() =>
                      onUpdateBackdropPref({ ...backdropPref, holidayReminderDays: days })
                    }
                    className={`px-2 py-0.5 rounded-md font-mono tabular-nums cursor-pointer ${
                      backdropPref.holidayReminderDays === days
                        ? 'lv-vermilion font-bold underline'
                        : 'hover:underline'
                    }`}
                  >
                    {days}n
                  </button>
                ))}
              </div>
            </div>

            {/* Upcoming Chronological Holiday List */}
            <div className="divide-y" style={{ borderColor: 'var(--lv-border)' }}>
              {upcomingHolidays.map((item) => (
                <button
                  key={`${item.name}-${item.solar.year}-${item.solar.month}-${item.solar.day}`}
                  type="button"
                  onClick={() => onSelectDate(item.solar)}
                  className="w-full py-2.5 flex items-center justify-between gap-3 text-left cursor-pointer hover:opacity-80 transition-opacity"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-semibold truncate">
                      <span className={item.isDayOff ? 'lv-vermilion' : ''}>{item.name}</span>
                    </div>
                    <div className="text-xs lv-muted tabular-nums">
                      {item.solar.day}/{item.solar.month}/{item.solar.year} · {item.lunarLabel}
                      {item.isDayOff && item.daysOffLabel ? ` · ${item.daysOffLabel}` : ''}
                    </div>
                  </div>
                  <span
                    className={`text-xs font-mono font-semibold tabular-nums shrink-0 ${
                      item.isDayOff ? 'lv-vermilion' : 'lv-gold'
                    }`}
                  >
                    {item.daysRemaining === 0 ? 'Hôm nay' : `+${item.daysRemaining} ngày`}
                  </span>
                </button>
              ))}
            </div>
          </section>

          {/* Live Vietnam Clock & 24h Hoàng Đạo Bar */}
          <section className="lv-surface border rounded-2xl p-6 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <Clock className="w-4 h-4 lv-gold shrink-0" />
                  <h2 className="font-serif text-lg font-semibold">
                    {showAllHours ? '12 Khung giờ trong ngày' : 'Giờ Hoàng Đạo'}
                  </h2>
                </div>
                {isToday && liveHourInfo && (
                  <p className="text-xs lv-muted mt-1 tabular-nums">
                    Giờ Việt Nam <span className="font-mono font-semibold">{clock.text}</span> ·{' '}
                    <span className={liveHourInfo.isHoangDao ? 'lv-gold font-semibold' : ''}>
                      Giờ {liveHourInfo.canChi} ({liveHourInfo.isHoangDao ? 'Hoàng Đạo' : 'Hắc Đạo'})
                    </span>
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setShowAllHours((v) => !v)}
                className="text-xs font-medium lv-muted hover:underline cursor-pointer whitespace-nowrap pt-0.5"
              >
                {showAllHours ? 'Chỉ giờ tốt' : 'Đủ 12 giờ'}
              </button>
            </div>

            {/* 24-Hour Hoàng Đạo Visual Timeline Strip */}
            <div className="space-y-1.5">
              <div
                className="relative h-3 rounded-full overflow-hidden flex border"
                style={{ borderColor: 'var(--lv-border)' }}
                aria-label="Biểu đồ 24 giờ Hoàng Đạo trong ngày"
              >
                {timelineBlocks.map((seg, idx) => (
                  <div
                    key={idx}
                    title={`${seg.label} — ${seg.isHoangDao ? 'Hoàng Đạo' : 'Hắc Đạo'}`}
                    style={{
                      width: `${seg.widthPct}%`,
                      backgroundColor: seg.isHoangDao
                        ? 'var(--lv-gold)'
                        : 'var(--lv-surface-subtle)',
                      opacity: seg.isHoangDao ? 0.85 : 1,
                    }}
                    className="h-full border-r last:border-r-0 border-black/10"
                  />
                ))}
                {isToday && (
                  <div
                    title={`Hiện tại: ${clock.text}`}
                    style={{
                      left: `${currentTimePct}%`,
                      backgroundColor: 'var(--lv-vermilion)',
                    }}
                    className="absolute top-0 bottom-0 w-0.5 -translate-x-1/2"
                  />
                )}
              </div>
              <div className="flex justify-between text-[10px] font-mono tabular-nums lv-muted">
                <span>00h</span>
                <span>06h</span>
                <span>12h</span>
                <span>18h</span>
                <span>24h</span>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-x-3.5 gap-y-2.5">
              {visibleHours.map((hr) => {
                const liveNow = isCurrentHourSlot(hr.startHour, hr.endHour);
                return (
                  <div
                    key={hr.chi}
                    className="py-2 px-3 rounded-xl border transition-colors"
                    style={{
                      borderColor: liveNow ? 'var(--lv-vermilion)' : 'var(--lv-border)',
                      backgroundColor: liveNow
                        ? 'var(--lv-vermilion-soft)'
                        : hr.isHoangDao
                          ? 'var(--lv-surface-subtle)'
                          : 'transparent',
                    }}
                  >
                    <div className="flex items-baseline justify-between gap-1">
                      <span className="text-sm font-semibold">{hr.canChi}</span>
                      <span
                        className={`text-[11px] font-medium ${
                          liveNow
                            ? 'lv-vermilion'
                            : hr.isHoangDao
                              ? 'lv-gold'
                              : 'lv-muted'
                        }`}
                      >
                        {liveNow ? 'Hiện tại' : hr.isHoangDao ? 'Hoàng Đạo' : 'Hắc Đạo'}
                      </span>
                    </div>
                    <div className="text-xs font-mono tabular-nums lv-muted mt-0.5">
                      {hr.timeRange}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Xuất Hành, Hợp – Xung, 28 Sao & Bành Tổ */}
          <section className="lv-surface border rounded-2xl p-6 space-y-5">
            <div className="flex items-center gap-2">
              <Compass className="w-4 h-4 lv-vermilion shrink-0" />
              <h2 className="font-serif text-lg font-semibold">Phong thủy &amp; Nên – Kiêng</h2>
            </div>

            <dl
              className="grid grid-cols-2 gap-4 pb-5 border-b text-sm"
              style={{ borderColor: 'var(--lv-border)' }}
            >
              <div>
                <dt className="text-xs lv-muted">Hướng Hỷ Thần</dt>
                <dd className="font-semibold mt-0.5">{detail.hyThan}</dd>
              </div>
              <div>
                <dt className="text-xs lv-muted">Hướng Tài Thần</dt>
                <dd className="font-semibold mt-0.5">{detail.taiThan}</dd>
              </div>
              <div>
                <dt className="text-xs lv-muted">Tuổi xung trong ngày</dt>
                <dd className="font-semibold mt-0.5">{detail.xungTuoi}</dd>
              </div>
              <div>
                <dt className="text-xs lv-muted">Tam hợp</dt>
                <dd className="font-semibold mt-0.5">{detail.tamHop}</dd>
              </div>
            </dl>

            <div
              className="grid grid-cols-1 sm:grid-cols-2 gap-4 pb-5 border-b text-sm"
              style={{ borderColor: 'var(--lv-border)' }}
            >
              <div className="space-y-1">
                <div className="text-xs font-semibold lv-jade">Việc nên làm ({detail.truc.name})</div>
                <p className="text-xs leading-relaxed">
                  {detail.truc.goodFor.join(', ')}.
                </p>
              </div>
              <div className="space-y-1">
                <div className="text-xs font-semibold lv-vermilion">Việc nên tránh</div>
                <p className="text-xs leading-relaxed lv-muted">
                  {detail.truc.avoidFor.join(', ')}.
                </p>
              </div>
            </div>

            <div className="space-y-3 text-xs">
              <div className="flex items-start gap-2.5">
                <Star className="w-3.5 h-3.5 lv-gold shrink-0 mt-0.5" />
                <div className="space-y-0.5">
                  <div>
                    <span className="font-semibold">{detail.star28.name}</span>
                    <span className="mx-1.5 lv-muted" aria-hidden="true">·</span>
                    <span className={detail.star28.rating === 'tot' ? 'lv-jade font-semibold' : 'lv-muted'}>
                      {detail.star28.rating === 'tot' ? 'Sao Tốt (Cát tinh)' : 'Sao Bình / Thận trọng'}
                    </span>
                  </div>
                  <p className="lv-muted leading-relaxed">{detail.star28.note}</p>
                </div>
              </div>

              <div className="pt-2 border-t space-y-1 lv-muted" style={{ borderColor: 'var(--lv-border)' }}>
                <div className="font-semibold text-[11px]">Bành Tổ Bách Kỵ</div>
                <p>{detail.banhTo.canNote}. {detail.banhTo.chiNote}.</p>
              </div>
            </div>
          </section>

          {/* Dual Countdown Strip: Tết Nguyên Đán & Next Solar Term */}
          <section className="lv-surface border rounded-2xl divide-y" style={{ borderColor: 'var(--lv-border)' }}>
            <div className="p-5 flex items-center justify-between gap-4">
              <div className="space-y-1 min-w-0">
                <div className="flex items-center gap-1.5 text-xs lv-vermilion font-semibold">
                  <Sparkles className="w-3.5 h-3.5 shrink-0" />
                  <span>Tết {tetCountdown.tetCanChi} {tetCountdown.tetLunarYear}</span>
                </div>
                <p className="text-xs lv-muted tabular-nums">
                  Mùng 1 Tết: {tetCountdown.tetSolar.day}/{tetCountdown.tetSolar.month}/
                  {tetCountdown.tetSolar.year} Dương lịch
                </p>
              </div>
              <div className="text-right shrink-0">
                <div className="font-serif text-3xl font-bold tabular-nums lv-vermilion leading-none">
                  {tetCountdown.daysRemaining}
                </div>
                <div className="text-[11px] lv-muted mt-1">ngày nữa</div>
              </div>
            </div>

            <div className="px-5 py-3.5 flex items-center justify-between gap-3 text-xs">
              <span className="lv-muted">
                Tiết khí kế tiếp: <strong className="font-semibold">{detail.nextSolarTerm.name}</strong> (
                {detail.nextSolarTerm.solar.day}/{detail.nextSolarTerm.solar.month})
              </span>
              <span className="font-mono tabular-nums lv-gold font-semibold shrink-0">
                +{detail.nextSolarTerm.daysUntil} ngày
              </span>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}

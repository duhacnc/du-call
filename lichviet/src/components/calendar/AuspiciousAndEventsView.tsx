import { useMemo, useState } from 'react';
import {
  ArrowUpRight,
  BookOpen,
  CalendarHeart,
  Check,
  Copy,
  Minus,
  Plus,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {
  EVENT_CATEGORY_LABELS,
  type CalendarEventType,
  type PersonalCalendarEvent,
} from '../../lib/calendarEvents';
import {
  formatVietnameseLunarDateClause,
  VAN_KHAN_TEMPLATES,
} from '../../lib/vanKhanData';
import {
  checkBirthYearCompatibility,
  convertLunar2Solar,
  getDayDetail,
  getDaysInSolarMonth,
  getLunarMonthLength,
  getYearCanChi,
  jdFromDate,
  LUNAR_HOLIDAYS,
  LUNAR_MONTH_NAMES,
  SOLAR_HOLIDAYS,
  type BirthYearCompatibility,
  type DayDetailInfo,
  type SolarDate,
} from '../../lib/vietnameseLunar';

export type UtilitiesSubTab = 'auspicious' | 'vankhan' | 'holidays' | 'events';

interface AuspiciousAndEventsViewProps {
  today: SolarDate;
  selectedDate: SolarDate;
  initialSubTab?: UtilitiesSubTab;
  events: PersonalCalendarEvent[];
  onAddEvent: (event: PersonalCalendarEvent) => void;
  onDeleteEvent: (id: string) => void;
  onOpenDateInDaily: (date: SolarDate) => void;
}

const PURPOSES = [
  { id: 'all', label: 'Tất cả ngày Hoàng Đạo', keyword: '' },
  { id: 'cuoi', label: 'Cưới hỏi', keyword: 'Cưới hỏi' },
  { id: 'khaitruong', label: 'Khai trương', keyword: 'Khai trương' },
  { id: 'xuathanh', label: 'Xuất hành', keyword: 'Xuất hành' },
  { id: 'nhaptrach', label: 'Nhập trạch', keyword: 'Nhập trạch' },
  { id: 'kyket', label: 'Ký hợp đồng', keyword: 'Ký' },
  { id: 'khoicong', label: 'Khởi công / Động thổ', keyword: 'Khởi công' },
];

export function AuspiciousAndEventsView({
  today,
  selectedDate,
  initialSubTab = 'auspicious',
  events,
  onAddEvent,
  onDeleteEvent,
  onOpenDateInDaily,
}: AuspiciousAndEventsViewProps) {
  const [subTab, setSubTab] = useState<UtilitiesSubTab>(initialSubTab);

  // Auspicious Finder + Birth-Year Compatibility State
  const [findMonth, setFindMonth] = useState(selectedDate.month);
  const [findYear, setFindYear] = useState(selectedDate.year);
  const [purposeId, setPurposeId] = useState('all');
  const [birthYearInput, setBirthYearInput] = useState('');
  const [hideConflictingAge, setHideConflictingAge] = useState(true);

  // Văn khấn State
  const [selectedPrayerId, setSelectedPrayerId] = useState(VAN_KHAN_TEMPLATES[0].id);
  const [homeownerName, setHomeownerName] = useState('');
  const [prayerFontSize, setPrayerFontSize] = useState(16);
  const [copiedPrayer, setCopiedPrayer] = useState(false);

  // Yearly Holidays State
  const [holidayYear, setHolidayYear] = useState(today.year);

  // Add Event Form State
  const selectedDetail = useMemo(
    () => getDayDetail(selectedDate.day, selectedDate.month, selectedDate.year),
    [selectedDate.day, selectedDate.month, selectedDate.year],
  );
  const [evTitle, setEvTitle] = useState('');
  const [evCalType, setEvCalType] = useState<'lunar' | 'solar'>('lunar');
  const [evDay, setEvDay] = useState(selectedDetail.lunar.day);
  const [evMonth, setEvMonth] = useState(selectedDetail.lunar.month);
  const [evCategory, setEvCategory] = useState<CalendarEventType>('gio');
  const [evRepeat, setEvRepeat] = useState(true);
  const [evNote, setEvNote] = useState('');

  const parsedBirthYear = useMemo(() => {
    const num = Number(birthYearInput.trim());
    return Number.isInteger(num) && num >= 1920 && num <= 2030 ? num : null;
  }, [birthYearInput]);

  const birthYearInfo = useMemo(
    () => (parsedBirthYear ? getYearCanChi(parsedBirthYear) : null),
    [parsedBirthYear],
  );

  // Compute matching auspicious days for findMonth / findYear + optional Birth Year filter
  const auspiciousDays = useMemo<
    Array<{ day: DayDetailInfo; compat: BirthYearCompatibility | null }>
  >(() => {
    const daysCount = getDaysInSolarMonth(findMonth, findYear);
    const purpose = PURPOSES.find((p) => p.id === purposeId);
    const list: Array<{ day: DayDetailInfo; compat: BirthYearCompatibility | null }> = [];

    for (let d = 1; d <= daysCount; d++) {
      const info = getDayDetail(d, findMonth, findYear);
      if (info.dayStatus !== 'hoang_dao') continue;
      if (purpose && purpose.keyword) {
        const matches = info.truc.goodFor.some((item) =>
          item.toLowerCase().includes(purpose.keyword.toLowerCase()),
        );
        if (!matches) continue;
      }
      const compat = parsedBirthYear ? checkBirthYearCompatibility(parsedBirthYear, info) : null;
      if (compat && hideConflictingAge && compat.relation === 'xung') continue;
      list.push({ day: info, compat });
    }
    return list;
  }, [findMonth, findYear, purposeId, parsedBirthYear, hideConflictingAge]);

  const activePrayer =
    VAN_KHAN_TEMPLATES.find((p) => p.id === selectedPrayerId) ?? VAN_KHAN_TEMPLATES[0];
  const prayerDateClause = useMemo(
    () => formatVietnameseLunarDateClause(selectedDetail),
    [selectedDetail],
  );
  const renderedPrayerText = useMemo(
    () =>
      activePrayer.buildBody(
        prayerDateClause,
        homeownerName.trim() || '........................ (Họ và tên gia chủ)',
      ),
    [activePrayer, prayerDateClause, homeownerName],
  );

  const handleCopyPrayer = async () => {
    try {
      await navigator.clipboard.writeText(renderedPrayerText);
      setCopiedPrayer(true);
      window.setTimeout(() => setCopiedPrayer(false), 1800);
    } catch {
      // ignore clipboard restrictions
    }
  };

  // Compute all major Solar + Lunar holidays for holidayYear sorted chronologically
  const todayJd = useMemo(() => jdFromDate(today.day, today.month, today.year), [today]);

  const yearlyHolidays = useMemo(() => {
    const items: Array<{
      name: string;
      kind: 'solar' | 'lunar';
      isMajor: boolean;
      solar: SolarDate;
      lunarLabel: string;
      weekday: string;
      jd: number;
      daysDiff: number;
    }> = [];

    for (const h of SOLAR_HOLIDAYS) {
      const detail = getDayDetail(h.day, h.month, holidayYear);
      items.push({
        name: h.name,
        kind: 'solar',
        isMajor: h.isMajor,
        solar: detail.solar,
        lunarLabel: `${detail.lunar.day}/${detail.lunar.month}${detail.lunar.leap ? 'N' : ''} ÂL`,
        weekday: detail.weekdayName,
        jd: detail.jd,
        daysDiff: detail.jd - todayJd,
      });
    }

    for (const lYr of [holidayYear - 1, holidayYear]) {
      for (const h of LUNAR_HOLIDAYS) {
        const sol = convertLunar2Solar(h.day, h.month, lYr, false, 7);
        if (sol && sol.year === holidayYear) {
          const detail = getDayDetail(sol.day, sol.month, sol.year);
          items.push({
            name: h.name,
            kind: 'lunar',
            isMajor: h.isMajor,
            solar: sol,
            lunarLabel: `${h.day}/${h.month} ÂL`,
            weekday: detail.weekdayName,
            jd: detail.jd,
            daysDiff: detail.jd - todayJd,
          });
        }
      }
      const len12 = getLunarMonthLength(12, lYr, false, 7);
      const solEve = convertLunar2Solar(len12, 12, lYr, false, 7);
      if (solEve && solEve.year === holidayYear) {
        const detail = getDayDetail(solEve.day, solEve.month, solEve.year);
        items.push({
          name: 'Tất Niên — Đêm Giao Thừa',
          kind: 'lunar',
          isMajor: true,
          solar: solEve,
          lunarLabel: `${len12}/12 ÂL`,
          weekday: detail.weekdayName,
          jd: detail.jd,
          daysDiff: detail.jd - todayJd,
        });
      }
    }

    return items.sort((a, b) => a.jd - b.jd);
  }, [holidayYear, todayJd]);

  const handleSaveEvent = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = evTitle.trim();
    if (!cleanTitle) return;
    onAddEvent({
      id: `ev-${Date.now()}`,
      title: cleanTitle,
      calendarType: evCalType,
      day: evDay,
      month: evMonth,
      year: evRepeat ? undefined : evCalType === 'lunar' ? selectedDetail.lunar.year : selectedDate.year,
      repeatYearly: evRepeat,
      category: evCategory,
      note: evNote.trim() || undefined,
      createdAt: Date.now(),
    });
    setEvTitle('');
    setEvNote('');
  };

  const getNextSolarOccurrence = (ev: PersonalCalendarEvent): SolarDate | null => {
    if (ev.calendarType === 'solar') {
      const candidateYear = ev.year ?? today.year;
      const candJd = jdFromDate(ev.day, ev.month, candidateYear);
      if (!ev.repeatYearly || candJd >= todayJd) {
        return { day: ev.day, month: ev.month, year: candidateYear };
      }
      return { day: ev.day, month: ev.month, year: today.year + 1 };
    }
    for (const y of [today.year - 1, today.year, today.year + 1]) {
      const maxD = getLunarMonthLength(ev.month, y, false, 7);
      const sol = convertLunar2Solar(Math.min(ev.day, maxD), ev.month, y, false, 7);
      if (sol && jdFromDate(sol.day, sol.month, sol.year) >= todayJd) {
        return sol;
      }
    }
    return null;
  };

  return (
    <div className="space-y-7">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="font-serif text-3xl font-semibold tracking-tight text-balance">
            Ngày tốt, Văn khấn &amp; Sổ tay Ngày giỗ
          </h1>
          <p className="text-sm lv-muted">
            Chọn ngày Hoàng Đạo hợp tuổi gia chủ, đọc văn khấn cổ truyền tự điền ngày Âm lịch và quản lý lịch nhắc hàng năm.
          </p>
        </div>

        <div className="inline-flex flex-wrap p-1 rounded-xl lv-subtle border gap-0.5">
          {(
            [
              { id: 'auspicious', label: 'Tìm ngày tốt' },
              { id: 'vankhan', label: 'Văn khấn' },
              { id: 'holidays', label: 'Lễ Tết' },
              { id: 'events', label: `Ngày giỗ (${events.length})` },
            ] as Array<{ id: UtilitiesSubTab; label: string }>
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setSubTab(t.id)}
              className={`px-3.5 py-2 rounded-lg text-xs font-semibold cursor-pointer transition-colors whitespace-nowrap ${
                subTab === t.id ? 'lv-surface shadow-xs' : 'lv-muted'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* TAB 1: Auspicious Day Finder with Birth-Year Compatibility */}
      {subTab === 'auspicious' && (
        <div className="space-y-5">
          <div className="lv-surface border rounded-2xl p-5 space-y-4">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5 items-end">
              <div className="space-y-1.5">
                <label htmlFor="aus-month" className="block text-xs font-medium lv-muted">
                  Tháng Dương lịch
                </label>
                <select
                  id="aus-month"
                  value={findMonth}
                  onChange={(e) => setFindMonth(Number(e.target.value))}
                  className="w-full lv-subtle border rounded-xl px-3 py-2 text-sm outline-none"
                >
                  {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
                    <option key={m} value={m} className="text-stone-900">
                      Tháng {m}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="aus-year" className="block text-xs font-medium lv-muted">
                  Năm
                </label>
                <input
                  id="aus-year"
                  type="number"
                  min={1900}
                  max={2100}
                  value={findYear}
                  onChange={(e) => {
                    const y = Number(e.target.value);
                    if (y >= 1900 && y <= 2100) setFindYear(y);
                  }}
                  className="w-full lv-subtle border rounded-xl px-3 py-2 text-sm font-mono tabular-nums outline-none"
                />
              </div>

              <div className="space-y-1.5 col-span-2 sm:col-span-1">
                <label htmlFor="aus-purpose" className="block text-xs font-medium lv-muted">
                  Mục đích
                </label>
                <select
                  id="aus-purpose"
                  value={purposeId}
                  onChange={(e) => setPurposeId(e.target.value)}
                  className="w-full lv-subtle border rounded-xl px-3 py-2 text-sm outline-none"
                >
                  {PURPOSES.map((p) => (
                    <option key={p.id} value={p.id} className="text-stone-900">
                      {p.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5 col-span-2 sm:col-span-1">
                <label htmlFor="aus-birth" className="block text-xs font-medium lv-muted">
                  Năm sinh gia chủ (tùy chọn)
                </label>
                <input
                  id="aus-birth"
                  type="number"
                  min={1920}
                  max={2030}
                  placeholder="VD: 1992"
                  value={birthYearInput}
                  onChange={(e) => setBirthYearInput(e.target.value)}
                  className="w-full lv-subtle border rounded-xl px-3 py-2 text-sm font-mono tabular-nums outline-none"
                />
              </div>
            </div>

            <div
              className="pt-3 border-t flex flex-wrap items-center justify-between gap-3 text-xs"
              style={{ borderColor: 'var(--lv-border)' }}
            >
              <div className="flex flex-wrap items-center gap-4">
                {birthYearInfo ? (
                  <>
                    <span className="font-medium">
                      Tuổi gia chủ: <strong className="lv-vermilion">{birthYearInfo.canChi}</strong> (
                      {birthYearInfo.napAm})
                    </span>
                    <label className="inline-flex items-center gap-1.5 cursor-pointer select-none lv-muted">
                      <input
                        type="checkbox"
                        checked={hideConflictingAge}
                        onChange={(e) => setHideConflictingAge(e.target.checked)}
                        className="w-3.5 h-3.5 accent-[var(--lv-vermilion)] cursor-pointer"
                      />
                      <span>Tự động loại bỏ ngày xung tuổi</span>
                    </label>
                  </>
                ) : (
                  <span className="lv-muted">
                    Nhập năm sinh để lọc nhanh ngày Tam Hợp, Lục Hợp và tránh ngày xung khắc.
                  </span>
                )}
              </div>

              <span className="lv-muted tabular-nums">
                Tìm thấy <strong className="lv-gold">{auspiciousDays.length}</strong> ngày phù hợp
              </span>
            </div>
          </div>

          {auspiciousDays.length === 0 ? (
            <div className="lv-surface border rounded-2xl p-8 text-center text-sm lv-muted">
              Không có ngày Hoàng Đạo nào khớp đúng bộ lọc này trong Tháng {findMonth}/{findYear}. Bạn có thể thử tháng tiếp theo hoặc chọn "Tất cả ngày Hoàng Đạo".
            </div>
          ) : (
            <div
              className="lv-surface border rounded-2xl divide-y overflow-hidden"
              style={{ borderColor: 'var(--lv-border)' }}
            >
              {auspiciousDays.map(({ day, compat }) => (
                <div
                  key={`${day.solar.year}-${day.solar.month}-${day.solar.day}`}
                  className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                  style={{ borderColor: 'var(--lv-border)' }}
                >
                  <div className="flex items-start gap-4 min-w-0">
                    <div className="w-16 shrink-0 text-center lv-subtle border rounded-xl py-2">
                      <div className="font-serif text-2xl font-bold tabular-nums leading-none">
                        {day.solar.day}
                      </div>
                      <div className="text-[11px] lv-muted mt-1">Th {day.solar.month}</div>
                    </div>
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                        <span className="text-sm font-semibold">{day.weekdayName}</span>
                        <span className="text-xs lv-vermilion font-medium tabular-nums">
                          {day.lunar.day}/{day.lunar.month}
                          {day.lunar.leap ? 'N' : ''} Âm lịch ({day.dayCanChi})
                        </span>
                        {compat && (
                          <span
                            className={`text-xs font-semibold ${
                              compat.relation === 'hop'
                                ? 'lv-jade'
                                : compat.relation === 'xung'
                                  ? 'lv-vermilion'
                                  : 'lv-muted'
                            }`}
                          >
                            · {compat.label}
                          </span>
                        )}
                      </div>
                      <div className="text-xs lv-muted">
                        <span className="lv-gold font-medium">Sao {day.dayStarName}</span> ·{' '}
                        {day.truc.name} · {day.star28.name.split(' (')[0]} · Hỷ Thần {day.hyThan}
                      </div>
                      <div className="text-xs lv-muted">
                        Giờ đẹp:{' '}
                        <span className="font-mono">
                          {day.hoangDaoHours
                            .slice(0, 4)
                            .map((h) => `${h.chi} (${h.startHour}–${h.endHour}h)`)
                            .join(', ')}
                        </span>
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => onOpenDateInDaily(day.solar)}
                    className="lv-subtle border min-h-[40px] px-3.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer shrink-0 self-start sm:self-center whitespace-nowrap"
                  >
                    <span>Xem chi tiết</span>
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: Văn khấn cổ truyền Việt Nam */}
      {subTab === 'vankhan' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Left: Template Picker & Personalization */}
          <div className="lg:col-span-4 space-y-4">
            <div className="lv-surface border rounded-2xl p-4 space-y-3">
              <div className="flex items-center gap-2 text-xs font-semibold lv-muted">
                <BookOpen className="w-3.5 h-3.5 lv-vermilion" />
                <span>Tự động điền thông tin</span>
              </div>
              <div className="space-y-1.5">
                <label htmlFor="vk-owner" className="block text-xs lv-muted">
                  Họ tên tín chủ (tùy chọn)
                </label>
                <input
                  id="vk-owner"
                  type="text"
                  value={homeownerName}
                  onChange={(e) => setHomeownerName(e.target.value)}
                  placeholder="Ví dụ: Nguyễn Văn An"
                  className="w-full lv-subtle border rounded-xl px-3 py-2 text-sm outline-none"
                />
              </div>
              <div className="text-xs lv-muted">
                Ngày Âm lịch đang chọn:{' '}
                <strong className="lv-vermilion">{prayerDateClause}</strong>
              </div>
            </div>

            <div
              className="lv-surface border rounded-2xl divide-y overflow-hidden"
              style={{ borderColor: 'var(--lv-border)' }}
            >
              {VAN_KHAN_TEMPLATES.map((tpl) => {
                const active = tpl.id === activePrayer.id;
                return (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => setSelectedPrayerId(tpl.id)}
                    className="w-full p-4 text-left cursor-pointer transition-colors"
                    style={{
                      borderColor: 'var(--lv-border)',
                      backgroundColor: active ? 'var(--lv-vermilion-soft)' : 'transparent',
                    }}
                  >
                    <div className={`text-sm font-semibold ${active ? 'lv-vermilion' : ''}`}>
                      {tpl.title}
                    </div>
                    <div className="text-xs lv-muted mt-0.5">{tpl.occasion}</div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right: Readable Ceremonial Sheet */}
          <article className="lg:col-span-8 lv-surface border rounded-2xl p-6 sm:p-8 space-y-5">
            <div
              className="pb-4 border-b flex flex-wrap items-start justify-between gap-4"
              style={{ borderColor: 'var(--lv-border)' }}
            >
              <div className="space-y-1">
                <h2 className="font-serif text-2xl font-semibold">{activePrayer.title}</h2>
                <p className="text-xs lv-muted">{activePrayer.summary}</p>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setPrayerFontSize((s) => Math.max(13, s - 2))}
                  aria-label="Giảm cỡ chữ"
                  className="w-9 h-9 rounded-lg lv-subtle border flex items-center justify-center cursor-pointer"
                >
                  <Minus className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setPrayerFontSize((s) => Math.min(24, s + 2))}
                  aria-label="Tăng cỡ chữ"
                  className="w-9 h-9 rounded-lg lv-subtle border flex items-center justify-center cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => void handleCopyPrayer()}
                  className="lv-subtle border min-h-[36px] px-3 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  {copiedPrayer ? <Check className="w-3.5 h-3.5 lv-jade" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedPrayer ? 'Đã chép' : 'Sao chép'}</span>
                </button>
              </div>
            </div>

            <div className="lv-subtle border rounded-xl px-4 py-3 text-xs leading-relaxed">
              <strong className="lv-gold">Lễ vật gợi ý:</strong>{' '}
              <span className="lv-muted">{activePrayer.offerings}</span>
            </div>

            <div
              className="font-serif whitespace-pre-line leading-relaxed max-w-2xl"
              style={{ fontSize: `${prayerFontSize}px`, lineHeight: 1.85 }}
            >
              {renderedPrayerText}
            </div>
          </article>
        </div>
      )}

      {/* TAB 3: Yearly Vietnamese Holidays */}
      {subTab === 'holidays' && (
        <div className="space-y-4">
          <div className="lv-surface border rounded-2xl p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-2.5">
              <Sparkles className="w-4 h-4 lv-vermilion shrink-0" />
              <span className="text-sm font-semibold">
                Danh sách ngày Lễ &amp; Tết năm {holidayYear} ({getYearCanChi(holidayYear).canChi})
              </span>
            </div>

            <div className="flex items-center gap-2">
              <label htmlFor="hol-year" className="text-xs lv-muted">
                Chọn năm:
              </label>
              <input
                id="hol-year"
                type="number"
                min={1900}
                max={2100}
                value={holidayYear}
                onChange={(e) => {
                  const y = Number(e.target.value);
                  if (y >= 1900 && y <= 2100) setHolidayYear(y);
                }}
                className="w-24 lv-subtle border rounded-xl px-3 py-1.5 text-sm font-mono tabular-nums outline-none"
              />
            </div>
          </div>

          <div
            className="lv-surface border rounded-2xl divide-y overflow-hidden"
            style={{ borderColor: 'var(--lv-border)' }}
          >
            {yearlyHolidays.map((item) => (
              <button
                key={`${item.kind}-${item.name}-${item.jd}`}
                type="button"
                onClick={() => onOpenDateInDaily(item.solar)}
                className="w-full px-4 sm:px-5 py-3.5 flex items-center justify-between gap-4 text-left hover:opacity-90 cursor-pointer transition-opacity"
                style={{ borderColor: 'var(--lv-border)' }}
              >
                <div className="flex items-center gap-4 min-w-0">
                  <div className="w-24 shrink-0 font-mono text-xs tabular-nums">
                    <div className={`font-semibold ${item.isMajor ? 'lv-vermilion' : ''}`}>
                      {String(item.solar.day).padStart(2, '0')}/
                      {String(item.solar.month).padStart(2, '0')}/{item.solar.year}
                    </div>
                    <div className="lv-muted text-[11px]">{item.lunarLabel}</div>
                  </div>
                  <div className="min-w-0">
                    <div className={`text-sm font-semibold truncate ${item.isMajor ? 'lv-vermilion' : ''}`}>
                      {item.name}
                    </div>
                    <div className="text-xs lv-muted">
                      {item.weekday} · {item.kind === 'lunar' ? 'Lễ Âm lịch' : 'Lễ Dương lịch'}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-3 shrink-0">
                  <span className="text-xs font-mono tabular-nums lv-muted hidden sm:inline">
                    {item.daysDiff === 0 ? (
                      <strong className="lv-vermilion">Hôm nay</strong>
                    ) : item.daysDiff > 0 ? (
                      <span className="lv-gold">Còn {item.daysDiff} ngày</span>
                    ) : (
                      <span>Đã qua</span>
                    )}
                  </span>
                  <ArrowUpRight className="w-4 h-4 lv-muted" />
                </div>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* TAB 4: Personal Lunar/Solar Events & Anniversaries */}
      {subTab === 'events' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <form
            onSubmit={handleSaveEvent}
            className="lg:col-span-5 lv-surface border rounded-2xl p-6 space-y-4"
          >
            <div className="flex items-center gap-2">
              <CalendarHeart className="w-4 h-4 lv-vermilion shrink-0" />
              <h2 className="font-serif text-lg font-semibold">Thêm ngày giỗ / nhắc hẹn</h2>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="ev-title" className="block text-xs font-medium lv-muted">
                Tên sự kiện
              </label>
              <input
                id="ev-title"
                type="text"
                required
                value={evTitle}
                onChange={(e) => setEvTitle(e.target.value)}
                placeholder="Ví dụ: Ngày giỗ Ông Nội, Sinh nhật mẹ..."
                className="w-full lv-subtle border rounded-xl px-3.5 py-2.5 text-sm outline-none"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <span className="block text-xs font-medium lv-muted">Loại lịch</span>
                <div className="inline-flex p-1 rounded-xl lv-subtle border w-full">
                  <button
                    type="button"
                    onClick={() => setEvCalType('lunar')}
                    className={`flex-1 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                      evCalType === 'lunar' ? 'lv-surface shadow-xs lv-vermilion' : 'lv-muted'
                    }`}
                  >
                    Âm lịch
                  </button>
                  <button
                    type="button"
                    onClick={() => setEvCalType('solar')}
                    className={`flex-1 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                      evCalType === 'solar' ? 'lv-surface shadow-xs' : 'lv-muted'
                    }`}
                  >
                    Dương lịch
                  </button>
                </div>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="ev-cat" className="block text-xs font-medium lv-muted">
                  Phân loại
                </label>
                <select
                  id="ev-cat"
                  value={evCategory}
                  onChange={(e) => setEvCategory(e.target.value as CalendarEventType)}
                  className="w-full lv-subtle border rounded-xl px-3 py-2 text-xs outline-none min-h-[38px]"
                >
                  {(Object.keys(EVENT_CATEGORY_LABELS) as CalendarEventType[]).map((k) => (
                    <option key={k} value={k} className="text-stone-900">
                      {EVENT_CATEGORY_LABELS[k]}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label htmlFor="ev-day" className="block text-xs font-medium lv-muted">
                  Ngày ({evCalType === 'lunar' ? 'Âm' : 'Dương'})
                </label>
                <select
                  id="ev-day"
                  value={evDay}
                  onChange={(e) => setEvDay(Number(e.target.value))}
                  className="w-full lv-subtle border rounded-xl px-3 py-2 text-sm font-mono tabular-nums outline-none"
                >
                  {Array.from({ length: evCalType === 'lunar' ? 30 : 31 }, (_, i) => i + 1).map(
                    (d) => (
                      <option key={d} value={d} className="text-stone-900">
                        Ngày {d}
                      </option>
                    ),
                  )}
                </select>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="ev-month" className="block text-xs font-medium lv-muted">
                  Tháng ({evCalType === 'lunar' ? 'Âm' : 'Dương'})
                </label>
                <select
                  id="ev-month"
                  value={evMonth}
                  onChange={(e) => setEvMonth(Number(e.target.value))}
                  className="w-full lv-subtle border rounded-xl px-3 py-2 text-sm outline-none"
                >
                  {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
                    <option key={m} value={m} className="text-stone-900">
                      {evCalType === 'lunar' ? LUNAR_MONTH_NAMES[m] : `Tháng ${m}`}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="ev-note" className="block text-xs font-medium lv-muted">
                Ghi chú (tùy chọn)
              </label>
              <textarea
                id="ev-note"
                rows={2}
                value={evNote}
                onChange={(e) => setEvNote(e.target.value)}
                placeholder="Chuẩn bị lễ vật, địa điểm hoặc lời nhắc..."
                className="w-full lv-subtle border rounded-xl px-3.5 py-2 text-sm outline-none resize-none"
              />
            </div>

            <label className="flex items-center gap-2 text-xs cursor-pointer select-none">
              <input
                type="checkbox"
                checked={evRepeat}
                onChange={(e) => setEvRepeat(e.target.checked)}
                className="w-4 h-4 accent-[var(--lv-vermilion)] cursor-pointer"
              />
              <span>Lặp lại hàng năm theo đúng {evCalType === 'lunar' ? 'Âm lịch' : 'Dương lịch'}</span>
            </label>

            <button
              type="submit"
              className="w-full min-h-[44px] rounded-xl text-sm font-semibold text-white inline-flex items-center justify-center gap-2 cursor-pointer"
              style={{ backgroundColor: 'var(--lv-vermilion)' }}
            >
              <Plus className="w-4 h-4" />
              <span>Lưu vào Sổ tay Lịch Việt</span>
            </button>
          </form>

          <div className="lg:col-span-7 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-serif text-lg font-semibold">Sự kiện đã lưu</h2>
              <span className="text-xs lv-muted tabular-nums">{events.length} mục</span>
            </div>

            {events.length === 0 ? (
              <div className="lv-surface border rounded-2xl p-8 text-center text-sm lv-muted">
                Chưa có sự kiện nào. Thêm ngày giỗ Âm lịch hoặc sinh nhật bên trái để Lịch Việt tự động đánh dấu hàng năm.
              </div>
            ) : (
              <div
                className="lv-surface border rounded-2xl divide-y"
                style={{ borderColor: 'var(--lv-border)' }}
              >
                {events.map((ev) => {
                  const nextSolar = getNextSolarOccurrence(ev);
                  return (
                    <div
                      key={ev.id}
                      className="p-4 flex items-start justify-between gap-3"
                      style={{ borderColor: 'var(--lv-border)' }}
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="text-sm font-semibold">{ev.title}</div>
                        <div className="text-xs lv-muted tabular-nums">
                          <span
                            className={
                              ev.calendarType === 'lunar' ? 'lv-vermilion font-medium' : 'font-medium'
                            }
                          >
                            {ev.day}/{ev.month}{' '}
                            {ev.calendarType === 'lunar' ? 'Âm lịch' : 'Dương lịch'}
                          </span>
                          {' · '}
                          {EVENT_CATEGORY_LABELS[ev.category]}
                          {ev.repeatYearly ? ' · Hàng năm' : ''}
                        </div>
                        {nextSolar && (
                          <div className="text-xs lv-gold tabular-nums">
                            Lần tới: {nextSolar.day}/{nextSolar.month}/{nextSolar.year} Dương lịch
                          </div>
                        )}
                        {ev.note && <p className="text-xs lv-muted pt-0.5">{ev.note}</p>}
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        {nextSolar && (
                          <button
                            type="button"
                            onClick={() => onOpenDateInDaily(nextSolar)}
                            aria-label="Mở ngày này trên lịch"
                            className="w-9 h-9 rounded-lg lv-subtle border flex items-center justify-center cursor-pointer"
                          >
                            <ArrowUpRight className="w-4 h-4" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onDeleteEvent(ev.id)}
                          aria-label={`Xóa ${ev.title}`}
                          className="w-9 h-9 rounded-lg lv-subtle border flex items-center justify-center lv-muted hover:opacity-100 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

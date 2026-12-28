import { useMemo, useState } from 'react';
import {
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  Plus,
} from 'lucide-react';
import {
  EVENT_CATEGORY_LABELS,
  getEventsForDate,
  type PersonalCalendarEvent,
} from '../../lib/calendarEvents';
import {
  getDayDetail,
  getDaysInSolarMonth,
  LUNAR_MONTH_NAMES,
  WEEKDAYS_SHORT_VI,
  type DayDetailInfo,
  type SolarDate,
} from '../../lib/vietnameseLunar';

interface MonthGridViewProps {
  selectedDate: SolarDate;
  today: SolarDate;
  events: PersonalCalendarEvent[];
  onSelectDate: (date: SolarDate) => void;
  onOpenDailyView: (date: SolarDate) => void;
  onOpenAddEvent: (date: SolarDate) => void;
}

type CellFilter = 'all' | 'hoang_dao' | 'holidays';

interface CalendarCell {
  solar: SolarDate;
  inCurrentMonth: boolean;
  detail: DayDetailInfo;
  cellEvents: PersonalCalendarEvent[];
}

export function MonthGridView({
  selectedDate,
  today,
  events,
  onSelectDate,
  onOpenDailyView,
  onOpenAddEvent,
}: MonthGridViewProps) {
  const [viewYear, setViewYear] = useState(selectedDate.year);
  const [viewMonth, setViewMonth] = useState(selectedDate.month);
  const [filter, setFilter] = useState<CellFilter>('all');

  const cells = useMemo<CalendarCell[]>(() => {
    const firstDayObj = new Date(viewYear, viewMonth - 1, 1);
    // Monday-first grid: Monday=0 ... Sunday=6
    const startOffset = (firstDayObj.getDay() + 6) % 7;
    const daysInCurrent = getDaysInSolarMonth(viewMonth, viewYear);

    const prevMonth = viewMonth === 1 ? 12 : viewMonth - 1;
    const prevYear = viewMonth === 1 ? viewYear - 1 : viewYear;
    const daysInPrev = getDaysInSolarMonth(prevMonth, prevYear);

    const nextMonth = viewMonth === 12 ? 1 : viewMonth + 1;
    const nextYear = viewMonth === 12 ? viewYear + 1 : viewYear;

    const totalCells = startOffset + daysInCurrent > 35 ? 42 : 35;
    const result: CalendarCell[] = [];

    for (let i = 0; i < totalCells; i++) {
      let day: number;
      let month: number;
      let year: number;
      let inCurrentMonth = true;

      if (i < startOffset) {
        day = daysInPrev - startOffset + i + 1;
        month = prevMonth;
        year = prevYear;
        inCurrentMonth = false;
      } else if (i >= startOffset + daysInCurrent) {
        day = i - (startOffset + daysInCurrent) + 1;
        month = nextMonth;
        year = nextYear;
        inCurrentMonth = false;
      } else {
        day = i - startOffset + 1;
        month = viewMonth;
        year = viewYear;
      }

      const detail = getDayDetail(day, month, year);
      const cellEvents = getEventsForDate(events, detail.solar, detail.lunar);
      result.push({
        solar: { day, month, year },
        inCurrentMonth,
        detail,
        cellEvents,
      });
    }
    return result;
  }, [viewMonth, viewYear, events]);

  const selectedDetail = useMemo(
    () => getDayDetail(selectedDate.day, selectedDate.month, selectedDate.year),
    [selectedDate.day, selectedDate.month, selectedDate.year],
  );
  const selectedDayEvents = useMemo(
    () => getEventsForDate(events, selectedDetail.solar, selectedDetail.lunar),
    [events, selectedDetail],
  );

  const stepMonth = (delta: number) => {
    let m = viewMonth + delta;
    let y = viewYear;
    if (m < 1) {
      m = 12;
      y -= 1;
    } else if (m > 12) {
      m = 1;
      y += 1;
    }
    if (y >= 1900 && y <= 2100) {
      setViewMonth(m);
      setViewYear(y);
    }
  };

  const monthStats = useMemo(() => {
    const currentCells = cells.filter((c) => c.inCurrentMonth);
    const hoangDaoCount = currentCells.filter((c) => c.detail.dayStatus === 'hoang_dao').length;
    const holidayCount = currentCells.filter((c) => c.detail.holidays.length > 0).length;
    const firstLunar = currentCells[0]?.detail.lunar;
    const lastLunar = currentCells[currentCells.length - 1]?.detail.lunar;
    const lunarSpan =
      firstLunar && lastLunar
        ? firstLunar.month === lastLunar.month
          ? `${LUNAR_MONTH_NAMES[firstLunar.month]} ${firstLunar.year}`
          : `${LUNAR_MONTH_NAMES[firstLunar.month]} – ${LUNAR_MONTH_NAMES[lastLunar.month]} ${lastLunar.year}`
        : '';
    return { hoangDaoCount, holidayCount, lunarSpan };
  }, [cells]);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
      {/* LEFT (8 cols): Full Dual Lunar-Solar Month Grid */}
      <section className="lg:col-span-8 lv-surface border rounded-2xl overflow-hidden">
        {/* Month Toolbar */}
        <div
          className="p-4 sm:p-5 border-b flex flex-wrap items-center justify-between gap-4"
          style={{ borderColor: 'var(--lv-border)' }}
        >
          <div className="space-y-0.5">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => stepMonth(-1)}
                aria-label="Tháng trước"
                className="w-9 h-9 rounded-lg lv-subtle border flex items-center justify-center cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>

              <div className="flex items-center gap-1.5">
                <select
                  aria-label="Chọn tháng"
                  value={viewMonth}
                  onChange={(e) => setViewMonth(Number(e.target.value))}
                  className="font-serif text-lg sm:text-xl font-semibold bg-transparent outline-none cursor-pointer pr-1"
                >
                  {Array.from({ length: 12 }, (_, idx) => (
                    <option key={idx + 1} value={idx + 1} className="text-stone-900">
                      Tháng {idx + 1}
                    </option>
                  ))}
                </select>
                <select
                  aria-label="Chọn năm"
                  value={viewYear}
                  onChange={(e) => setViewYear(Number(e.target.value))}
                  className="font-serif text-lg sm:text-xl font-semibold bg-transparent outline-none cursor-pointer tabular-nums"
                >
                  {Array.from({ length: 121 }, (_, idx) => 1950 + idx).map((yr) => (
                    <option key={yr} value={yr} className="text-stone-900">
                      {yr}
                    </option>
                  ))}
                </select>
              </div>

              <button
                type="button"
                onClick={() => stepMonth(1)}
                aria-label="Tháng sau"
                className="w-9 h-9 rounded-lg lv-subtle border flex items-center justify-center cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            <div className="text-xs lv-muted tabular-nums pl-1">
              {monthStats.lunarSpan} · {monthStats.hoangDaoCount} ngày Hoàng Đạo ·{' '}
              {monthStats.holidayCount} ngày lễ
            </div>
          </div>

          {/* Interactive Highlight Filter */}
          <div className="inline-flex p-1 rounded-xl lv-subtle border">
            {(
              [
                { id: 'all', label: 'Tất cả' },
                { id: 'hoang_dao', label: 'Hoàng Đạo' },
                { id: 'holidays', label: 'Lễ & Sự kiện' },
              ] as Array<{ id: CellFilter; label: string }>
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer transition-colors whitespace-nowrap ${
                  filter === tab.id ? 'lv-surface shadow-xs font-semibold' : 'lv-muted'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {/* Weekday Headers */}
        <div
          className="grid grid-cols-7 border-b text-center text-xs font-semibold py-2.5 lv-subtle"
          style={{ borderColor: 'var(--lv-border)' }}
        >
          {WEEKDAYS_SHORT_VI.map((wd, idx) => (
            <div key={wd} className={idx === 6 ? 'lv-vermilion' : 'lv-muted'}>
              {wd}
            </div>
          ))}
        </div>

        {/* Calendar Cells */}
        <div className="grid grid-cols-7">
          {cells.map((cell) => {
            const { solar, detail, inCurrentMonth, cellEvents } = cell;
            const isToday =
              solar.day === today.day &&
              solar.month === today.month &&
              solar.year === today.year;
            const isSelected =
              solar.day === selectedDate.day &&
              solar.month === selectedDate.month &&
              solar.year === selectedDate.year;
            const isSunday = detail.weekdayIndex === 0;
            const hasHoliday = detail.holidays.length > 0;
            const hasMajorHoliday = detail.holidays.some((h) => h.isMajor);
            const hasEvents = cellEvents.length > 0;
            const isHoangDao = detail.dayStatus === 'hoang_dao';
            const isFirstOrFullMoon = detail.lunar.day === 1 || detail.lunar.day === 15;

            const dimmed =
              !inCurrentMonth ||
              (filter === 'hoang_dao' && !isHoangDao) ||
              (filter === 'holidays' && !hasHoliday && !hasEvents);

            const lunarLabel =
              detail.lunar.day === 1
                ? `${detail.lunar.day}/${detail.lunar.month}${detail.lunar.leap ? 'N' : ''}`
                : `${detail.lunar.day}`;

            return (
              <button
                key={`${solar.year}-${solar.month}-${solar.day}`}
                type="button"
                onClick={() => {
                  onSelectDate(solar);
                  if (!inCurrentMonth) {
                    setViewMonth(solar.month);
                    setViewYear(solar.year);
                  }
                }}
                className={`min-h-[74px] sm:min-h-[90px] p-2 sm:p-2.5 border-b border-r text-left flex flex-col justify-between transition-colors cursor-pointer ${
                  dimmed ? 'opacity-35' : 'opacity-100'
                }`}
                style={{
                  borderColor: 'var(--lv-border)',
                  backgroundColor: isSelected
                    ? 'var(--lv-vermilion-soft)'
                    : isToday
                      ? 'var(--lv-surface-subtle)'
                      : 'transparent',
                  boxShadow: isSelected ? 'inset 0 0 0 1.5px var(--lv-vermilion)' : undefined,
                }}
              >
                <div className="flex items-start justify-between gap-1 w-full">
                  <span
                    className={`text-sm sm:text-base font-semibold tabular-nums leading-none ${
                      isSunday || hasMajorHoliday ? 'lv-vermilion' : ''
                    }`}
                  >
                    {solar.day}
                  </span>
                  {isHoangDao && inCurrentMonth && (
                    <span
                      className="text-[10px] font-mono lv-gold leading-none"
                      title={`Ngày Hoàng Đạo (${detail.dayStarName})`}
                    >
                      HĐ
                    </span>
                  )}
                </div>

                <div className="space-y-0.5 w-full min-w-0">
                  {(hasHoliday || hasEvents) && (
                    <div className="text-[10px] font-medium truncate lv-vermilion leading-tight">
                      {cellEvents[0]?.title || detail.holidays[0]?.name}
                    </div>
                  )}
                  <div className="flex items-center justify-between gap-1">
                    <span
                      className={`text-[11px] font-mono tabular-nums leading-none ${
                        isFirstOrFullMoon ? 'lv-vermilion font-semibold' : 'lv-muted'
                      }`}
                    >
                      {lunarLabel}
                    </span>
                    {isToday && (
                      <span className="text-[10px] font-semibold lv-vermilion leading-none hidden sm:inline">
                        Hôm nay
                      </span>
                    )}
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        {/* Clean Unboxed Legend */}
        <div
          className="px-4 py-3 text-xs lv-muted flex flex-wrap items-center gap-x-4 gap-y-1 border-t"
          style={{ borderColor: 'var(--lv-border)' }}
        >
          <span>
            <strong className="font-mono lv-gold">HĐ</strong> Ngày Hoàng Đạo
          </span>
          <span aria-hidden="true">·</span>
          <span>
            <strong className="lv-vermilion">Số đỏ</strong> Chủ Nhật, Mùng 1, Rằm &amp; Ngày lễ
          </span>
        </div>
      </section>

      {/* RIGHT (4 cols): Sticky Selected Day Inspector */}
      <aside className="lg:col-span-4 lv-surface border rounded-2xl p-6 space-y-5 lg:sticky lg:top-20">
        <div className="space-y-1">
          <div className="text-xs lv-muted">
            {selectedDetail.weekdayName} · Tiết {selectedDetail.solarTerm}
          </div>
          <div className="flex items-baseline justify-between gap-2">
            <h2 className="font-serif text-3xl font-bold tabular-nums">
              {selectedDetail.solar.day}/{selectedDetail.solar.month}/{selectedDetail.solar.year}
            </h2>
            <span
              className={`text-xs font-semibold ${
                selectedDetail.dayStatus === 'hoang_dao' ? 'lv-gold' : 'lv-muted'
              }`}
            >
              {selectedDetail.dayStatus === 'hoang_dao' ? 'Hoàng Đạo' : 'Hắc Đạo'}
            </span>
          </div>
          <div className="text-sm font-semibold lv-vermilion">
            Âm lịch: Ngày {selectedDetail.lunar.day} {LUNAR_MONTH_NAMES[selectedDetail.lunar.month]}
            {selectedDetail.lunar.leap ? ' (Nhuận)' : ''} năm {selectedDetail.yearCanChi}
          </div>
        </div>

        <dl
          className="grid grid-cols-2 gap-3 py-4 border-y text-xs"
          style={{ borderColor: 'var(--lv-border)' }}
        >
          <div>
            <dt className="lv-muted">Can Chi ngày</dt>
            <dd className="font-semibold text-sm mt-0.5">{selectedDetail.dayCanChi}</dd>
          </div>
          <div>
            <dt className="lv-muted">Sao / Trực</dt>
            <dd className="font-semibold text-sm mt-0.5">
              {selectedDetail.dayStarName} · {selectedDetail.truc.name.replace('Trực ', '')}
            </dd>
          </div>
          <div>
            <dt className="lv-muted">Hỷ Thần / Tài Thần</dt>
            <dd className="font-semibold mt-0.5">
              {selectedDetail.hyThan} / {selectedDetail.taiThan}
            </dd>
          </div>
          <div>
            <dt className="lv-muted">Tuổi xung</dt>
            <dd className="font-semibold mt-0.5">{selectedDetail.xungTuoi}</dd>
          </div>
        </dl>

        <div className="space-y-2">
          <div className="text-xs font-semibold lv-gold">Giờ Hoàng Đạo</div>
          <div className="grid grid-cols-2 gap-1.5 text-xs">
            {selectedDetail.hoangDaoHours.map((h) => (
              <div key={h.chi} className="lv-subtle rounded-lg px-2.5 py-1.5 tabular-nums">
                <span className="font-semibold">{h.chi}</span>{' '}
                <span className="lv-muted font-mono text-[11px]">{h.timeRange}</span>
              </div>
            ))}
          </div>
        </div>

        {(selectedDetail.holidays.length > 0 || selectedDayEvents.length > 0) && (
          <div
            className="pt-4 border-t space-y-2"
            style={{ borderColor: 'var(--lv-border)' }}
          >
            <div className="text-xs font-semibold lv-muted">Lễ &amp; Sự kiện trong ngày</div>
            {selectedDetail.holidays.map((h) => (
              <div key={h.name} className="text-sm font-medium lv-vermilion">
                {h.name}
              </div>
            ))}
            {selectedDayEvents.map((ev) => (
              <div key={ev.id} className="text-sm">
                <span className="font-medium">{ev.title}</span>{' '}
                <span className="text-xs lv-muted">({EVENT_CATEGORY_LABELS[ev.category]})</span>
              </div>
            ))}
          </div>
        )}

        <div className="flex flex-col gap-2 pt-1">
          <button
            type="button"
            onClick={() => onOpenDailyView(selectedDate)}
            className="w-full min-h-[44px] rounded-xl text-xs font-semibold text-white inline-flex items-center justify-center gap-2 cursor-pointer transition-opacity hover:opacity-92"
            style={{ backgroundColor: 'var(--lv-vermilion)' }}
          >
            <span>Mở tờ Lịch Bloc chi tiết</span>
            <ArrowUpRight className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => onOpenAddEvent(selectedDate)}
            className="w-full lv-subtle border min-h-[42px] rounded-xl text-xs font-medium inline-flex items-center justify-center gap-2 cursor-pointer hover:opacity-90"
          >
            <Plus className="w-4 h-4" />
            <span>Thêm nhắc hẹn / ngày giỗ</span>
          </button>
        </div>
      </aside>
    </div>
  );
}

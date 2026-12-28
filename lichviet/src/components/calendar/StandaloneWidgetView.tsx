import { ChevronLeft, ChevronRight, Maximize2 } from 'lucide-react';
import {
  LUNAR_MONTH_NAMES,
  getUpcomingHolidaysAndDaysOff,
  type DayDetailInfo,
  type SolarDate,
} from '../../lib/vietnameseLunar';
import type { WidgetBackdropMode } from '../../lib/exportWidgetAsset';
import type { VietnamLandscape } from '../../lib/vietnamLandscapes';

interface StandaloneWidgetViewProps {
  detail: DayDetailInfo;
  today: SolarDate;
  landscape: VietnamLandscape;
  backdropMode: WidgetBackdropMode;
  onStepDay: (delta: number) => void;
  onExitWidgetMode: () => void;
}

/**
 * Compact frameless live Lịch Bloc Widget (?mode=widget) designed for
 * floating desktop windows, Notion embeds, or mobile quick-glance mode.
 */
export function StandaloneWidgetView({
  detail,
  today,
  landscape,
  backdropMode,
  onStepDay,
  onExitWidgetMode,
}: StandaloneWidgetViewProps) {
  const nextDayOff = getUpcomingHolidaysAndDaysOff(today, true, 1)[0] ?? null;
  const isRed =
    detail.weekdayIndex === 0 || detail.holidays.some((h) => h.isMajor || h.isDayOff);
  const isPaper = backdropMode === 'paper';

  const bgStyle: React.CSSProperties =
    backdropMode === 'crimson'
      ? { background: 'linear-gradient(135deg, #991B1B 0%, #5B1111 100%)' }
      : backdropMode === 'lacquer'
        ? { background: 'linear-gradient(135deg, #221C18 0%, #120F0D 100%)' }
        : backdropMode === 'paper'
          ? { backgroundColor: '#F9F6F0' }
          : { backgroundColor: '#181310' };

  return (
    <div className="min-h-screen flex items-center justify-center p-3 sm:p-6">
      <div
        className="relative w-full max-w-md rounded-3xl overflow-hidden shadow-xl border"
        style={{
          ...bgStyle,
          borderColor: 'rgba(245, 198, 92, 0.55)',
        }}
      >
        {backdropMode === 'scenic' && (
          <>
            <img
              src={landscape.src}
              alt={landscape.name}
              referrerPolicy="no-referrer"
              className="absolute inset-0 w-full h-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-b from-black/55 via-black/40 to-black/88" />
          </>
        )}

        {/* Top Crimson Bloc Bar */}
        <div className="relative z-10 px-4 py-2.5 bg-[#991B1B]/95 border-b-2 border-amber-400 flex items-center justify-between text-amber-50">
          <div className="flex items-center gap-2 text-xs font-bold">
            <span className="w-2 h-2 rounded-full bg-amber-200" />
            <span>
              THÁNG {detail.solar.month} / {detail.solar.year}
            </span>
          </div>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => onStepDay(-1)}
              aria-label="Ngày hôm trước"
              className="w-7 h-7 rounded-lg bg-black/25 hover:bg-black/45 flex items-center justify-center cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => onStepDay(1)}
              aria-label="Ngày hôm sau"
              className="w-7 h-7 rounded-lg bg-black/25 hover:bg-black/45 flex items-center justify-center cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onExitWidgetMode}
              title="Mở toàn bộ ứng dụng Lịch Việt"
              className="w-7 h-7 rounded-lg bg-black/25 hover:bg-black/45 flex items-center justify-center cursor-pointer ml-1"
            >
              <Maximize2 className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <div
          className={`relative z-10 p-5 text-center space-y-3 ${
            isPaper ? 'text-stone-900' : 'text-white'
          }`}
        >
          <div
            className="text-xs font-bold tracking-wider"
            style={{ color: isPaper ? (isRed ? '#B91C1C' : '#57534E') : '#FDE68A' }}
          >
            {detail.weekdayName.toUpperCase()} · {landscape.name}
          </div>

          <div
            className="font-serif text-8xl font-bold leading-none tabular-nums"
            style={{ color: isPaper ? (isRed ? '#B91C1C' : '#1C1917') : '#FFFFFF' }}
          >
            {detail.solar.day}
          </div>

          <div>
            <div className="font-serif text-lg font-bold">
              Âm lịch: {detail.lunar.day} {LUNAR_MONTH_NAMES[detail.lunar.month]}
              {detail.lunar.leap ? ' (Nhuận)' : ''}
            </div>
            <div className={`text-xs ${isPaper ? 'text-stone-600' : 'text-white/80'}`}>
              Ngày {detail.dayCanChi} · Năm {detail.yearCanChi} ·{' '}
              {detail.dayStatus === 'hoang_dao' ? 'Hoàng Đạo' : 'Hắc Đạo'}
            </div>
          </div>

          <div className={`text-xs ${isPaper ? 'text-stone-700' : 'text-amber-200'}`}>
            Giờ Hoàng Đạo: {detail.hoangDaoHours.map((h) => `${h.chi} (${h.startHour}-${h.endHour}h)`).join(' · ')}
          </div>

          {nextDayOff && (
            <div
              className="text-xs font-semibold px-3 py-2 rounded-xl"
              style={{
                backgroundColor: isPaper ? 'rgba(185, 28, 28, 0.08)' : 'rgba(0, 0, 0, 0.42)',
                color: isPaper ? '#B91C1C' : '#FDE68A',
              }}
            >
              {nextDayOff.daysRemaining === 0
                ? `Hôm nay nghỉ lễ: ${nextDayOff.name}`
                : `Sắp nghỉ lễ: ${nextDayOff.name} (${nextDayOff.solar.day}/${nextDayOff.solar.month}) — còn ${nextDayOff.daysRemaining} ngày`}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

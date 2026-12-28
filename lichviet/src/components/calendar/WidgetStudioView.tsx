import { useMemo, useState } from 'react';
import {
  Check,
  Code2,
  Copy,
  Download,
  ExternalLink,
  Loader2,
  Monitor,
  Smartphone,
  Sparkles,
} from 'lucide-react';
import {
  exportWidgetOrIconPng,
  type WidgetBackdropMode,
  type WidgetExportConfig,
  type WidgetPreset,
} from '../../lib/exportWidgetAsset';
import { usePWAInstall } from '../../lib/usePWAInstall';
import {
  LUNAR_MONTH_NAMES,
  getUpcomingHolidaysAndDaysOff,
  type DayDetailInfo,
  type SolarDate,
} from '../../lib/vietnameseLunar';
import { VIETNAM_LANDSCAPES, type VietnamLandscape } from '../../lib/vietnamLandscapes';

interface WidgetStudioViewProps {
  detail: DayDetailInfo;
  today: SolarDate;
  defaultLandscape: VietnamLandscape;
  onOpenLiveWidgetMode: () => void;
}

const PRESETS: Array<{ id: WidgetPreset; label: string; sizeLabel: string }> = [
  { id: 'icon_1x1', label: 'Icon 1×1', sizeLabel: '512×512' },
  { id: 'widget_2x2', label: 'Widget 2×2', sizeLabel: '720×720' },
  { id: 'widget_4x2', label: 'Widget 4×2', sizeLabel: '1440×720' },
  { id: 'widget_4x4', label: 'Widget 4×4', sizeLabel: '1080×1080' },
];

const BACKDROP_MODES: Array<{ id: WidgetBackdropMode; label: string }> = [
  { id: 'scenic', label: 'Phong cảnh VN' },
  { id: 'crimson', label: 'Đỏ sơn mài' },
  { id: 'paper', label: 'Giấy bloc' },
  { id: 'lacquer', label: 'Đen sơn mài' },
];

export function WidgetStudioView({
  detail,
  today,
  defaultLandscape,
  onOpenLiveWidgetMode,
}: WidgetStudioViewProps) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();

  const [preset, setPreset] = useState<WidgetPreset>('widget_4x2');
  const [backdropMode, setBackdropMode] = useState<WidgetBackdropMode>('scenic');
  const [landscapeId, setLandscapeId] = useState<string>(defaultLandscape.id);
  const [showLunar, setShowLunar] = useState(true);
  const [showHolidayCountdown, setShowHolidayCountdown] = useState(true);
  const [showHoangDao, setShowHoangDao] = useState(true);
  const [goldFrame, setGoldFrame] = useState(true);
  const [isExporting, setIsExporting] = useState(false);
  const [copiedEmbed, setCopiedEmbed] = useState(false);
  const [guidePlatform, setGuidePlatform] = useState<'android' | 'ios' | 'desktop'>(
    isIOS ? 'ios' : 'android',
  );
  const [installNotice, setInstallNotice] = useState<string>('');

  const landscape = useMemo(
    () => VIETNAM_LANDSCAPES.find((l) => l.id === landscapeId) ?? defaultLandscape,
    [landscapeId, defaultLandscape],
  );

  const nextDayOff = useMemo(
    () => getUpcomingHolidaysAndDaysOff(today, true, 1)[0] ?? null,
    [today],
  );

  const isRedDay =
    detail.weekdayIndex === 0 || detail.holidays.some((h) => h.isMajor || h.isDayOff);
  const isLightPaper = backdropMode === 'paper';

  const config: WidgetExportConfig = {
    preset,
    backdropMode,
    showLunar,
    showHolidayCountdown,
    showHoangDao,
    goldFrame,
  };

  const widgetEmbedUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}/?mode=widget&scene=${encodeURIComponent(landscape.id)}&style=${backdropMode}`
      : `/?mode=widget&scene=${encodeURIComponent(landscape.id)}&style=${backdropMode}`;

  const embedCode = `<iframe src="${widgetEmbedUrl}" width="360" height="240" style="border:0;border-radius:20px;overflow:hidden;" title="Lịch Việt Widget"></iframe>`;

  const handleDownloadAsset = async () => {
    if (isExporting) return;
    setIsExporting(true);
    try {
      await exportWidgetOrIconPng(detail, landscape, nextDayOff, config);
    } finally {
      setIsExporting(false);
    }
  };

  const handleCopyEmbed = async () => {
    try {
      await navigator.clipboard.writeText(embedCode);
      setCopiedEmbed(true);
      window.setTimeout(() => setCopiedEmbed(false), 2000);
    } catch {
      setCopiedEmbed(false);
    }
  };

  const handleInstallPWA = async () => {
    if (isInstallable) {
      const ok = await install();
      if (ok) {
        setInstallNotice('Đã cài biểu tượng Lịch Việt lên màn hình chính.');
      }
      return;
    }
    setGuidePlatform(isIOS ? 'ios' : 'android');
    setInstallNotice(
      isIOS
        ? 'Trên iPhone/iPad: bấm nút Chia sẻ ở thanh Safari rồi chọn "Thêm vào Màn hình chính".'
        : 'Mở trình duyệt Chrome / Edge → bấm menu 3 chấm (⋮) → chọn "Thêm vào màn hình chính" hoặc "Cài đặt ứng dụng".',
    );
  };

  const getWidgetBgStyle = (): React.CSSProperties => {
    if (backdropMode === 'crimson') {
      return { background: 'linear-gradient(135deg, #991B1B 0%, #5B1111 100%)' };
    }
    if (backdropMode === 'lacquer') {
      return { background: 'linear-gradient(135deg, #221C18 0%, #120F0D 100%)' };
    }
    if (backdropMode === 'paper') {
      return { backgroundColor: '#F9F6F0' };
    }
    return { backgroundColor: '#1a1410' };
  };

  return (
    <div className="space-y-8">
      {/* Header Row */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="font-serif text-2xl sm:text-3xl font-bold tracking-tight">
            Tạo Widget &amp; Icon Tiện Ích
          </h1>
          <p className="text-sm lv-muted max-w-2xl">
            Thiết kế biểu tượng Lịch Việt và widget màn hình chính theo phong cảnh Việt Nam, cài trực
            tiếp ra màn hình điện thoại (PWA) hoặc tải ảnh PNG nét cao / nhúng widget tự cập nhật.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {!isInstalled ? (
            <button
              type="button"
              onClick={() => void handleInstallPWA()}
              className="min-h-[44px] px-4 rounded-xl text-xs font-semibold text-white inline-flex items-center gap-2 cursor-pointer whitespace-nowrap transition-opacity hover:opacity-92"
              style={{ backgroundColor: 'var(--lv-vermilion)' }}
            >
              <Smartphone className="w-4 h-4" />
              <span>{isInstallable ? 'Cài Icon ra Màn hình chính' : 'Ghim Icon ra Màn hình chính'}</span>
            </button>
          ) : (
            <span className="text-xs font-semibold lv-jade">
              Ứng dụng đã cài trên màn hình chính
            </span>
          )}
          <a
            href="/api/export-lichviet-apk-zip"
            download="LichViet-Android-APK-Project.zip"
            className="lv-subtle border min-h-[44px] px-4 rounded-xl text-xs font-semibold inline-flex items-center gap-2 hover:opacity-90 whitespace-nowrap"
          >
            <Download className="w-4 h-4 lv-vermilion" />
            <span>Tải ZIP xuất APK</span>
          </a>
        </div>
      </div>

      {installNotice && (
        <div
          className="lv-surface border rounded-xl px-4 py-3 text-xs font-medium"
          style={{
            borderColor: 'var(--lv-gold)',
            backgroundColor: 'var(--lv-gold-soft)',
          }}
        >
          {installNotice}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* LEFT COLUMN (7 cols): Live Home Screen Widget / Icon Preview Stage */}
        <div className="lg:col-span-7 space-y-5">
          <section className="lv-surface border rounded-2xl overflow-hidden">
            {/* Preset Size Tabs */}
            <div
              className="px-5 py-3.5 border-b flex flex-wrap items-center justify-between gap-3"
              style={{ borderColor: 'var(--lv-border)' }}
            >
              <div className="flex flex-wrap items-center gap-1.5">
                {PRESETS.map((item) => {
                  const active = preset === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setPreset(item.id)}
                      className={`min-h-[36px] px-3 rounded-lg text-xs font-medium cursor-pointer whitespace-nowrap transition-colors ${
                        active ? 'text-white font-semibold' : 'lv-subtle border lv-muted'
                      }`}
                      style={active ? { backgroundColor: 'var(--lv-vermilion)' } : undefined}
                    >
                      {item.label}
                    </button>
                  );
                })}
              </div>
              <span className="text-xs font-mono tabular-nums lv-muted">
                {PRESETS.find((p) => p.id === preset)?.sizeLabel} px
              </span>
            </div>

            {/* Simulated Home Screen Wallpaper Canvas */}
            <div className="relative p-6 sm:p-10 min-h-[380px] flex flex-col items-center justify-center overflow-hidden bg-stone-900">
              <img
                src={landscape.src}
                alt="Nền màn hình xem trước widget"
                referrerPolicy="no-referrer"
                className="absolute inset-0 w-full h-full object-cover opacity-35 blur-md scale-110 pointer-events-none"
              />
              <div className="absolute inset-0 bg-black/45 pointer-events-none" />

              {/* LIVE WIDGET RENDERER */}
              <div className="relative z-10 w-full flex flex-col items-center justify-center">
                {preset === 'icon_1x1' && (
                  <div className="flex flex-col items-center gap-2.5">
                    <div
                      className="relative w-36 h-36 sm:w-40 sm:h-40 rounded-[32px] overflow-hidden shadow-2xl flex flex-col"
                      style={{
                        ...getWidgetBgStyle(),
                        boxShadow: goldFrame
                          ? 'inset 0 0 0 2.5px rgba(245, 198, 92, 0.75), 0 20px 40px rgba(0,0,0,0.45)'
                          : '0 20px 40px rgba(0,0,0,0.45)',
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
                          <div className="absolute inset-0 bg-gradient-to-b from-black/45 via-black/35 to-black/80" />
                        </>
                      )}

                      {/* Top crimson bloc header */}
                      <div className="relative z-10 h-10 bg-[#B91C1C] border-b-2 border-amber-400 flex items-center justify-between px-4 text-amber-50">
                        <span className="w-2 h-2 rounded-full bg-amber-200" />
                        <span className="text-[11px] font-bold tracking-wider">
                          THÁNG {detail.solar.month}
                        </span>
                        <span className="w-2 h-2 rounded-full bg-amber-200" />
                      </div>

                      {/* Solar Day + Lunar Footer */}
                      <div className="relative z-10 flex-1 flex flex-col items-center justify-center px-2">
                        <span
                          className="font-serif text-6xl font-bold leading-none tabular-nums"
                          style={{
                            color: isLightPaper ? (isRedDay ? '#B91C1C' : '#1C1917') : '#FFFFFF',
                          }}
                        >
                          {detail.solar.day}
                        </span>
                        <span
                          className="text-[10px] font-semibold mt-1 truncate max-w-full"
                          style={{ color: isLightPaper ? '#B91C1C' : '#FDE68A' }}
                        >
                          {showLunar
                            ? `${detail.weekdayName} · ${detail.lunar.day}/${detail.lunar.month} ÂL`
                            : detail.weekdayName}
                        </span>
                      </div>
                    </div>
                    <span className="text-xs font-medium text-white drop-shadow">Lịch Việt</span>
                  </div>
                )}

                {preset === 'widget_2x2' && (
                  <div
                    className="relative w-64 h-64 sm:w-72 sm:h-72 rounded-3xl overflow-hidden shadow-2xl flex flex-col"
                    style={{
                      ...getWidgetBgStyle(),
                      boxShadow: goldFrame
                        ? 'inset 0 0 0 2px rgba(245, 198, 92, 0.7), 0 22px 45px rgba(0,0,0,0.45)'
                        : '0 22px 45px rgba(0,0,0,0.45)',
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
                        <div className="absolute inset-0 bg-gradient-to-b from-black/50 via-black/35 to-black/82" />
                      </>
                    )}

                    <div className="relative z-10 px-4 py-2.5 bg-[#991B1B]/95 border-b border-amber-400/80 flex items-center justify-between text-amber-50">
                      <span className="w-2 h-2 rounded-full bg-amber-200" />
                      <span className="text-[11px] font-bold tracking-wider">
                        THÁNG {detail.solar.month} · {detail.solar.year}
                      </span>
                      <span className="w-2 h-2 rounded-full bg-amber-200" />
                    </div>

                    <div
                      className={`relative z-10 flex-1 p-4 flex flex-col items-center justify-between text-center ${
                        isLightPaper ? 'text-stone-900' : 'text-white'
                      }`}
                    >
                      <div
                        className="text-xs font-bold tracking-wide"
                        style={{ color: isLightPaper ? (isRedDay ? '#B91C1C' : '#57534E') : '#FDE68A' }}
                      >
                        {detail.weekdayName}
                      </div>
                      <div
                        className="font-serif text-7xl font-bold leading-none tabular-nums"
                        style={{
                          color: isLightPaper ? (isRedDay ? '#B91C1C' : '#1C1917') : '#FFFFFF',
                        }}
                      >
                        {detail.solar.day}
                      </div>
                      {showLunar && (
                        <div className="space-y-0.5">
                          <div className="font-serif text-sm font-bold">
                            {detail.lunar.day} {LUNAR_MONTH_NAMES[detail.lunar.month]}
                          </div>
                          <div className={`text-[11px] ${isLightPaper ? 'text-stone-600' : 'text-white/80'}`}>
                            {detail.dayCanChi} · {detail.dayStatus === 'hoang_dao' ? 'Hoàng Đạo' : 'Hắc Đạo'}
                          </div>
                        </div>
                      )}
                      {showHolidayCountdown && nextDayOff && (
                        <div
                          className="text-[11px] font-semibold truncate max-w-full"
                          style={{ color: isLightPaper ? '#B91C1C' : '#FDE68A' }}
                        >
                          {nextDayOff.name}: còn {nextDayOff.daysRemaining} ngày
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {preset === 'widget_4x2' && (
                  <div
                    className="relative w-full max-w-[520px] rounded-3xl overflow-hidden shadow-2xl flex flex-col"
                    style={{
                      ...getWidgetBgStyle(),
                      boxShadow: goldFrame
                        ? 'inset 0 0 0 2px rgba(245, 198, 92, 0.7), 0 22px 45px rgba(0,0,0,0.45)'
                        : '0 22px 45px rgba(0,0,0,0.45)',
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
                        <div className="absolute inset-0 bg-gradient-to-r from-black/75 via-black/55 to-black/80" />
                      </>
                    )}

                    <div className="relative z-10 px-4 py-2 bg-[#991B1B]/95 border-b border-amber-400/80 flex items-center justify-between text-amber-50 text-[11px] font-semibold">
                      <span>LỊCH VIỆT · THÁNG {detail.solar.month}/{detail.solar.year}</span>
                      <span className="truncate ml-2">
                        {backdropMode === 'scenic' ? landscape.name : `Năm ${detail.yearCanChi}`}
                      </span>
                    </div>

                    <div
                      className={`relative z-10 p-5 grid grid-cols-12 gap-4 items-center ${
                        isLightPaper ? 'text-stone-900' : 'text-white'
                      }`}
                    >
                      <div
                        className="col-span-5 text-center pr-3 border-r"
                        style={{
                          borderColor: isLightPaper ? 'rgba(28,25,23,0.15)' : 'rgba(255,255,255,0.22)',
                        }}
                      >
                        <div
                          className="text-xs font-bold"
                          style={{ color: isLightPaper ? (isRedDay ? '#B91C1C' : '#57534E') : '#FDE68A' }}
                        >
                          {detail.weekdayName}
                        </div>
                        <div
                          className="font-serif text-7xl font-bold leading-none tabular-nums my-1"
                          style={{
                            color: isLightPaper ? (isRedDay ? '#B91C1C' : '#1C1917') : '#FFFFFF',
                          }}
                        >
                          {detail.solar.day}
                        </div>
                        <div className={`text-[11px] ${isLightPaper ? 'text-stone-600' : 'text-white/80'}`}>
                          {detail.dayStatus === 'hoang_dao' ? 'Ngày Hoàng Đạo' : 'Ngày Hắc Đạo'}
                        </div>
                      </div>

                      <div className="col-span-7 space-y-2 text-left min-w-0">
                        {showLunar && (
                          <div>
                            <div
                              className="text-[10px] font-bold tracking-wider"
                              style={{ color: isLightPaper ? '#B91C1C' : '#FDE68A' }}
                            >
                              ÂM LỊCH VIỆT NAM
                            </div>
                            <div className="font-serif text-xl font-bold leading-snug">
                              Ngày {detail.lunar.day} {LUNAR_MONTH_NAMES[detail.lunar.month]}
                            </div>
                            <div className={`text-xs ${isLightPaper ? 'text-stone-600' : 'text-white/80'}`}>
                              {detail.dayCanChi} · Tháng {detail.monthCanChi}
                            </div>
                          </div>
                        )}

                        {showHoangDao && (
                          <div className={`text-[11px] leading-snug ${isLightPaper ? 'text-stone-700' : 'text-white/85'}`}>
                            <span className="font-semibold">Giờ tốt: </span>
                            {detail.hoangDaoHours.slice(0, 4).map((h) => `${h.chi} (${h.startHour}-${h.endHour}h)`).join(', ')}
                          </div>
                        )}

                        {showHolidayCountdown && nextDayOff && (
                          <div
                            className="text-[11px] font-semibold px-2.5 py-1.5 rounded-lg truncate"
                            style={{
                              backgroundColor: isLightPaper
                                ? 'rgba(185, 28, 28, 0.08)'
                                : 'rgba(255, 255, 255, 0.14)',
                              color: isLightPaper ? '#B91C1C' : '#FDE68A',
                            }}
                          >
                            {nextDayOff.name} ({nextDayOff.solar.day}/{nextDayOff.solar.month}) · còn{' '}
                            {nextDayOff.daysRemaining} ngày
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                )}

                {preset === 'widget_4x4' && (
                  <div
                    className="relative w-full max-w-[360px] aspect-square rounded-3xl overflow-hidden shadow-2xl flex flex-col"
                    style={{
                      ...getWidgetBgStyle(),
                      boxShadow: goldFrame
                        ? 'inset 0 0 0 2px rgba(245, 198, 92, 0.7), 0 22px 45px rgba(0,0,0,0.45)'
                        : '0 22px 45px rgba(0,0,0,0.45)',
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
                        <div className="absolute inset-0 bg-gradient-to-b from-black/55 via-black/35 to-black/88" />
                      </>
                    )}

                    <div className="relative z-10 px-4 py-2.5 bg-[#991B1B]/95 border-b border-amber-400/80 flex items-center justify-between text-amber-50 text-xs font-bold">
                      <span>THÁNG {detail.solar.month} / {detail.solar.year}</span>
                      <span>{detail.yearCanChi}</span>
                    </div>

                    <div
                      className={`relative z-10 flex-1 p-5 flex flex-col items-center justify-between text-center ${
                        isLightPaper ? 'text-stone-900' : 'text-white'
                      }`}
                    >
                      <div
                        className="text-xs font-bold tracking-wider"
                        style={{ color: isLightPaper ? (isRedDay ? '#B91C1C' : '#57534E') : '#FDE68A' }}
                      >
                        {detail.weekdayName.toUpperCase()}
                      </div>
                      <div
                        className="font-serif text-8xl font-bold leading-none tabular-nums"
                        style={{
                          color: isLightPaper ? (isRedDay ? '#B91C1C' : '#1C1917') : '#FFFFFF',
                        }}
                      >
                        {detail.solar.day}
                      </div>
                      {showLunar && (
                        <div>
                          <div className="font-serif text-lg font-bold">
                            Âm lịch: {detail.lunar.day} {LUNAR_MONTH_NAMES[detail.lunar.month]}
                          </div>
                          <div className={`text-xs ${isLightPaper ? 'text-stone-600' : 'text-white/80'}`}>
                            Ngày {detail.dayCanChi} · Tiết {detail.solarTerm}
                          </div>
                        </div>
                      )}
                      {showHoangDao && (
                        <div className={`text-[11px] ${isLightPaper ? 'text-stone-700' : 'text-amber-200'}`}>
                          Giờ tốt: {detail.hoangDaoHours.slice(0, 4).map((h) => h.chi).join(' · ')}
                        </div>
                      )}
                      {showHolidayCountdown && nextDayOff && (
                        <div
                          className="w-full text-[11px] font-semibold px-3 py-1.5 rounded-xl truncate"
                          style={{
                            backgroundColor: isLightPaper
                              ? 'rgba(185, 28, 28, 0.09)'
                              : 'rgba(0, 0, 0, 0.4)',
                            color: isLightPaper ? '#B91C1C' : '#FDE68A',
                          }}
                        >
                          Sắp nghỉ lễ: {nextDayOff.name} — còn {nextDayOff.daysRemaining} ngày
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Primary Export & Live Widget Actions */}
            <div
              className="p-5 border-t flex flex-wrap items-center justify-between gap-3"
              style={{ borderColor: 'var(--lv-border)' }}
            >
              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => void handleDownloadAsset()}
                  disabled={isExporting}
                  className="min-h-[42px] px-4 rounded-xl text-xs font-semibold text-white inline-flex items-center gap-2 cursor-pointer whitespace-nowrap hover:opacity-92 disabled:opacity-60"
                  style={{ backgroundColor: 'var(--lv-vermilion)' }}
                >
                  {isExporting ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Download className="w-4 h-4" />
                  )}
                  <span>
                    {preset === 'icon_1x1' ? 'Tải Icon PNG (512px)' : 'Tải ảnh Widget (.PNG)'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={onOpenLiveWidgetMode}
                  className="lv-subtle border min-h-[42px] px-3.5 rounded-xl text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer hover:opacity-90 whitespace-nowrap"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>Mở chế độ Widget sống</span>
                </button>
              </div>

              <button
                type="button"
                onClick={() => void handleCopyEmbed()}
                className="lv-subtle border min-h-[42px] px-3.5 rounded-xl text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer hover:opacity-90 whitespace-nowrap"
              >
                {copiedEmbed ? (
                  <>
                    <Check className="w-3.5 h-3.5 lv-jade" />
                    <span className="lv-jade">Đã sao chép mã nhúng</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    <span>Sao chép mã nhúng Widget</span>
                  </>
                )}
              </button>
            </div>
          </section>

          {/* Embed Code Box (Notion / Desktop Widget / Web) */}
          <section className="lv-surface border rounded-2xl p-5 space-y-2.5">
            <div className="flex items-center gap-2">
              <Code2 className="w-4 h-4 lv-gold shrink-0" />
              <h2 className="font-serif text-base font-semibold">
                Nhúng Widget Lịch Bloc tự cập nhật (Notion, Desktop, Web)
              </h2>
            </div>
            <p className="text-xs lv-muted">
              Dán đường dẫn <span className="font-mono">{widgetEmbedUrl}</span> vào khối Embed trên
              Notion, OBS hoặc tiện ích màn hình máy tính để hiển thị tờ lịch âm dương tự động cập
              nhật mỗi ngày.
            </p>
            <pre
              className="p-3 rounded-xl lv-subtle border text-[11px] font-mono overflow-x-auto select-all"
            >
              {embedCode}
            </pre>
          </section>
        </div>

        {/* RIGHT COLUMN (5 cols): Customization & Step-by-Step Home Screen Installation Guide */}
        <div className="lg:col-span-5 space-y-6">
          {/* Style Customization */}
          <section className="lv-surface border rounded-2xl p-6 space-y-5">
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 lv-vermilion shrink-0" />
              <h2 className="font-serif text-lg font-semibold">Tùy biến giao diện Widget</h2>
            </div>

            <div className="space-y-2">
              <div className="text-xs font-semibold lv-muted">Chất liệu nền</div>
              <div className="grid grid-cols-2 gap-2">
                {BACKDROP_MODES.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setBackdropMode(m.id)}
                    className={`min-h-[40px] px-3 rounded-xl text-xs font-medium border cursor-pointer transition-colors ${
                      backdropMode === m.id ? 'lv-vermilion font-semibold' : 'lv-subtle lv-muted'
                    }`}
                    style={
                      backdropMode === m.id
                        ? {
                            borderColor: 'var(--lv-vermilion)',
                            backgroundColor: 'var(--lv-vermilion-soft)',
                          }
                        : undefined
                    }
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            </div>

            {backdropMode === 'scenic' && (
              <div className="space-y-2">
                <div className="text-xs font-semibold lv-muted">Chọn phong cảnh Việt Nam</div>
                <div className="grid grid-cols-2 gap-2 max-h-48 overflow-y-auto pr-1">
                  {VIETNAM_LANDSCAPES.map((item) => {
                    const selected = item.id === landscape.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setLandscapeId(item.id)}
                        className="relative h-14 rounded-xl overflow-hidden border text-left cursor-pointer"
                        style={{
                          borderColor: selected ? 'var(--lv-vermilion)' : 'var(--lv-border)',
                          boxShadow: selected ? '0 0 0 1.5px var(--lv-vermilion)' : undefined,
                        }}
                      >
                        <img
                          src={item.src}
                          alt={item.name}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                        <div className="absolute inset-0 bg-black/50" />
                        <span className="absolute bottom-1.5 inset-x-2 text-[11px] font-semibold text-white truncate">
                          {item.name}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="space-y-2.5 pt-2 border-t" style={{ borderColor: 'var(--lv-border)' }}>
              <div className="text-xs font-semibold lv-muted">Nội dung hiển thị</div>
              {(
                [
                  { label: 'Hiển thị ngày Âm lịch & Can Chi', value: showLunar, setter: setShowLunar },
                  {
                    label: 'Nhắc đếm ngược ngày nghỉ lễ Việt Nam',
                    value: showHolidayCountdown,
                    setter: setShowHolidayCountdown,
                  },
                  { label: 'Hiển thị khung Giờ Hoàng Đạo', value: showHoangDao, setter: setShowHoangDao },
                  { label: 'Viền chỉ vàng lịch bloc cổ điển', value: goldFrame, setter: setGoldFrame },
                ] as const
              ).map((opt) => (
                <label
                  key={opt.label}
                  className="flex items-center justify-between gap-3 py-1 cursor-pointer text-sm"
                >
                  <span>{opt.label}</span>
                  <input
                    type="checkbox"
                    checked={opt.value}
                    onChange={(e) => opt.setter(e.target.checked)}
                    className="w-4 h-4 accent-[#B91C1C] cursor-pointer"
                  />
                </label>
              ))}
            </div>
          </section>

          {/* Device Guide: Pinning Icon & Widget */}
          <section className="lv-surface border rounded-2xl p-6 space-y-4">
            <div className="flex items-center gap-2">
              <Monitor className="w-4 h-4 lv-gold shrink-0" />
              <h2 className="font-serif text-lg font-semibold">
                Cách đưa Icon &amp; Widget ra màn hình chính
              </h2>
            </div>

            <div className="flex items-center gap-1 p-1 rounded-xl lv-subtle border">
              {(
                [
                  { id: 'android', label: 'Android' },
                  { id: 'ios', label: 'iPhone / iPad' },
                  { id: 'desktop', label: 'Máy tính' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setGuidePlatform(tab.id)}
                  className={`flex-1 min-h-[34px] rounded-lg text-xs font-medium cursor-pointer transition-colors ${
                    guidePlatform === tab.id ? 'text-white font-semibold' : 'lv-muted'
                  }`}
                  style={
                    guidePlatform === tab.id ? { backgroundColor: 'var(--lv-vermilion)' } : undefined
                  }
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {guidePlatform === 'android' && (
              <ol className="text-xs leading-relaxed space-y-2 list-decimal pl-4 lv-muted">
                <li>
                  <strong className="font-semibold">Tạo Icon ứng dụng (1 chạm):</strong> Bấm nút{' '}
                  <em>Cài Icon ra Màn hình chính</em> ở trên (hoặc mở Chrome → dấu 3 chấm →{' '}
                  <em>Thêm vào màn hình chính</em>). Icon Lịch Việt hoạt động cả khi ngoại tuyến.
                </li>
                <li>
                  <strong className="font-semibold">Đặt Widget Lịch Bloc:</strong> Tải ảnh{' '}
                  <em>Widget 4×2</em> hoặc <em>4×4</em> ở bên trái rồi dùng Widget Ảnh / KWGT có sẵn
                  trên máy để ghim thẳng lên màn hình chính.
                </li>
                <li>
                  <strong className="font-semibold">Lối tắt nhanh:</strong> Nhấn giữ biểu tượng Lịch
                  Việt sau khi cài để mở nhanh <em>Lịch Bloc</em>, <em>Đổi ngày</em> hoặc{' '}
                  <em>Widget</em>.
                </li>
              </ol>
            )}

            {guidePlatform === 'ios' && (
              <ol className="text-xs leading-relaxed space-y-2 list-decimal pl-4 lv-muted">
                <li>
                  <strong className="font-semibold">Thêm Icon ra màn hình iPhone/iPad:</strong> Mở
                  Lịch Việt bằng Safari → bấm nút <em>Chia sẻ (biểu tượng mũi tên lên)</em> → chọn{' '}
                  <em>Thêm vào Màn hình chính (Add to Home Screen)</em>.
                </li>
                <li>
                  <strong className="font-semibold">Đổi Icon tùy chỉnh:</strong> Tải{' '}
                  <em>Icon 1×1 (512px)</em> và dùng ứng dụng <em>Phím tắt (Shortcuts)</em> → Mở URL →
                  chọn ảnh Icon vừa tải làm biểu tượng.
                </li>
                <li>
                  <strong className="font-semibold">Đặt Widget Lịch Bloc:</strong> Tải{' '}
                  <em>Widget 2×2 / 4×2 / 4×4</em> và chọn trong Widget Ảnh (Photo Widget /
                  Widgetsmith) ngoài màn hình chính.
                </li>
              </ol>
            )}

            {guidePlatform === 'desktop' && (
              <ol className="text-xs leading-relaxed space-y-2 list-decimal pl-4 lv-muted">
                <li>
                  <strong className="font-semibold">Cài như app Windows / macOS:</strong> Bấm nút{' '}
                  <em>Cài đặt</em> trên thanh địa chỉ Chrome/Edge để tạo icon Lịch Việt trực tiếp trên
                  Desktop và Taskbar.
                </li>
                <li>
                  <strong className="font-semibold">Mở Widget Lịch Bloc nổi:</strong> Bấm{' '}
                  <em>Mở chế độ Widget sống</em> để thu gọn giao diện thành một tờ lịch bloc gọn gàng
                  đặt góc màn hình làm việc.
                </li>
              </ol>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}

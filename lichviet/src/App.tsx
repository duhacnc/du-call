import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  Calendar,
  CalendarDays,
  Download,
  LayoutGrid,
  Moon,
  Sparkles,
  Sun,
  WifiOff,
} from 'lucide-react';
import {
  getEventsForDate,
  loadPersonalEvents,
  loadThemeMode,
  savePersonalEvents,
  saveThemeMode,
  type PersonalCalendarEvent,
} from './lib/calendarEvents';
import type { WidgetBackdropMode } from './lib/exportWidgetAsset';
import { updateDynamicBlocFavicon, useOnlineStatus } from './lib/usePWAInstall';
import {
  getDayDetail,
  getNextTetCountdown,
  getTodayVietnam,
  jdFromDate,
  jdToDate,
  type SolarDate,
} from './lib/vietnameseLunar';
import {
  loadBackdropPreference,
  resolveLandscapeForDay,
  saveBackdropPreference,
  type BackdropPreference,
} from './lib/vietnamLandscapes';
import {
  AuspiciousAndEventsView,
  type UtilitiesSubTab,
} from './components/calendar/AuspiciousAndEventsView';
import { DailySheetView } from './components/calendar/DailySheetView';
import { DateConverterView } from './components/calendar/DateConverterView';
import { MonthGridView } from './components/calendar/MonthGridView';
import { StandaloneWidgetView } from './components/calendar/StandaloneWidgetView';
import { WidgetStudioView } from './components/calendar/WidgetStudioView';

type CalendarTab = 'daily' | 'month' | 'convert' | 'auspicious' | 'widget';

function readInitialQueryParams(): {
  tab: CalendarTab;
  widgetMode: boolean;
  sceneParam: string | null;
  styleParam: WidgetBackdropMode;
} {
  if (typeof window === 'undefined') {
    return { tab: 'daily', widgetMode: false, sceneParam: null, styleParam: 'scenic' };
  }
  const params = new URLSearchParams(window.location.search);
  const rawTab = params.get('tab');
  const tab: CalendarTab =
    rawTab === 'month' || rawTab === 'convert' || rawTab === 'auspicious' || rawTab === 'widget'
      ? rawTab
      : 'daily';
  const widgetMode = params.get('mode') === 'widget';
  const sceneParam = params.get('scene');
  const rawStyle = params.get('style');
  const styleParam: WidgetBackdropMode =
    rawStyle === 'crimson' || rawStyle === 'paper' || rawStyle === 'lacquer' ? rawStyle : 'scenic';
  return { tab, widgetMode, sceneParam, styleParam };
}

export default function App() {
  const initialQuery = useMemo(() => readInitialQueryParams(), []);

  const [today] = useState<SolarDate>(() => getTodayVietnam());
  const [selectedDate, setSelectedDate] = useState<SolarDate>(() => getTodayVietnam());
  const [activeTab, setActiveTab] = useState<CalendarTab>(initialQuery.tab);
  const [auspiciousSubTab, setAuspiciousSubTab] = useState<UtilitiesSubTab>('auspicious');
  const [theme, setTheme] = useState<'light' | 'dark'>(() => loadThemeMode());
  const [events, setEvents] = useState<PersonalCalendarEvent[]>(() => loadPersonalEvents());
  const [backdropPref, setBackdropPref] = useState<BackdropPreference>(() =>
    loadBackdropPreference(),
  );
  const [widgetMode, setWidgetMode] = useState<boolean>(initialQuery.widgetMode);
  const isOnline = useOnlineStatus();

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) {
      meta.setAttribute('content', theme === 'dark' ? '#141210' : '#F9F6F0');
    }
    saveThemeMode(theme);
  }, [theme]);

  const todayDetail = useMemo(
    () => getDayDetail(today.day, today.month, today.year),
    [today.day, today.month, today.year],
  );

  // Live Lịch Bloc browser favicon showing today's Solar Day
  useEffect(() => {
    const isRed =
      todayDetail.weekdayIndex === 0 ||
      todayDetail.holidays.some((h) => h.isMajor || h.isDayOff);
    updateDynamicBlocFavicon(today.day, today.month, isRed);
  }, [today.day, today.month, todayDetail]);

  const selectedDetail = useMemo(
    () => getDayDetail(selectedDate.day, selectedDate.month, selectedDate.year),
    [selectedDate.day, selectedDate.month, selectedDate.year],
  );

  const selectedDayEvents = useMemo(
    () => getEventsForDate(events, selectedDetail.solar, selectedDetail.lunar),
    [events, selectedDetail],
  );

  const tetCountdown = useMemo(() => getNextTetCountdown(today), [today]);

  const activeLandscape = useMemo(
    () =>
      resolveLandscapeForDay(
        selectedDetail.jd,
        initialQuery.sceneParam ?? backdropPref.selectedId,
      ),
    [selectedDetail.jd, initialQuery.sceneParam, backdropPref.selectedId],
  );

  const handleUpdateBackdropPref = useCallback((next: BackdropPreference) => {
    setBackdropPref(next);
    saveBackdropPreference(next);
  }, []);

  const handleStepDay = useCallback((delta: number) => {
    setSelectedDate((prev) => {
      const next = jdToDate(jdFromDate(prev.day, prev.month, prev.year) + delta);
      if (next.year < 1900 || next.year > 2100) return prev;
      return next;
    });
  }, []);

  const handleJumpToday = () => {
    const freshToday = getTodayVietnam();
    setSelectedDate(freshToday);
    setActiveTab('daily');
  };

  const handleAddEvent = (ev: PersonalCalendarEvent) => {
    setEvents((prev) => {
      const next = [ev, ...prev];
      savePersonalEvents(next);
      return next;
    });
  };

  const handleDeleteEvent = (id: string) => {
    setEvents((prev) => {
      const next = prev.filter((item) => item.id !== id);
      savePersonalEvents(next);
      return next;
    });
  };

  const openEventsComposerFor = (date: SolarDate) => {
    setSelectedDate(date);
    setAuspiciousSubTab('events');
    setActiveTab('auspicious');
  };

  // Dedicated Compact Live Widget Mode (?mode=widget)
  if (widgetMode) {
    return (
      <StandaloneWidgetView
        detail={selectedDetail}
        today={today}
        landscape={activeLandscape}
        backdropMode={initialQuery.styleParam}
        onStepDay={handleStepDay}
        onExitWidgetMode={() => {
          setWidgetMode(false);
          if (typeof window !== 'undefined' && window.location.search.includes('mode=widget')) {
            window.history.replaceState({}, '', '/');
          }
        }}
      />
    );
  }

  const navLinks: Array<{
    id: CalendarTab;
    label: string;
    mobileLabel: string;
    icon: typeof Calendar;
  }> = [
    { id: 'daily', label: 'Lịch bloc', mobileLabel: 'Lịch bloc', icon: Calendar },
    { id: 'month', label: 'Lịch tháng', mobileLabel: 'Tháng', icon: CalendarDays },
    { id: 'convert', label: 'Đổi ngày', mobileLabel: 'Đổi ngày', icon: ArrowLeftRight },
    { id: 'auspicious', label: 'Ngày tốt & Lễ', mobileLabel: 'Lễ & Tốt', icon: Sparkles },
    { id: 'widget', label: 'Widget & Icon', mobileLabel: 'Widget', icon: LayoutGrid },
  ];

  return (
    <div className="min-h-screen flex flex-col">
      {/* Strict 3-Zone Top Navigation Bar */}
      <header
        className="sticky top-0 z-30 border-b backdrop-blur-md"
        style={{
          borderColor: 'var(--lv-border)',
          backgroundColor:
            theme === 'dark' ? 'rgba(20, 18, 16, 0.92)' : 'rgba(249, 246, 240, 0.92)',
        }}
      >
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-14 sm:h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Single-line editorial Brand wordmark */}
          <button
            type="button"
            onClick={() => setActiveTab('daily')}
            className="font-serif text-xl sm:text-2xl font-bold tracking-tight whitespace-nowrap shrink-0 cursor-pointer"
          >
            Lịch Việt
          </button>

          {/* Zone 2: 5 clean single-line text links */}
          <nav
            aria-label="Điều hướng chính"
            className="hidden md:flex items-center gap-6 text-sm font-medium"
          >
            {navLinks.map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`py-1.5 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'lv-vermilion font-semibold border-[var(--lv-vermilion)]'
                      : 'lv-muted border-transparent hover:opacity-100'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Theme Toggle + Primary CTA */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setTheme((t) => (t === 'light' ? 'dark' : 'light'))}
              aria-label={theme === 'light' ? 'Chuyển sang giao diện tối' : 'Chuyển sang giao diện sáng'}
              className="w-10 h-10 rounded-xl lv-subtle border flex items-center justify-center cursor-pointer transition-colors"
            >
              {theme === 'light' ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={handleJumpToday}
              className="min-h-[40px] px-4 rounded-xl text-xs font-semibold text-white whitespace-nowrap shrink-0 cursor-pointer transition-opacity hover:opacity-92"
              style={{ backgroundColor: 'var(--lv-vermilion)' }}
            >
              Hôm nay
            </button>
          </div>
        </div>
      </header>

      {/* Main Content Workspace */}
      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-6 sm:py-8 pb-24 md:pb-12">
        {activeTab === 'daily' && (
          <DailySheetView
            detail={selectedDetail}
            today={today}
            dayEvents={selectedDayEvents}
            tetCountdown={tetCountdown}
            backdropPref={backdropPref}
            onUpdateBackdropPref={handleUpdateBackdropPref}
            onStepDay={handleStepDay}
            onSelectDate={setSelectedDate}
            onJumpToday={handleJumpToday}
            onOpenMonthView={() => setActiveTab('month')}
            onOpenAddEvent={() => openEventsComposerFor(selectedDate)}
            onOpenVanKhan={() => {
              setAuspiciousSubTab('vankhan');
              setActiveTab('auspicious');
            }}
            onOpenWidgetStudio={() => setActiveTab('widget')}
          />
        )}

        {activeTab === 'month' && (
          <MonthGridView
            selectedDate={selectedDate}
            today={today}
            events={events}
            onSelectDate={setSelectedDate}
            onOpenDailyView={(date) => {
              setSelectedDate(date);
              setActiveTab('daily');
            }}
            onOpenAddEvent={openEventsComposerFor}
          />
        )}

        {activeTab === 'convert' && (
          <DateConverterView
            initialSolar={selectedDate}
            onOpenDateInDaily={(date) => {
              setSelectedDate(date);
              setActiveTab('daily');
            }}
          />
        )}

        {activeTab === 'auspicious' && (
          <AuspiciousAndEventsView
            key={auspiciousSubTab}
            today={today}
            selectedDate={selectedDate}
            initialSubTab={auspiciousSubTab}
            events={events}
            onAddEvent={handleAddEvent}
            onDeleteEvent={handleDeleteEvent}
            onOpenDateInDaily={(date) => {
              setSelectedDate(date);
              setActiveTab('daily');
            }}
          />
        )}

        {activeTab === 'widget' && (
          <WidgetStudioView
            detail={selectedDetail}
            today={today}
            defaultLandscape={activeLandscape}
            onOpenLiveWidgetMode={() => setWidgetMode(true)}
          />
        )}
      </main>

      {/* Non-Intrusive Offline Mode Indicator */}
      {!isOnline && (
        <div className="fixed bottom-20 md:bottom-4 left-4 z-50 flex items-center gap-2 rounded-xl bg-amber-600 px-3.5 py-2 text-xs font-medium text-white shadow-lg">
          <WifiOff className="w-3.5 h-3.5 shrink-0" />
          <span>Chế độ ngoại tuyến — Lịch Âm Dương vẫn hoạt động đầy đủ.</span>
        </div>
      )}

      {/* Quiet Editorial Footer with 1-Click Source ZIP Export */}
      <footer
        className="border-t py-5 mb-16 md:mb-0 text-xs lv-muted"
        style={{ borderColor: 'var(--lv-border)' }}
      >
        <div className="max-w-6xl mx-auto px-4 sm:px-6 flex flex-wrap items-center justify-between gap-3">
          <span>Lịch Việt · Lịch Bloc Quyển &amp; Phong cảnh Việt Nam (UTC+7)</span>
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="hidden lg:inline mr-1">Phím ← / → để xé tờ lịch ngày</span>
            <a
              href="/api/export-lichviet-apk-zip"
              download="LichViet-Android-APK-Project.zip"
              className="min-h-[36px] px-3.5 rounded-lg text-xs font-semibold text-white inline-flex items-center gap-1.5 hover:opacity-92 whitespace-nowrap"
              style={{ backgroundColor: 'var(--lv-vermilion)' }}
            >
              <Download className="w-3.5 h-3.5" />
              <span>Tải ZIP xuất APK</span>
            </a>
            <a
              href="/api/export-lichviet-zip"
              download="LichViet-Complete-Source.zip"
              className="lv-subtle border min-h-[36px] px-3.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 hover:opacity-90 whitespace-nowrap"
              style={{ color: 'var(--lv-ink)' }}
            >
              <Download className="w-3.5 h-3.5 lv-vermilion" />
              <span>Mã nguồn Web (.ZIP)</span>
            </a>
          </div>
        </div>
      </footer>

      {/* Mobile Bottom Tab Bar (5 tabs, >= 48px touch target, compact height) */}
      <nav
        aria-label="Điều hướng di động"
        className="md:hidden fixed bottom-0 inset-x-0 z-40 border-t backdrop-blur-md"
        style={{
          borderColor: 'var(--lv-border)',
          backgroundColor:
            theme === 'dark' ? 'rgba(20, 18, 16, 0.96)' : 'rgba(249, 246, 240, 0.96)',
        }}
      >
        <div className="grid grid-cols-5 px-1 py-1.5">
          {navLinks.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`min-h-[48px] rounded-xl flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium cursor-pointer transition-colors ${
                  active ? 'lv-vermilion font-semibold' : 'lv-muted'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate max-w-full px-0.5">{item.mobileLabel}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}

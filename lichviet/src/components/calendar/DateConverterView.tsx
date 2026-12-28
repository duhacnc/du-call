import { useMemo, useState } from 'react';
import { ArrowLeftRight, ArrowUpRight, Calculator } from 'lucide-react';
import {
  convertLunar2Solar,
  getDayDetail,
  getDaysInSolarMonth,
  getLunarLeapMonthForYear,
  getLunarMonthLength,
  getYearCanChi,
  jdFromDate,
  jdToDate,
  LUNAR_MONTH_NAMES,
  type SolarDate,
} from '../../lib/vietnameseLunar';

interface DateConverterViewProps {
  initialSolar: SolarDate;
  onOpenDateInDaily: (date: SolarDate) => void;
}

export function DateConverterView({
  initialSolar,
  onOpenDateInDaily,
}: DateConverterViewProps) {
  const [direction, setDirection] = useState<'solar-to-lunar' | 'lunar-to-solar'>('solar-to-lunar');

  // Solar -> Lunar inputs
  const [sDay, setSDay] = useState(initialSolar.day);
  const [sMonth, setSMonth] = useState(initialSolar.month);
  const [sYear, setSYear] = useState(initialSolar.year);

  // Lunar -> Solar inputs
  const initialDetail = useMemo(
    () => getDayDetail(initialSolar.day, initialSolar.month, initialSolar.year),
    [initialSolar.day, initialSolar.month, initialSolar.year],
  );
  const [lDay, setLDay] = useState(initialDetail.lunar.day);
  const [lMonth, setLMonth] = useState(initialDetail.lunar.month);
  const [lYear, setLYear] = useState(initialDetail.lunar.year);
  const [lLeap, setLLeap] = useState(initialDetail.lunar.leap);

  // Date distance calculator
  const [fromStr, setFromStr] = useState(
    `${initialSolar.year}-${String(initialSolar.month).padStart(2, '0')}-${String(initialSolar.day).padStart(2, '0')}`,
  );
  const [toStr, setToStr] = useState(() => {
    const next = jdToDate(jdFromDate(initialSolar.day, initialSolar.month, initialSolar.year) + 49);
    return `${next.year}-${String(next.month).padStart(2, '0')}-${String(next.day).padStart(2, '0')}`;
  });

  const maxSolarDay = getDaysInSolarMonth(sMonth, sYear);
  const safeSDay = Math.min(sDay, maxSolarDay);

  const solarResult = useMemo(
    () => getDayDetail(safeSDay, sMonth, sYear),
    [safeSDay, sMonth, sYear],
  );

  const leapMonthInLunarYear = useMemo(() => getLunarLeapMonthForYear(lYear, 7), [lYear]);
  const isLeapSelectable = leapMonthInLunarYear === lMonth;
  const effectiveLeap = isLeapSelectable && lLeap;

  const maxLunarDay = useMemo(
    () => getLunarMonthLength(lMonth, lYear, effectiveLeap, 7),
    [lMonth, lYear, effectiveLeap],
  );
  const safeLDay = Math.min(lDay, maxLunarDay);

  const lunarToSolarResult = useMemo(() => {
    const solar = convertLunar2Solar(safeLDay, lMonth, lYear, effectiveLeap, 7);
    if (!solar) return null;
    return getDayDetail(solar.day, solar.month, solar.year);
  }, [safeLDay, lMonth, lYear, effectiveLeap]);

  const lunarYearInfo = useMemo(() => getYearCanChi(lYear), [lYear]);

  const activeResult = direction === 'solar-to-lunar' ? solarResult : lunarToSolarResult;

  const distanceResult = useMemo(() => {
    const parseIso = (s: string): SolarDate | null => {
      const m = s.match(/^(\d{4})-(\d{2})-(\d{2})$/);
      if (!m) return null;
      return { year: Number(m[1]), month: Number(m[2]), day: Number(m[3]) };
    };
    const d1 = parseIso(fromStr);
    const d2 = parseIso(toStr);
    if (!d1 || !d2) return null;
    const jd1 = jdFromDate(d1.day, d1.month, d1.year);
    const jd2 = jdFromDate(d2.day, d2.month, d2.year);
    const diff = jd2 - jd1;
    const abs = Math.abs(diff);
    const weeks = Math.floor(abs / 7);
    const remDays = abs % 7;
    const detailFrom = getDayDetail(d1.day, d1.month, d1.year);
    const detailTo = getDayDetail(d2.day, d2.month, d2.year);
    return { diff, abs, weeks, remDays, detailFrom, detailTo };
  }, [fromStr, toStr]);

  const applyQuickOffset = (days: number) => {
    const m = fromStr.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!m) return;
    const target = jdToDate(jdFromDate(Number(m[3]), Number(m[2]), Number(m[1])) + days);
    setToStr(
      `${target.year}-${String(target.month).padStart(2, '0')}-${String(target.day).padStart(2, '0')}`,
    );
  };

  return (
    <div className="space-y-8">
      <div className="space-y-1">
        <h1 className="font-serif text-3xl font-semibold tracking-tight text-balance">
          Đổi ngày Âm – Dương &amp; Tính khoảng cách ngày
        </h1>
        <p className="text-sm lv-muted">
          Chuyển đổi hai chiều chính xác theo lịch thiên văn Việt Nam (múi giờ Hà Nội UTC+7) từ năm 1900 đến 2100.
        </p>
      </div>

      {/* Main Two-Way Converter */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <section className="lg:col-span-6 lv-surface border rounded-2xl p-6 space-y-6">
          {/* Mode Switcher */}
          <div className="inline-flex p-1 rounded-xl lv-subtle border w-full">
            <button
              type="button"
              onClick={() => setDirection('solar-to-lunar')}
              className={`flex-1 py-2.5 px-3 rounded-lg text-xs font-semibold cursor-pointer transition-colors whitespace-nowrap ${
                direction === 'solar-to-lunar' ? 'lv-surface shadow-xs' : 'lv-muted'
              }`}
            >
              Dương lịch → Âm lịch
            </button>
            <button
              type="button"
              onClick={() => setDirection('lunar-to-solar')}
              className={`flex-1 py-2.5 px-3 rounded-lg text-xs font-semibold cursor-pointer transition-colors whitespace-nowrap ${
                direction === 'lunar-to-solar' ? 'lv-surface shadow-xs' : 'lv-muted'
              }`}
            >
              Âm lịch → Dương lịch
            </button>
          </div>

          {direction === 'solar-to-lunar' ? (
            <div className="grid grid-cols-3 gap-3">
              <div className="space-y-1.5">
                <label htmlFor="conv-s-day" className="block text-xs font-medium lv-muted">
                  Ngày Dương
                </label>
                <select
                  id="conv-s-day"
                  value={safeSDay}
                  onChange={(e) => setSDay(Number(e.target.value))}
                  className="w-full lv-subtle border rounded-xl px-3 py-2.5 text-sm font-mono tabular-nums outline-none"
                >
                  {Array.from({ length: maxSolarDay }, (_, i) => i + 1).map((d) => (
                    <option key={d} value={d} className="text-stone-900">
                      Ngày {d}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1.5">
                <label htmlFor="conv-s-month" className="block text-xs font-medium lv-muted">
                  Tháng Dương
                </label>
                <select
                  id="conv-s-month"
                  value={sMonth}
                  onChange={(e) => setSMonth(Number(e.target.value))}
                  className="w-full lv-subtle border rounded-xl px-3 py-2.5 text-sm font-mono tabular-nums outline-none"
                >
                  {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
                    <option key={m} value={m} className="text-stone-900">
                      Tháng {m}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1.5">
                <label htmlFor="conv-s-year" className="block text-xs font-medium lv-muted">
                  Năm Dương
                </label>
                <input
                  id="conv-s-year"
                  type="number"
                  min={1900}
                  max={2100}
                  value={sYear}
                  onChange={(e) => {
                    const y = Number(e.target.value);
                    if (y >= 1900 && y <= 2100) setSYear(y);
                  }}
                  className="w-full lv-subtle border rounded-xl px-3 py-2.5 text-sm font-mono tabular-nums outline-none"
                />
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="grid grid-cols-3 gap-3">
                <div className="space-y-1.5">
                  <label htmlFor="conv-l-day" className="block text-xs font-medium lv-muted">
                    Ngày Âm
                  </label>
                  <select
                    id="conv-l-day"
                    value={safeLDay}
                    onChange={(e) => setLDay(Number(e.target.value))}
                    className="w-full lv-subtle border rounded-xl px-3 py-2.5 text-sm font-mono tabular-nums outline-none"
                  >
                    {Array.from({ length: maxLunarDay }, (_, i) => i + 1).map((d) => (
                      <option key={d} value={d} className="text-stone-900">
                        Ngày {d}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="conv-l-month" className="block text-xs font-medium lv-muted">
                    Tháng Âm
                  </label>
                  <select
                    id="conv-l-month"
                    value={lMonth}
                    onChange={(e) => setLMonth(Number(e.target.value))}
                    className="w-full lv-subtle border rounded-xl px-3 py-2.5 text-sm outline-none"
                  >
                    {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
                      <option key={m} value={m} className="text-stone-900">
                        {LUNAR_MONTH_NAMES[m]}
                        {leapMonthInLunarYear === m ? ' (có nhuận)' : ''}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="conv-l-year" className="block text-xs font-medium lv-muted">
                    Năm Âm
                  </label>
                  <input
                    id="conv-l-year"
                    type="number"
                    min={1900}
                    max={2100}
                    value={lYear}
                    onChange={(e) => {
                      const y = Number(e.target.value);
                      if (y >= 1900 && y <= 2100) setLYear(y);
                    }}
                    className="w-full lv-subtle border rounded-xl px-3 py-2.5 text-sm font-mono tabular-nums outline-none"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="lv-muted">
                  Năm {lYear} ({lunarYearInfo.canChi} · {lunarYearInfo.napAm})
                  {leapMonthInLunarYear
                    ? ` · Nhuận tháng ${leapMonthInLunarYear}`
                    : ' · Không có tháng nhuận'}
                </span>

                {isLeapSelectable && (
                  <label className="inline-flex items-center gap-2 font-semibold lv-vermilion cursor-pointer">
                    <input
                      type="checkbox"
                      checked={lLeap}
                      onChange={(e) => setLLeap(e.target.checked)}
                      className="w-4 h-4 accent-[var(--lv-vermilion)] cursor-pointer"
                    />
                    <span>Tháng {lMonth} Nhuận</span>
                  </label>
                )}
              </div>
            </div>
          )}

          <div
            className="pt-4 border-t text-xs lv-muted flex items-center gap-2"
            style={{ borderColor: 'var(--lv-border)' }}
          >
            <ArrowLeftRight className="w-3.5 h-3.5 shrink-0" />
            <span>
              Kết quả cập nhật tức thì khi bạn thay đổi ngày, tháng hoặc năm.
            </span>
          </div>
        </section>

        {/* Conversion Result Card */}
        <section className="lg:col-span-6 lv-surface border rounded-2xl p-6 space-y-5">
          {activeResult ? (
            <>
              <div className="space-y-1">
                <div className="text-xs lv-muted">
                  {direction === 'solar-to-lunar' ? 'Kết quả Âm lịch tương ứng' : 'Kết quả Dương lịch tương ứng'}
                </div>
                {direction === 'solar-to-lunar' ? (
                  <div className="font-serif text-3xl sm:text-4xl font-bold lv-vermilion tabular-nums">
                    Ngày {activeResult.lunar.day} {LUNAR_MONTH_NAMES[activeResult.lunar.month]}
                    {activeResult.lunar.leap ? ' (Nhuận)' : ''}, {activeResult.lunar.year}
                  </div>
                ) : (
                  <div className="font-serif text-3xl sm:text-4xl font-bold lv-vermilion tabular-nums">
                    {activeResult.weekdayName}, {activeResult.solar.day}/{activeResult.solar.month}/
                    {activeResult.solar.year}
                  </div>
                )}
                <div className="text-xs lv-muted">
                  {direction === 'solar-to-lunar'
                    ? `${activeResult.weekdayName}, ${activeResult.solar.day}/${activeResult.solar.month}/${activeResult.solar.year} Dương lịch`
                    : `Ngày ${activeResult.lunar.day}/${activeResult.lunar.month}${activeResult.lunar.leap ? ' (Nhuận)' : ''}/${activeResult.lunar.year} Âm lịch`}
                </div>
              </div>

              <dl
                className="grid grid-cols-2 sm:grid-cols-3 gap-4 py-4 border-y text-xs"
                style={{ borderColor: 'var(--lv-border)' }}
              >
                <div>
                  <dt className="lv-muted">Năm Can Chi</dt>
                  <dd className="text-sm font-semibold mt-0.5">{activeResult.yearCanChi}</dd>
                </div>
                <div>
                  <dt className="lv-muted">Tháng Can Chi</dt>
                  <dd className="text-sm font-semibold mt-0.5">{activeResult.monthCanChi}</dd>
                </div>
                <div>
                  <dt className="lv-muted">Ngày Can Chi</dt>
                  <dd className="text-sm font-semibold mt-0.5">{activeResult.dayCanChi}</dd>
                </div>
                <div>
                  <dt className="lv-muted">Ngũ hành năm</dt>
                  <dd className="text-sm font-semibold mt-0.5">{activeResult.yearNapAm}</dd>
                </div>
                <div>
                  <dt className="lv-muted">Ngũ hành ngày</dt>
                  <dd className="text-sm font-semibold mt-0.5">{activeResult.dayNapAm}</dd>
                </div>
                <div>
                  <dt className="lv-muted">Tiết khí</dt>
                  <dd className="text-sm font-semibold mt-0.5">{activeResult.solarTerm}</dd>
                </div>
              </dl>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="text-xs">
                  <span
                    className={
                      activeResult.dayStatus === 'hoang_dao'
                        ? 'lv-gold font-semibold'
                        : 'lv-muted font-medium'
                    }
                  >
                    {activeResult.dayStatus === 'hoang_dao' ? 'Ngày Hoàng Đạo' : 'Ngày Hắc Đạo'} (
                    {activeResult.dayStarName})
                  </span>
                  <span className="mx-1.5 lv-muted" aria-hidden="true">·</span>
                  <span className="lv-muted">{activeResult.truc.name}</span>
                </div>

                <button
                  type="button"
                  onClick={() => onOpenDateInDaily(activeResult.solar)}
                  className="min-h-[42px] px-4 rounded-xl text-xs font-semibold text-white inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                  style={{ backgroundColor: 'var(--lv-vermilion)' }}
                >
                  <span>Xem chi tiết trên Lịch ngày</span>
                  <ArrowUpRight className="w-4 h-4" />
                </button>
              </div>
            </>
          ) : (
            <div className="text-sm lv-muted">
              Ngày Âm lịch này không tồn tại trong năm đã chọn. Vui lòng kiểm tra lại số ngày trong tháng.
            </div>
          )}
        </section>
      </div>

      {/* Date Distance & Traditional Milestones (49 days / 100 days / 1 year) */}
      <section className="lv-surface border rounded-2xl p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Calculator className="w-4 h-4 lv-vermilion shrink-0" />
            <h2 className="font-serif text-xl font-semibold">
              Tính khoảng cách ngày &amp; Mốc truyền thống
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {[
              { label: '+49 ngày (Chung thất)', days: 49 },
              { label: '+100 ngày (Tốt khốc)', days: 100 },
              { label: '+365 ngày', days: 365 },
            ].map((preset) => (
              <button
                key={preset.days}
                type="button"
                onClick={() => applyQuickOffset(preset.days)}
                className="lv-subtle border px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer hover:opacity-90 whitespace-nowrap"
              >
                {preset.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-center">
          <div className="md:col-span-4 space-y-1.5">
            <label htmlFor="dist-from" className="block text-xs font-medium lv-muted">
              Từ ngày (Dương lịch)
            </label>
            <input
              id="dist-from"
              type="date"
              value={fromStr}
              onChange={(e) => setFromStr(e.target.value)}
              className="w-full lv-subtle border rounded-xl px-3.5 py-2.5 text-sm font-mono tabular-nums outline-none"
            />
            {distanceResult && (
              <div className="text-xs lv-muted tabular-nums">
                Âm lịch: {distanceResult.detailFrom.lunar.day}/{distanceResult.detailFrom.lunar.month}/
                {distanceResult.detailFrom.lunar.year} ({distanceResult.detailFrom.dayCanChi})
              </div>
            )}
          </div>

          <div className="md:col-span-4 space-y-1.5">
            <label htmlFor="dist-to" className="block text-xs font-medium lv-muted">
              Đến ngày (Dương lịch)
            </label>
            <input
              id="dist-to"
              type="date"
              value={toStr}
              onChange={(e) => setToStr(e.target.value)}
              className="w-full lv-subtle border rounded-xl px-3.5 py-2.5 text-sm font-mono tabular-nums outline-none"
            />
            {distanceResult && (
              <div className="text-xs lv-muted tabular-nums">
                Âm lịch: {distanceResult.detailTo.lunar.day}/{distanceResult.detailTo.lunar.month}/
                {distanceResult.detailTo.lunar.year} ({distanceResult.detailTo.dayCanChi})
              </div>
            )}
          </div>

          <div className="md:col-span-4 lv-subtle border rounded-xl p-4 space-y-1">
            <div className="text-xs lv-muted">Khoảng cách chính xác</div>
            {distanceResult ? (
              <>
                <div className="font-serif text-3xl font-bold tabular-nums lv-vermilion">
                  {distanceResult.abs} ngày
                </div>
                <div className="text-xs lv-muted tabular-nums">
                  {distanceResult.weeks} tuần {distanceResult.remDays} ngày
                  {distanceResult.diff < 0 ? ' (trước đó)' : ''}
                </div>
              </>
            ) : (
              <div className="text-sm lv-muted">Chọn 2 ngày hợp lệ</div>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}

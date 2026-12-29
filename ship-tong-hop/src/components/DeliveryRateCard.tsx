import { useEffect, useMemo, useState } from 'react';
import { ChevronRight, X } from 'lucide-react';
import {
  DELIVERY_RATE_KEY,
  DELIVERY_RATE_TARGET,
  daysOfMonth,
  dayRate,
  formatPercent,
  monthKey,
  monthStats,
  removeDay,
  sanitizeDays,
  upsertDay,
  type DeliveryDay,
} from '../utils/deliveryRate';
import { getTodayIso } from '../utils/ledger';

function loadDays(): DeliveryDay[] {
  try {
    return sanitizeDays(JSON.parse(localStorage.getItem(DELIVERY_RATE_KEY) || '[]'));
  } catch {
    return [];
  }
}

function num(v: string): number {
  return Math.max(0, Math.min(100000, Number.parseInt(v.replace(/\D/g, '') || '0', 10)));
}

function viDate(iso: string): string {
  const [y, m, d] = iso.split('-');
  return `${d}/${m}/${y}`;
}

const nf = new Intl.NumberFormat('vi-VN');

/** Thẻ "Tỷ lệ ký nhận tháng" ở đầu app; bấm để nhập/sửa theo ngày. */
export function DeliveryRateCard() {
  const today = getTodayIso();
  const [days, setDays] = useState<DeliveryDay[]>(loadDays);
  const [open, setOpen] = useState(false);
  const [date, setDate] = useState(today);
  const [total, setTotal] = useState('');
  const [delivered, setDelivered] = useState('');
  const [issues, setIssues] = useState('');

  useEffect(() => {
    try {
      localStorage.setItem(DELIVERY_RATE_KEY, JSON.stringify(days));
    } catch {
      /* bộ nhớ đầy: bỏ qua */
    }
  }, [days]);

  const month = monthKey(date || today);
  const cardMonth = monthKey(today);
  const card = useMemo(() => monthStats(days, cardMonth), [days, cardMonth]);
  const sheet = useMemo(() => monthStats(days, month), [days, month]);
  const monthDays = useMemo(() => daysOfMonth(days, month), [days, month]);

  const pick = (iso: string) => {
    setDate(iso);
    const found = days.find((d) => d.date === iso);
    setTotal(found ? String(found.total) : '');
    setDelivered(found ? String(found.delivered) : '');
    setIssues(found ? String(found.issues) : '');
  };

  const openSheet = () => {
    pick(today);
    setOpen(true);
  };

  const t = num(total);
  const s = num(delivered);
  const bad = s > t;
  const todayRate = dayRate({ total: t, delivered: s });
  const low = (r: number | null) => r != null && r < DELIVERY_RATE_TARGET;
  const cardLow = low(card.rate);

  const save = () => {
    if (!date || bad || t <= 0) return;
    setDays((prev) => upsertDay(prev, { date, total: t, delivered: s, issues: num(issues) }));
  };

  const month2 = cardMonth.slice(5);
  const headline = (st: typeof card) =>
    st.rate == null
      ? 'Chưa có số liệu tháng này. Bấm để nhập.'
      : st.neededToTarget > 0
        ? `Dưới 90%: cần thêm ${nf.format(st.neededToTarget)} đơn ký nhận liên tiếp`
        : 'Đang đạt từ 90% trở lên. Giữ vững nhé.';

  return (
    <>
      <button
        type="button"
        onClick={openSheet}
        className={`w-full text-left rounded-2xl border p-4 flex items-center gap-3 cursor-pointer transition-colors ${
          card.rate == null
            ? 'bg-surface border-line'
            : cardLow
              ? 'bg-danger-soft border-danger/40'
              : 'bg-ok-soft border-ok/40'
        }`}
      >
        <div className="min-w-0 flex-1">
          <p className="text-sm font-bold text-ink">Tỷ lệ ký nhận tháng {Number(month2)}</p>
          <p className={`mt-0.5 text-xs font-semibold ${cardLow ? 'text-danger' : 'text-ink-secondary'}`}>
            {headline(card)}
          </p>
        </div>
        <p className={`font-mono text-2xl font-extrabold tabular-nums ${card.rate == null ? 'text-ink-muted' : cardLow ? 'text-danger' : 'text-ok'}`}>
          {formatPercent(card.rate)}
        </p>
        <ChevronRight className="h-4 w-4 shrink-0 text-ink-muted" />
      </button>

      {open && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/40" onClick={() => setOpen(false)}>
          <div
            role="dialog"
            aria-label="Tỷ lệ ký nhận"
            className="w-full sm:max-w-md max-h-[92vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-surface p-5 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-lg font-extrabold text-ink">
                Tỷ lệ ký nhận tháng {Number(month.slice(5))}/{month.slice(0, 4)}
              </h2>
              <button type="button" aria-label="Đóng" onClick={() => setOpen(false)} className="h-10 w-10 rounded-xl border border-line flex items-center justify-center cursor-pointer">
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className={`rounded-2xl p-4 ${low(sheet.rate) ? 'bg-danger-soft' : sheet.rate == null ? 'bg-canvas' : 'bg-ok-soft'}`}>
              <p className={`text-base font-extrabold ${low(sheet.rate) ? 'text-danger' : 'text-ok'}`}>
                {sheet.rate == null
                  ? 'Chưa có số liệu'
                  : `Cả tháng: ${formatPercent(sheet.rate)}${low(sheet.rate) ? ', dưới 90%' : ', đạt 90%'}`}
              </p>
              {sheet.total > 0 && (
                <p className="mt-1 text-sm text-ink-secondary">
                  {nf.format(sheet.delivered)}/{nf.format(sheet.total)} đơn ký nhận · {nf.format(sheet.issues)} kiện vấn đề · {sheet.dayCount} ngày đã nhập.
                </p>
              )}
              {sheet.neededToTarget > 0 && (
                <p className="mt-1 text-sm text-ink-secondary">
                  Cần thêm <b>{nf.format(sheet.neededToTarget)} đơn ký nhận liên tiếp</b> (không hụt đơn nào) để lên lại 90%.
                </p>
              )}
            </div>

            <label className="block text-sm font-semibold text-ink-secondary">
              Nhập cho ngày
              <input
                type="date"
                value={date}
                onChange={(e) => e.target.value && pick(e.target.value)}
                className="mt-1 w-full h-12 rounded-xl border border-line bg-canvas px-3 text-base text-ink"
              />
            </label>

            <div className="grid grid-cols-3 gap-2">
              {[
                ['Tổng đơn', total, setTotal],
                ['Ký nhận', delivered, setDelivered],
                ['Kiện vấn đề', issues, setIssues],
              ].map(([label, val, set]) => (
                <label key={label as string} className="text-xs font-semibold text-ink-secondary">
                  {label as string}
                  <input
                    inputMode="numeric"
                    value={val as string}
                    onChange={(e) => (set as (v: string) => void)(e.target.value.replace(/\D/g, ''))}
                    className="mt-1 w-full h-12 rounded-xl border border-line bg-canvas px-2 text-center text-xl font-bold text-ink font-mono"
                  />
                </label>
              ))}
            </div>

            <p className={`text-sm ${bad ? 'text-danger font-semibold' : 'text-ink-secondary'}`}>
              {bad
                ? 'Số ký nhận không được lớn hơn tổng đơn.'
                : t > 0
                  ? `Ngày ${viDate(date).slice(0, 5)}: ${s}/${t} = ${formatPercent(todayRate)}.`
                  : 'Nhập tổng đơn và số đơn ký nhận trong ngày.'}
            </p>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  setDays((p) => removeDay(p, date));
                  pick(date);
                }}
                disabled={!days.some((d) => d.date === date)}
                className="h-12 rounded-xl border border-line bg-surface font-bold text-ink disabled:opacity-40 cursor-pointer"
              >
                Xóa ngày này
              </button>
              <button
                type="button"
                onClick={save}
                disabled={bad || t <= 0}
                className="h-12 rounded-xl bg-brand font-bold text-white disabled:opacity-40 cursor-pointer"
              >
                Lưu ngày này
              </button>
            </div>

            <p className="text-xs text-ink-muted">
              Tỷ lệ = số đơn ký nhận ÷ tổng đơn, cộng dồn từ ngày 1 tới hết tháng. Kiện vấn đề vẫn tính là chưa ký nhận. Số này để bạn tự theo dõi, lương vẫn theo số của công ty.
            </p>

            {monthDays.length > 0 && (
              <div className="border-t border-line pt-3 space-y-2">
                <h3 className="text-sm font-extrabold text-ink">Các ngày đã nhập tháng {Number(month.slice(5))}</h3>
                {[...monthDays].reverse().map((d) => {
                  const r = dayRate(d);
                  return (
                    <button
                      key={d.date}
                      type="button"
                      onClick={() => pick(d.date)}
                      className={`w-full flex items-center justify-between rounded-xl border px-3 py-2.5 text-left text-sm cursor-pointer ${d.date === date ? 'border-brand' : 'border-line'}`}
                    >
                      <span className="text-ink-secondary">
                        {viDate(d.date).slice(0, 5)} · {d.delivered}/{d.total}
                        {d.issues > 0 ? ` · ${d.issues} vấn đề` : ''}
                      </span>
                      <span className={`font-mono font-bold ${low(r) ? 'text-danger' : 'text-ok'}`}>{formatPercent(r)}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}

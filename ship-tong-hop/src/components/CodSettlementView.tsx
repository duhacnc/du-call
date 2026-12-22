import { useMemo, useState, type FormEvent } from 'react';
import { CheckCircle2, Trash2 } from 'lucide-react';
import { FIELD_LIMITS, type CodShift, type DebtRecord } from '../types';
import {
  calculateCodReconciliation,
  computeRemaining,
  formatDateVi,
  formatPlainNumber,
  formatVnd,
  getTodayIso,
  parseCurrencyInput,
} from '../utils/ledger';

interface CodSettlementViewProps {
  debts: DebtRecord[];
  shifts: CodShift[];
  onSaveShift: (shift: Omit<CodShift, 'id' | 'ownerId' | 'createdAt'>) => Promise<void> | void;
  onDeleteShift: (shiftId: string) => void;
}

export function CodSettlementView({
  debts,
  shifts,
  onSaveShift,
  onDeleteShift,
}: CodSettlementViewProps) {
  const todayIso = getTodayIso();

  const unpaidTodaySum = useMemo(
    () =>
      debts
        .filter((d) => d.status !== 'paid' && d.createdAt.slice(0, 10) === todayIso)
        .reduce((acc, d) => acc + computeRemaining(d), 0),
    [debts, todayIso],
  );

  const [shiftDate, setShiftDate] = useState(todayIso);
  const [orderCountInput, setOrderCountInput] = useState('35');
  const [totalCodInput, setTotalCodInput] = useState('');
  const [cashInput, setCashInput] = useState('');
  const [transferInput, setTransferInput] = useState('');
  const [debtOffsetInput, setDebtOffsetInput] = useState(
    unpaidTodaySum > 0 ? formatPlainNumber(unpaidTodaySum) : '',
  );
  const [expensesInput, setExpensesInput] = useState('');
  const [note, setNote] = useState('');
  const [formError, setFormError] = useState('');
  const [savedNotice, setSavedNotice] = useState(false);

  const totalCodDue = parseCurrencyInput(totalCodInput);
  const cashCollected = parseCurrencyInput(cashInput);
  const transferCollected = parseCurrencyInput(transferInput);
  const debtOffset = parseCurrencyInput(debtOffsetInput);
  const expenses = parseCurrencyInput(expensesInput);
  const orderCount = Math.min(
    FIELD_LIMITS.maxOrderCount,
    Math.max(0, Number.parseInt(orderCountInput.replace(/\D/g, '') || '0', 10)),
  );

  const calc = useMemo(
    () =>
      calculateCodReconciliation({
        totalCodDue,
        cashCollected,
        transferCollected,
        debtOffset,
        expenses,
      }),
    [totalCodDue, cashCollected, transferCollected, debtOffset, expenses],
  );

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (totalCodDue <= 0) {
      setFormError('Vui lòng nhập Tổng tiền COD phải nộp bưu cục.');
      return;
    }
    setFormError('');
    await onSaveShift({
      shiftDate: shiftDate || todayIso,
      orderCount,
      totalCodDue,
      cashCollected,
      transferCollected,
      debtOffset,
      expenses,
      difference: calc.difference,
      note: note.trim(),
    });
    setTotalCodInput('');
    setCashInput('');
    setTransferInput('');
    setDebtOffsetInput('');
    setExpensesInput('');
    setNote('');
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 3000);
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Left: Daily reconciliation calculator */}
      <section className="lg:col-span-7 rounded-2xl border border-line bg-surface p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-5">
          <div>
            <h2 className="text-lg font-bold text-ink">Bảng chốt COD cuối ngày</h2>
            <p className="mt-0.5 text-xs text-ink-secondary">
              Đối chiếu tiền mặt, chuyển khoản và tiền khách ghi nợ trước khi nộp bưu cục.
            </p>
          </div>
          {unpaidTodaySum > 0 && (
            <button
              type="button"
              onClick={() => setDebtOffsetInput(formatPlainNumber(unpaidTodaySum))}
              className="h-9 rounded-lg bg-brand-soft px-3 text-xs font-semibold text-brand hover:bg-brand hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Lấy nợ hôm nay ({formatVnd(unpaidTodaySum)})
            </button>
          )}
        </div>

        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label htmlFor="cod-date" className="block text-xs font-semibold text-ink-secondary mb-1.5">
                Ngày chốt ca
              </label>
              <input
                id="cod-date"
                type="date"
                value={shiftDate}
                onChange={(e) => setShiftDate(e.target.value)}
                className="w-full h-11 rounded-xl border border-line bg-canvas px-3.5 font-mono text-sm text-ink tabular-nums focus:border-brand focus:bg-surface focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="cod-orders" className="block text-xs font-semibold text-ink-secondary mb-1.5">
                Số đơn đã giao
              </label>
              <input
                id="cod-orders"
                type="text"
                inputMode="numeric"
                value={orderCountInput}
                onChange={(e) => setOrderCountInput(e.target.value.replace(/\D/g, ''))}
                className="w-full h-11 rounded-xl border border-line bg-canvas px-3.5 font-mono text-sm text-ink tabular-nums focus:border-brand focus:bg-surface focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label htmlFor="cod-total-due" className="block text-xs font-semibold text-ink-secondary mb-1.5">
              Tổng COD phải nộp bưu cục (₫) <span className="text-brand">*</span>
            </label>
            <input
              id="cod-total-due"
              type="text"
              inputMode="numeric"
              value={totalCodInput}
              onChange={(e) => {
                const v = parseCurrencyInput(e.target.value);
                setTotalCodInput(v > 0 ? formatPlainNumber(v) : '');
                if (formError) setFormError('');
              }}
              placeholder="VD: 5.200.000"
              className="w-full h-12 rounded-xl border border-line bg-canvas px-3.5 font-mono text-lg font-bold text-ink tabular-nums placeholder:font-sans placeholder:font-normal placeholder:text-sm placeholder:text-ink-muted focus:border-brand focus:bg-surface focus:outline-none"
            />
            {formError && (
              <p className="mt-1 text-xs font-medium text-danger">{formError}</p>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label htmlFor="cod-cash" className="block text-xs font-semibold text-ink-secondary mb-1.5">
                Tiền mặt đang cầm (₫)
              </label>
              <input
                id="cod-cash"
                type="text"
                inputMode="numeric"
                value={cashInput}
                onChange={(e) => {
                  const v = parseCurrencyInput(e.target.value);
                  setCashInput(v > 0 ? formatPlainNumber(v) : '');
                }}
                placeholder="0"
                className="w-full h-11 rounded-xl border border-line bg-canvas px-3.5 font-mono text-sm font-semibold text-ink tabular-nums focus:border-brand focus:bg-surface focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="cod-transfer" className="block text-xs font-semibold text-ink-secondary mb-1.5">
                Khách đã chuyển khoản (₫)
              </label>
              <input
                id="cod-transfer"
                type="text"
                inputMode="numeric"
                value={transferInput}
                onChange={(e) => {
                  const v = parseCurrencyInput(e.target.value);
                  setTransferInput(v > 0 ? formatPlainNumber(v) : '');
                }}
                placeholder="0"
                className="w-full h-11 rounded-xl border border-line bg-canvas px-3.5 font-mono text-sm font-semibold text-ink tabular-nums focus:border-brand focus:bg-surface focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="cod-debt-offset" className="block text-xs font-semibold text-ink-secondary mb-1.5">
                Khách ghi nợ / ứng trước (₫)
              </label>
              <input
                id="cod-debt-offset"
                type="text"
                inputMode="numeric"
                value={debtOffsetInput}
                onChange={(e) => {
                  const v = parseCurrencyInput(e.target.value);
                  setDebtOffsetInput(v > 0 ? formatPlainNumber(v) : '');
                }}
                placeholder="0"
                className="w-full h-11 rounded-xl border border-line bg-canvas px-3.5 font-mono text-sm font-semibold text-ink tabular-nums focus:border-brand focus:bg-surface focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="cod-expenses" className="block text-xs font-semibold text-ink-secondary mb-1.5">
                Chi phí xăng xe, gửi xe (₫)
              </label>
              <input
                id="cod-expenses"
                type="text"
                inputMode="numeric"
                value={expensesInput}
                onChange={(e) => {
                  const v = parseCurrencyInput(e.target.value);
                  setExpensesInput(v > 0 ? formatPlainNumber(v) : '');
                }}
                placeholder="0"
                className="w-full h-11 rounded-xl border border-line bg-canvas px-3.5 font-mono text-sm font-semibold text-ink tabular-nums focus:border-brand focus:bg-surface focus:outline-none"
              />
            </div>
          </div>

          {/* Live reconciliation readout */}
          <div className="rounded-2xl bg-canvas p-4 space-y-2.5 text-sm">
            <div className="flex items-center justify-between">
              <span className="text-ink-secondary">Tiền mặt cần nộp bưu cục</span>
              <span className="font-mono font-bold text-ink tabular-nums">
                {formatVnd(calc.cashToRemit)}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-ink-secondary">Tổng đã đối soát</span>
              <span className="font-mono font-semibold text-ink tabular-nums">
                {formatVnd(calc.totalAccounted)}
              </span>
            </div>
            <div className="flex items-center justify-between border-t border-line pt-2.5">
              <span className="font-semibold text-ink">Chênh lệch</span>
              <span
                className={`font-mono text-lg font-bold tabular-nums ${
                  calc.difference === 0
                    ? 'text-ok'
                    : calc.difference > 0
                      ? 'text-warn'
                      : 'text-danger'
                }`}
              >
                {calc.difference === 0
                  ? 'Khớp sổ (0 ₫)'
                  : calc.difference > 0
                    ? `Dư +${formatVnd(calc.difference)}`
                    : `Thiếu ${formatVnd(Math.abs(calc.difference))}`}
              </span>
            </div>
          </div>

          <div>
            <label htmlFor="cod-note" className="block text-xs font-semibold text-ink-secondary mb-1.5">
              Ghi chú ca giao
            </label>
            <input
              id="cod-note"
              type="text"
              maxLength={FIELD_LIMITS.note}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="VD: Đổ xăng 70k, gửi xe 15k..."
              className="w-full h-11 rounded-xl border border-line bg-canvas px-3.5 text-sm text-ink placeholder:text-ink-muted focus:border-brand focus:bg-surface focus:outline-none"
            />
          </div>

          {savedNotice && (
            <p className="flex items-center gap-2 rounded-xl bg-ok-soft px-3.5 py-2.5 text-xs font-semibold text-ok">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              Đã lưu biên bản chốt ca vào lịch sử.
            </p>
          )}

          <button
            type="submit"
            className="w-full h-12 rounded-xl bg-brand text-sm font-semibold text-white hover:bg-brand-hover transition-colors cursor-pointer"
          >
            Chốt ca hôm nay
          </button>
        </form>
      </section>

      {/* Right: Closed shift history */}
      <section className="lg:col-span-5 space-y-3">
        <h2 className="text-base font-bold text-ink">
          Lịch sử chốt ca ({shifts.length})
        </h2>

        {shifts.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-line bg-surface p-6 text-center text-sm text-ink-secondary">
            Chưa có ca nào được chốt. Nhập số liệu bên cạnh để lưu ca đầu tiên.
          </div>
        ) : (
          <div className="space-y-3">
            {shifts.map((shift) => (
              <article
                key={shift.id}
                className="rounded-2xl border border-line bg-surface p-4"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-mono text-sm font-bold text-ink tabular-nums">
                      Ngày {formatDateVi(shift.shiftDate)}
                    </p>
                    <p className="mt-0.5 text-xs text-ink-secondary">
                      <span>{shift.orderCount} đơn</span>
                      <span aria-hidden="true"> · </span>
                      <span
                        className={
                          shift.difference === 0
                            ? 'font-semibold text-ok'
                            : shift.difference > 0
                              ? 'font-semibold text-warn'
                              : 'font-semibold text-danger'
                        }
                      >
                        {shift.difference === 0
                          ? 'Khớp sổ'
                          : shift.difference > 0
                            ? `Dư +${formatVnd(shift.difference)}`
                            : `Thiếu ${formatVnd(Math.abs(shift.difference))}`}
                      </span>
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onDeleteShift(shift.id)}
                    aria-label={`Xóa ca chốt ngày ${formatDateVi(shift.shiftDate)}`}
                    className="flex h-9 w-9 items-center justify-center rounded-lg text-ink-muted hover:bg-danger-soft hover:text-danger transition-colors cursor-pointer"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>

                <dl className="mt-3 grid grid-cols-2 gap-x-3 gap-y-1.5 border-t border-line/70 pt-3 text-xs">
                  <div className="flex justify-between gap-1">
                    <dt className="text-ink-secondary">COD:</dt>
                    <dd className="font-mono font-semibold text-ink tabular-nums">
                      {formatVnd(shift.totalCodDue)}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-1">
                    <dt className="text-ink-secondary">Tiền mặt:</dt>
                    <dd className="font-mono text-ink tabular-nums">
                      {formatVnd(shift.cashCollected)}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-1">
                    <dt className="text-ink-secondary">CK:</dt>
                    <dd className="font-mono text-ink tabular-nums">
                      {formatVnd(shift.transferCollected)}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-1">
                    <dt className="text-ink-secondary">Ghi nợ:</dt>
                    <dd className="font-mono text-brand tabular-nums">
                      {formatVnd(shift.debtOffset)}
                    </dd>
                  </div>
                </dl>

                {shift.note && (
                  <p className="mt-2 text-xs text-ink-muted">{shift.note}</p>
                )}
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

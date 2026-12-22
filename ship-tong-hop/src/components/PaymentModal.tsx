import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Banknote, CheckCircle2, Landmark, X } from 'lucide-react';
import { FIELD_LIMITS, type DebtRecord, type PaymentMethod } from '../types';
import {
  allocateGroupPayment,
  computeRemaining,
  formatPlainNumber,
  formatVnd,
  parseCurrencyInput,
} from '../utils/ledger';

export interface PaymentTarget {
  kind: 'single' | 'group';
  customerName: string;
  customerPhone: string;
  debts: DebtRecord[];
}

interface PaymentModalProps {
  target: PaymentTarget | null;
  onClose: () => void;
  onConfirmPayment: (payload: {
    target: PaymentTarget;
    amount: number;
    method: PaymentMethod;
    note: string;
  }) => Promise<void> | void;
}

type PaymentMode = 'full' | 'partial';

export function PaymentModal({
  target,
  onClose,
  onConfirmPayment,
}: PaymentModalProps) {
  const [mode, setMode] = useState<PaymentMode>('full');
  const [amountInput, setAmountInput] = useState('');
  const [method, setMethod] = useState<PaymentMethod>('transfer');
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const activeDebts = useMemo(
    () =>
      target
        ? target.debts.filter((d) => d.status !== 'paid' && computeRemaining(d) > 0)
        : [],
    [target],
  );

  const totalRemaining = useMemo(
    () => activeDebts.reduce((sum, d) => sum + computeRemaining(d), 0),
    [activeDebts],
  );

  useEffect(() => {
    if (!target) return;
    const rem = target.debts
      .filter((d) => d.status !== 'paid')
      .reduce((sum, d) => sum + computeRemaining(d), 0);
    setMode('full');
    setAmountInput(formatPlainNumber(rem));
    setMethod('transfer');
    setNote('');
    setError('');
  }, [target]);

  if (!target) return null;

  const effectiveAmount =
    mode === 'full' ? totalRemaining : parseCurrencyInput(amountInput);
  const remainingAfter = Math.max(0, totalRemaining - effectiveAmount);
  const isGroupMulti = activeDebts.length > 1;

  const previewAllocation =
    isGroupMulti && mode === 'partial' && effectiveAmount > 0 && effectiveAmount <= totalRemaining
      ? allocateGroupPayment(activeDebts, effectiveAmount)
      : null;

  const quickPartialAmounts = [50000, 100000, 200000, 500000].filter(
    (v) => v < totalRemaining,
  );

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (effectiveAmount <= 0) {
      setError('Số tiền thu phải lớn hơn 0 ₫.');
      return;
    }
    if (effectiveAmount > totalRemaining) {
      setError(`Số tiền không được vượt quá phần còn nợ (${formatVnd(totalRemaining)}).`);
      return;
    }

    setSubmitting(true);
    try {
      await onConfirmPayment({
        target,
        amount: effectiveAmount,
        method,
        note: note.trim(),
      });
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  const singleDebt = activeDebts[0];

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 sm:p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="payment-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-md max-h-[92vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-surface p-5 sm:p-6 border border-line shadow-xl">
        <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-line sm:hidden" />
        <div className="flex items-start justify-between mb-4">
          <div className="min-w-0">
            <h2 id="payment-modal-title" className="text-lg font-bold text-ink">
              {isGroupMulti ? 'Thu tiền gộp khách hàng' : 'Thu tiền khách'}
            </h2>
            <p className="mt-0.5 text-sm text-ink-secondary truncate">
              {target.customerName}
              {target.customerPhone ? ` · ${target.customerPhone}` : ''}
            </p>
            {isGroupMulti ? (
              <p className="mt-0.5 text-xs text-ink-muted">
                Đang gộp {activeDebts.length} đơn chưa trả (ưu tiên gạch đơn cũ trước).
              </p>
            ) : singleDebt?.trackingCode || singleDebt?.itemName ? (
              <p className="mt-0.5 text-xs text-ink-muted truncate">
                {[singleDebt.trackingCode, singleDebt.itemName].filter(Boolean).join(' · ')}
              </p>
            ) : null}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng hộp thoại thu tiền"
            className="flex h-10 w-10 items-center justify-center rounded-full text-ink-secondary hover:bg-surface-muted hover:text-ink transition-colors shrink-0 cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Summary of current debt */}
        <div className="mb-4 flex items-center justify-between rounded-2xl bg-canvas px-4 py-3 text-sm">
          <span className="text-ink-secondary">
            {isGroupMulti ? 'Tổng nợ cần thu' : 'Còn phải thu'}
          </span>
          <span className="font-mono text-lg font-bold text-brand tabular-nums">
            {formatVnd(totalRemaining)}
          </span>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          {/* Mode selector: Trả toàn bộ | Trả 1 phần */}
          <div>
            <span className="block text-xs font-semibold text-ink-secondary mb-1.5">
              Hình thức thanh toán
            </span>
            <div
              role="tablist"
              aria-label="Chọn trả toàn bộ hoặc trả một phần"
              className="grid grid-cols-2 gap-1.5 rounded-xl bg-canvas p-1"
            >
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'full'}
                onClick={() => {
                  setMode('full');
                  setAmountInput(formatPlainNumber(totalRemaining));
                  setError('');
                }}
                className={`h-10 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                  mode === 'full'
                    ? 'bg-surface text-ok shadow-xs'
                    : 'text-ink-secondary hover:text-ink'
                }`}
              >
                Trả toàn bộ
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'partial'}
                onClick={() => {
                  setMode('partial');
                  if (parseCurrencyInput(amountInput) >= totalRemaining) {
                    setAmountInput('');
                  }
                  setError('');
                }}
                className={`h-10 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                  mode === 'partial'
                    ? 'bg-surface text-brand shadow-xs'
                    : 'text-ink-secondary hover:text-ink'
                }`}
              >
                Trả 1 phần
              </button>
            </div>
          </div>

          {mode === 'full' ? (
            <div className="rounded-xl border border-ok/30 bg-ok-soft px-3.5 py-3 flex items-center gap-2.5 text-xs text-ok">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>
                Thu đủ <strong className="font-mono tabular-nums">{formatVnd(totalRemaining)}</strong> — còn nợ lại{' '}
                <strong className="font-mono tabular-nums">0 ₫</strong> (gạch sổ hoàn tất).
              </span>
            </div>
          ) : (
            <div>
              <label htmlFor="pay-amount" className="block text-xs font-semibold text-ink-secondary mb-1.5">
                Số tiền khách trả lần này (₫)
              </label>
              <input
                id="pay-amount"
                type="text"
                inputMode="numeric"
                autoFocus
                value={amountInput}
                onChange={(e) => {
                  const parsed = parseCurrencyInput(e.target.value);
                  setAmountInput(parsed > 0 ? formatPlainNumber(parsed) : '');
                  if (error) setError('');
                }}
                placeholder="Nhập số tiền khách đưa..."
                className="w-full h-12 rounded-xl border border-line bg-canvas px-3.5 font-mono text-lg font-bold text-ink tabular-nums placeholder:font-sans placeholder:font-normal placeholder:text-sm placeholder:text-ink-muted focus:border-brand focus:bg-surface focus:outline-none"
              />
              {error && <p className="mt-1 text-xs font-medium text-danger">{error}</p>}

              <div className="mt-2 flex flex-wrap gap-1.5">
                {totalRemaining >= 2000 && (
                  <button
                    type="button"
                    onClick={() => {
                      setAmountInput(formatPlainNumber(Math.round(totalRemaining / 2)));
                      setError('');
                    }}
                    className="h-8 rounded-lg bg-surface-muted px-2.5 text-xs font-semibold text-ink-secondary hover:text-ink cursor-pointer"
                  >
                    1/2 nợ
                  </button>
                )}
                {quickPartialAmounts.map((val) => (
                  <button
                    key={val}
                    type="button"
                    onClick={() => {
                      setAmountInput(formatPlainNumber(val));
                      setError('');
                    }}
                    className="h-8 rounded-lg bg-surface-muted px-2.5 font-mono text-xs font-medium text-ink-secondary hover:bg-brand-soft hover:text-brand tabular-nums cursor-pointer"
                  >
                    {formatPlainNumber(val)}
                  </button>
                ))}
              </div>

              {/* Live remaining debt calculation */}
              <div
                className={`mt-3 rounded-xl border px-3.5 py-2.5 text-xs flex items-center justify-between ${
                  effectiveAmount > totalRemaining
                    ? 'border-danger/40 bg-danger-soft text-danger'
                    : effectiveAmount > 0
                      ? 'border-warn/40 bg-warn-soft text-warn'
                      : 'border-line bg-canvas text-ink-secondary'
                }`}
              >
                <span className="font-medium">
                  {effectiveAmount > totalRemaining
                    ? 'Vượt quá số tiền nợ'
                    : remainingAfter === 0 && effectiveAmount > 0
                      ? 'Còn nợ lại (trả đủ)'
                      : 'Còn nợ lại sau khi thu'}
                </span>
                <span className="font-mono text-sm font-bold tabular-nums">
                  {effectiveAmount > totalRemaining
                    ? `+${formatVnd(effectiveAmount - totalRemaining)}`
                    : formatVnd(remainingAfter)}
                </span>
              </div>

              {previewAllocation && previewAllocation.allocations.length > 0 && (
                <div className="mt-2.5 rounded-xl bg-canvas border border-line px-3 py-2 space-y-1 text-[11px]">
                  <p className="font-semibold text-ink-secondary">Phân bổ gạch nợ từng đơn:</p>
                  {previewAllocation.allocations.map((alloc) => (
                    <div key={alloc.debt.id} className="flex items-center justify-between gap-2">
                      <span className="truncate text-ink-secondary">
                        {alloc.debt.trackingCode || alloc.debt.itemName || 'Đơn lẻ'}
                      </span>
                      <span className="font-mono tabular-nums shrink-0 text-ink">
                        −{formatVnd(alloc.appliedAmount)}{' '}
                        <span className={alloc.nextRemaining === 0 ? 'text-ok' : 'text-warn'}>
                          (còn {formatVnd(alloc.nextRemaining)})
                        </span>
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          <div>
            <span className="block text-xs font-semibold text-ink-secondary mb-1.5">
              Hình thức nhận tiền
            </span>
            <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-canvas p-1">
              <button
                type="button"
                onClick={() => setMethod('transfer')}
                className={`flex h-10 items-center justify-center gap-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                  method === 'transfer'
                    ? 'bg-surface text-ink shadow-xs'
                    : 'text-ink-secondary hover:text-ink'
                }`}
              >
                <Landmark className="h-4 w-4" />
                Chuyển khoản
              </button>
              <button
                type="button"
                onClick={() => setMethod('cash')}
                className={`flex h-10 items-center justify-center gap-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                  method === 'cash'
                    ? 'bg-surface text-ink shadow-xs'
                    : 'text-ink-secondary hover:text-ink'
                }`}
              >
                <Banknote className="h-4 w-4" />
                Tiền mặt
              </button>
            </div>
          </div>

          <div>
            <label htmlFor="pay-note" className="block text-xs font-semibold text-ink-secondary mb-1.5">
              Ghi chú thu tiền
            </label>
            <input
              id="pay-note"
              type="text"
              maxLength={FIELD_LIMITS.paymentNote}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="VD: Nhận CK MBBank, thu tại nhà..."
              className="w-full h-11 rounded-xl border border-line bg-canvas px-3.5 text-sm text-ink placeholder:text-ink-muted focus:border-brand focus:bg-surface focus:outline-none"
            />
          </div>

          <div className="flex gap-2.5 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="h-12 flex-1 rounded-xl border border-line bg-surface text-sm font-semibold text-ink-secondary hover:bg-surface-muted hover:text-ink transition-colors cursor-pointer"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={submitting || effectiveAmount <= 0 || effectiveAmount > totalRemaining}
              className="h-12 flex-[2] rounded-xl bg-ok text-sm font-semibold text-white hover:opacity-95 disabled:opacity-50 transition-opacity cursor-pointer"
            >
              {mode === 'full' || remainingAfter === 0
                ? 'Xác nhận trả toàn bộ'
                : `Thu ${formatVnd(effectiveAmount)}`}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

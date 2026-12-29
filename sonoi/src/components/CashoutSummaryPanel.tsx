import React, { useState } from 'react';
import {
  QrCode,
  Banknote,
  Calculator,
  CheckCircle2,
  Clock,
  Copy,
  Landmark,
  Lock,
  Unlock,
} from 'lucide-react';
import { DailySummary, DebtOrder, SettledDayRecord } from '../types/ledger';
import {
  buildEndOfDayReport,
  formatDateVietnamese,
  formatTimeShort,
  formatVnd,
  parseNumericInput,
} from '../utils/ledgerHelpers';

interface CashoutSummaryPanelProps {
  orders: DebtOrder[];
  summary: DailySummary;
  settledRecord?: SettledDayRecord;
  onToggleSettleDay: (dateKey: string, expectedSubmit: number) => void;
  onShowToast: (msg: string) => void;
}

export const CashoutSummaryPanel: React.FC<CashoutSummaryPanelProps> = ({
  orders,
  summary,
  settledRecord,
  onToggleSettleDay,
  onShowToast,
}) => {
  const [expectedSubmitRaw, setExpectedSubmitRaw] = useState<string>(
    settledRecord?.expectedSubmit ? String(settledRecord.expectedSubmit) : ''
  );

  const expectedSubmit = parseNumericInput(expectedSubmitRaw);
  const collectionRatio =
    summary.totalAmount > 0
      ? Math.round((summary.collectedAmount / summary.totalAmount) * 100)
      : 0;

  const submitDiff = expectedSubmit > 0 ? summary.collectedAmount - expectedSubmit : 0;

  const handleCopyReport = async () => {
    const report = buildEndOfDayReport(orders, summary, expectedSubmit || undefined);
    try {
      await navigator.clipboard.writeText(report);
      onShowToast('Đã sao chép báo cáo chốt sổ cuối ngày');
    } catch {
      onShowToast('Không thể sao chép tự động');
    }
  };

  return (
    <section className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
      {/* Top total block */}
      <div className="p-5 border-b border-slate-200">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-slate-900">Tổng hợp chốt sổ ngày</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {formatDateVietnamese(summary.dateKey)} · {summary.totalEntries} khách (
              {summary.totalOrderCount} đơn)
            </p>
          </div>
          {settledRecord && (
            <span className="text-xs font-semibold text-emerald-700 whitespace-nowrap">
              Đã chốt {formatTimeShort(settledRecord.settledAt)}
            </span>
          )}
        </div>

        <div className="mt-4">
          <div className="text-xs text-slate-500">Tổng tiền sổ trong ngày</div>
          <div className="text-3xl font-bold tabular-money text-slate-900 tracking-tight mt-0.5">
            {formatVnd(summary.totalAmount)}
          </div>
        </div>

        {/* Collection progress */}
        <div className="mt-4">
          <div className="flex items-center justify-between text-xs mb-1.5">
            <span className="text-slate-600">Tiến độ đã thu &amp; đối soát</span>
            <span className="font-semibold tabular-money text-slate-900">
              {collectionRatio}% ({summary.collectedEntries}/{summary.totalEntries} khách)
            </span>
          </div>
          <div className="h-2.5 w-full rounded-full bg-slate-100 overflow-hidden flex">
            {summary.totalAmount > 0 && (
              <>
                <div
                  style={{ width: `${(summary.qrAmount / summary.totalAmount) * 100}%` }}
                  className="bg-violet-600 h-full transition-all duration-200"
                  title={`QR cty: ${formatVnd(summary.qrAmount)}`}
                />
                <div
                  style={{ width: `${(summary.transferredAmount / summary.totalAmount) * 100}%` }}
                  className="bg-emerald-600 h-full transition-all duration-200"
                  title={`Đã CK: ${formatVnd(summary.transferredAmount)}`}
                />
                <div
                  style={{ width: `${(summary.cashAmount / summary.totalAmount) * 100}%` }}
                  className="bg-blue-600 h-full transition-all duration-200"
                  title={`Tiền mặt: ${formatVnd(summary.cashAmount)}`}
                />
              </>
            )}
          </div>
        </div>
      </div>

      {/* 3 Payment buckets */}
      <div className="divide-y divide-slate-100">
        <div className="px-5 py-3.5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-red-50 text-red-600 flex items-center justify-center shrink-0">
              <Clock className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="text-sm font-semibold text-slate-900">Dư nợ chờ CK</div>
              <div className="text-xs text-slate-500">
                {summary.unpaidEntries} khách đang chờ CK
              </div>
            </div>
          </div>
          <div className="text-base font-bold tabular-money text-red-700 shrink-0">
            {formatVnd(summary.unpaidAmount)}
          </div>
        </div>

        <div className="px-5 py-3.5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-violet-50 text-violet-600 flex items-center justify-center shrink-0">
              <QrCode className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="text-sm font-semibold text-slate-900">Trả QR công ty</div>
              <div className="text-xs text-slate-500">{summary.qrEntries} khách, tiền vào công ty</div>
            </div>
          </div>
          <div className="text-base font-bold tabular-money text-violet-700 shrink-0">
            {formatVnd(summary.qrAmount)}
          </div>
        </div>

        <div className="px-5 py-3.5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
              <Landmark className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="text-sm font-semibold text-slate-900">Đã chuyển khoản</div>
              <div className="text-xs text-slate-500">
                {summary.transferredEntries} khách khớp app NH
              </div>
            </div>
          </div>
          <div className="text-base font-bold tabular-money text-emerald-700 shrink-0">
            {formatVnd(summary.transferredAmount)}
          </div>
        </div>

        <div className="px-5 py-3.5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
              <Banknote className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="text-sm font-semibold text-slate-900">Trả tiền mặt</div>
              <div className="text-xs text-slate-500">
                {summary.cashEntries} khách thu tiền mặt
              </div>
            </div>
          </div>
          <div className="text-base font-bold tabular-money text-blue-700 shrink-0">
            {formatVnd(summary.cashAmount)}
          </div>
        </div>

        <div className="px-5 py-3.5 bg-slate-50 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-slate-700 shrink-0" />
            <span className="text-sm font-semibold text-slate-900">
              Tổng đã thu (QR + CK + Tiền mặt)
            </span>
          </div>
          <span className="text-base font-bold tabular-money text-slate-900 shrink-0">
            {formatVnd(summary.collectedAmount)}
          </span>
        </div>
      </div>

      {/* Hub submit reconciliation */}
      <div className="p-5 border-t border-slate-200 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <label
            htmlFor="expected-submit-input"
            className="text-xs font-semibold text-slate-700 flex items-center gap-1.5"
          >
            <Calculator className="w-3.5 h-3.5 text-slate-500" />
            Đối chiếu tiền phải nộp kho
          </label>
          {summary.totalAmount > 0 && expectedSubmit !== summary.totalAmount && (
            <button
              type="button"
              onClick={() => setExpectedSubmitRaw(String(summary.totalAmount))}
              className="text-xs font-semibold text-orange-600 hover:text-orange-700 whitespace-nowrap"
            >
              Lấy tổng sổ
            </button>
          )}
        </div>

        <input
          id="expected-submit-input"
          type="text"
          inputMode="numeric"
          value={
            expectedSubmitRaw ? new Intl.NumberFormat('vi-VN').format(expectedSubmit) : ''
          }
          onChange={(e) => setExpectedSubmitRaw(e.target.value.replace(/[^\d]/g, ''))}
          placeholder="Nhập tổng COD phải nộp bưu cục..."
          className="w-full h-11 px-3.5 rounded-xl border border-slate-300 text-sm font-semibold tabular-money text-slate-900 placeholder:font-sans placeholder:font-normal placeholder:text-slate-400 focus:outline-none focus:border-orange-500"
        />

        {expectedSubmit > 0 && (
          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-slate-600">Tiền đã thu (QR + CK + TM)</span>
              <span className="font-semibold tabular-money text-slate-900">
                {formatVnd(summary.collectedAmount)}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-600">Phải nộp về kho</span>
              <span className="font-semibold tabular-money text-slate-900">
                {formatVnd(expectedSubmit)}
              </span>
            </div>
            <div className="pt-1.5 border-t border-slate-200 flex items-center justify-between text-sm">
              <span className="font-semibold text-slate-800">
                {submitDiff >= 0 ? 'Đối chiếu (Đủ / Dư)' : 'Đối chiếu (Còn thiếu)'}
              </span>
              <span
                className={`font-bold tabular-money ${
                  submitDiff >= 0 ? 'text-emerald-700' : 'text-red-700'
                }`}
              >
                {submitDiff >= 0
                  ? `+${formatVnd(submitDiff)}`
                  : `-${formatVnd(Math.abs(submitDiff))}`}
              </span>
            </div>
          </div>
        )}

        <div className="pt-1 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-2">
          <button
            type="button"
            onClick={handleCopyReport}
            className="w-full min-h-[44px] px-4 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-semibold flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
          >
            <Copy className="w-4 h-4 text-slate-500" />
            Sao chép báo cáo chốt sổ
          </button>

          <button
            type="button"
            onClick={() => onToggleSettleDay(summary.dateKey, expectedSubmit)}
            className={`w-full min-h-[44px] px-4 rounded-xl text-xs font-semibold flex items-center justify-center gap-2 transition-colors whitespace-nowrap ${
              settledRecord
                ? 'bg-slate-100 hover:bg-slate-200 text-slate-800'
                : 'bg-slate-900 hover:bg-slate-800 text-white'
            }`}
          >
            {settledRecord ? (
              <>
                <Unlock className="w-4 h-4" />
                Mở lại sổ ngày này
              </>
            ) : (
              <>
                <Lock className="w-4 h-4" />
                Xác nhận chốt sổ ngày
              </>
            )}
          </button>
        </div>
      </div>
    </section>
  );
};

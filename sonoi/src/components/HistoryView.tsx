import React from 'react';
import { ArrowRight, Calendar, Clock, RotateCcw } from 'lucide-react';
import { DebtOrder, SettledDayRecord } from '../types/ledger';
import {
  calculateDailySummary,
  formatDateVietnamese,
  formatVnd,
  getRemainingDebt,
  getTodayDateKey,
} from '../utils/ledgerHelpers';

interface HistoryViewProps {
  orders: DebtOrder[];
  settledDays: Record<string, SettledDayRecord>;
  onSelectDate: (dateKey: string) => void;
  onCarryOverUnpaid: (orderId: string) => void;
  onClearAllData: () => void;
}

export const HistoryView: React.FC<HistoryViewProps> = ({
  orders,
  settledDays,
  onSelectDate,
  onCarryOverUnpaid,
  onClearAllData,
}) => {
  const todayKey = getTodayDateKey(0);

  const uniqueDates = Array.from(new Set(orders.map((o) => o.dateKey))).sort((a, b) =>
    b.localeCompare(a)
  );

  const pastUnpaidOrders = orders.filter((o) => o.dateKey < todayKey && o.status === 'unpaid');

  return (
    <div className="space-y-6">
      {pastUnpaidOrders.length > 0 && (
        <section className="bg-white rounded-2xl border border-red-200 overflow-hidden">
          <div className="px-5 py-4 border-b border-red-100 bg-red-50/60 flex items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-bold text-red-900 flex items-center gap-2">
                <Clock className="w-4 h-4 text-red-600" />
                Dư nợ cũ chưa thanh toán ({pastUnpaidOrders.length} khách)
              </h2>
              <p className="text-xs text-red-700 mt-0.5">
                Chuyển nhanh sang sổ hôm nay để tiếp tục đối soát ngân hàng.
              </p>
            </div>
            <div className="text-base font-bold tabular-money text-red-700 shrink-0">
              {formatVnd(pastUnpaidOrders.reduce((sum, o) => sum + getRemainingDebt(o), 0))}
            </div>
          </div>

          <div className="divide-y divide-slate-100">
            {pastUnpaidOrders.map((order) => (
              <div
                key={order.id}
                className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <div className="flex items-baseline gap-2 flex-wrap">
                    <span className="text-sm font-semibold text-slate-900 truncate">
                      {order.customerName}
                    </span>
                    {order.location && (
                      <span className="text-xs text-slate-600">{order.location}</span>
                    )}
                  </div>
                  <div className="text-xs text-slate-500 mt-0.5 flex items-center flex-wrap gap-x-2">
                    <span>{formatDateVietnamese(order.dateKey)}</span>
                    <span aria-hidden="true">·</span>
                    <span>{order.orderCount} đơn</span>
                    {order.note && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>{order.note}</span>
                      </>
                    )}
                  </div>
                </div>

                <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0">
                  <span className="text-sm font-bold tabular-money text-red-700">
                    Nợ {formatVnd(getRemainingDebt(order))}
                  </span>
                  <button
                    type="button"
                    onClick={() => onCarryOverUnpaid(order.id)}
                    className="min-h-[40px] px-3.5 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap"
                  >
                    Chuyển sang hôm nay
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      <section className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-slate-900">Lịch sử sổ theo ngày</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Chọn bất kỳ ngày nào để xem lại chi tiết khách nợ và đối soát ngân hàng
            </p>
          </div>
          <span className="text-xs font-medium text-slate-500 tabular-money">
            {uniqueDates.length} ngày
          </span>
        </div>

        {uniqueDates.length === 0 ? (
          <div className="py-12 px-5 text-center">
            <Calendar className="w-8 h-8 text-slate-300 mx-auto" />
            <p className="text-sm font-semibold text-slate-800 mt-3">Chưa có lịch sử ngày nào</p>
            <p className="text-xs text-slate-500 mt-1">
              Bấm vào bong bóng micro nổi để đọc đơn đầu tiên, hệ thống sẽ tự động lưu theo từng ngày.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {uniqueDates.map((dateKey) => {
              const summary = calculateDailySummary(orders, dateKey);
              const settled = settledDays[dateKey];
              return (
                <button
                  key={dateKey}
                  type="button"
                  onClick={() => onSelectDate(dateKey)}
                  className="w-full text-left px-5 py-4 hover:bg-slate-50 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-sm font-bold text-slate-900">
                        {formatDateVietnamese(dateKey)}
                      </span>
                      <span className="text-xs text-slate-500">·</span>
                      <span className="text-xs text-slate-600">
                        {summary.totalEntries} khách ({summary.totalOrderCount} đơn)
                      </span>
                      {settled && (
                        <>
                          <span className="text-xs text-slate-400">·</span>
                          <span className="text-xs font-semibold text-emerald-700">Đã chốt sổ</span>
                        </>
                      )}
                    </div>

                    <div className="mt-1.5 flex items-center flex-wrap gap-x-3 gap-y-1 text-xs tabular-money">
                      <span className="text-red-700 font-medium">
                        Dư nợ: {formatVnd(summary.unpaidAmount)} ({summary.unpaidEntries})
                      </span>
                      <span className="text-slate-300" aria-hidden="true">
                        /
                      </span>
                      <span className="text-violet-700 font-medium">
                        QR cty: {formatVnd(summary.qrAmount)} ({summary.qrEntries})
                      </span>
                      <span className="text-slate-300" aria-hidden="true">
                        /
                      </span>
                      <span className="text-emerald-700 font-medium">
                        Đã CK: {formatVnd(summary.transferredAmount)} ({summary.transferredEntries})
                      </span>
                      <span className="text-slate-300" aria-hidden="true">
                        /
                      </span>
                      <span className="text-blue-700 font-medium">
                        Tiền mặt: {formatVnd(summary.cashAmount)} ({summary.cashEntries})
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0">
                    <div className="text-left sm:text-right">
                      <div className="text-xs text-slate-500">Tổng ngày</div>
                      <div className="text-base font-bold tabular-money text-slate-900">
                        {formatVnd(summary.totalAmount)}
                      </div>
                    </div>
                    <ArrowRight className="w-4 h-4 text-slate-400" />
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </section>

      <section className="bg-white rounded-2xl border border-slate-200 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h3 className="text-sm font-semibold text-slate-900">Quản lý dữ liệu lưu trên máy</h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Toàn bộ sổ nợ và bản ghi giọng nói được lưu tự động trên thiết bị này để mở ra là dùng ngay.
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onClearAllData}
            className="min-h-[40px] px-3.5 rounded-xl border border-red-200 hover:bg-red-50 text-xs font-semibold text-red-700 whitespace-nowrap"
          >
            Xóa trống sổ
          </button>
        </div>
      </section>
    </div>
  );
};

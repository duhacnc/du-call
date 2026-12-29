import React, { useMemo, useState } from 'react';
import {
  QrCode,
  Banknote,
  CheckCircle2,
  Landmark,
  RotateCcw,
  Search,
  X,
} from 'lucide-react';
import { DailySummary, DebtOrder } from '../types/ledger';
import {
  formatTimeShort,
  formatVnd,
  getRemainingDebt,
  normalizeVietnameseSearch,
} from '../utils/ledgerHelpers';

interface BankReconcileViewProps {
  dayOrders: DebtOrder[];
  summary: DailySummary;
  onMarkPaid: (id: string, method: 'qr' | 'transferred' | 'cash') => void;
  onUndoPaid: (id: string) => void;
}

export const BankReconcileView: React.FC<BankReconcileViewProps> = ({
  dayOrders,
  summary,
  onMarkPaid,
  onUndoPaid,
}) => {
  const [bankSearch, setBankSearch] = useState('');

  const unpaidOrders = useMemo(
    () => dayOrders.filter((o) => o.status === 'unpaid'),
    [dayOrders]
  );

  const settledOrders = useMemo(
    () => dayOrders.filter((o) => o.status !== 'unpaid'),
    [dayOrders]
  );

  const filteredUnpaid = useMemo(() => {
    const q = normalizeVietnameseSearch(bankSearch);
    if (!q) return unpaidOrders;
    const numericQuery = q.replace(/[^\d]/g, '');

    return unpaidOrders.filter((order) => {
      const nameMatch = normalizeVietnameseSearch(order.customerName).includes(q);
      const locMatch = normalizeVietnameseSearch(order.location).includes(q);
      const codeMatch = normalizeVietnameseSearch(order.orderCode).includes(q);
      const amountFullStr = String(order.amount);
      const amountKStr = String(Math.round(order.amount / 1000));
      const amountMatch =
        numericQuery.length > 0 &&
        (amountFullStr.includes(numericQuery) || amountKStr === numericQuery || amountKStr.includes(numericQuery));
      return nameMatch || locMatch || codeMatch || amountMatch;
    });
  }, [unpaidOrders, bankSearch]);

  return (
    <div className="space-y-4">
      {/* Evening Bank Reconciliation Matcher */}
      <section className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
        <div className="p-5 border-b border-slate-200 space-y-3">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Đối soát biến động app ngân hàng
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Mở app ngân hàng xem tiền vào, nhập số tiền (VD: 168) hoặc tên không dấu (VD: Vu Van An) để tích Đã CK và đưa dư nợ về 0đ.
              </p>
            </div>
            <div className="text-right shrink-0">
              <div className="text-xs text-slate-500">Chờ đối soát</div>
              <div className="text-base font-bold tabular-money text-red-700">
                {formatVnd(summary.unpaidAmount)}
              </div>
            </div>
          </div>

          {/* Search matching banking SMS / statement */}
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={bankSearch}
              onChange={(e) => setBankSearch(e.target.value)}
              placeholder="Tìm nhanh theo tiền vào hoặc tên trên sao kê (VD: 168, Vu Van An, Yen Dinh)..."
              className="w-full h-12 pl-10 pr-10 rounded-xl border border-slate-300 bg-slate-50 focus:bg-white text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/15"
            />
            {bankSearch && (
              <button
                type="button"
                onClick={() => setBankSearch('')}
                aria-label="Xóa tìm kiếm đối soát"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 min-h-[36px] min-w-[36px] flex items-center justify-center text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        {/* Unpaid rows ready for 1-tap bank confirmation */}
        {filteredUnpaid.length === 0 ? (
          <div className="py-12 px-5 text-center">
            <CheckCircle2 className="w-9 h-9 text-emerald-600 mx-auto" />
            <p className="text-sm font-semibold text-slate-900 mt-3">
              {unpaidOrders.length === 0
                ? 'Đã đối soát xong toàn bộ khách nợ hôm nay'
                : 'Không thấy khách nào khớp với từ khóa vừa nhập'}
            </p>
            <p className="text-xs text-slate-500 mt-1">
              {unpaidOrders.length === 0
                ? 'Tất cả dư nợ đã về 0đ. Bạn có thể kiểm tra tổng tiền bên bảng chốt sổ.'
                : 'Kiểm tra lại số tiền hoặc xóa ô tìm kiếm để xem đủ danh sách chờ CK.'}
            </p>
            {bankSearch && (
              <button
                type="button"
                onClick={() => setBankSearch('')}
                className="mt-4 min-h-[40px] px-4 rounded-xl border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Hiện toàn bộ danh sách chờ CK
              </button>
            )}
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {filteredUnpaid.map((order) => {
              const debt = getRemainingDebt(order);
              return (
                <div
                  key={order.id}
                  className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3.5 hover:bg-slate-50/70 transition-colors"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline gap-2 flex-wrap">
                      <span className="text-[15px] font-bold text-slate-900">
                        {order.customerName}
                      </span>
                      {order.location && (
                        <span className="text-xs font-medium text-slate-600">
                          {order.location}
                        </span>
                      )}
                    </div>
                    <div className="mt-1 flex items-center flex-wrap gap-x-2 text-xs text-slate-500">
                      <span className="font-semibold text-slate-700">{order.orderCount} đơn</span>
                      <span aria-hidden="true">·</span>
                      <span>Ghi lúc {formatTimeShort(order.createdAt)}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-semibold text-red-700 tabular-money">
                        Dư nợ hiện tại: {formatVnd(debt)}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center flex-wrap gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => onMarkPaid(order.id, 'qr')}
                      className="min-h-[44px] px-3 rounded-xl bg-violet-600 hover:bg-violet-700 text-white text-xs font-semibold flex items-center justify-center gap-1 whitespace-nowrap"
                    >
                      <QrCode className="w-4 h-4 shrink-0" />
                      QR cty
                    </button>
                    <button
                      type="button"
                      onClick={() => onMarkPaid(order.id, 'transferred')}
                      className="flex-1 sm:flex-none min-h-[44px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 active:scale-[0.98] text-white text-xs font-semibold flex items-center justify-center gap-1.5 transition-all whitespace-nowrap"
                    >
                      <Landmark className="w-4 h-4 shrink-0" />
                      Đã CK {formatVnd(debt)} · Nợ → 0đ
                    </button>
                    <button
                      type="button"
                      onClick={() => onMarkPaid(order.id, 'cash')}
                      title="Khách trả tiền mặt"
                      className="min-h-[44px] px-3 rounded-xl border border-blue-200 bg-blue-50 hover:bg-blue-100 text-blue-700 text-xs font-semibold flex items-center justify-center gap-1 whitespace-nowrap"
                    >
                      <Banknote className="w-4 h-4 shrink-0" />
                      Tiền mặt
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Already Reconciled Section (Dư nợ = 0đ) */}
      <section className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-slate-900">
              Đã thu xong · Dư nợ về 0đ ({settledOrders.length} khách)
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              QR công ty:{' '}
              <strong className="tabular-money text-violet-700">{formatVnd(summary.qrAmount)}</strong>{' '}
              · Đã CK khớp ngân hàng:{' '}
              <strong className="tabular-money text-emerald-700">
                {formatVnd(summary.transferredAmount)}
              </strong>{' '}
              · Tiền mặt:{' '}
              <strong className="tabular-money text-blue-700">
                {formatVnd(summary.cashAmount)}
              </strong>
            </p>
          </div>
        </div>

        {settledOrders.length === 0 ? (
          <div className="py-8 px-5 text-center text-xs text-slate-500">
            Chưa có khách nào được tích đối soát trong ngày này.
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {settledOrders.map((order) => (
              <div
                key={order.id}
                className="px-5 py-3.5 flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <div className="flex items-baseline gap-2 flex-wrap">
                    <span className="text-sm font-semibold text-slate-900 truncate">
                      {order.customerName}
                    </span>
                    {order.location && (
                      <span className="text-xs text-slate-500">{order.location}</span>
                    )}
                  </div>
                  <div className="mt-0.5 flex items-center flex-wrap gap-x-2 text-xs text-slate-500">
                    <span
                      className={`font-semibold ${
                        order.status === 'qr' ? 'text-violet-700' : order.status === 'transferred' ? 'text-emerald-700' : 'text-blue-700'
                      }`}
                    >
                      {order.status === 'qr' ? 'Trả QR công ty' : order.status === 'transferred' ? 'Đã chuyển khoản' : 'Trả tiền mặt'}{' '}
                      <span className="tabular-money">{formatVnd(order.amount)}</span>
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-semibold text-slate-700 tabular-money">Dư nợ: 0đ</span>
                    {order.paidAt && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>{formatTimeShort(order.paidAt)}</span>
                      </>
                    )}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => onUndoPaid(order.id)}
                  className="min-h-[38px] px-3 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-medium text-slate-600 flex items-center gap-1 shrink-0 whitespace-nowrap"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Hoàn tác
                </button>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};

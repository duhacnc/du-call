import React from 'react';
import {
  Banknote,
  Clock,
  Copy,
  Landmark,
  Mic,
  Pencil,
  Phone,
  QrCode,
  Trash2,
} from 'lucide-react';
import { DebtOrder, PaymentStatus } from '../types/ledger';
import {
  buildCustomerReminderText,
  formatTimeShort,
  formatVnd,
  getRemainingDebt,
} from '../utils/ledgerHelpers';

interface OrderListItemProps {
  order: DebtOrder;
  onChangeStatus: (id: string, status: PaymentStatus) => void;
  onEdit: (order: DebtOrder) => void;
  onDelete: (id: string) => void;
  onShowToast: (msg: string) => void;
}

export const OrderListItem: React.FC<OrderListItemProps> = ({
  order,
  onChangeStatus,
  onEdit,
  onDelete,
  onShowToast,
}) => {
  const remainingDebt = getRemainingDebt(order);

  const handleCopyReminder = async () => {
    const text = buildCustomerReminderText(order);
    try {
      await navigator.clipboard.writeText(text);
      onShowToast(`Đã chép tin nhắn nhắc ${order.customerName}`);
    } catch {
      onShowToast('Không thể sao chép tự động');
    }
  };

  return (
    <article className="p-4 sm:p-5 border-b border-slate-100 last:border-b-0 bg-white hover:bg-slate-50/60 transition-colors">
      {/* Top row: Customer info + Debt & Amount readout */}
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex items-baseline gap-2 flex-wrap">
            <h3 className="text-[15px] font-semibold text-slate-900 leading-snug truncate max-w-full">
              {order.customerName}
            </h3>
            {order.location && (
              <span className="text-xs font-medium text-slate-600">{order.location}</span>
            )}
          </div>

          {/* Unboxed clean metadata with typographic separators */}
          <div className="mt-1 flex items-center flex-wrap gap-x-2 gap-y-0.5 text-xs text-slate-500">
            <span className="font-medium text-slate-700">{order.orderCount} đơn</span>
            <span aria-hidden="true">·</span>
            <span>{formatTimeShort(order.createdAt)}</span>
            {order.orderCode && (
              <>
                <span aria-hidden="true">·</span>
                <span className="tabular-money">{order.orderCode}</span>
              </>
            )}
            {order.phone && (
              <>
                <span aria-hidden="true">·</span>
                <span className="tabular-money">{order.phone}</span>
              </>
            )}
            {order.source === 'voice' && (
              <>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1 text-orange-700 font-medium">
                  <Mic className="w-3 h-3" />
                  Ghi bằng giọng nói
                </span>
              </>
            )}
          </div>

          {order.voiceTranscript ? (
            <p className="mt-1.5 text-xs text-slate-600 leading-relaxed">
              &ldquo;{order.voiceTranscript}&rdquo;
            </p>
          ) : (
            order.note && (
              <p className="mt-1.5 text-xs text-slate-600 leading-relaxed">
                Ghi chú: {order.note}
              </p>
            )
          )}
        </div>

        {/* Right Amount + Explicit Remaining Debt (Dư nợ) */}
        <div className="text-right shrink-0">
          {order.status === 'unpaid' ? (
            <>
              <div className="text-lg font-bold tabular-money leading-tight text-red-700">
                {formatVnd(order.amount)}
              </div>
              <div className="text-xs font-semibold tabular-money text-red-600 mt-0.5">
                Dư nợ: {formatVnd(remainingDebt)}
              </div>
            </>
          ) : (
            <>
              <div
                className={`text-lg font-bold tabular-money leading-tight ${
                  order.status === 'qr' ? 'text-violet-700' : order.status === 'transferred' ? 'text-emerald-700' : 'text-blue-700'
                }`}
              >
                {formatVnd(order.amount)}
              </div>
              <div className="text-xs font-semibold tabular-money text-emerald-700 mt-0.5">
                Dư nợ: 0đ{order.paidAt ? ` · ${formatTimeShort(order.paidAt)}` : ''}
              </div>
            </>
          )}
        </div>
      </div>

      {/* Bottom row: 1-tap 3-state payment ticker + utility actions */}
      <div className="mt-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div
          role="group"
          aria-label={`Trạng thái thanh toán của ${order.customerName}`}
          className="grid grid-cols-4 gap-1 p-1 bg-slate-100 rounded-xl w-full sm:w-auto sm:min-w-[420px]"
        >
          <button
            type="button"
            onClick={() => onChangeStatus(order.id, 'qr')}
            className={`min-h-[40px] px-1 py-1.5 rounded-lg text-xs font-semibold flex flex-col sm:flex-row items-center justify-center gap-1 transition-all whitespace-nowrap active:scale-[0.98] ${
              order.status === 'qr'
                ? 'bg-violet-600 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
            }`}
          >
            <QrCode className="w-3.5 h-3.5 shrink-0" />
            QR cty
          </button>

          <button
            type="button"
            onClick={() => onChangeStatus(order.id, 'transferred')}
            className={`min-h-[40px] px-1 py-1.5 rounded-lg text-xs font-semibold flex flex-col sm:flex-row items-center justify-center gap-1 transition-all whitespace-nowrap active:scale-[0.98] ${
              order.status === 'transferred'
                ? 'bg-emerald-600 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
            }`}
          >
            <Landmark className="w-3.5 h-3.5 shrink-0" />
            Đã CK
          </button>

          <button
            type="button"
            onClick={() => onChangeStatus(order.id, 'unpaid')}
            className={`min-h-[40px] px-1 py-1.5 rounded-lg text-xs font-semibold flex flex-col sm:flex-row items-center justify-center gap-1 transition-all whitespace-nowrap active:scale-[0.98] ${
              order.status === 'unpaid'
                ? 'bg-red-600 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
            }`}
          >
            <Clock className="w-3.5 h-3.5 shrink-0" />
            Chờ CK
          </button>

          <button
            type="button"
            onClick={() => onChangeStatus(order.id, 'cash')}
            className={`min-h-[40px] px-1 py-1.5 rounded-lg text-xs font-semibold flex flex-col sm:flex-row items-center justify-center gap-1 transition-all whitespace-nowrap active:scale-[0.98] ${
              order.status === 'cash'
                ? 'bg-blue-600 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
            }`}
          >
            <Banknote className="w-3.5 h-3.5 shrink-0" />
            Tiền mặt
          </button>
        </div>

        <div className="flex items-center justify-end gap-1">
          {order.status === 'unpaid' && (
            <button
              type="button"
              onClick={handleCopyReminder}
              className="min-h-[40px] px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 flex items-center gap-1.5 whitespace-nowrap"
            >
              <Copy className="w-3.5 h-3.5 text-slate-500" />
              Nhắc CK
            </button>
          )}
          {order.phone && (
            <a
              href={`tel:${order.phone.replace(/\s+/g, '')}`}
              aria-label={`Gọi ${order.customerName}`}
              title={`Gọi ${order.phone}`}
              className="min-h-[40px] min-w-[40px] rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 hover:text-slate-900 flex items-center justify-center"
            >
              <Phone className="w-4 h-4" />
            </a>
          )}
          <button
            type="button"
            onClick={() => onEdit(order)}
            aria-label={`Sửa đơn ${order.customerName}`}
            title="Sửa đơn"
            className="min-h-[40px] min-w-[40px] rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 hover:text-slate-900 flex items-center justify-center"
          >
            <Pencil className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => onDelete(order.id)}
            aria-label={`Xóa đơn ${order.customerName}`}
            title="Xóa đơn"
            className="min-h-[40px] min-w-[40px] rounded-lg border border-slate-200 bg-white hover:bg-red-50 text-slate-500 hover:text-red-600 flex items-center justify-center"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      </div>
    </article>
  );
};

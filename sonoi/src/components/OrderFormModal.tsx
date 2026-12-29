import React, { useEffect, useState } from 'react';
import {
  QrCode, Banknote, Check, Clock, Landmark, Trash2, X } from 'lucide-react';
import { DebtOrder, PaymentStatus } from '../types/ledger';
import {
  formatVnd,
  parseNumericInput,
  QUICK_AMOUNT_INCREMENTS,
  QUICK_NOTE_CHIPS,
} from '../utils/ledgerHelpers';

interface OrderFormModalProps {
  isOpen: boolean;
  editingOrder: DebtOrder | null;
  defaultOrderIndex: number;
  onClose: () => void;
  onSave: (data: {
    id?: string;
    customerName: string;
    location: string;
    phone: string;
    orderCode: string;
    orderCount: number;
    amount: number;
    status: PaymentStatus;
    note: string;
  }) => void;
  onDelete?: (id: string) => void;
}

export const OrderFormModal: React.FC<OrderFormModalProps> = ({
  isOpen,
  editingOrder,
  defaultOrderIndex,
  onClose,
  onSave,
  onDelete,
}) => {
  const [customerName, setCustomerName] = useState('');
  const [location, setLocation] = useState('');
  const [phone, setPhone] = useState('');
  const [orderCode, setOrderCode] = useState('');
  const [orderCount, setOrderCount] = useState('1');
  const [amountRaw, setAmountRaw] = useState('');
  const [status, setStatus] = useState<PaymentStatus>('unpaid');
  const [note, setNote] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    if (editingOrder) {
      setCustomerName(editingOrder.customerName);
      setLocation(editingOrder.location);
      setPhone(editingOrder.phone);
      setOrderCode(editingOrder.orderCode);
      setOrderCount(String(editingOrder.orderCount || 1));
      setAmountRaw(String(editingOrder.amount));
      setStatus(editingOrder.status);
      setNote(editingOrder.note);
    } else {
      setCustomerName('');
      setLocation('');
      setPhone('');
      setOrderCode('');
      setOrderCount('1');
      setAmountRaw('');
      setStatus('unpaid');
      setNote('');
    }
    setErrorMsg('');
  }, [isOpen, editingOrder]);

  if (!isOpen) return null;

  const parsedAmount = parseNumericInput(amountRaw);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    let finalAmount = parsedAmount;
    if (finalAmount > 0 && finalAmount < 1000) {
      finalAmount = finalAmount * 1000;
    }
    if (finalAmount <= 0) {
      setErrorMsg('Vui lòng nhập số tiền cần thu lớn hơn 0.');
      return;
    }

    onSave({
      id: editingOrder?.id,
      customerName: customerName.trim() || `Khách đơn #${defaultOrderIndex}`,
      location: location.trim(),
      phone: phone.trim(),
      orderCode: orderCode.trim().toUpperCase(),
      orderCount: Math.max(1, parseInt(orderCount, 10) || 1),
      amount: finalAmount,
      status,
      note: note.trim(),
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/45 backdrop-blur-[2px] flex items-end sm:items-center justify-center sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={editingOrder ? 'Sửa thông tin đơn' : 'Ghi đơn mới vào sổ'}
        className="w-full sm:max-w-lg max-h-[90vh] flex flex-col bg-white rounded-t-3xl sm:rounded-2xl border border-slate-200 shadow-2xl overflow-hidden"
      >
        <div className="sm:hidden pt-2.5 pb-1 flex justify-center">
          <div className="w-10 h-1 rounded-full bg-slate-300" />
        </div>

        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
          <h2 className="text-base font-bold text-slate-900">
            {editingOrder ? 'Chỉnh sửa đơn khách nợ' : 'Ghi đơn giao hàng mới'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng"
            className="min-h-[40px] min-w-[40px] rounded-xl text-slate-500 hover:text-slate-900 hover:bg-slate-100 flex items-center justify-center"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-5 space-y-4">
          {errorMsg && (
            <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs font-medium text-red-700">
              {errorMsg}
            </div>
          )}

          {/* Amount */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-xs font-semibold text-slate-700">Tổng tiền thu (VNĐ)</label>
              {parsedAmount > 0 && parsedAmount < 1000 && (
                <button
                  type="button"
                  onClick={() => setAmountRaw(String(parsedAmount * 1000))}
                  className="text-xs font-semibold text-orange-600"
                >
                  Đổi thành {formatVnd(parsedAmount * 1000)}
                </button>
              )}
            </div>
            <div className="flex items-center gap-2">
              <input
                type="text"
                inputMode="numeric"
                value={amountRaw ? new Intl.NumberFormat('vi-VN').format(parsedAmount) : ''}
                onChange={(e) => {
                  setAmountRaw(e.target.value.replace(/[^\d]/g, ''));
                  setErrorMsg('');
                }}
                placeholder="VD: 168 hoặc 168000"
                autoFocus
                className="w-full h-12 px-3.5 rounded-xl border border-slate-300 text-xl font-bold tabular-money text-slate-900 placeholder:font-sans placeholder:text-sm placeholder:font-normal placeholder:text-slate-400 focus:outline-none focus:border-orange-500 focus:ring-2 focus:ring-orange-500/20"
              />
              {parsedAmount > 0 && parsedAmount < 10000 && (
                <button
                  type="button"
                  onClick={() => setAmountRaw(String(parsedAmount * 1000))}
                  className="h-12 px-3.5 rounded-xl bg-orange-50 border border-orange-200 text-orange-700 font-bold text-xs tabular-money shrink-0"
                >
                  ×1.000
                </button>
              )}
            </div>
            <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5 mt-2">
              {QUICK_AMOUNT_INCREMENTS.map((inc) => (
                <button
                  key={inc.value}
                  type="button"
                  onClick={() => setAmountRaw(String(parsedAmount + inc.value))}
                  className="min-h-[38px] rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-semibold tabular-money text-slate-700"
                >
                  {inc.label}
                </button>
              ))}
            </div>
          </div>

          {/* Payment Status */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Tình trạng tiền
            </label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setStatus('qr')}
                className={`min-h-[44px] px-2.5 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap ${
                  status === 'qr'
                    ? 'bg-violet-600 text-white border-violet-600'
                    : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                }`}
              >
                <QrCode className="w-4 h-4 shrink-0" />
                QR cty
              </button>

              <button
                type="button"
                onClick={() => setStatus('transferred')}
                className={`min-h-[44px] px-2.5 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap ${
                  status === 'transferred'
                    ? 'bg-emerald-600 text-white border-emerald-600'
                    : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                }`}
              >
                <Landmark className="w-4 h-4 shrink-0" />
                Đã CK
              </button>

              <button
                type="button"
                onClick={() => setStatus('unpaid')}
                className={`min-h-[44px] px-2.5 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap ${
                  status === 'unpaid'
                    ? 'bg-red-600 text-white border-red-600'
                    : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                }`}
              >
                <Clock className="w-4 h-4 shrink-0" />
                Chờ CK
              </button>
              <button
                type="button"
                onClick={() => setStatus('cash')}
                className={`min-h-[44px] px-2.5 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap ${
                  status === 'cash'
                    ? 'bg-blue-600 text-white border-blue-600'
                    : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                }`}
              >
                <Banknote className="w-4 h-4 shrink-0" />
                Tiền mặt
              </button>
            </div>
          </div>

          {/* Customer details */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Tên khách hàng
              </label>
              <input
                type="text"
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                placeholder="VD: Vũ Văn An"
                className="w-full h-11 px-3 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-none focus:border-orange-500"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Số đơn
              </label>
              <input
                type="number"
                min={1}
                max={99}
                value={orderCount}
                onChange={(e) => setOrderCount(e.target.value)}
                className="w-full h-11 px-3 rounded-xl border border-slate-300 text-sm font-semibold tabular-money text-slate-900 focus:outline-none focus:border-orange-500"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Khu vực / Địa chỉ
              </label>
              <input
                type="text"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="VD: Yên Định"
                className="w-full h-11 px-3 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-none focus:border-orange-500"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Số điện thoại
              </label>
              <input
                type="tel"
                inputMode="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="0912 345 678"
                className="w-full h-11 px-3 rounded-xl border border-slate-300 text-sm tabular-money text-slate-900 placeholder:font-sans focus:outline-none focus:border-orange-500"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Mã đơn (tuỳ chọn)
              </label>
              <input
                type="text"
                value={orderCode}
                onChange={(e) => setOrderCode(e.target.value)}
                placeholder="SPX / GHN..."
                className="w-full h-11 px-3 rounded-xl border border-slate-300 text-sm tabular-money uppercase text-slate-900 placeholder:font-sans placeholder:normal-case focus:outline-none focus:border-orange-500"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">Ghi chú</label>
              <input
                type="text"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="VD: Chờ chuyển khoản"
                className="w-full h-11 px-3 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-none focus:border-orange-500"
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {QUICK_NOTE_CHIPS.map((phrase) => (
              <button
                key={phrase}
                type="button"
                onClick={() => setNote(phrase)}
                className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-xs font-medium text-slate-700"
              >
                {phrase}
              </button>
            ))}
          </div>

          <div className="pt-2 flex items-center gap-2.5">
            {editingOrder && onDelete && (
              <button
                type="button"
                onClick={() => {
                  onDelete(editingOrder.id);
                  onClose();
                }}
                className="h-12 px-4 rounded-xl border border-red-200 text-red-700 hover:bg-red-50 text-sm font-semibold flex items-center justify-center gap-1.5 shrink-0"
              >
                <Trash2 className="w-4 h-4" />
                Xóa
              </button>
            )}
            <button
              type="submit"
              className="flex-1 h-12 rounded-xl bg-orange-600 hover:bg-orange-700 active:scale-[0.98] text-white text-sm font-semibold flex items-center justify-center gap-2 transition-transform"
            >
              <Check className="w-4 h-4" />
              {editingOrder ? 'Lưu thay đổi' : 'Lưu vào sổ ngày'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

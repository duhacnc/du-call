import { loadContacts, searchContacts, digitsOf, fold, type PhoneContact } from '../lib/contacts';
import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { Camera, ImageOff, ScanLine, X } from 'lucide-react';
import { FIELD_LIMITS, type DebtRecord, type DebtType } from '../types';
import {
  DEBT_TYPE_LABELS,
  formatPlainNumber,
  getTodayIso,
  parseCurrencyInput,
  validateDebtForm,
} from '../utils/ledger';
import { fileToCompressedBase64 } from '../utils/barcodeReader';
import { getDebtPhoto } from '../lib/videoStore';
import { BarcodeScannerModal } from './BarcodeScannerModal';

interface DebtFormModalProps {
  open: boolean;
  editingDebt: DebtRecord | null;
  prefill?: { customerName: string; customerPhone: string; address: string } | null;
  onClose: () => void;
  onSubmit: (payload: {
    customerName: string;
    customerPhone: string;
    address: string;
    trackingCode: string;
    itemName: string;
    itemPhotoDataUrl: string | null;
    photoChanged: boolean;
    amount: number;
    debtType: DebtType;
    dueDate: string;
    note: string;
  }) => Promise<void> | void;
}

const QUICK_AMOUNTS = [50000, 100000, 200000, 500000];

function offsetDate(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return getTodayIso(d);
}

export function DebtFormModal({
  open,
  editingDebt,
  prefill,
  onClose,
  onSubmit,
}: DebtFormModalProps) {
  const photoInputRef = useRef<HTMLInputElement>(null);
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [address, setAddress] = useState('');
  const [trackingCode, setTrackingCode] = useState('');
  const [itemName, setItemName] = useState('');
  const [itemPhotoDataUrl, setItemPhotoDataUrl] = useState<string | null>(null);
  const [photoChanged, setPhotoChanged] = useState(false);
  const [photoLoading, setPhotoLoading] = useState(false);
  const [amountInput, setAmountInput] = useState('');
  const [debtType, setDebtType] = useState<DebtType>('cod');
  const [dueDate, setDueDate] = useState('');
  const [note, setNote] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [contacts, setContacts] = useState<PhoneContact[]>([]);
  const [suggestFor, setSuggestFor] = useState<'name' | 'phone' | null>(null);

  const ensureContacts = () => {
    if (contacts.length === 0) void loadContacts().then((l) => setContacts(l));
  };
  const suggestions = suggestFor
    ? searchContacts(contacts, suggestFor === 'name' ? customerName : customerPhone)
    : [];
  const pickContact = (c: PhoneContact) => {
    setCustomerName(c.name);
    setCustomerPhone(c.phone);
    setSuggestFor(null);
  };
  const renderSuggestions = () =>
    suggestions.length > 0 ? (
      <ul className="mt-1 overflow-hidden rounded-xl border border-line bg-surface shadow-lg">
        {suggestions.map((c) => (
          <li key={`${c.name}-${c.phone}`}>
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => pickContact(c)}
              className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-sm hover:bg-canvas cursor-pointer"
            >
              <span className="truncate font-semibold text-ink">{c.name}</span>
              <span className="shrink-0 font-mono text-xs text-ink-secondary">{c.phone}</span>
            </button>
          </li>
        ))}
      </ul>
    ) : null;

  useEffect(() => {
    if (!open) return;
    let active = true;
    setPhotoChanged(false);
    setPhotoLoading(false);
    if (editingDebt) {
      setCustomerName(editingDebt.customerName);
      setCustomerPhone(editingDebt.customerPhone);
      setAddress(editingDebt.address);
      setTrackingCode(editingDebt.trackingCode);
      setItemName(editingDebt.itemName || '');
      setAmountInput(formatPlainNumber(editingDebt.amount));
      setDebtType(editingDebt.debtType);
      setDueDate(editingDebt.dueDate);
      setNote(editingDebt.note);
      setItemPhotoDataUrl(null);
      if (editingDebt.hasItemPhoto) {
        void getDebtPhoto(editingDebt.id).then((stored) => {
          if (active && stored?.dataUrl) {
            setItemPhotoDataUrl(stored.dataUrl);
          }
        });
      }
    } else {
      setCustomerName(prefill?.customerName || '');
      setCustomerPhone(prefill?.customerPhone || '');
      setAddress(prefill?.address || '');
      setTrackingCode('');
      setItemName('');
      setItemPhotoDataUrl(null);
      setAmountInput('');
      setDebtType('cod');
      setDueDate(offsetDate(1));
      setNote('');
    }
    setErrors({});
    return () => {
      active = false;
    };
  }, [open, editingDebt, prefill]);

  if (!open) return null;

  const amountNumber = parseCurrencyInput(amountInput);

  const handlePhotoUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setPhotoLoading(true);
    try {
      const { base64, mimeType } = await fileToCompressedBase64(file, 960);
      setItemPhotoDataUrl(`data:${mimeType};base64,${base64}`);
      setPhotoChanged(true);
      if (errors.itemPhoto) setErrors((prev) => ({ ...prev, itemPhoto: '' }));
    } catch {
      setErrors((prev) => ({ ...prev, itemPhoto: 'Không đọc được tệp ảnh này.' }));
    } finally {
      setPhotoLoading(false);
      e.target.value = '';
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const validation = validateDebtForm({
      customerName,
      customerPhone,
      address,
      trackingCode,
      itemName,
      amount: amountNumber,
      note,
    });

    if (!validation.valid) {
      setErrors(validation.errors);
      return;
    }

    if (editingDebt && amountNumber < editingDebt.paidAmount) {
      setErrors({
        amount: `Số tiền không được nhỏ hơn khoản đã thu (${formatPlainNumber(editingDebt.paidAmount)} ₫).`,
      });
      return;
    }

    setSubmitting(true);
    try {
      await onSubmit({
        customerName: customerName.trim(),
        customerPhone: customerPhone.trim(),
        address: address.trim(),
        trackingCode: trackingCode.trim().toUpperCase(),
        itemName: itemName.trim(),
        itemPhotoDataUrl,
        photoChanged,
        amount: amountNumber,
        debtType,
        dueDate,
        note: note.trim(),
      });
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 sm:p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="debt-form-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-lg max-h-[92vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-surface p-5 sm:p-6 border border-line shadow-xl">
        <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-line sm:hidden" />
        <div className="flex items-center justify-between mb-5">
          <h2 id="debt-form-title" className="text-lg font-bold text-ink">
            {editingDebt ? 'Sửa khoản nợ' : 'Ghi nợ khách mới'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng biểu mẫu ghi nợ"
            className="flex h-10 w-10 items-center justify-center rounded-full text-ink-secondary hover:bg-surface-muted hover:text-ink transition-colors cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          {/* Loại nợ */}
          <div>
            <span className="block text-xs font-semibold text-ink-secondary mb-1.5">
              Loại khoản nợ
            </span>
            <div className="grid grid-cols-3 gap-1.5 rounded-xl bg-canvas p-1">
              {(['cod', 'ship', 'advance'] as DebtType[]).map((type) => (
                <button
                  key={type}
                  type="button"
                  onClick={() => setDebtType(type)}
                  className={`h-10 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                    debtType === type
                      ? 'bg-surface text-brand shadow-xs'
                      : 'text-ink-secondary hover:text-ink'
                  }`}
                >
                  {DEBT_TYPE_LABELS[type]}
                </button>
              ))}
            </div>
          </div>

          {/* Số tiền */}
          <div>
            <label htmlFor="debt-amount" className="block text-xs font-semibold text-ink-secondary mb-1.5">
              Số tiền nợ (₫) <span className="text-brand">*</span>
            </label>
            <input
              id="debt-amount"
              type="text"
              inputMode="numeric"
              value={amountInput}
              onChange={(e) => {
                const parsed = parseCurrencyInput(e.target.value);
                setAmountInput(parsed > 0 ? formatPlainNumber(parsed) : '');
                if (errors.amount) setErrors((prev) => ({ ...prev, amount: '' }));
              }}
              placeholder="Ví dụ: 250.000"
              className="w-full h-12 rounded-xl border border-line bg-canvas px-3.5 font-mono text-lg font-bold text-ink tabular-nums placeholder:font-sans placeholder:font-normal placeholder:text-sm placeholder:text-ink-muted focus:border-brand focus:bg-surface focus:outline-none"
            />
            {errors.amount && (
              <p className="mt-1 text-xs font-medium text-danger">{errors.amount}</p>
            )}
            <div className="mt-2 flex flex-wrap gap-1.5">
              {QUICK_AMOUNTS.map((val) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => {
                    setAmountInput(formatPlainNumber(val));
                    if (errors.amount) setErrors((prev) => ({ ...prev, amount: '' }));
                  }}
                  className="h-9 rounded-lg bg-surface-muted px-3 font-mono text-xs font-medium text-ink-secondary hover:bg-brand-soft hover:text-brand tabular-nums transition-colors cursor-pointer"
                >
                  +{formatPlainNumber(val)}
                </button>
              ))}
            </div>
          </div>

          {/* Tên khách & SĐT */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label htmlFor="debt-customer-name" className="block text-xs font-semibold text-ink-secondary mb-1.5">
                Tên khách hàng <span className="text-brand">*</span>
              </label>
              <input
                id="debt-customer-name"
                type="text"
                maxLength={FIELD_LIMITS.customerName}
                value={customerName}
                onFocus={() => {
                  ensureContacts();
                  setSuggestFor('name');
                }}
                onBlur={() => window.setTimeout(() => setSuggestFor(null), 150)}
                onChange={(e) => {
                  setCustomerName(e.target.value);
                  setSuggestFor('name');
                  const f = fold(e.target.value);
                  const hits = f ? contacts.filter((c) => fold(c.name) === f) : [];
                  if (hits.length === 1 && !customerPhone.trim()) setCustomerPhone(hits[0].phone);
                  if (errors.customerName) {
                    setErrors((prev) => ({ ...prev, customerName: '' }));
                  }
                }}
                placeholder="Chị Lan, Anh Huy..."
                className="w-full h-11 rounded-xl border border-line bg-canvas px-3.5 text-sm text-ink placeholder:text-ink-muted focus:border-brand focus:bg-surface focus:outline-none"
              />
              {suggestFor === 'name' && renderSuggestions()}
              {errors.customerName && (
                <p className="mt-1 text-xs font-medium text-danger">{errors.customerName}</p>
              )}
            </div>

            <div>
              <label htmlFor="debt-customer-phone" className="block text-xs font-semibold text-ink-secondary mb-1.5">
                Số điện thoại (Zalo)
              </label>
              <input
                id="debt-customer-phone"
                type="tel"
                inputMode="tel"
                maxLength={FIELD_LIMITS.customerPhone}
                value={customerPhone}
                onFocus={() => {
                  ensureContacts();
                  setSuggestFor('phone');
                }}
                onBlur={() => window.setTimeout(() => setSuggestFor(null), 150)}
                onChange={(e) => {
                  setCustomerPhone(e.target.value);
                  setSuggestFor('phone');
                  const d = digitsOf(e.target.value);
                  const hits = d.length >= 9 ? contacts.filter((c) => c.phone === d) : [];
                  if (hits.length === 1 && !customerName.trim()) setCustomerName(hits[0].name);
                  if (errors.customerPhone) {
                    setErrors((prev) => ({ ...prev, customerPhone: '' }));
                  }
                }}
                placeholder="0912 345 678"
                className="w-full h-11 rounded-xl border border-line bg-canvas px-3.5 font-mono text-sm text-ink tabular-nums placeholder:font-sans placeholder:text-ink-muted focus:border-brand focus:bg-surface focus:outline-none"
              />
              {suggestFor === 'phone' && renderSuggestions()}
              {errors.customerPhone && (
                <p className="mt-1 text-xs font-medium text-danger">{errors.customerPhone}</p>
              )}
            </div>
          </div>

          {/* Mã vận đơn & Hẹn trả */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label htmlFor="debt-tracking" className="block text-xs font-semibold text-ink-secondary mb-1.5">
                Mã vận đơn
              </label>
              <div className="flex gap-1.5">
                <input
                  id="debt-tracking"
                  type="text"
                  maxLength={FIELD_LIMITS.trackingCode}
                  value={trackingCode}
                  onChange={(e) => setTrackingCode(e.target.value)}
                  placeholder="VD: JT88241092"
                  className="flex-1 min-w-0 h-11 rounded-xl border border-line bg-canvas px-3 font-mono text-sm text-ink uppercase placeholder:normal-case placeholder:font-sans placeholder:text-ink-muted focus:border-brand focus:bg-surface focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setScannerOpen(true)}
                  aria-label="Quét mã vận đơn cho khoản nợ"
                  className="h-11 inline-flex items-center justify-center gap-1 rounded-xl border border-line bg-surface px-2.5 text-xs font-semibold text-ink hover:bg-surface-muted whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <ScanLine className="h-4 w-4 text-brand" />
                  <span className="hidden sm:inline">Quét</span>
                </button>
              </div>
            </div>

            <div>
              <label htmlFor="debt-due-date" className="block text-xs font-semibold text-ink-secondary mb-1.5">
                Ngày hẹn trả
              </label>
              <input
                id="debt-due-date"
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="w-full h-11 rounded-xl border border-line bg-canvas px-3.5 font-mono text-sm text-ink tabular-nums focus:border-brand focus:bg-surface focus:outline-none"
              />
              <div className="mt-1.5 flex gap-2 text-xs">
                <button
                  type="button"
                  onClick={() => setDueDate(offsetDate(0))}
                  className="text-ink-secondary hover:text-brand underline underline-offset-2 cursor-pointer"
                >
                  Hôm nay
                </button>
                <button
                  type="button"
                  onClick={() => setDueDate(offsetDate(1))}
                  className="text-ink-secondary hover:text-brand underline underline-offset-2 cursor-pointer"
                >
                  Ngày mai
                </button>
                <button
                  type="button"
                  onClick={() => setDueDate(offsetDate(3))}
                  className="text-ink-secondary hover:text-brand underline underline-offset-2 cursor-pointer"
                >
                  +3 ngày
                </button>
              </div>
            </div>
          </div>

          {/* Tên đơn hàng & Ảnh mặt hàng */}
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3.5 items-start">
            <div className="sm:col-span-7">
              <label htmlFor="debt-item-name" className="block text-xs font-semibold text-ink-secondary mb-1.5">
                Tên đơn hàng / mặt hàng
              </label>
              <input
                id="debt-item-name"
                type="text"
                maxLength={FIELD_LIMITS.itemName}
                value={itemName}
                onChange={(e) => {
                  setItemName(e.target.value);
                  if (errors.itemName) setErrors((prev) => ({ ...prev, itemName: '' }));
                }}
                placeholder="VD: Thùng sữa tươi, áo khoác size L..."
                className="w-full h-11 rounded-xl border border-line bg-canvas px-3.5 text-sm text-ink placeholder:text-ink-muted focus:border-brand focus:bg-surface focus:outline-none"
              />
              {errors.itemName && (
                <p className="mt-1 text-xs font-medium text-danger">{errors.itemName}</p>
              )}
            </div>

            <div className="sm:col-span-5">
              <span className="block text-xs font-semibold text-ink-secondary mb-1.5">
                Ảnh mặt hàng (nếu có)
              </span>
              <input
                ref={photoInputRef}
                type="file"
                accept="image/*"
                onChange={(e) => void handlePhotoUpload(e)}
                className="hidden"
              />
              {itemPhotoDataUrl ? (
                <div className="flex items-center gap-2 rounded-xl border border-line bg-canvas p-1.5 h-11">
                  <img
                    src={itemPhotoDataUrl}
                    alt="Ảnh mặt hàng xem trước"
                    className="h-8 w-8 rounded-lg object-cover shrink-0 border border-line"
                  />
                  <button
                    type="button"
                    onClick={() => photoInputRef.current?.click()}
                    className="text-xs font-semibold text-ink hover:text-brand whitespace-nowrap cursor-pointer"
                  >
                    Đổi ảnh
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setItemPhotoDataUrl(null);
                      setPhotoChanged(true);
                    }}
                    aria-label="Xóa ảnh mặt hàng"
                    className="ml-auto flex h-7 w-7 items-center justify-center rounded-lg text-ink-muted hover:bg-danger-soft hover:text-danger cursor-pointer"
                  >
                    <ImageOff className="h-3.5 w-3.5" />
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  disabled={photoLoading}
                  onClick={() => photoInputRef.current?.click()}
                  className="w-full h-11 inline-flex items-center justify-center gap-1.5 rounded-xl border border-dashed border-line bg-canvas px-3 text-xs font-semibold text-ink-secondary hover:text-ink hover:border-brand/50 disabled:opacity-60 whitespace-nowrap cursor-pointer"
                >
                  <Camera className="h-4 w-4 text-brand shrink-0" />
                  {photoLoading ? 'Đang tải ảnh...' : 'Chụp / chọn ảnh'}
                </button>
              )}
              {errors.itemPhoto && (
                <p className="mt-1 text-xs font-medium text-danger">{errors.itemPhoto}</p>
              )}
            </div>
          </div>

          {/* Địa chỉ */}
          <div>
            <label htmlFor="debt-address" className="block text-xs font-semibold text-ink-secondary mb-1.5">
              Địa chỉ / tuyến giao
            </label>
            <input
              id="debt-address"
              type="text"
              maxLength={FIELD_LIMITS.address}
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="Số nhà, đường, quận..."
              className="w-full h-11 rounded-xl border border-line bg-canvas px-3.5 text-sm text-ink placeholder:text-ink-muted focus:border-brand focus:bg-surface focus:outline-none"
            />
          </div>

          {/* Ghi chú */}
          <div>
            <label htmlFor="debt-note" className="block text-xs font-semibold text-ink-secondary mb-1.5">
              Ghi chú
            </label>
            <textarea
              id="debt-note"
              rows={2}
              maxLength={FIELD_LIMITS.note}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Nhận giúp hàng xóm, hẹn tối CK..."
              className="w-full rounded-xl border border-line bg-canvas px-3.5 py-2.5 text-sm text-ink placeholder:text-ink-muted focus:border-brand focus:bg-surface focus:outline-none resize-none"
            />
          </div>

          <div className="flex items-center gap-2.5 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="h-12 flex-1 rounded-xl border border-line bg-surface text-sm font-semibold text-ink-secondary hover:bg-surface-muted hover:text-ink transition-colors cursor-pointer"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="h-12 flex-[2] rounded-xl bg-brand text-sm font-semibold text-white hover:bg-brand-hover disabled:opacity-60 transition-colors cursor-pointer"
            >
              {editingDebt ? 'Lưu thay đổi' : 'Lưu vào sổ nợ'}
            </button>
          </div>
        </form>
      </div>

      <BarcodeScannerModal
        open={scannerOpen}
        title="Quét mã vận đơn"
        onClose={() => setScannerOpen(false)}
        onDetected={(code) => setTrackingCode(code)}
      />
    </div>
  );
}

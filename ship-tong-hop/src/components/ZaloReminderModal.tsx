import { useEffect, useState } from 'react';
import {
  Check,
  Copy,
  ExternalLink,
  MessageCircle,
  Phone,
  X,
} from 'lucide-react';
import type { DebtRecord, UserSettings, ZaloTemplateTone } from '../types';
import {
  buildTelLink,
  buildZaloLink,
  formatVnd,
  renderZaloReminderMessage,
} from '../utils/ledger';
import { VietQrCanvas } from './VietQrCanvas';

export interface ZaloReminderTarget {
  customerName: string;
  customerPhone: string;
  remainingAmount: number;
  debts: DebtRecord[];
  dueDate?: string;
}

interface ZaloReminderModalProps {
  target: ZaloReminderTarget | null;
  settings: UserSettings;
  onClose: () => void;
}

const TONE_OPTIONS: { id: ZaloTemplateTone; label: string }[] = [
  { id: 'gentle', label: 'Nhẹ nhàng' },
  { id: 'remind', label: 'Nhắc lại' },
  { id: 'overdue', label: 'Quá hạn' },
];

export function ZaloReminderModal({
  target,
  settings,
  onClose,
}: ZaloReminderModalProps) {
  const [tone, setTone] = useState<ZaloTemplateTone>('gentle');
  const [message, setMessage] = useState('');
  const [copiedMsg, setCopiedMsg] = useState(false);
  const [copiedStk, setCopiedStk] = useState(false);

  useEffect(() => {
    if (!target) return;
    setCopiedMsg(false);
    setCopiedStk(false);
    const rendered = renderZaloReminderMessage({
      tone,
      settings,
      customerName: target.customerName,
      remainingAmount: target.remainingAmount,
      debts: target.debts,
      dueDate: target.dueDate,
    });
    setMessage(rendered);
  }, [target, tone, settings]);

  if (!target) return null;

  const zaloUrl = buildZaloLink(target.customerPhone);
  const telUrl = buildTelLink(target.customerPhone);
  const purpose = `Tra no ship ${target.customerName}`;

  const handleCopy = async (text: string, type: 'msg' | 'stk') => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    }
    if (type === 'msg') {
      setCopiedMsg(true);
      setTimeout(() => setCopiedMsg(false), 2000);
    } else {
      setCopiedStk(true);
      setTimeout(() => setCopiedStk(false), 2000);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 sm:p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="zalo-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-2xl max-h-[92vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-surface p-5 sm:p-6 border border-line shadow-xl">
        <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-line sm:hidden" />
        <div className="flex items-start justify-between gap-4 mb-5">
          <div>
            <h2 id="zalo-modal-title" className="text-lg font-bold text-ink">
              Nhắc nợ qua Zalo &amp; VietQR
            </h2>
            <p className="mt-0.5 text-sm text-ink-secondary">
              {target.customerName}
              {target.customerPhone ? (
                <>
                  <span aria-hidden="true"> · </span>
                  <span className="font-mono tabular-nums">{target.customerPhone}</span>
                </>
              ) : null}
              <span aria-hidden="true"> · </span>
              <span className="font-mono font-semibold text-brand tabular-nums">
                {formatVnd(target.remainingAmount)}
              </span>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng hộp thoại nhắc Zalo"
            className="flex h-10 w-10 items-center justify-center rounded-full text-ink-secondary hover:bg-surface-muted hover:text-ink transition-colors cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-5">
          {/* Left: Zalo message builder */}
          <div className="md:col-span-7 flex flex-col">
            <span className="text-xs font-semibold text-ink-secondary mb-1.5">
              Chọn giọng nhắn tin
            </span>
            <div className="grid grid-cols-3 gap-1 rounded-xl bg-canvas p-1 mb-3">
              {TONE_OPTIONS.map((opt) => {
                const active = tone === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setTone(opt.id)}
                    className={`h-9 rounded-lg text-xs font-semibold whitespace-nowrap cursor-pointer ${
                      active
                        ? 'bg-surface text-brand shadow-xs'
                        : 'text-ink-secondary hover:text-ink'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>

            <label htmlFor="zalo-message-editor" className="text-xs font-semibold text-ink-secondary mb-1.5">
              Nội dung tin nhắn (có thể sửa nhanh)
            </label>
            <textarea
              id="zalo-message-editor"
              rows={6}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              className="w-full flex-1 rounded-2xl border border-line bg-canvas p-3.5 text-sm leading-relaxed text-ink focus:border-brand focus:bg-surface focus:outline-none resize-none"
            />

            <div className="mt-4 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => void handleCopy(message, 'msg')}
                className="flex-1 min-w-[140px] h-11 inline-flex items-center justify-center gap-2 rounded-xl bg-ink text-sm font-semibold text-white hover:opacity-90 transition-opacity cursor-pointer"
              >
                {copiedMsg ? (
                  <>
                    <Check className="h-4 w-4" />
                    Đã chép tin nhắn
                  </>
                ) : (
                  <>
                    <Copy className="h-4 w-4" />
                    Sao chép tin nhắn
                  </>
                )}
              </button>

              {zaloUrl ? (
                <a
                  href={zaloUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex-1 min-w-[130px] h-11 inline-flex items-center justify-center gap-2 rounded-xl bg-zalo text-sm font-semibold text-white hover:bg-zalo-hover transition-colors"
                >
                  <MessageCircle className="h-4 w-4" />
                  Mở Zalo
                  <ExternalLink className="h-3.5 w-3.5 opacity-80" />
                </a>
              ) : (
                <span className="flex-1 min-w-[130px] h-11 inline-flex items-center justify-center rounded-xl bg-surface-muted px-3 text-xs font-medium text-ink-muted">
                  Chưa có SĐT Zalo
                </span>
              )}
            </div>

            {telUrl && (
              <div className="mt-2.5 flex items-center gap-4 text-xs">
                <a
                  href={telUrl}
                  className="inline-flex items-center gap-1.5 font-medium text-ink-secondary hover:text-brand transition-colors"
                >
                  <Phone className="h-3.5 w-3.5" />
                  Gọi {target.customerPhone}
                </a>
                {settings.accountNumber && (
                  <button
                    type="button"
                    onClick={() => void handleCopy(settings.accountNumber, 'stk')}
                    className="inline-flex items-center gap-1.5 font-medium text-ink-secondary hover:text-brand transition-colors cursor-pointer"
                  >
                    {copiedStk ? <Check className="h-3.5 w-3.5 text-ok" /> : <Copy className="h-3.5 w-3.5" />}
                    {copiedStk ? 'Đã chép STK' : `Chép STK (${settings.accountNumber})`}
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Right: Live VietQR card */}
          <div className="md:col-span-5">
            <span className="block text-xs font-semibold text-ink-secondary mb-1.5">
              Mã VietQR cho khách quét trả
            </span>
            <VietQrCanvas
              bankBin={settings.bankBin}
              bankName={settings.bankName}
              accountNumber={settings.accountNumber}
              accountName={settings.accountName}
              amount={target.remainingAmount}
              purpose={purpose}
              size={200}
            />
          </div>
        </div>
      </div>
    </div>
  );
}

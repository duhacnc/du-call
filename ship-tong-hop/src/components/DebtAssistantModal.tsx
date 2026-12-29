import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Check, Mic, Send, Sparkles, X } from 'lucide-react';
import type { DebtRecord, DebtType } from '../types';
import {
  findOpenDebtsForCustomer,
  parseDebtCommand,
  type AssistantCommand,
} from '../utils/debtAssistant';
import { findContactPhone, loadContacts } from '../lib/contacts';
import { computeRemaining, formatVnd } from '../utils/ledger';

interface Props {
  open: boolean;
  debts: DebtRecord[];
  onClose: () => void;
  onCreateDebt: (c: { customerName: string; customerPhone: string; amount: number; debtType: DebtType; note: string }) => Promise<void> | void;
  onCollect: (c: { customerName: string; customerPhone: string; debts: DebtRecord[]; amount: number; note: string }) => Promise<void> | void;
  /** Câu đã nói qua bong bóng nổi, tự đưa vào trợ lý để xác nhận */
  incomingTexts?: string[];
  onIncomingHandled?: () => void;
}

interface Msg {
  id: number;
  role: 'user' | 'bot';
  text?: string;
  command?: AssistantCommand;
  state?: 'pending' | 'saved' | 'cancelled';
  info?: string;
  at: string;
}

const EXAMPLES = ['Nam nợ 120k tiền ship', 'Hương nợ 1tr2 hàng COD', 'Nam trả 50k'];

function nowLabel() {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, '0');
  return `${p(d.getDate())}/${p(d.getMonth() + 1)} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

export function DebtAssistantModal({ open, debts, onClose, onCreateDebt, onCollect, incomingTexts, onIncomingHandled }: Props) {
  const sendRef = useRef<(raw?: string) => void>(() => {});
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [input, setInput] = useState('');
  const [listening, setListening] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);
  const idRef = useRef(1);
  const SR =
    typeof window !== 'undefined'
      ? ((window as unknown as { SpeechRecognition?: unknown; webkitSpeechRecognition?: unknown }).SpeechRecognition ||
        (window as unknown as { webkitSpeechRecognition?: unknown }).webkitSpeechRecognition)
      : undefined;

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [msgs]);

  useEffect(() => {
    if (!open || !incomingTexts?.length) return;
    incomingTexts.forEach((t) => sendRef.current(t));
    onIncomingHandled?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, incomingTexts]);

  if (!open) return null;

  const push = (m: Omit<Msg, 'id' | 'at'>) =>
    setMsgs((prev) => [...prev, { ...m, id: idRef.current++, at: nowLabel() }]);

  const send = (raw?: string) => {
    const text = (raw ?? input).trim();
    if (!text) return;
    setInput('');
    push({ role: 'user', text });
    const r = parseDebtCommand(text, debts);
    if (!r.ok) {
      push({ role: 'bot', text: r.reason });
      return;
    }
    if (r.command.kind === 'pay' && findOpenDebtsForCustomer(debts, r.command.customerName).length === 0) {
      push({ role: 'bot', text: `Không thấy khoản nợ nào đang mở của "${r.command.customerName}".` });
      return;
    }
    push({ role: 'bot', command: r.command, state: 'pending' });
  };

  sendRef.current = send;

  const updateCmd = (id: number, patch: Partial<AssistantCommand>) =>
    setMsgs((prev) =>
      prev.map((m) => (m.id === id && m.command ? { ...m, command: { ...m.command, ...patch } } : m)),
    );

  const confirm = async (m: Msg) => {
    const c = m.command;
    if (!c || c.amount <= 0 || !c.customerName.trim()) return;
    let phone = debts.find((d) => d.customerName === c.customerName)?.customerPhone || '';
    if (!phone) phone = findContactPhone(await loadContacts(), c.customerName);
    if (c.kind === 'debt') {
      await onCreateDebt({ customerName: c.customerName.trim(), customerPhone: phone, amount: c.amount, debtType: c.debtType, note: c.note });
      setMsgs((prev) => prev.map((x) => (x.id === m.id ? { ...x, state: 'saved' } : x)));
    } else {
      const open = findOpenDebtsForCustomer(debts, c.customerName);
      if (open.length === 0) return;
      await onCollect({ customerName: c.customerName.trim(), customerPhone: phone, debts: open, amount: c.amount, note: c.note });
      setMsgs((prev) => prev.map((x) => (x.id === m.id ? { ...x, state: 'saved' } : x)));
    }
  };

  const startVoice = () => {
    if (!SR) return;
    const rec = new (SR as new () => {
      lang: string;
      onresult: (e: { results: { 0: { 0: { transcript: string } } } }) => void;
      onend: () => void;
      onerror: () => void;
      start: () => void;
    })();
    rec.lang = 'vi-VN';
    rec.onresult = (e) => setInput(e.results[0][0].transcript);
    rec.onend = () => setListening(false);
    rec.onerror = () => setListening(false);
    setListening(true);
    rec.start();
  };

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-canvas" role="dialog" aria-label="Trợ lý ghi nợ">
      <div className="flex items-center justify-between border-b border-line bg-surface px-3 h-14">
        <button type="button" onClick={onClose} className="inline-flex items-center gap-1 text-sm font-semibold text-brand cursor-pointer">
          <ArrowLeft className="h-4 w-4" /> Quay lại
        </button>
        <h2 className="text-base font-extrabold text-ink">Trợ lý ghi nợ</h2>
        <button type="button" onClick={onClose} aria-label="Đóng" className="p-2 text-ink-secondary cursor-pointer">
          <X className="h-5 w-5" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto px-3 py-4 space-y-3">
        {msgs.length === 0 && (
          <div className="rounded-2xl border border-line bg-surface p-4 text-sm text-ink-secondary space-y-2">
            <p className="font-semibold text-ink inline-flex items-center gap-1.5">
              <Sparkles className="h-4 w-4 text-brand" /> Gõ một câu để ghi nợ hoặc thu tiền
            </p>
            <p>Mình tự tách tên khách, số tiền và ghi chú. Bạn xem lại rồi bấm Lưu.</p>
            <div className="flex flex-wrap gap-2 pt-1">
              {EXAMPLES.map((e) => (
                <button key={e} type="button" onClick={() => setInput(e)} className="rounded-full border border-line bg-canvas px-3 py-1.5 text-xs font-medium text-ink cursor-pointer">
                  {e}
                </button>
              ))}
            </div>
          </div>
        )}

        {msgs.map((m) =>
          m.role === 'user' ? (
            <div key={m.id} className="flex flex-col items-end">
              <div className="max-w-[85%] rounded-2xl bg-brand px-4 py-2.5 text-sm text-white">{m.text}</div>
              <span className="mt-1 text-[10px] text-ink-muted">{m.at}</span>
            </div>
          ) : m.command ? (
            <div key={m.id} className="max-w-[92%] rounded-2xl border border-line bg-surface overflow-hidden">
              <div className="px-4 py-2.5 text-xs font-extrabold tracking-wide text-ink border-b border-line">
                {m.command.kind === 'debt' ? 'XÁC NHẬN GHI NỢ' : 'XÁC NHẬN THU TIỀN'}
              </div>
              <div className="px-4 py-3 space-y-2 text-sm">
                <label className="flex items-center justify-between gap-3">
                  <span className="text-ink-secondary">Khách hàng</span>
                  <input
                    disabled={m.state !== 'pending'}
                    value={m.command.customerName}
                    onChange={(e) => updateCmd(m.id, { customerName: e.target.value })}
                    className="w-44 rounded-lg border border-line bg-canvas px-2 py-1 text-right font-bold text-ink"
                  />
                </label>
                <label className="flex items-center justify-between gap-3">
                  <span className="text-ink-secondary">Số tiền</span>
                  <input
                    inputMode="numeric"
                    disabled={m.state !== 'pending'}
                    value={m.command.amount ? String(m.command.amount) : ''}
                    onChange={(e) => updateCmd(m.id, { amount: Number(e.target.value.replace(/\D/g, '')) || 0 })}
                    className="w-44 rounded-lg border border-line bg-canvas px-2 py-1 text-right font-bold text-ink"
                  />
                </label>
                <p className="text-right text-xs text-ink-muted">{formatVnd(m.command.amount)}</p>
                <div className="flex items-center justify-between">
                  <span className="text-ink-secondary">Loại</span>
                  <span className={`rounded-full px-3 py-1 text-xs font-bold ${m.command.kind === 'debt' ? 'bg-danger-soft text-danger' : 'bg-ok-soft text-ok'}`}>
                    {m.command.kind === 'debt' ? '↑ Ghi nợ' : '↓ Thu tiền'}
                  </span>
                </div>
                <label className="flex items-center justify-between gap-3">
                  <span className="text-ink-secondary">Ghi chú</span>
                  <input
                    disabled={m.state !== 'pending'}
                    value={m.command.note}
                    onChange={(e) => updateCmd(m.id, { note: e.target.value })}
                    className="w-44 rounded-lg border border-line bg-canvas px-2 py-1 text-right text-ink"
                  />
                </label>
                {m.command.kind === 'pay' && (
                  <p className="text-xs text-ink-muted">
                    Còn nợ: {formatVnd(findOpenDebtsForCustomer(debts, m.command.customerName).reduce((s, d) => s + computeRemaining(d), 0))}
                  </p>
                )}
              </div>
              {m.state === 'pending' ? (
                <div className="flex gap-2 border-t border-line p-3">
                  <button type="button" onClick={() => setMsgs((p) => p.map((x) => (x.id === m.id ? { ...x, state: 'cancelled' } : x)))} className="h-10 flex-1 rounded-xl border border-line text-sm font-semibold text-ink cursor-pointer">
                    Huỷ
                  </button>
                  <button type="button" onClick={() => void confirm(m)} className="h-10 flex-[1.6] rounded-xl bg-brand text-sm font-semibold text-white cursor-pointer">
                    Lưu giao dịch
                  </button>
                </div>
              ) : (
                <div className={`border-t border-line px-3 py-2.5 text-center text-sm font-semibold ${m.state === 'saved' ? 'text-ok' : 'text-ink-muted'}`}>
                  {m.state === 'saved' ? (
                    <span className="inline-flex items-center gap-1"><Check className="h-4 w-4" /> Đã lưu giao dịch</span>
                  ) : (
                    'Đã huỷ'
                  )}
                </div>
              )}
            </div>
          ) : (
            <div key={m.id} className="max-w-[88%] rounded-2xl border border-line bg-surface px-4 py-2.5 text-sm text-ink">
              {m.text}
            </div>
          ),
        )}
        <div ref={endRef} />
      </div>

      <form
        className="flex items-center gap-2 border-t border-line bg-surface px-3 py-3"
        onSubmit={(e) => {
          e.preventDefault();
          send();
        }}
      >
        {SR ? (
          <button type="button" onClick={startVoice} aria-label="Nói" className={`h-11 w-11 shrink-0 rounded-full inline-flex items-center justify-center cursor-pointer ${listening ? 'bg-danger text-white' : 'bg-canvas text-brand'}`}>
            <Mic className="h-5 w-5" />
          </button>
        ) : null}
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Ví dụ: Nam nợ 120k"
          className="h-11 flex-1 rounded-full border border-line bg-canvas px-4 text-sm text-ink focus:border-brand focus:outline-none"
        />
        <button type="submit" aria-label="Gửi" className="h-11 w-11 shrink-0 rounded-full bg-brand text-white inline-flex items-center justify-center cursor-pointer">
          <Send className="h-5 w-5" />
        </button>
      </form>
    </div>
  );
}

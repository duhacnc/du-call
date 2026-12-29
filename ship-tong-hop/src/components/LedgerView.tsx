import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowUpDown,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Download,
  MessageCircle,
  MoreHorizontal,
  Package,
  Pencil,
  Phone,
  Plus,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Wallet,
  X,
} from 'lucide-react';
import type { DebtFilter, DebtRecord } from '../types';
import {
  DEBT_STATUS_LABELS,
  DEBT_TYPE_LABELS,
  buildTelLink,
  computeRemaining,
  debtsToCsv,
  filterDebts,
  formatDateVi,
  formatVnd,
  getDaysOverdue,
  getTodayIso,
  groupDebtsByCustomer,
  isDebtOverdue,
  type GroupedDebtCustomer,
} from '../utils/ledger';
import { getDebtPhoto } from '../lib/videoStore';
import { formatCompactVnd } from '../utils/orderGrouping';
import { DeliveryRateCard } from './DeliveryRateCard';
import type { PaymentTarget } from './PaymentModal';
import type { ZaloReminderTarget } from './ZaloReminderModal';

interface LedgerViewProps {
  debts: DebtRecord[];
  onAddNew: () => void;
  onOpenAssistant: () => void;
  onAddForCustomer: (c: { customerName: string; customerPhone: string; address: string }) => void;
  onEdit: (debt: DebtRecord) => void;
  onCollect: (target: PaymentTarget) => void;
  onReopen: (debt: DebtRecord) => void;
  onDelete: (debt: DebtRecord) => void;
  onRemindZalo: (target: ZaloReminderTarget) => void;
}

const FILTER_TABS: { id: DebtFilter; label: string }[] = [
  { id: 'active', label: 'Đang nợ' },
  { id: 'overdue', label: 'Quá hạn' },
  { id: 'paid', label: 'Đã trả' },
  { id: 'all', label: 'Tất cả' },
];

type SortMode = 'amount' | 'recent' | 'oldest' | 'name';
const SORT_OPTIONS: { id: SortMode; label: string }[] = [
  { id: 'amount', label: 'Dư nợ nhiều nhất' },
  { id: 'recent', label: 'Mới giao dịch gần đây' },
  { id: 'oldest', label: 'Nợ lâu nhất' },
  { id: 'name', label: 'Tên A → Z' },
];
const AVATAR_COLORS = ['#10b981', '#f97316', '#6366f1', '#2563eb', '#a855f7', '#ec4899', '#0891b2', '#ca8a04'];

function avatarColor(name: string): string {
  let h = 0;
  for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return AVATAR_COLORS[h % AVATAR_COLORS.length];
}

function lastActivityMs(debts: DebtRecord[]): number {
  let best = 0;
  for (const d of debts) {
    best = Math.max(best, Date.parse(d.createdAt) || 0);
    for (const p of d.payments || []) best = Math.max(best, Date.parse(p.createdAt) || 0);
  }
  return best;
}

function daysAgoLabel(ms: number): string {
  if (!ms) return '';
  const days = Math.floor((Date.now() - ms) / 86_400_000);
  return days <= 0 ? 'HÔM NAY' : `${days} NGÀY TRƯỚC`;
}

interface TimelineItem {
  key: string;
  ms: number;
  kind: 'debt' | 'pay';
  amount: number;
  title: string;
  dueDate: string;
  balance: number;
}

function buildTimeline(debts: DebtRecord[]): TimelineItem[] {
  const raw: Omit<TimelineItem, 'balance'>[] = [];
  for (const d of debts) {
    raw.push({
      key: `d-${d.id}`,
      ms: Date.parse(d.createdAt) || 0,
      kind: 'debt',
      amount: d.amount,
      title: d.itemName || d.note || DEBT_TYPE_LABELS[d.debtType],
      dueDate: d.status === 'paid' ? '' : d.dueDate,
    });
    for (const p of d.payments || []) {
      raw.push({
        key: `p-${p.id}`,
        ms: Date.parse(p.createdAt) || 0,
        kind: 'pay',
        amount: p.amount,
        title: 'Trả',
        dueDate: '',
      });
    }
  }
  raw.sort((a, b) => a.ms - b.ms);
  let bal = 0;
  const out: TimelineItem[] = raw.map((r) => {
    bal += r.kind === 'debt' ? r.amount : -r.amount;
    return { ...r, balance: Math.max(0, bal) };
  });
  return out.reverse();
}

const WEEKDAYS = ['Chủ Nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'];
function dayHeader(ms: number): string {
  const d = new Date(ms);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${p(d.getDate())}/${p(d.getMonth() + 1)}/${d.getFullYear()}  ${WEEKDAYS[d.getDay()]}, ${p(d.getDate())}/${p(d.getMonth() + 1)}`;
}
function timeLabel(ms: number): string {
  const d = new Date(ms);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${p(d.getHours())}:${p(d.getMinutes())}`;
}

export function LedgerView({
  debts,
  onAddNew,
  onOpenAssistant,
  onAddForCustomer,
  onEdit,
  onCollect,
  onReopen,
  onDelete,
  onRemindZalo,
}: LedgerViewProps) {
  const [filter, setFilter] = useState<DebtFilter>('active');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortMode, setSortMode] = useState<SortMode>('amount');
  const [sheet, setSheet] = useState<null | 'sort' | 'filter' | 'more' | 'detailMore'>(null);
  const [selectedCustomerKey, setSelectedCustomerKey] = useState<string | null>(null);
  const [expandedPaymentId, setExpandedPaymentId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [photos, setPhotos] = useState<Record<string, string>>({});
  const [previewPhoto, setPreviewPhoto] = useState<{ src: string; title: string; subtitle: string } | null>(null);

  useEffect(() => {
    let active = true;
    const toLoad = debts.filter((d) => d.hasItemPhoto && !photos[d.id]);
    if (toLoad.length === 0) return;

    Promise.all(
      toLoad.map(async (d) => {
        const stored = await getDebtPhoto(d.id);
        return stored?.dataUrl ? ([d.id, stored.dataUrl] as const) : null;
      }),
    ).then((entries) => {
      if (!active) return;
      const updates: Record<string, string> = {};
      for (const entry of entries) {
        if (entry) updates[entry[0]] = entry[1];
      }
      if (Object.keys(updates).length > 0) {
        setPhotos((prev) => ({ ...prev, ...updates }));
      }
    });

    return () => {
      active = false;
    };
  }, [debts, photos]);

  const todayIso = getTodayIso();

  const stats = useMemo(() => {
    let totalOutstanding = 0;
    let totalOverdue = 0;
    let overdueCount = 0;
    let totalCollected = 0;
    const activeCustomers = new Set<string>();

    for (const d of debts) {
      totalCollected += d.paidAmount;
      if (d.status !== 'paid') {
        const rem = computeRemaining(d);
        totalOutstanding += rem;
        const nameKey = d.customerName.trim().replace(/\s+/g, ' ').toLowerCase();
        const phoneKey = d.customerPhone.replace(/\D/g, '');
        activeCustomers.add(`${nameKey}::${phoneKey}`);
        if (isDebtOverdue(d, todayIso)) {
          totalOverdue += rem;
          overdueCount += 1;
        }
      }
    }

    return {
      totalOutstanding,
      totalOverdue,
      overdueCount,
      totalCollected,
      activeCustomerCount: activeCustomers.size,
    };
  }, [debts, todayIso]);

  const filteredDebts = useMemo(
    () => filterDebts(debts, filter, searchQuery, todayIso),
    [debts, filter, searchQuery, todayIso],
  );

  const groupedCustomers = useMemo(
    () => groupDebtsByCustomer(filteredDebts, todayIso),
    [filteredDebts, todayIso],
  );

  const sortedCustomers = useMemo(() => {
    const arr = [...groupedCustomers];
    if (sortMode === 'amount') arr.sort((a, b) => b.totalRemaining - a.totalRemaining || b.totalDebt - a.totalDebt);
    else if (sortMode === 'recent') arr.sort((a, b) => lastActivityMs(b.debts) - lastActivityMs(a.debts));
    else if (sortMode === 'oldest') arr.sort((a, b) => (lastActivityMs(a.debts) || Infinity) - (lastActivityMs(b.debts) || Infinity));
    else arr.sort((a, b) => a.customerName.localeCompare(b.customerName, 'vi'));
    return arr;
  }, [groupedCustomers, sortMode]);

  // Full customer grouping across all debts (so a selected customer keeps showing nicely even right after paying off one order)
  const allCustomerGroups = useMemo(
    () => groupDebtsByCustomer(debts, todayIso),
    [debts, todayIso],
  );

  const selectedCustomer: GroupedDebtCustomer | null = useMemo(() => {
    if (!selectedCustomerKey) return null;
    return allCustomerGroups.find((g) => g.key === selectedCustomerKey) || null;
  }, [selectedCustomerKey, allCustomerGroups]);

  // If the customer's last order was deleted, gracefully return to the outer list
  useEffect(() => {
    if (selectedCustomerKey && !selectedCustomer) {
      setSelectedCustomerKey(null);
    }
  }, [selectedCustomerKey, selectedCustomer]);

  const handleExportCsv = () => {
    const csv = `\uFEFF${debtsToCsv(filteredDebts)}`;
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `ship-tong-hop-${todayIso}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const renderChildOrderCard = (debt: DebtRecord) => {
    const remaining = computeRemaining(debt);
    const overdue = isDebtOverdue(debt, todayIso);
    const daysLate = overdue ? getDaysOverdue(debt.dueDate, todayIso) : 0;
    const isExpanded = expandedPaymentId === debt.id;
    const isConfirmingDelete = confirmDeleteId === debt.id;
    const uniqueLabel = debt.trackingCode
      ? `${debt.customerName} (${debt.trackingCode})`
      : debt.customerName;
    const itemPhoto = debt.hasItemPhoto ? photos[debt.id] : '';

    return (
      <article
        key={debt.id}
        className="rounded-2xl border border-line bg-surface p-4 sm:p-5 transition-colors hover:bg-canvas/25"
      >
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2.5">
          {/* Left info + optional item photo */}
          <div className="flex items-start gap-3 min-w-0 flex-1">
            {itemPhoto && (
              <button
                type="button"
                onClick={() =>
                  setPreviewPhoto({
                    src: itemPhoto,
                    title: debt.itemName || debt.trackingCode || debt.customerName,
                    subtitle: [debt.customerName, debt.trackingCode].filter(Boolean).join(' · '),
                  })
                }
                aria-label={`Xem ảnh mặt hàng của ${uniqueLabel}`}
                className="h-16 w-16 rounded-xl overflow-hidden border border-line bg-canvas shrink-0 cursor-pointer hover:opacity-90 transition-opacity"
              >
                <img
                  src={itemPhoto}
                  alt={debt.itemName || `Ảnh đơn ${debt.trackingCode || debt.customerName}`}
                  className="h-full w-full object-cover"
                />
              </button>
            )}

            <div className="min-w-0 flex-1">
              {debt.itemName ? (
                <p className="flex items-center gap-1.5 text-sm font-bold text-ink">
                  <Package className="h-4 w-4 text-brand shrink-0" />
                  <span className="truncate">{debt.itemName}</span>
                </p>
              ) : (
                <p className="flex items-center gap-1.5 text-sm font-bold text-ink">
                  <Package className="h-4 w-4 text-ink-muted shrink-0" />
                  <span className="truncate">Đơn hàng lẻ</span>
                </p>
              )}

              <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs text-ink-secondary">
                <span className="whitespace-nowrap">{DEBT_TYPE_LABELS[debt.debtType]}</span>
                {debt.trackingCode && (
                  <span className="whitespace-nowrap font-mono text-ink-secondary tabular-nums">
                    {debt.trackingCode}
                  </span>
                )}
                <span
                  className={`whitespace-nowrap ${
                    debt.status === 'paid'
                      ? 'font-semibold text-ok'
                      : overdue
                        ? 'font-semibold text-danger'
                        : debt.status === 'partial'
                          ? 'font-semibold text-warn'
                          : 'font-medium text-ink-secondary'
                  }`}
                >
                  {debt.status === 'paid'
                    ? DEBT_STATUS_LABELS.paid
                    : overdue
                      ? `Quá hạn ${daysLate} ngày`
                      : DEBT_STATUS_LABELS[debt.status]}
                </span>
                {debt.dueDate && debt.status !== 'paid' && (
                  <span className="whitespace-nowrap font-mono tabular-nums text-ink-muted">
                    Hẹn {formatDateVi(debt.dueDate)}
                  </span>
                )}
              </div>

              {debt.note && (
                <p className="mt-1.5 text-xs text-ink-muted line-clamp-2">{debt.note}</p>
              )}
            </div>
          </div>

          {/* Right Amount */}
          <div className="sm:text-right shrink-0">
            <div className="flex items-center justify-between gap-2 sm:block">
              <p
                className={`font-mono text-lg sm:text-xl font-bold tracking-tight tabular-nums ${
                  debt.status === 'paid' ? 'text-ok' : 'text-brand'
                }`}
              >
                {debt.status === 'paid'
                  ? formatVnd(debt.amount)
                  : formatVnd(remaining)}
              </p>
              {(debt.payments?.length ?? 0) > 0 && (
                <button
                  type="button"
                  onClick={() => setExpandedPaymentId(isExpanded ? null : debt.id)}
                  aria-expanded={isExpanded}
                  className="sm:hidden inline-flex h-7 items-center gap-1 rounded-lg bg-surface-muted px-2.5 text-[11px] font-medium text-ink-secondary hover:text-ink whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Lịch sử ({debt.payments?.length})
                  {isExpanded ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
                </button>
              )}
            </div>
            {debt.status !== 'paid' && debt.paidAmount > 0 && (
              <p className="mt-0.5 font-mono text-xs text-ink-secondary tabular-nums">
                Đã thu {formatVnd(debt.paidAmount)} / {formatVnd(debt.amount)}
              </p>
            )}
            {debt.status === 'paid' && (
              <p className="mt-0.5 text-xs text-ok">Hoàn tất</p>
            )}
          </div>
        </div>

        {/* Single-line action row */}
        <div className="mt-3.5 flex items-center justify-between gap-2 pt-3 border-t border-line/70">
          <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
            {debt.status !== 'paid' ? (
              <>
                <button
                  type="button"
                  onClick={() =>
                    onCollect({
                      kind: 'single',
                      customerName: debt.customerName,
                      customerPhone: debt.customerPhone,
                      debts: [debt],
                    })
                  }
                  aria-label={`Thu tiền ${uniqueLabel}`}
                  className="h-9 sm:h-10 inline-flex items-center gap-1.5 rounded-xl bg-brand px-3 sm:px-3.5 text-xs font-semibold text-white hover:bg-brand-hover transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Wallet className="h-3.5 w-3.5 shrink-0" />
                  Thu tiền
                </button>

                <button
                  type="button"
                  onClick={() =>
                    onRemindZalo({
                      customerName: debt.customerName,
                      customerPhone: debt.customerPhone,
                      remainingAmount: remaining,
                      debts: [debt],
                      dueDate: debt.dueDate,
                    })
                  }
                  aria-label={`Nhắc Zalo ${uniqueLabel}`}
                  className="h-9 sm:h-10 inline-flex items-center gap-1.5 rounded-xl border border-line bg-surface px-2.5 sm:px-3.5 text-xs font-semibold text-zalo hover:bg-canvas transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <MessageCircle className="h-3.5 w-3.5 shrink-0" />
                  Nhắc Zalo
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => onReopen(debt)}
                aria-label={`Mở lại khoản nợ ${uniqueLabel}`}
                className="h-9 sm:h-10 inline-flex items-center gap-1.5 rounded-xl border border-line bg-surface px-3 text-xs font-semibold text-ink-secondary hover:text-ink transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Mở lại
              </button>
            )}

            {(debt.payments?.length ?? 0) > 0 && (
              <button
                type="button"
                onClick={() => setExpandedPaymentId(isExpanded ? null : debt.id)}
                aria-expanded={isExpanded}
                className="hidden sm:inline-flex h-10 items-center gap-1 rounded-xl px-2 text-xs font-medium text-ink-secondary hover:text-ink hover:bg-surface-muted transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Lịch sử ({debt.payments?.length})
                {isExpanded ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
              </button>
            )}
          </div>

          <div className="flex items-center gap-0.5 sm:gap-1 shrink-0">
            {debt.status !== 'paid' && (
              <button
                type="button"
                onClick={() => onEdit(debt)}
                aria-label={`Sửa khoản nợ ${uniqueLabel}`}
                className="flex h-9 w-9 sm:h-10 sm:w-10 items-center justify-center rounded-xl text-ink-secondary hover:bg-surface-muted hover:text-ink transition-colors cursor-pointer"
              >
                <Pencil className="h-4 w-4" />
              </button>
            )}

            {isConfirmingDelete ? (
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => {
                    onDelete(debt);
                    setConfirmDeleteId(null);
                  }}
                  className="h-9 rounded-lg bg-danger px-2.5 text-xs font-semibold text-white hover:opacity-90 whitespace-nowrap cursor-pointer"
                >
                  Xóa
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDeleteId(null)}
                  className="h-9 rounded-lg px-2 text-xs font-medium text-ink-secondary hover:bg-surface-muted whitespace-nowrap cursor-pointer"
                >
                  Hủy
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmDeleteId(debt.id)}
                aria-label={`Xóa khoản nợ ${uniqueLabel}`}
                className="flex h-9 w-9 sm:h-10 sm:w-10 items-center justify-center rounded-xl text-ink-secondary hover:bg-danger-soft hover:text-danger transition-colors cursor-pointer"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>

        {/* Expandable Payment History */}
        {isExpanded && (debt.payments?.length ?? 0) > 0 && (
          <div className="mt-3 rounded-xl bg-canvas border border-line/70 p-3 space-y-2">
            <p className="text-xs font-semibold text-ink-secondary">Lịch sử trả tiền</p>
            {debt.payments?.map((p) => (
              <div key={p.id} className="flex items-center justify-between gap-2 text-xs">
                <div className="text-ink-secondary min-w-0 truncate">
                  <span className="font-mono tabular-nums">{formatDateVi(p.createdAt)}</span>
                  <span aria-hidden="true"> · </span>
                  <span>{p.method === 'transfer' ? 'Chuyển khoản' : 'Tiền mặt'}</span>
                  {p.note && (
                    <>
                      <span aria-hidden="true"> · </span>
                      <span>{p.note}</span>
                    </>
                  )}
                </div>
                <span className="font-mono font-semibold text-ok tabular-nums shrink-0">
                  +{formatVnd(p.amount)}
                </span>
              </div>
            ))}
          </div>
        )}
      </article>
    );
  };

  const renderSheet = (
    title: string,
    items: { id: string; label: string; active?: boolean; danger?: boolean; onPick: () => void }[],
  ) => (
    <div
      className="fixed inset-0 z-[60] flex items-end justify-center bg-black/50"
      onClick={(e) => {
        if (e.target === e.currentTarget) setSheet(null);
      }}
    >
      <div className="w-full max-w-md rounded-t-3xl bg-surface p-4 pb-8 space-y-1.5">
        <p className="px-2 pb-2 text-sm font-extrabold text-ink">{title}</p>
        {items.map((it) => (
          <button
            key={it.id}
            type="button"
            onClick={() => {
              setSheet(null);
              it.onPick();
            }}
            className={`w-full rounded-xl px-4 py-3 text-left text-sm font-semibold cursor-pointer ${
              it.active ? 'bg-brand/10 text-brand' : it.danger ? 'text-danger' : 'text-ink hover:bg-canvas'
            }`}
          >
            {it.label}
          </button>
        ))}
      </div>
    </div>
  );

  const renderLightbox = () =>
    previewPhoto && (
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Ảnh mặt hàng"
        onClick={(e) => {
          if (e.target === e.currentTarget) setPreviewPhoto(null);
        }}
        className="fixed inset-0 z-[70] flex items-center justify-center bg-black/80 p-4 backdrop-blur-xs"
      >
        <div className="w-full max-w-md rounded-3xl bg-surface p-4 shadow-2xl border border-line">
          <div className="flex items-center justify-between gap-2 mb-3">
            <div className="min-w-0">
              <h3 className="text-sm font-bold text-ink truncate">{previewPhoto.title}</h3>
              {previewPhoto.subtitle && (
                <p className="text-xs text-ink-secondary truncate">{previewPhoto.subtitle}</p>
              )}
            </div>
            <button
              type="button"
              onClick={() => setPreviewPhoto(null)}
              aria-label="Đóng ảnh mặt hàng"
              className="flex h-9 w-9 items-center justify-center rounded-full text-ink-secondary hover:bg-surface-muted hover:text-ink shrink-0 cursor-pointer"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
          <img
            src={previewPhoto.src}
            alt={previewPhoto.title}
            className="w-full max-h-[68vh] rounded-2xl object-contain bg-canvas"
          />
        </div>
      </div>
    );

  // Dedicated Customer Detail Tab
  if (selectedCustomer) {
    const activeGroupDebts = selectedCustomer.debts.filter((d) => d.status !== 'paid');
    const allPaid = activeGroupDebts.length === 0;
    const telLink = buildTelLink(selectedCustomer.customerPhone);
    const timeline = buildTimeline(selectedCustomer.debts);
    const color = avatarColor(selectedCustomer.customerName);
    const days: { header: string; items: TimelineItem[] }[] = [];
    for (const it of timeline) {
      const h = dayHeader(it.ms);
      const last = days[days.length - 1];
      if (last && last.header === h) last.items.push(it);
      else days.push({ header: h, items: [it] });
    }

    return (
      <div className="space-y-4 pb-28">
        <button
          type="button"
          onClick={() => {
            setSelectedCustomerKey(null);
            setExpandedPaymentId(null);
            setConfirmDeleteId(null);
            setSheet(null);
          }}
          className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-line bg-surface px-3.5 text-sm font-semibold text-ink hover:bg-surface-muted transition-colors cursor-pointer"
        >
          <ArrowLeft className="h-4 w-4 shrink-0" />
          Quay lại sổ nợ
        </button>

        <section
          aria-label={`Tổng quan công nợ của ${selectedCustomer.customerName}`}
          className="rounded-3xl border border-line bg-surface overflow-hidden"
        >
          <div className="flex items-center gap-3 p-4">
            <div
              className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full text-xl font-bold text-white"
              style={{ background: color }}
            >
              {selectedCustomer.customerName.trim().charAt(0).toUpperCase()}
            </div>
            <div className="min-w-0 flex-1">
              <h2 className="text-xl font-extrabold text-ink truncate">{selectedCustomer.customerName}</h2>
              <p className="mt-0.5 text-xs text-ink-secondary">
                {selectedCustomer.customerPhone || 'Chưa có số điện thoại'}
              </p>
              <p className="text-xs text-ink-muted truncate">{selectedCustomer.address || 'Chưa có địa chỉ'}</p>
            </div>
          </div>
          <div className="border-t border-line px-4 py-5 text-center">
            <p className="text-[11px] font-bold uppercase tracking-wide text-brand">Tổng công nợ</p>
            <p className={`mt-1 font-mono text-4xl font-extrabold tabular-nums ${allPaid ? 'text-ok' : 'text-brand'}`}>
              {formatVnd(selectedCustomer.totalRemaining)}
            </p>
            <div className="mt-3 flex flex-wrap justify-center gap-2 text-xs font-bold">
              <span className={`rounded-full px-3 py-1 ${allPaid ? 'bg-ok-soft text-ok' : 'bg-danger-soft text-danger'}`}>
                {allPaid ? 'Đã thanh toán' : `Còn ${activeGroupDebts.length} đơn nợ`}
              </span>
              <span className="rounded-full bg-canvas px-3 py-1 text-ink-secondary">
                {selectedCustomer.totalOrderCount} đơn
              </span>
              {selectedCustomer.overdueOrderCount > 0 && (
                <span className="rounded-full bg-danger-soft px-3 py-1 text-danger">
                  {selectedCustomer.overdueOrderCount} quá hạn
                </span>
              )}
            </div>
          </div>
          <div className="grid grid-cols-2 gap-y-3 border-t border-line bg-canvas/50 p-4 text-sm">
            <div>
              <p className="text-ink-secondary">Tổng nợ gốc</p>
              <p className="text-lg font-extrabold text-ink">{formatCompactVnd(selectedCustomer.totalDebt)}</p>
            </div>
            <div className="text-right">
              <p className="text-ink-secondary">Đã thanh toán</p>
              <p className="text-lg font-extrabold text-ok">{formatCompactVnd(selectedCustomer.totalPaid)}</p>
            </div>
            <div>
              <p className="text-ink-secondary">Dư nợ hiện tại</p>
              <p className="text-lg font-extrabold text-brand">{formatCompactVnd(selectedCustomer.totalRemaining)}</p>
            </div>
            <div className="text-right">
              <p className="text-ink-secondary">Số giao dịch</p>
              <p className="text-lg font-extrabold text-ink">{timeline.length}</p>
            </div>
          </div>
        </section>

        <h3 className="px-1 text-lg font-extrabold text-ink">Lịch sử giao dịch</h3>
        {days.map((day) => (
          <div key={day.header} className="space-y-2">
            <p className="px-1 text-xs font-semibold text-ink-secondary">{day.header}</p>
            {day.items.map((it) => (
              <div key={it.key} className="rounded-2xl border border-line bg-surface p-4 flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-base font-extrabold text-ink truncate">{it.title}</p>
                  <p className="text-xs text-ink-secondary">{timeLabel(it.ms)}</p>
                  {it.dueDate && <p className="mt-1 text-xs text-ink-muted">Hẹn trả: {formatDateVi(it.dueDate)}</p>}
                </div>
                <div className="text-right shrink-0">
                  <p className={`font-mono text-lg font-extrabold tabular-nums ${it.kind === 'pay' ? 'text-ok' : 'text-danger'}`}>
                    {it.kind === 'pay' ? '+' : '-'}{formatVnd(it.amount)}
                  </p>
                  <p className="text-xs text-ink-secondary">Dư nợ: {formatVnd(it.balance)}</p>
                  <span className={`mt-1 inline-block rounded-lg px-2.5 py-0.5 text-[11px] font-bold ${it.kind === 'pay' ? 'bg-ok-soft text-ok' : 'bg-danger-soft text-danger'}`}>
                    {it.kind === 'pay' ? 'ĐÃ TRẢ' : 'NỢ'}
                  </span>
                </div>
              </div>
            ))}
          </div>
        ))}

        <div className="space-y-3 pt-2">
          <p className="text-xs font-bold uppercase tracking-wide text-ink-muted px-1">
            Quản lý từng đơn ({selectedCustomer.debts.length})
          </p>
          {selectedCustomer.debts.map((debt) => renderChildOrderCard(debt))}
        </div>

        <div className="sticky bottom-20 lg:bottom-4 z-30 flex items-center gap-2 rounded-2xl bg-surface/95 p-2 shadow-lg ring-1 ring-line backdrop-blur">
          <button
            type="button"
            onClick={() =>
              onAddForCustomer({
                customerName: selectedCustomer.customerName,
                customerPhone: selectedCustomer.customerPhone,
                address: selectedCustomer.address,
              })
            }
            className="h-11 flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-brand text-sm font-bold text-white cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            Thêm nợ
          </button>
          <button
            type="button"
            disabled={allPaid}
            onClick={() =>
              onCollect({
                kind: activeGroupDebts.length > 1 ? 'group' : 'single',
                customerName: selectedCustomer.customerName,
                customerPhone: selectedCustomer.customerPhone,
                debts: activeGroupDebts,
              })
            }
            className="h-11 flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-ok text-sm font-bold text-white disabled:opacity-40 cursor-pointer"
          >
            <Wallet className="h-4 w-4" />
            Trả nợ
          </button>
          <button
            type="button"
            onClick={() => setSheet('detailMore')}
            aria-label="Thêm"
            className="h-11 w-11 shrink-0 inline-flex items-center justify-center rounded-xl bg-surface-muted text-ink cursor-pointer"
          >
            <MoreHorizontal className="h-5 w-5" />
          </button>
        </div>

        {sheet === 'detailMore' &&
          renderSheet(selectedCustomer.customerName, [
            {
              id: 'zalo',
              label: 'Nhắc nợ qua Zalo',
              onPick: () =>
                onRemindZalo({
                  customerName: selectedCustomer.customerName,
                  customerPhone: selectedCustomer.customerPhone,
                  remainingAmount: selectedCustomer.totalRemaining,
                  debts: activeGroupDebts.length > 0 ? activeGroupDebts : selectedCustomer.debts,
                  dueDate: selectedCustomer.nearestDueDate,
                }),
            },
            ...(telLink
              ? [{ id: 'call', label: 'Gọi điện', onPick: () => { window.location.href = telLink; } }]
              : []),
          ])}

        {renderLightbox()}
      </div>
    );
  }

  // Outer Ledger List: clean customer summary rows ONLY (total amount + order count)
  return (
    <div className="space-y-6">
      <DeliveryRateCard />
      {/* KPI Summary Grid */}
      <section aria-label="Tổng quan công nợ" className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="rounded-2xl bg-surface border border-line p-4 sm:p-5">
          <p className="text-xs font-medium text-ink-secondary">Tổng còn phải thu</p>
          <p className="mt-2 font-mono text-xl sm:text-2xl font-bold text-brand tabular-nums">
            {formatVnd(stats.totalOutstanding)}
          </p>
        </div>

        <div className="rounded-2xl bg-surface border border-line p-4 sm:p-5">
          <p className="text-xs font-medium text-ink-secondary">
            Quá hạn ({stats.overdueCount} đơn)
          </p>
          <p className="mt-2 font-mono text-xl sm:text-2xl font-bold text-warn tabular-nums">
            {formatVnd(stats.totalOverdue)}
          </p>
        </div>

        <div className="rounded-2xl bg-surface border border-line p-4 sm:p-5">
          <p className="text-xs font-medium text-ink-secondary">Khách đang nợ</p>
          <p className="mt-2 font-mono text-xl sm:text-2xl font-bold text-ink tabular-nums">
            {stats.activeCustomerCount} khách
          </p>
        </div>

        <div className="rounded-2xl bg-surface border border-line p-4 sm:p-5">
          <p className="text-xs font-medium text-ink-secondary">Đã thu về sổ</p>
          <p className="mt-2 font-mono text-xl sm:text-2xl font-bold text-ok tabular-nums">
            {formatVnd(stats.totalCollected)}
          </p>
        </div>
      </section>

      <div className="relative">
        <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-ink-muted" />
        <label htmlFor="ledger-search" className="sr-only">
          Tìm kiếm khách hàng, số điện thoại hoặc mã đơn
        </label>
        <input
          id="ledger-search"
          type="search"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Tìm khách, tên đơn, SĐT, mã đơn"
          className="w-full h-11 rounded-xl border border-line bg-surface pl-10 pr-4 text-sm text-ink placeholder:text-ink-muted focus:border-brand focus:outline-none"
        />
      </div>

      {/* Compact Customer Summary List */}
      {groupedCustomers.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-line bg-surface px-6 py-14 text-center">
          <p className="text-base font-semibold text-ink">
            {debts.length === 0
              ? 'Sổ nợ đang trống'
              : 'Không tìm thấy khoản nợ phù hợp'}
          </p>
          <p className="mt-1.5 text-sm text-ink-secondary">
            {debts.length === 0
              ? 'Bấm nút bên dưới để ghi lại khoản nợ đầu tiên của khách hàng.'
              : 'Thử đổi bộ lọc trạng thái hoặc từ khóa tìm kiếm khác.'}
          </p>
          {debts.length === 0 && (
            <button
              type="button"
              onClick={onAddNew}
              className="mt-5 inline-flex h-11 items-center gap-2 rounded-xl bg-brand px-5 text-sm font-semibold text-white hover:bg-brand-hover transition-colors cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              Ghi nợ đầu tiên
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-3 pb-28">
          {sortedCustomers.map((group) => {
            const allPaid = group.activeOrderCount === 0;
            const color = avatarColor(group.customerName);
            const last = lastActivityMs(group.debts);
            return (
              <button
                key={group.key}
                type="button"
                onClick={() => {
                  setSelectedCustomerKey(group.key);
                  setExpandedPaymentId(null);
                  setConfirmDeleteId(null);
                }}
                aria-label={`Xem chi tiết ${group.totalOrderCount} đơn của ${group.customerName}`}
                className="w-full overflow-hidden rounded-3xl border border-line bg-surface text-left shadow-xs transition-colors active:bg-canvas cursor-pointer"
              >
                <div className="flex items-center gap-3 p-4">
                  <div
                    className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full p-1"
                    style={{ boxShadow: `0 0 0 3px ${allPaid ? '#22c55e' : '#d1d5db'}` }}
                  >
                    <div
                      className="flex h-full w-full items-center justify-center rounded-full text-lg font-bold text-white"
                      style={{ background: color }}
                    >
                      {group.customerName.trim().charAt(0).toUpperCase()}
                    </div>
                  </div>
                  <div className="min-w-0 flex-1">
                    <h3 className="line-clamp-2 break-words text-base font-extrabold leading-tight text-ink">{group.customerName}</h3>
                    <p className="mt-0.5 truncate text-xs text-ink-secondary">
                      {group.customerPhone || (group.totalOrderCount >= 3 ? 'Khách quen' : 'Khách mới')}
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className={`font-mono text-base font-extrabold tabular-nums whitespace-nowrap ${allPaid ? 'text-ok' : 'text-brand'}`}>
                      {formatVnd(group.totalRemaining)}
                    </p>
                    <p className={`text-[11px] font-bold ${allPaid ? 'text-ok' : group.overdueOrderCount > 0 ? 'text-danger' : 'text-brand'}`}>
                      {allPaid ? 'ĐÃ THANH TOÁN' : group.overdueOrderCount > 0 ? `${group.overdueOrderCount} QUÁ HẠN` : daysAgoLabel(last)}
                    </p>
                  </div>
                  <ChevronRight className="h-5 w-5 text-ink-muted shrink-0" />
                </div>
                <div className="grid grid-cols-2 gap-y-1 border-t border-line bg-canvas/50 px-4 py-3 text-sm">
                  <p className="text-ink-secondary">Nợ gốc: <b className="text-ink">{formatCompactVnd(group.totalDebt)}</b></p>
                  <p className="text-right text-ok">Đã trả: <b>{formatCompactVnd(group.totalPaid)}</b></p>
                  <p className="text-ink-secondary">Đơn: <b className="text-ink">{group.totalOrderCount}</b></p>
                  <p className="text-right text-brand">Dư nợ: <b>{formatCompactVnd(group.totalRemaining)}</b></p>
                </div>
              </button>
            );
          })}
        </div>
      )}

      <div className="sticky bottom-20 lg:bottom-4 z-30 flex items-center gap-2 rounded-2xl bg-surface/95 p-2 shadow-lg ring-1 ring-line backdrop-blur">
        <button
          type="button"
          onClick={() => setSheet('sort')}
          className="h-11 flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-indigo-500 text-sm font-bold text-white cursor-pointer"
        >
          <ArrowUpDown className="h-4 w-4" />
          Sắp xếp
        </button>
        <button
          type="button"
          onClick={() => setSheet('filter')}
          className="h-11 flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-brand text-sm font-bold text-white cursor-pointer"
        >
          <SlidersHorizontal className="h-4 w-4" />
          {FILTER_TABS.find((t) => t.id === filter)?.label || 'Bộ lọc'}
        </button>
        <button
          type="button"
          onClick={onOpenAssistant}
          className="h-11 flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-ok text-sm font-bold text-white cursor-pointer"
        >
          <Sparkles className="h-4 w-4" />
          Trợ lý
        </button>
        <button
          type="button"
          onClick={() => setSheet('more')}
          aria-label="Thêm"
          className="h-11 w-11 shrink-0 inline-flex items-center justify-center rounded-xl bg-surface-muted text-ink cursor-pointer"
        >
          <MoreHorizontal className="h-5 w-5" />
        </button>
      </div>

      {sheet === 'sort' &&
        renderSheet(
          'Sắp xếp khách hàng',
          SORT_OPTIONS.map((o) => ({ id: o.id, label: o.label, active: sortMode === o.id, onPick: () => setSortMode(o.id) })),
        )}
      {sheet === 'filter' &&
        renderSheet(
          'Lọc khoản nợ',
          FILTER_TABS.map((t) => ({ id: t.id, label: t.label, active: filter === t.id, onPick: () => setFilter(t.id) })),
        )}
      {sheet === 'more' &&
        renderSheet('Thao tác', [
          { id: 'add', label: 'Ghi nợ mới', onPick: onAddNew },
          { id: 'csv', label: 'Xuất file CSV', onPick: handleExportCsv },
        ])}

      {renderLightbox()}
    </div>
  );
}

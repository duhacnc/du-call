import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Download,
  MessageCircle,
  Package,
  Pencil,
  Phone,
  Plus,
  RotateCcw,
  Search,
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
import type { PaymentTarget } from './PaymentModal';
import type { ZaloReminderTarget } from './ZaloReminderModal';

interface LedgerViewProps {
  debts: DebtRecord[];
  onAddNew: () => void;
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

export function LedgerView({
  debts,
  onAddNew,
  onEdit,
  onCollect,
  onReopen,
  onDelete,
  onRemindZalo,
}: LedgerViewProps) {
  const [filter, setFilter] = useState<DebtFilter>('active');
  const [searchQuery, setSearchQuery] = useState('');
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

  // Dedicated Customer Detail Tab (shows all child orders for the tapped customer)
  if (selectedCustomer) {
    const activeGroupDebts = selectedCustomer.debts.filter((d) => d.status !== 'paid');
    const allPaid = activeGroupDebts.length === 0;
    const telLink = buildTelLink(selectedCustomer.customerPhone);

    return (
      <div className="space-y-4">
        <button
          type="button"
          onClick={() => {
            setSelectedCustomerKey(null);
            setExpandedPaymentId(null);
            setConfirmDeleteId(null);
          }}
          className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-line bg-surface px-3.5 text-sm font-semibold text-ink hover:bg-surface-muted transition-colors cursor-pointer"
        >
          <ArrowLeft className="h-4 w-4 shrink-0" />
          Quay lại sổ nợ
        </button>

        {/* Customer Summary Header */}
        <section
          aria-label={`Tổng quan công nợ của ${selectedCustomer.customerName}`}
          className="rounded-2xl border border-line bg-surface p-4 sm:p-5 space-y-4"
        >
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                <h2 className="text-lg font-bold text-ink truncate">
                  {selectedCustomer.customerName}
                </h2>
                {selectedCustomer.customerPhone && (
                  <span className="font-mono text-xs font-medium text-ink-secondary tabular-nums">
                    {selectedCustomer.customerPhone}
                  </span>
                )}
              </div>
              <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs">
                <span className="font-semibold text-ink-secondary">
                  {selectedCustomer.totalOrderCount} đơn hàng
                </span>
                {selectedCustomer.overdueOrderCount > 0 && (
                  <span className="font-semibold text-danger">
                    {selectedCustomer.overdueOrderCount} đơn quá hạn
                  </span>
                )}
                {allPaid && (
                  <span className="font-semibold text-ok">Đã thanh toán hết</span>
                )}
              </div>
              {selectedCustomer.address && (
                <p className="mt-1 text-xs text-ink-muted">{selectedCustomer.address}</p>
              )}
            </div>

            <div className="sm:text-right shrink-0">
              <p className="text-xs font-medium text-ink-muted">
                {allPaid ? 'Tổng đã thanh toán' : 'Tổng còn nợ'}
              </p>
              <p
                className={`font-mono text-2xl font-bold tracking-tight tabular-nums ${
                  allPaid ? 'text-ok' : 'text-brand'
                }`}
              >
                {allPaid
                  ? formatVnd(selectedCustomer.totalDebt)
                  : formatVnd(selectedCustomer.totalRemaining)}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-line/70">
            {activeGroupDebts.length > 0 && (
              <button
                type="button"
                onClick={() =>
                  onCollect({
                    kind: activeGroupDebts.length > 1 ? 'group' : 'single',
                    customerName: selectedCustomer.customerName,
                    customerPhone: selectedCustomer.customerPhone,
                    debts: activeGroupDebts,
                  })
                }
                className="h-10 inline-flex items-center gap-1.5 rounded-xl bg-ok px-4 text-xs sm:text-sm font-semibold text-white hover:opacity-95 whitespace-nowrap cursor-pointer"
              >
                <Wallet className="h-4 w-4 shrink-0" />
                {activeGroupDebts.length > 1
                  ? `Trả gộp (${activeGroupDebts.length} đơn)`
                  : 'Thu tiền'}
              </button>
            )}

            <button
              type="button"
              onClick={() =>
                onRemindZalo({
                  customerName: selectedCustomer.customerName,
                  customerPhone: selectedCustomer.customerPhone,
                  remainingAmount: selectedCustomer.totalRemaining,
                  debts: activeGroupDebts.length > 0 ? activeGroupDebts : selectedCustomer.debts,
                  dueDate: selectedCustomer.nearestDueDate,
                })
              }
              className="h-10 inline-flex items-center gap-1.5 rounded-xl border border-line bg-surface px-3.5 text-xs sm:text-sm font-semibold text-zalo hover:bg-canvas whitespace-nowrap cursor-pointer"
            >
              <MessageCircle className="h-4 w-4 shrink-0" />
              Nhắc Zalo
            </button>

            {telLink && (
              <a
                href={telLink}
                aria-label={`Gọi ${selectedCustomer.customerName}`}
                className="h-10 inline-flex items-center gap-1.5 rounded-xl border border-line bg-surface px-3 text-xs sm:text-sm font-semibold text-ink-secondary hover:text-ink hover:bg-canvas whitespace-nowrap"
              >
                <Phone className="h-4 w-4 shrink-0" />
                Gọi
              </a>
            )}
          </div>
        </section>

        {/* Child Orders List */}
        <div className="space-y-3">
          <p className="text-xs font-bold uppercase tracking-wide text-ink-muted px-1">
            Danh sách đơn hàng ({selectedCustomer.debts.length})
          </p>
          {selectedCustomer.debts.map((debt) => renderChildOrderCard(debt))}
        </div>

        {renderLightbox()}
      </div>
    );
  }

  // Outer Ledger List: clean customer summary rows ONLY (total amount + order count)
  return (
    <div className="space-y-6">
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

      {/* Toolbar: Search + Segmented Filter + Export */}
      <div className="flex flex-col md:flex-row md:items-center gap-3">
        <div className="relative flex-1">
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

        <div className="flex items-center gap-2 overflow-x-auto">
          <div
            role="tablist"
            aria-label="Lọc trạng thái khoản nợ"
            className="inline-flex items-center gap-1 rounded-xl bg-surface-muted p-1 shrink-0"
          >
            {FILTER_TABS.map((tab) => {
              const active = filter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setFilter(tab.id)}
                  className={`h-9 rounded-lg px-3 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    active
                      ? 'bg-surface text-ink shadow-xs'
                      : 'text-ink-secondary hover:text-ink'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={handleExportCsv}
            disabled={filteredDebts.length === 0}
            className="h-11 inline-flex items-center gap-1.5 rounded-xl border border-line bg-surface px-3.5 text-xs font-semibold text-ink-secondary hover:text-ink hover:bg-surface-muted disabled:opacity-40 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
          >
            <Download className="h-4 w-4" />
            <span className="hidden sm:inline">Xuất CSV</span>
          </button>
        </div>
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
        <div className="rounded-2xl border border-line bg-surface divide-y divide-line overflow-hidden">
          {groupedCustomers.map((group) => {
            const allPaid = group.activeOrderCount === 0;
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
                className="w-full p-4 sm:p-5 flex items-center justify-between gap-3 text-left transition-colors hover:bg-canvas/60 active:bg-canvas cursor-pointer"
              >
                <div className="min-w-0 flex-1">
                  <h3 className="text-base font-bold text-ink truncate">
                    {group.customerName}
                  </h3>
                  <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs">
                    {group.customerPhone && (
                      <span className="font-mono text-ink-secondary tabular-nums whitespace-nowrap">
                        {group.customerPhone}
                      </span>
                    )}
                    {group.overdueOrderCount > 0 && (
                      <span className="font-semibold text-danger whitespace-nowrap">
                        {group.overdueOrderCount} quá hạn
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <div className="text-right">
                    <p
                      className={`font-mono text-base sm:text-lg font-bold tracking-tight tabular-nums ${
                        allPaid ? 'text-ok' : 'text-brand'
                      }`}
                    >
                      {allPaid ? formatVnd(group.totalDebt) : formatVnd(group.totalRemaining)}
                    </p>
                    <p className="text-[11px] font-medium text-ink-muted whitespace-nowrap">
                      {allPaid ? 'Đã trả đủ' : `${group.totalOrderCount} đơn`}
                    </p>
                  </div>
                  <ChevronRight className="h-5 w-5 text-ink-muted shrink-0" />
                </div>
              </button>
            );
          })}
        </div>
      )}

      {renderLightbox()}
    </div>
  );
}

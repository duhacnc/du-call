import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  ChevronRight,
  Circle,
  Copy,
  MessageCircle,
  Phone,
  Plus,
  ScanLine,
  Trash2,
} from 'lucide-react';
import type { DeliveryZone, GroupedOrder } from '../types';
import { buildZaloLink } from '../utils/ledger';
import {
  buildZoneSummaries,
  formatCompactVnd,
  formatOrdersTrackingCodesForCopy,
  formatVietnameseHeaderDate,
  formatZoneStatusLine,
} from '../utils/orderGrouping';
import { ZoneEditorModal } from './ZoneEditorModal';
import { ImportOrdersModal } from './ImportOrdersModal';

interface OrderGroupingViewProps {
  zones: DeliveryZone[];
  orders: GroupedOrder[];
  onSaveZones: (nextZones: DeliveryZone[]) => void;
  onAddOrders: (newOrders: GroupedOrder[]) => void;
  onToggleOrderStatus: (order: GroupedOrder) => void;
  onMoveOrderZone: (orderId: string, nextZoneId: string) => void;
  onDeleteOrder: (order: GroupedOrder) => void;
  onClearTodayOrders: () => void;
  onPushToDebt: (order: GroupedOrder) => void;
  onNotify: (message: string) => void;
  incomingText?: string;
  onIncomingConsumed?: () => void;
}

export function OrderGroupingView({
  zones,
  orders,
  onSaveZones,
  onAddOrders,
  onToggleOrderStatus,
  onMoveOrderZone,
  onDeleteOrder,
  onClearTodayOrders,
  onPushToDebt,
  onNotify,
  incomingText,
  onIncomingConsumed,
}: OrderGroupingViewProps) {
  const [selectedZoneId, setSelectedZoneId] = useState<string | null>(null);
  const [zoneEditorOpen, setZoneEditorOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [seedText, setSeedText] = useState('');
  useEffect(() => {
    if (incomingText) {
      setSeedText(incomingText);
      setImportOpen(true);
      onIncomingConsumed?.();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [incomingText]);
  const [confirmClearToday, setConfirmClearToday] = useState(false);

  const {
    summaries,
    unassignedOrders,
    activeZoneId,
    totalPending,
    totalOrders,
    totalRemainingCod,
  } = useMemo(() => buildZoneSummaries(zones, orders), [zones, orders]);

  const orderCountsByZone = useMemo(() => {
    const map: Record<string, number> = {};
    for (const s of summaries) {
      map[s.zone.id] = s.totalCount;
    }
    return map;
  }, [summaries]);

  const selectedSummary = useMemo(() => {
    if (!selectedZoneId) return null;
    if (selectedZoneId === '__unassigned__') {
      const pending = unassignedOrders.filter((o) => o.status === 'pending').length;
      return {
        zone: {
          id: '__unassigned__',
          ownerId: 'local',
          code: '?',
          name: 'Chưa phân khu',
          keywords: [],
          sortOrder: 999,
          createdAt: '',
        },
        totalCount: unassignedOrders.length,
        pendingCount: pending,
        deliveredCount: unassignedOrders.length - pending,
        remainingCod: unassignedOrders
          .filter((o) => o.status === 'pending')
          .reduce((s, o) => s + o.codAmount, 0),
        totalCod: unassignedOrders.reduce((s, o) => s + o.codAmount, 0),
        isComplete: unassignedOrders.length > 0 && pending === 0,
        orders: unassignedOrders,
      };
    }
    return summaries.find((s) => s.zone.id === selectedZoneId) || null;
  }, [selectedZoneId, summaries, unassignedOrders]);

  const copyText = async (text: string, successMsg: string) => {
    if (!text) {
      onNotify('Chưa có mã vận đơn nào để sao chép.');
      return;
    }
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    }
    onNotify(successMsg);
  };

  // Dedicated zone detail tab/view when tapping a zone card
  if (selectedSummary) {
    const zoneCodesText = formatOrdersTrackingCodesForCopy(selectedSummary.orders);
    return (
      <div className="space-y-4">
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setSelectedZoneId(null)}
            className="h-10 inline-flex items-center gap-1.5 rounded-xl border border-line bg-surface px-3.5 text-sm font-semibold text-ink hover:bg-surface-muted cursor-pointer"
          >
            <ArrowLeft className="h-4 w-4 text-brand" />
            Quay lại Gom đơn
          </button>

          <button
            type="button"
            onClick={() => setImportOpen(true)}
            className="h-10 inline-flex items-center gap-1.5 rounded-xl bg-brand px-3.5 text-xs font-semibold text-white hover:bg-brand-hover whitespace-nowrap cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            Thêm đơn
          </button>
        </div>

        {/* Zone summary header card */}
        <section className="rounded-2xl border border-line bg-surface p-4 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-lg font-bold text-ink truncate">
              {selectedSummary.zone.name}
            </h2>
            <p className="text-xs text-ink-secondary tabular-nums mt-0.5">
              {formatZoneStatusLine(selectedSummary)}
            </p>
          </div>
          <div className="text-right shrink-0">
            <p className="font-mono text-lg font-bold text-ink tabular-nums">
              {selectedSummary.pendingCount}
              <span className="text-ink-muted font-normal">/{selectedSummary.totalCount}</span>
            </p>
            <button
              type="button"
              onClick={() =>
                void copyText(
                  zoneCodesText,
                  `Đã chép mã vận đơn khu ${selectedSummary.zone.name}.`,
                )
              }
              className="mt-0.5 inline-flex items-center gap-1 text-[11px] font-semibold text-brand hover:underline cursor-pointer"
            >
              <Copy className="h-3 w-3" />
              Chép mã khu
            </button>
          </div>
        </section>

        {/* Child orders inside selected zone */}
        {selectedSummary.orders.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-line bg-surface px-5 py-10 text-center">
            <p className="text-sm font-semibold text-ink">Khu này chưa có đơn nào</p>
            <p className="mt-1 text-xs text-ink-secondary">
              Quét ảnh chụp app thứ 3 hoặc dán danh sách đơn để tự gom vào khu {selectedSummary.zone.name}.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {selectedSummary.orders.map((order) => {
              const isDelivered = order.status === 'delivered';
              const zaloUrl = buildZaloLink(order.customerPhone);
              return (
                <article
                  key={order.id}
                  className={`rounded-2xl border bg-surface p-3.5 space-y-2.5 ${
                    isDelivered ? 'border-ok/35 bg-ok-soft/25' : 'border-line'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2.5">
                    <div className="flex items-start gap-2.5 min-w-0">
                      <button
                        type="button"
                        onClick={() => onToggleOrderStatus(order)}
                        aria-label={
                          isDelivered
                            ? `Đánh dấu chưa giao đơn ${order.trackingCode || order.customerName}`
                            : `Đánh dấu đã giao đơn ${order.trackingCode || order.customerName}`
                        }
                        className={`mt-0.5 shrink-0 cursor-pointer ${
                          isDelivered ? 'text-ok' : 'text-ink-muted hover:text-brand'
                        }`}
                      >
                        {isDelivered ? (
                          <CheckCircle2 className="h-6 w-6" />
                        ) : (
                          <Circle className="h-6 w-6" />
                        )}
                      </button>

                      <div className="min-w-0">
                        <p
                          className={`font-mono text-sm font-bold truncate ${
                            isDelivered ? 'text-ink-muted line-through' : 'text-ink'
                          }`}
                        >
                          {order.trackingCode || 'Đơn chưa có mã'}
                        </p>
                        <p className="text-xs font-semibold text-ink truncate">
                          {[order.customerName, order.customerPhone].filter(Boolean).join(' · ') || 'Khách lẻ'}
                        </p>
                        {order.address && (
                          <p className="text-xs text-ink-secondary leading-snug mt-0.5">
                            {order.address}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      <p
                        className={`font-mono text-sm font-bold tabular-nums ${
                          order.codAmount > 0 && !isDelivered ? 'text-brand' : 'text-ink-muted'
                        }`}
                      >
                        {order.codAmount > 0 ? formatCompactVnd(order.codAmount) : '0đ'}
                      </p>
                      <p className="text-[11px] font-medium text-ink-muted">
                        {isDelivered ? 'Đã giao' : 'Chưa giao'}
                      </p>
                    </div>
                  </div>

                  {/* Quick row actions */}
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-line/70">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {order.customerPhone && (
                        <a
                          href={`tel:${order.customerPhone.replace(/\D/g, '')}`}
                          aria-label={`Gọi ${order.customerName || order.customerPhone}`}
                          className="h-8 inline-flex items-center gap-1 rounded-lg border border-line bg-canvas px-2.5 text-xs font-semibold text-ink hover:bg-surface-muted"
                        >
                          <Phone className="h-3.5 w-3.5 text-ok" />
                          Gọi
                        </a>
                      )}
                      {zaloUrl && (
                        <a
                          href={zaloUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label={`Nhắn Zalo ${order.customerName || order.customerPhone}`}
                          className="h-8 inline-flex items-center gap-1 rounded-lg bg-zalo px-2.5 text-xs font-semibold text-white hover:opacity-92"
                        >
                          <MessageCircle className="h-3.5 w-3.5" />
                          Zalo
                        </a>
                      )}
                      {order.codAmount > 0 && (
                        <button
                          type="button"
                          onClick={() => onPushToDebt(order)}
                          className="h-8 inline-flex items-center gap-1 rounded-lg border border-brand/40 bg-brand-soft px-2.5 text-xs font-semibold text-brand hover:bg-brand hover:text-white cursor-pointer"
                        >
                          Ghi nợ
                        </button>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <select
                        aria-label={`Chuyển khu cho đơn ${order.trackingCode || order.customerName}`}
                        value={order.zoneId}
                        onChange={(e) => onMoveOrderZone(order.id, e.target.value)}
                        className="h-8 rounded-lg border border-line bg-canvas px-1.5 text-[11px] font-semibold text-ink-secondary focus:border-brand focus:outline-none"
                      >
                        {zones.map((z) => (
                          <option key={z.id} value={z.id}>
                            {z.name}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        onClick={() => onDeleteOrder(order)}
                        aria-label={`Xóa đơn ${order.trackingCode || order.customerName}`}
                        className="flex h-8 w-8 items-center justify-center rounded-lg text-ink-muted hover:bg-danger-soft hover:text-danger cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}

        <ImportOrdersModal
          open={importOpen}
          zones={zones}
          defaultZoneId={
            !selectedZoneId || selectedZoneId === '__unassigned__'
              ? zones[0]?.id || ''
              : selectedZoneId
          }
          onClose={() => setImportOpen(false)}
          onImportOrders={onAddOrders}
          initialText={seedText}
          onInitialConsumed={() => setSeedText('')}
        />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Top red Gom Đơn banner card matching the user's attached screenshot */}
      <section className="rounded-2xl bg-brand px-4 py-3.5 text-white flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 shadow-xs">
        <div className="min-w-0">
          <div className="flex items-center justify-between sm:justify-start gap-2.5">
            <h2 className="text-lg font-extrabold tracking-tight whitespace-nowrap">Gom Đơn</h2>
            <span className="font-mono text-xs text-white/90 tabular-nums whitespace-nowrap">
              {totalPending}/{totalOrders} đơn còn
            </span>
          </div>
          <p className="text-xs text-white/90 mt-0.5 tabular-nums truncate">
            {formatVietnameseHeaderDate()} · còn thu {formatCompactVnd(totalRemainingCod)}
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setImportOpen(true)}
            className="h-10 flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 rounded-xl bg-white px-3 text-xs font-bold text-brand hover:bg-white/92 whitespace-nowrap cursor-pointer"
          >
            <ScanLine className="h-3.5 w-3.5 shrink-0" />
            <span>Quét đơn app khác</span>
          </button>
          <button
            type="button"
            onClick={() => setZoneEditorOpen(true)}
            className="h-10 rounded-xl bg-white/18 border border-white/25 px-3.5 text-xs font-bold text-white hover:bg-white/25 whitespace-nowrap cursor-pointer"
          >
            Sửa khu
          </button>
        </div>
      </section>

      {/* Stacked area zone cards matching Screenshot 2 */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
        {summaries.map((summary) => {
          const isCurrentActive = activeZoneId === summary.zone.id;
          return (
            <button
              key={summary.zone.id}
              type="button"
              onClick={() => setSelectedZoneId(summary.zone.id)}
              className={`w-full rounded-2xl px-4 py-3.5 flex items-center justify-between gap-3 text-left transition-colors cursor-pointer ${
                isCurrentActive
                  ? 'border-2 border-brand bg-surface shadow-xs'
                  : summary.isComplete
                    ? 'border border-ok/40 bg-ok-soft/30 hover:bg-ok-soft/45'
                    : 'border border-line bg-surface hover:bg-canvas/60'
              }`}
            >
              <div className="min-w-0">
                <p className="text-base font-bold text-ink truncate">
                  {summary.zone.name}
                </p>
                <p
                  className={`text-xs leading-snug mt-0.5 tabular-nums ${
                    summary.isComplete ? 'font-medium text-ok' : 'text-ink-secondary'
                  }`}
                >
                  {formatZoneStatusLine(summary)}
                </p>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <span className="font-mono text-base tabular-nums">
                  <strong className="text-ink font-extrabold">{summary.pendingCount}</strong>
                  <span className="text-ink-muted"> / {summary.totalCount}</span>
                </span>
                <ChevronRight className="h-4.5 w-4.5 text-ink-muted" />
              </div>
            </button>
          );
        })}

        {unassignedOrders.length > 0 && (
          <button
            type="button"
            onClick={() => setSelectedZoneId('__unassigned__')}
            className="w-full rounded-2xl border border-dashed border-warn/60 bg-warn-soft/20 px-4 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-warn-soft/35 cursor-pointer"
          >
            <div className="min-w-0">
              <p className="text-base font-bold text-ink truncate">Chưa phân khu</p>
              <p className="text-xs text-ink-secondary mt-0.5">
                Bấm để xem và gán vào đúng khu vực
              </p>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <span className="font-mono text-base tabular-nums">
                <strong className="text-ink font-extrabold">
                  {unassignedOrders.filter((o) => o.status === 'pending').length}
                </strong>
                <span className="text-ink-muted"> / {unassignedOrders.length}</span>
              </span>
              <ChevronRight className="h-4.5 w-4.5 text-ink-muted" />
            </div>
          </button>
        )}
      </div>

      {/* Bottom dual actions matching Screenshot 2 */}
      <div className="grid grid-cols-2 gap-3 pt-1">
        <button
          type="button"
          onClick={() => {
            const text = formatOrdersTrackingCodesForCopy(orders);
            void copyText(text, `Đã chép ${orders.length} mã vận đơn trong ngày.`);
          }}
          className="h-12 rounded-2xl border border-line bg-surface text-sm font-bold text-ink hover:bg-surface-muted inline-flex items-center justify-center gap-2 cursor-pointer"
        >
          <Copy className="h-4 w-4 text-ink-secondary" />
          Chép tất cả mã
        </button>

        {confirmClearToday ? (
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => {
                onClearTodayOrders();
                setConfirmClearToday(false);
              }}
              className="h-12 rounded-2xl bg-danger text-xs font-bold text-white cursor-pointer"
            >
              Xác nhận xóa
            </button>
            <button
              type="button"
              onClick={() => setConfirmClearToday(false)}
              className="h-12 rounded-2xl border border-line bg-surface text-xs font-semibold text-ink-secondary cursor-pointer"
            >
              Hủy
            </button>
          </div>
        ) : (
          <button
            type="button"
            disabled={orders.length === 0}
            onClick={() => setConfirmClearToday(true)}
            className="h-12 rounded-2xl border border-line bg-surface text-sm font-bold text-brand hover:bg-danger-soft disabled:opacity-45 cursor-pointer"
          >
            Xóa đơn hôm nay
          </button>
        )}
      </div>

      <ZoneEditorModal
        open={zoneEditorOpen}
        zones={zones}
        orderCountsByZone={orderCountsByZone}
        onClose={() => setZoneEditorOpen(false)}
        onSaveZones={onSaveZones}
      />

      <ImportOrdersModal
        open={importOpen}
        zones={zones}
        defaultZoneId={activeZoneId || zones[0]?.id || ''}
        onClose={() => setImportOpen(false)}
        onImportOrders={onAddOrders}
          initialText={seedText}
          onInitialConsumed={() => setSeedText('')}
      />
    </div>
  );
}

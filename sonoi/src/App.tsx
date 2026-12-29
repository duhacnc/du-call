import React, { useEffect, useMemo, useState } from 'react';
import {
  QrCode,
  Banknote,
  Calendar,
  CheckCircle2,
  Clock,
  History,
  Landmark,
  Layers,
  Maximize2,
  Mic,
  Minimize2,
  Plus,
  ReceiptText,
  Search,
  X,
} from 'lucide-react';
import { ActiveTab, DebtOrder, PaymentStatus, SettledDayRecord } from './types/ledger';
import {
  calculateDailySummary,
  formatDateVietnamese,
  formatVnd,
  getTodayDateKey,
  normalizeVietnameseSearch,
} from './utils/ledgerHelpers';
import { FloatingBubble } from './components/FloatingBubble';
import { SystemBubbleCard } from './components/SystemBubbleCard';
import { parseVietnameseVoiceNote } from './utils/voiceParser';
import { OrderListItem } from './components/OrderListItem';
import { BankReconcileView } from './components/BankReconcileView';
import { CashoutSummaryPanel } from './components/CashoutSummaryPanel';
import { OrderFormModal } from './components/OrderFormModal';
import { HistoryView } from './components/HistoryView';

const ORDERS_STORAGE_KEY = 'so-noi-shipper-orders-v2';
const SETTLED_STORAGE_KEY = 'so-noi-shipper-settled-v2';

type FilterStatus = 'all' | PaymentStatus;

export function App() {
  const todayKey = getTodayDateKey(0);

  const [orders, setOrders] = useState<DebtOrder[]>(() => {
    try {
      const saved = localStorage.getItem(ORDERS_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {
      // fallback to seed
    }
    return [];
  });

  const [settledDays, setSettledDays] = useState<Record<string, SettledDayRecord>>(() => {
    try {
      const saved = localStorage.getItem(SETTLED_STORAGE_KEY);
      if (saved) return JSON.parse(saved);
    } catch {
      // ignore
    }
    return {};
  });

  const [activeTab, setActiveTab] = useState<ActiveTab>('today');
  const [selectedDateKey, setSelectedDateKey] = useState<string>(todayKey);
  const [statusFilter, setStatusFilter] = useState<FilterStatus>('all');
  const [searchQuery, setSearchQuery] = useState('');

  // Floating voice bubble & modal states
  const [bubbleExpanded, setBubbleExpanded] = useState(false);
  const [bubbleOnlyMode, setBubbleOnlyMode] = useState(false);
  const [orderModalOpen, setOrderModalOpen] = useState(false);
  const [editingOrder, setEditingOrder] = useState<DebtOrder | null>(null);

  // Toast feedback
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(ORDERS_STORAGE_KEY, JSON.stringify(orders));
    } catch {
      // ignore storage quota errors
    }
  }, [orders]);

  useEffect(() => {
    try {
      localStorage.setItem(SETTLED_STORAGE_KEY, JSON.stringify(settledDays));
    } catch {
      // ignore
    }
  }, [settledDays]);

  useEffect(() => {
    if (!toastMsg) return;
    const timer = window.setTimeout(() => setToastMsg(null), 3000);
    return () => window.clearTimeout(timer);
  }, [toastMsg]);

  const showToast = (msg: string) => {
    setToastMsg(msg);
  };

  // Selected day orders sorted with unpaid debts first
  const dayOrders = useMemo(() => {
    return orders
      .filter((o) => o.dateKey === selectedDateKey)
      .sort((a, b) => {
        if (a.status === 'unpaid' && b.status !== 'unpaid') return -1;
        if (a.status !== 'unpaid' && b.status === 'unpaid') return 1;
        return b.createdAt.localeCompare(a.createdAt);
      });
  }, [orders, selectedDateKey]);

  const filteredDayOrders = useMemo(() => {
    const q = normalizeVietnameseSearch(searchQuery);
    const numQ = q.replace(/[^\d]/g, '');
    return dayOrders.filter((order) => {
      if (statusFilter !== 'all' && order.status !== statusFilter) return false;
      if (!q) return true;
      const amountK = String(Math.round(order.amount / 1000));
      return (
        normalizeVietnameseSearch(order.customerName).includes(q) ||
        normalizeVietnameseSearch(order.location).includes(q) ||
        normalizeVietnameseSearch(order.phone).includes(q) ||
        normalizeVietnameseSearch(order.orderCode).includes(q) ||
        normalizeVietnameseSearch(order.note).includes(q) ||
        (numQ.length > 0 && (String(order.amount).includes(numQ) || amountK.includes(numQ)))
      );
    });
  }, [dayOrders, statusFilter, searchQuery]);

  const selectedSummary = useMemo(
    () => calculateDailySummary(orders, selectedDateKey),
    [orders, selectedDateKey]
  );

  const todayOrders = useMemo(
    () =>
      orders
        .filter((o) => o.dateKey === todayKey)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    [orders, todayKey]
  );

  const todaySummary = useMemo(
    () => calculateDailySummary(orders, todayKey),
    [orders, todayKey]
  );

  const pastUnpaidCount = useMemo(
    () => orders.filter((o) => o.dateKey < todayKey && o.status === 'unpaid').length,
    [orders, todayKey]
  );

  // Add new order (from Voice Bubble or Manual Modal)
  const handleAddOrder = (
    data: {
      customerName: string;
      location: string;
      phone: string;
      orderCode: string;
      orderCount: number;
      amount: number;
      status: PaymentStatus;
      note: string;
      voiceTranscript?: string;
      source: 'voice' | 'manual';
    },
    targetDateKey = selectedDateKey
  ) => {
    const now = new Date().toISOString();
    const isPaid = data.status !== 'unpaid';
    const newOrder: DebtOrder = {
      id: `ord-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      dateKey: targetDateKey,
      customerName: data.customerName,
      location: data.location,
      phone: data.phone,
      orderCode: data.orderCode,
      orderCount: data.orderCount || 1,
      amount: data.amount,
      paidAmount: isPaid ? data.amount : 0,
      status: data.status,
      note: data.note,
      voiceTranscript: data.voiceTranscript,
      source: data.source,
      createdAt: now,
      updatedAt: now,
      paidAt: isPaid ? now : undefined,
    };
    setOrders((prev) => [newOrder, ...prev]);
  };

  // Câu nói ghi từ bong bóng hệ thống: giữ đúng giờ nói, không bỏ sót dù thiếu số tiền
  const handleBubbleVoiceNote = (text: string, at: number) => {
    const parsed = parseVietnameseVoiceNote(text);
    const when = new Date(at);
    const time = when.toISOString();
    const pad = (n: number) => String(n).padStart(2, '0');
    const id = `ord-bubble-${at}`;
    const isPaid = parsed.status !== 'unpaid';
    setOrders((prev) =>
      prev.some((o) => o.id === id)
        ? prev
        : [
            {
              id,
              dateKey: `${when.getFullYear()}-${pad(when.getMonth() + 1)}-${pad(when.getDate())}`,
              customerName: parsed.customerName || 'Khách chưa rõ tên',
              location: parsed.location,
              phone: '',
              orderCode: '',
              orderCount: parsed.orderCount,
              amount: parsed.amount,
              paidAmount: isPaid ? parsed.amount : 0,
              status: parsed.status,
              note: parsed.amount > 0 ? parsed.note : 'Cần bổ sung số tiền',
              voiceTranscript: text,
              source: 'voice',
              createdAt: time,
              updatedAt: time,
              paidAt: isPaid ? time : undefined,
            },
            ...prev,
          ]
    );
  };

  const handleSaveModalOrder = (data: {
    id?: string;
    customerName: string;
    location: string;
    phone: string;
    orderCode: string;
    orderCount: number;
    amount: number;
    status: PaymentStatus;
    note: string;
  }) => {
    const now = new Date().toISOString();
    const isPaid = data.status !== 'unpaid';
    if (data.id) {
      setOrders((prev) =>
        prev.map((item) => {
          if (item.id !== data.id) return item;
          const becamePaid = item.status === 'unpaid' && isPaid;
          return {
            ...item,
            customerName: data.customerName,
            location: data.location,
            phone: data.phone,
            orderCode: data.orderCode,
            orderCount: data.orderCount,
            amount: data.amount,
            paidAmount: isPaid ? data.amount : 0,
            status: data.status,
            note: data.note,
            updatedAt: now,
            paidAt: isPaid ? (becamePaid ? now : item.paidAt || now) : undefined,
          };
        })
      );
      showToast(`Đã cập nhật đơn của ${data.customerName}`);
    } else {
      handleAddOrder({ ...data, source: 'manual' }, selectedDateKey);
      showToast(`Đã thêm đơn ${formatVnd(data.amount)} vào sổ`);
    }
  };

  // Switch payment status (1-tap tick -> sets paidAmount to full amount so remaining debt becomes 0đ!)
  const handleChangeStatus = (id: string, nextStatus: PaymentStatus) => {
    const target = orders.find((o) => o.id === id);
    if (!target || target.status === nextStatus) return;

    const now = new Date().toISOString();
    const isPaid = nextStatus !== 'unpaid';

    setOrders((prev) =>
      prev.map((order) => {
        if (order.id !== id) return order;
        return {
          ...order,
          status: nextStatus,
          paidAmount: isPaid ? order.amount : 0,
          updatedAt: now,
          paidAt: isPaid ? now : undefined,
        };
      })
    );

    if (nextStatus === 'qr') {
      showToast(`Đã trả QR công ty ${formatVnd(target.amount)} — ${target.customerName}, dư nợ về 0đ`);
    } else if (nextStatus === 'transferred') {
      showToast(`Đã CK ${formatVnd(target.amount)} cho ${target.customerName} — Dư nợ về 0đ`);
    } else if (nextStatus === 'cash') {
      showToast(`Thu tiền mặt ${formatVnd(target.amount)} của ${target.customerName} — Dư nợ về 0đ`);
    } else {
      showToast(`Chuyển ${target.customerName} về Chờ CK — Dư nợ ${formatVnd(target.amount)}`);
    }
  };

  const handleDeleteOrder = (id: string) => {
    const target = orders.find((o) => o.id === id);
    setOrders((prev) => prev.filter((o) => o.id !== id));
    if (target) {
      showToast(`Đã xóa đơn của ${target.customerName}`);
    }
  };

  const handleToggleSettleDay = (dateKey: string, expectedSubmit: number) => {
    setSettledDays((prev) => {
      const next = { ...prev };
      if (next[dateKey]) {
        delete next[dateKey];
        showToast(`Đã mở lại sổ ${formatDateVietnamese(dateKey)}`);
      } else {
        next[dateKey] = {
          dateKey,
          settledAt: new Date().toISOString(),
          note: '',
          expectedSubmit,
        };
        showToast(`Đã xác nhận chốt sổ ${formatDateVietnamese(dateKey)}`);
      }
      return next;
    });
  };

  const handleCarryOverUnpaid = (orderId: string) => {
    const now = new Date().toISOString();
    setOrders((prev) =>
      prev.map((order) => {
        if (order.id !== orderId) return order;
        const prefix = `[Nợ từ ${order.dateKey.slice(5).split('-').reverse().join('/')}] `;
        const nextNote = order.note.startsWith('[Nợ từ')
          ? order.note
          : `${prefix}${order.note}`.trim();
        return {
          ...order,
          dateKey: todayKey,
          note: nextNote,
          updatedAt: now,
        };
      })
    );
    setSelectedDateKey(todayKey);
    setActiveTab('today');
    showToast('Đã chuyển đơn nợ sang sổ hôm nay');
  };

  const handleOpenNewOrderModal = () => {
    setEditingOrder(null);
    setOrderModalOpen(true);
  };

  const handleOpenEditOrder = (order: DebtOrder) => {
    setEditingOrder(order);
    setOrderModalOpen(true);
  };

  const handleSelectHistoryDate = (dateKey: string) => {
    setSelectedDateKey(dateKey);
    setStatusFilter('all');
    setActiveTab('today');
  };

  const handleClearAllData = () => {
    setOrders([]);
    setSettledDays({});
    setSelectedDateKey(todayKey);
    showToast('Đã xóa trống toàn bộ sổ');
  };

  return (
    <div className="min-h-screen bg-[#F4F5F7] text-[#111827] pb-20 lg:pb-10">
      {/* 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-8">
          {/* Zone 1: Single-line Brand Wordmark */}
          <button
            type="button"
            onClick={() => {
              setBubbleOnlyMode(false);
              setActiveTab('today');
              setSelectedDateKey(todayKey);
            }}
            className="text-base sm:text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
          >
            Sổ Nổi Shipper
          </button>

          {/* Zone 2: Clean Single-Line Nav Links */}
          <nav
            aria-label="Điều hướng chính"
            className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600"
          >
            <button
              type="button"
              onClick={() => {
                setBubbleOnlyMode(false);
                setActiveTab('today');
              }}
              className={`py-1 transition-colors whitespace-nowrap shrink-0 border-b-2 ${
                activeTab === 'today' && !bubbleOnlyMode
                  ? 'text-slate-900 border-orange-600 font-semibold'
                  : 'border-transparent hover:text-slate-900'
              }`}
            >
              Sổ hôm nay
            </button>
            <button
              type="button"
              onClick={() => {
                setBubbleOnlyMode(false);
                setActiveTab('reconcile');
              }}
              className={`py-1 transition-colors whitespace-nowrap shrink-0 border-b-2 ${
                activeTab === 'reconcile' && !bubbleOnlyMode
                  ? 'text-slate-900 border-orange-600 font-semibold'
                  : 'border-transparent hover:text-slate-900'
              }`}
            >
              Đối soát ngân hàng
            </button>
            <button
              type="button"
              onClick={() => {
                setBubbleOnlyMode(false);
                setActiveTab('history');
              }}
              className={`py-1 transition-colors whitespace-nowrap shrink-0 border-b-2 ${
                activeTab === 'history' && !bubbleOnlyMode
                  ? 'text-slate-900 border-orange-600 font-semibold'
                  : 'border-transparent hover:text-slate-900'
              }`}
            >
              Lịch sử ngày{pastUnpaidCount > 0 ? ` (${pastUnpaidCount})` : ''}
            </button>
          </nav>

          {/* Zone 3: Single Primary Action (Opens Voice Bubble Mic) */}
          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={() => setBubbleExpanded(true)}
              className="min-h-[40px] px-4 py-2 rounded-xl bg-orange-600 hover:bg-orange-700 active:scale-[0.98] text-white text-xs sm:text-sm font-semibold flex items-center gap-1.5 transition-all whitespace-nowrap shrink-0"
            >
              <Mic className="w-4 h-4 shrink-0" />
              Nói ghi đơn
            </button>
          </div>
        </div>
      </header>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 pt-4">
        <SystemBubbleCard onVoiceNote={handleBubbleVoiceNote} />
      </div>

      {/* Main Content or Minimized Floating-Bubble Background Mode */}
      {bubbleOnlyMode ? (
        <main className="max-w-3xl mx-auto px-4 sm:px-6 py-10 sm:py-16">
          <div className="bg-white rounded-3xl border border-slate-200 p-6 sm:p-10 text-center space-y-5">
            <div className="w-14 h-14 rounded-2xl bg-orange-50 text-orange-600 flex items-center justify-center mx-auto">
              <Layers className="w-7 h-7" />
            </div>
            <div className="space-y-2 max-w-md mx-auto">
              <h1 className="text-xl sm:text-2xl font-bold text-slate-900 text-balance">
                Chế độ nền bong bóng giọng nói
              </h1>
              <p className="text-sm text-slate-600 leading-relaxed">
                Bấm giữ nút bong bóng màu cam cho đến khi báo Sẵn sàng rồi đọc tên khách, khu vực, số đơn và số tiền — thả tay để app tự tách, tự lưu và báo Đã lưu ngay trên bong bóng.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3 max-w-md mx-auto pt-2">
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                <div className="text-xs text-slate-500">Dư nợ chờ CK</div>
                <div className="text-sm sm:text-base font-bold tabular-money text-red-700 mt-1">
                  {formatVnd(todaySummary.unpaidAmount)}
                </div>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                <div className="text-xs text-slate-500">QR cty</div>
                <div className="text-sm sm:text-base font-bold tabular-money text-violet-700 mt-1">
                  {formatVnd(todaySummary.qrAmount)}
                </div>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                <div className="text-xs text-slate-500">Đã CK</div>
                <div className="text-sm sm:text-base font-bold tabular-money text-emerald-700 mt-1">
                  {formatVnd(todaySummary.transferredAmount)}
                </div>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                <div className="text-xs text-slate-500">Tiền mặt</div>
                <div className="text-sm sm:text-base font-bold tabular-money text-blue-700 mt-1">
                  {formatVnd(todaySummary.cashAmount)}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => setBubbleExpanded(true)}
                className="min-h-[44px] px-5 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-sm font-semibold flex items-center gap-2 whitespace-nowrap"
              >
                <Mic className="w-4 h-4" />
                Mở mic bong bóng
              </button>
              <button
                type="button"
                onClick={() => setBubbleOnlyMode(false)}
                className="min-h-[44px] px-5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-sm font-semibold flex items-center gap-2 whitespace-nowrap"
              >
                <Maximize2 className="w-4 h-4" />
                Mở lại toàn bộ sổ
              </button>
            </div>
          </div>
        </main>
      ) : (
        <main className="max-w-7xl mx-auto px-4 sm:px-6 py-5 sm:py-6 space-y-5">
          {/* Workspace Toolbar */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight text-balance">
                {activeTab === 'history'
                  ? 'Lịch sử & Dư nợ ngày cũ'
                  : activeTab === 'reconcile'
                  ? `Đối soát ngân hàng · ${formatDateVietnamese(selectedDateKey)}`
                  : `Sổ ghi nợ · ${formatDateVietnamese(selectedDateKey)}`}
              </h1>
              <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
                {activeTab === 'history'
                  ? 'Xem lại sổ từng ngày và chuyển các khách chưa chuyển khoản sang hôm nay.'
                  : activeTab === 'reconcile'
                  ? 'Kiểm tra app ngân hàng, tích Đã chuyển khoản để dư nợ khách tự động về 0đ.'
                  : 'Bấm giữ bong bóng cam để nói ghi nợ tự động (thả tay là lưu), chạm để mở sổ nhanh.'}
              </p>
            </div>

            <div className="flex items-center flex-wrap gap-2">
              {activeTab !== 'history' && (
                <div className="flex items-center gap-1 p-1 bg-white border border-slate-200 rounded-xl">
                  <button
                    type="button"
                    onClick={() => setSelectedDateKey(getTodayDateKey(-1))}
                    className={`min-h-[36px] px-3 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors ${
                      selectedDateKey === getTodayDateKey(-1)
                        ? 'bg-slate-900 text-white'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Hôm qua
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedDateKey(todayKey)}
                    className={`min-h-[36px] px-3 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors ${
                      selectedDateKey === todayKey
                        ? 'bg-slate-900 text-white'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Hôm nay
                  </button>
                  <label className="relative min-h-[36px] px-2.5 rounded-lg text-xs font-medium text-slate-600 hover:text-slate-900 flex items-center gap-1 cursor-pointer">
                    <Calendar className="w-3.5 h-3.5" />
                    <input
                      type="date"
                      value={selectedDateKey}
                      onChange={(e) => {
                        if (e.target.value) setSelectedDateKey(e.target.value);
                      }}
                      aria-label="Chọn ngày khác"
                      className="bg-transparent text-xs font-semibold text-slate-700 focus:outline-none cursor-pointer w-[108px]"
                    />
                  </label>
                </div>
              )}

              <button
                type="button"
                onClick={handleOpenNewOrderModal}
                className="min-h-[44px] px-3.5 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-slate-800 text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap"
              >
                <Plus className="w-4 h-4 text-slate-600 shrink-0" />
                Nhập tay
              </button>

              <button
                type="button"
                onClick={() => setBubbleOnlyMode(true)}
                className="min-h-[44px] px-3.5 rounded-xl bg-white border border-slate-200 hover:border-orange-300 hover:bg-orange-50/50 text-slate-800 text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap"
              >
                <Minimize2 className="w-4 h-4 text-orange-600 shrink-0" />
                Thu gọn bong bóng
              </button>

            </div>
          </div>

          {/* 4-Column Interactive Summary Strip */}
          {activeTab !== 'history' && (
            <section
              aria-label="Tổng hợp dư nợ và thu tiền trong ngày"
              className="grid grid-cols-2 lg:grid-cols-5 gap-3"
            >
              <button
                type="button"
                onClick={() => {
                  setStatusFilter(statusFilter === 'unpaid' ? 'all' : 'unpaid');
                  setActiveTab('today');
                }}
                className={`text-left p-4 rounded-2xl border transition-all ${
                  statusFilter === 'unpaid' && activeTab === 'today'
                    ? 'bg-red-50/70 border-red-400'
                    : 'bg-white border-slate-200 hover:border-slate-300'
                }`}
              >
                <div className="flex items-center justify-between gap-2 text-xs font-semibold text-red-700">
                  <span className="flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 shrink-0" />
                    Dư nợ chờ CK
                  </span>
                  <span className="tabular-money">{selectedSummary.unpaidEntries} khách</span>
                </div>
                <div className="text-xl sm:text-2xl font-bold tabular-money text-red-700 mt-2">
                  {formatVnd(selectedSummary.unpaidAmount)}
                </div>
                <div className="text-xs text-slate-500 mt-1">Chờ khách chuyển khoản</div>
              </button>

              <button
                type="button"
                onClick={() => {
                  setStatusFilter(statusFilter === 'qr' ? 'all' : 'qr');
                  setActiveTab('today');
                }}
                className={`text-left p-4 rounded-2xl border transition-all ${
                  statusFilter === 'qr' && activeTab === 'today'
                    ? 'bg-violet-50/70 border-violet-400'
                    : 'bg-white border-slate-200 hover:border-slate-300'
                }`}
              >
                <div className="flex items-center justify-between gap-2 text-xs font-semibold text-violet-700">
                  <span className="flex items-center gap-1.5">
                    <QrCode className="w-3.5 h-3.5 shrink-0" />
                    Trả QR công ty
                  </span>
                  <span className="tabular-money">{selectedSummary.qrEntries} khách</span>
                </div>
                <div className="text-xl sm:text-2xl font-bold tabular-money text-violet-700 mt-2">
                  {formatVnd(selectedSummary.qrAmount)}
                </div>
                <div className="text-xs text-slate-500 mt-1">Tiền vào công ty</div>
              </button>

              <button
                type="button"
                onClick={() => {
                  setStatusFilter(statusFilter === 'transferred' ? 'all' : 'transferred');
                  setActiveTab('today');
                }}
                className={`text-left p-4 rounded-2xl border transition-all ${
                  statusFilter === 'transferred' && activeTab === 'today'
                    ? 'bg-emerald-50/70 border-emerald-400'
                    : 'bg-white border-slate-200 hover:border-slate-300'
                }`}
              >
                <div className="flex items-center justify-between gap-2 text-xs font-semibold text-emerald-700">
                  <span className="flex items-center gap-1.5">
                    <Landmark className="w-3.5 h-3.5 shrink-0" />
                    Đã chuyển khoản
                  </span>
                  <span className="tabular-money">{selectedSummary.transferredEntries} khách</span>
                </div>
                <div className="text-xl sm:text-2xl font-bold tabular-money text-emerald-700 mt-2">
                  {formatVnd(selectedSummary.transferredAmount)}
                </div>
                <div className="text-xs text-slate-500 mt-1">Đã khớp app ngân hàng</div>
              </button>

              <button
                type="button"
                onClick={() => {
                  setStatusFilter(statusFilter === 'cash' ? 'all' : 'cash');
                  setActiveTab('today');
                }}
                className={`text-left p-4 rounded-2xl border transition-all ${
                  statusFilter === 'cash' && activeTab === 'today'
                    ? 'bg-blue-50/70 border-blue-400'
                    : 'bg-white border-slate-200 hover:border-slate-300'
                }`}
              >
                <div className="flex items-center justify-between gap-2 text-xs font-semibold text-blue-700">
                  <span className="flex items-center gap-1.5">
                    <Banknote className="w-3.5 h-3.5 shrink-0" />
                    Trả tiền mặt
                  </span>
                  <span className="tabular-money">{selectedSummary.cashEntries} khách</span>
                </div>
                <div className="text-xl sm:text-2xl font-bold tabular-money text-blue-700 mt-2">
                  {formatVnd(selectedSummary.cashAmount)}
                </div>
                <div className="text-xs text-slate-500 mt-1">Tiền mặt đang cầm</div>
              </button>

              <button
                type="button"
                onClick={() => {
                  setStatusFilter('all');
                  setActiveTab('today');
                }}
                className={`col-span-2 lg:col-span-1 text-left p-4 rounded-2xl border transition-all ${
                  statusFilter === 'all' && activeTab === 'today'
                    ? 'bg-slate-900 border-slate-900 text-white'
                    : 'bg-white border-slate-200 hover:border-slate-300 text-slate-900'
                }`}
              >
                <div
                  className={`flex items-center justify-between gap-2 text-xs font-semibold ${
                    statusFilter === 'all' && activeTab === 'today'
                      ? 'text-slate-300'
                      : 'text-slate-600'
                  }`}
                >
                  <span className="flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                    Tổng sổ ngày
                  </span>
                  <span className="tabular-money">{selectedSummary.totalOrderCount} đơn</span>
                </div>
                <div className="text-xl sm:text-2xl font-bold tabular-money mt-2">
                  {formatVnd(selectedSummary.totalAmount)}
                </div>
                <div
                  className={`text-xs mt-1 tabular-money ${
                    statusFilter === 'all' && activeTab === 'today'
                      ? 'text-slate-300'
                      : 'text-slate-500'
                  }`}
                >
                  Đã thu: {formatVnd(selectedSummary.collectedAmount)}
                </div>
              </button>
            </section>
          )}

          {/* Main Tab Views */}
          {activeTab === 'history' ? (
            <HistoryView
              orders={orders}
              settledDays={settledDays}
              onSelectDate={handleSelectHistoryDate}
              onCarryOverUnpaid={handleCarryOverUnpaid}
              onClearAllData={handleClearAllData}
            />
          ) : activeTab === 'reconcile' ? (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
              <div className="lg:col-span-8">
                <BankReconcileView
                  dayOrders={dayOrders}
                  summary={selectedSummary}
                  onMarkPaid={(id, method) => handleChangeStatus(id, method)}
                  onUndoPaid={(id) => handleChangeStatus(id, 'unpaid')}
                />
              </div>
              <div className="lg:col-span-4 lg:sticky lg:top-[76px]">
                <CashoutSummaryPanel
                  orders={orders}
                  summary={selectedSummary}
                  settledRecord={settledDays[selectedDateKey]}
                  onToggleSettleDay={handleToggleSettleDay}
                  onShowToast={showToast}
                />
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
              {/* Left 8-col Order List */}
              <div className="lg:col-span-8 space-y-3">
                {/* Filter & Search Bar */}
                <div className="bg-white rounded-2xl border border-slate-200 p-3 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div
                    role="tablist"
                    aria-label="Lọc trạng thái thanh toán"
                    className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl overflow-x-auto"
                  >
                    {(
                      [
                        { id: 'all', label: `Tất cả (${selectedSummary.totalEntries})` },
                        { id: 'qr', label: `QR cty (${selectedSummary.qrEntries})` },
                        { id: 'unpaid', label: `Chờ CK (${selectedSummary.unpaidEntries})` },
                        { id: 'transferred', label: `Đã CK (${selectedSummary.transferredEntries})` },
                        { id: 'cash', label: `Tiền mặt (${selectedSummary.cashEntries})` },
                      ] as { id: FilterStatus; label: string }[]
                    ).map((tab) => (
                      <button
                        key={tab.id}
                        type="button"
                        role="tab"
                        aria-selected={statusFilter === tab.id}
                        onClick={() => setStatusFilter(tab.id)}
                        className={`min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                          statusFilter === tab.id
                            ? 'bg-white text-slate-900 shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>

                  <div className="relative flex-1 sm:max-w-[250px]">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Tìm tên, Yên Định, 168..."
                      className="w-full h-10 pl-9 pr-8 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-orange-500"
                    />
                    {searchQuery && (
                      <button
                        type="button"
                        onClick={() => setSearchQuery('')}
                        aria-label="Xóa tìm kiếm"
                        className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                {/* Order List */}
                <section
                  aria-label="Danh sách khách nợ trong ngày"
                  className="bg-white rounded-2xl border border-slate-200 overflow-hidden"
                >
                  {filteredDayOrders.length === 0 ? (
                    <div className="py-14 px-5 text-center">
                      <Mic className="w-9 h-9 text-slate-300 mx-auto" />
                      <p className="text-sm font-semibold text-slate-800 mt-3">
                        {dayOrders.length === 0
                          ? 'Chưa có đơn nào được ghi trong ngày này'
                          : 'Không tìm thấy khách nào khớp bộ lọc'}
                      </p>
                      <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto">
                        {dayOrders.length === 0
                          ? 'Chạm vào bong bóng micro màu cam và đọc tên khách, khu vực, số đơn và số tiền để tự động lưu.'
                          : 'Thử chọn lại bộ lọc Tất cả hoặc xóa từ khóa tìm kiếm.'}
                      </p>
                      <div className="mt-4 flex items-center justify-center gap-2">
                        {dayOrders.length > 0 ? (
                          <button
                            type="button"
                            onClick={() => {
                              setStatusFilter('all');
                              setSearchQuery('');
                            }}
                            className="min-h-[40px] px-4 rounded-xl border border-slate-300 text-xs font-semibold text-slate-800 hover:bg-slate-50"
                          >
                            Hiện tất cả khách
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setBubbleExpanded(true)}
                            className="min-h-[40px] px-4 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-xs font-semibold flex items-center gap-1.5"
                          >
                            <Mic className="w-4 h-4" />
                            Nói ghi đơn đầu tiên
                          </button>
                        )}
                      </div>
                    </div>
                  ) : (
                    <div>
                      {filteredDayOrders.map((order) => (
                        <OrderListItem
                          key={order.id}
                          order={order}
                          onChangeStatus={handleChangeStatus}
                          onEdit={handleOpenEditOrder}
                          onDelete={handleDeleteOrder}
                          onShowToast={showToast}
                        />
                      ))}
                    </div>
                  )}
                </section>
              </div>

              {/* Right 4-col Sticky Cashout Panel */}
              <div className="lg:col-span-4 lg:sticky lg:top-[76px]">
                <CashoutSummaryPanel
                  orders={orders}
                  summary={selectedSummary}
                  settledRecord={settledDays[selectedDateKey]}
                  onToggleSettleDay={handleToggleSettleDay}
                  onShowToast={showToast}
                />
              </div>
            </div>
          )}
        </main>
      )}

      {/* Mobile Bottom Navigation Bar */}
      <nav
        aria-label="Điều hướng di động"
        className="md:hidden fixed bottom-0 left-0 right-0 z-30 bg-white/95 backdrop-blur-md border-t border-slate-200"
      >
        <div className="grid grid-cols-3 h-14">
          <button
            type="button"
            onClick={() => {
              setBubbleOnlyMode(false);
              setActiveTab('today');
            }}
            className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold transition-colors ${
              activeTab === 'today' && !bubbleOnlyMode ? 'text-orange-600' : 'text-slate-500'
            }`}
          >
            <ReceiptText className="w-5 h-5" />
            <span>Sổ hôm nay</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setBubbleOnlyMode(false);
              setActiveTab('reconcile');
            }}
            className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold transition-colors ${
              activeTab === 'reconcile' && !bubbleOnlyMode ? 'text-orange-600' : 'text-slate-500'
            }`}
          >
            <Landmark className="w-5 h-5" />
            <span>Đối soát</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setBubbleOnlyMode(false);
              setActiveTab('history');
            }}
            className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold transition-colors ${
              activeTab === 'history' && !bubbleOnlyMode ? 'text-orange-600' : 'text-slate-500'
            }`}
          >
            <History className="w-5 h-5" />
            <span>Lịch sử{pastUnpaidCount > 0 ? ` (${pastUnpaidCount})` : ''}</span>
          </button>

        </div>
      </nav>

      {/* Always-Available Draggable Floating Voice Bubble */}
      <FloatingBubble
        todayOrders={todayOrders}
        todaySummary={todaySummary}
        isExpanded={bubbleExpanded}
        onToggleExpanded={setBubbleExpanded}
        bubbleOnlyMode={bubbleOnlyMode}
        onToggleBubbleOnlyMode={() => {
          setBubbleOnlyMode((prev) => !prev);
          setBubbleExpanded(false);
        }}
        onAddOrder={(data) => handleAddOrder(data, todayKey)}
        onMarkPaid={(id, method) => handleChangeStatus(id, method)}
        onShowToast={showToast}
      />

      {/* Full Order Add / Edit Modal */}
      <OrderFormModal
        isOpen={orderModalOpen}
        editingOrder={editingOrder}
        defaultOrderIndex={dayOrders.length + 1}
        onClose={() => {
          setOrderModalOpen(false);
          setEditingOrder(null);
        }}
        onSave={handleSaveModalOrder}
        onDelete={handleDeleteOrder}
      />

      {/* Toast Feedback */}
      {toastMsg && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-16 md:bottom-6 left-1/2 -translate-x-1/2 z-50 px-4 py-2.5 rounded-xl bg-slate-900 text-white text-xs font-medium shadow-lg whitespace-nowrap max-w-[92vw] truncate"
        >
          {toastMsg}
        </div>
      )}
    </div>
  );
}

export default App;

import { apiUrl } from '../lib/apiUrl';
import { ShipBridge, isNativeApp } from '../lib/shipBridge';
import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import {
  ClipboardPaste,
  ImageUp,
  Info,
  Loader2,
  MonitorUp,
  ScanText,
  Plus,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import type { DeliveryZone, GroupedOrder, GroupedOrderSource } from '../types';
import { createSafeId, getTodayIso } from '../utils/ledger';
import { fileToCompressedBase64 } from '../utils/barcodeReader';
import { detectCourierName, normalizeTrackingCode } from '../utils/returnParcel';
import {
  formatCompactVnd,
  matchZoneForAddress,
  parsePastedOrdersText,
  parseScreenCapturedText,
  type ParsedImportedOrder,
} from '../utils/orderGrouping';

interface ImportOrdersModalProps {
  open: boolean;
  zones: DeliveryZone[];
  defaultZoneId: string;
  onClose: () => void;
  onImportOrders: (orders: GroupedOrder[]) => void;
  initialText?: string;
  onInitialConsumed?: () => void;
}

type ImportMode = 'screenshot' | 'screen' | 'paste' | 'reader';

interface ApiExtractedOrder {
  trackingCode?: string;
  customerName?: string;
  customerPhone?: string;
  address?: string;
  codAmount?: number;
  courierName?: string;
  suggestedZone?: string;
}

export function ImportOrdersModal({
  open,
  zones,
  defaultZoneId,
  onClose,
  onImportOrders,
  initialText,
  onInitialConsumed,
}: ImportOrdersModalProps) {
  const [mode, setMode] = useState<ImportMode>('screenshot');
  const [rawText, setRawText] = useState('');
  const [previewOrders, setPreviewOrders] = useState<ParsedImportedOrder[]>([]);
  const [loading, setLoading] = useState(false);
  const [statusMessage, setStatusMessage] = useState('');
  const [errorMessage, setErrorMessage] = useState('');

  // Screen sharing capture state (real browser getDisplayMedia permission)
  const screenVideoRef = useRef<HTMLVideoElement>(null);
  const screenStreamRef = useRef<MediaStream | null>(null);
  const [screenActive, setScreenActive] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [readerOn, setReaderOn] = useState<boolean | null>(null);
  const native = isNativeApp();

  const fallbackZoneId = defaultZoneId || zones[0]?.id || 'unassigned';
  const canShareScreen =
    typeof navigator !== 'undefined' &&
    Boolean(navigator.mediaDevices && typeof navigator.mediaDevices.getDisplayMedia === 'function');

  const stopScreenShare = () => {
    if (screenStreamRef.current) {
      screenStreamRef.current.getTracks().forEach((t) => t.stop());
      screenStreamRef.current = null;
    }
    if (screenVideoRef.current) {
      screenVideoRef.current.srcObject = null;
    }
    setScreenActive(false);
  };

  useEffect(() => {
    if (!open) {
      stopScreenShare();
      setPreviewOrders([]);
      setRawText('');
      setStatusMessage('');
      setErrorMessage('');
      return;
    }
    setStatusMessage('');
    setErrorMessage('');
    setPreviewOrders([]);
  }, [open]);

  useEffect(() => {
    if (!open || !native) return;
    ShipBridge.isReaderEnabled()
      .then((r) => setReaderOn(r.enabled))
      .catch(() => setReaderOn(false));
  }, [open, native, mode]);

  useEffect(() => {
    if (!open || !initialText) return;
    const parsed = parseScreenCapturedText(initialText, zones, fallbackZoneId);
    setMode('reader');
    setPreviewOrders(parsed);
    if (parsed.length === 0) {
      setErrorMessage('Chưa nhận ra đơn nào trong nội dung vừa nhận. Bạn thử dán thủ công ở mục Dán / Tay.');
      setRawText(initialText);
    } else {
      setStatusMessage(`Đọc được ${parsed.length} đơn. Kiểm tra khu vực rồi bấm Thêm vào sổ gom đơn.`);
    }
    onInitialConsumed?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, initialText]);

  if (!open) return null;

  const mapExtractedToPreview = (
    extracted: ApiExtractedOrder[],
    source: GroupedOrderSource,
  ): ParsedImportedOrder[] => {
    return extracted.map((o) => {
      const code = normalizeTrackingCode(String(o.trackingCode || ''));
      const address = String(o.address || '').trim();
      const suggested = matchZoneForAddress(
        `${address} ${o.customerName || ''}`,
        zones,
        String(o.suggestedZone || ''),
      );
      return {
        trackingCode: code,
        courierName: String(o.courierName || '').trim() || (code ? detectCourierName(code) : 'Khác'),
        customerName: String(o.customerName || '').trim(),
        customerPhone: String(o.customerPhone || '').trim(),
        address,
        codAmount: Math.max(0, Math.round(Number(o.codAmount) || 0)),
        suggestedZoneId: suggested?.id || fallbackZoneId,
        source,
      };
    });
  };

  const callExtractApi = async (
    payload: { imageBase64?: string; mimeType?: string; rawText?: string },
    source: GroupedOrderSource,
  ) => {
    setLoading(true);
    setErrorMessage('');
    setStatusMessage('AI đang đọc thông tin đơn hàng & tự phân khu vực...');
    try {
      const res = await fetch(apiUrl('/api/extract-orders'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...payload,
          zoneHints: zones.map((z) => z.name),
        }),
      });
      const data = (await res.json()) as { orders?: ApiExtractedOrder[]; error?: string };
      if (!res.ok) {
        throw new Error(data.error || 'Chưa trích xuất được đơn hàng.');
      }
      const mapped = mapExtractedToPreview(data.orders || [], source);
      if (mapped.length === 0) {
        setStatusMessage('Chưa tìm thấy đơn hàng rõ nét. Bạn hãy chụp gần hơn hoặc dùng mục Dán danh sách.');
        return;
      }
      setPreviewOrders((prev) => {
        const existingCodes = new Set(prev.map((x) => x.trackingCode).filter(Boolean));
        const uniqueNew = mapped.filter(
          (item) => !item.trackingCode || !existingCodes.has(item.trackingCode),
        );
        return [...prev, ...uniqueNew];
      });
      setStatusMessage(`Đã quét được ${mapped.length} đơn hàng. Kiểm tra khu vực rồi bấm Thêm vào sổ gom đơn.`);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Không quét được thông tin đơn hàng lúc này.',
      );
      setStatusMessage('');
    } finally {
      setLoading(false);
    }
  };

  const handleUploadScreenshots = async (e: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    setErrorMessage('');
    for (const file of files.slice(0, 4)) {
      try {
        const { base64, mimeType } = await fileToCompressedBase64(file, native ? 1800 : 1400, false);
        if (native) {
          setLoading(true);
          setStatusMessage('Đang đọc chữ trong ảnh...');
          const r = await ShipBridge.recognizeImage({ base64: base64.replace(/^data:[^,]+,/, '') });
          const parsed = parseScreenCapturedText(r.text || '', zones, fallbackZoneId).map((o) => ({
            ...o,
            source: 'screenshot_ai' as GroupedOrderSource,
          }));
          setLoading(false);
          if (parsed.length === 0) {
            setErrorMessage('Không nhận ra đơn nào trong ảnh. Thử ảnh rõ hơn hoặc dùng Dán / Tay.');
            setStatusMessage('');
          } else {
            setPreviewOrders((prev) => [...prev, ...parsed]);
            setStatusMessage(`Đọc được ${parsed.length} đơn. Kiểm tra khu vực rồi bấm Thêm vào sổ gom đơn.`);
          }
          continue;
        }
        await callExtractApi({ imageBase64: base64, mimeType }, 'screenshot_ai');
      } catch {
        setLoading(false);
        setErrorMessage('Không đọc được tệp ảnh đã chọn.');
      }
    }
    e.target.value = '';
  };

  const handleStartScreenShare = async () => {
    if (!canShareScreen) {
      setErrorMessage(
        'Trình duyệt này chưa hỗ trợ chia sẻ màn hình trực tiếp. Hãy dùng mục Ảnh chụp màn hình hoặc Dán danh sách.',
      );
      return;
    }
    setErrorMessage('');
    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({
        video: true,
        audio: false,
      });
      screenStreamRef.current = stream;
      const track = stream.getVideoTracks()[0];
      if (track) {
        track.onended = () => stopScreenShare();
      }
      if (screenVideoRef.current) {
        screenVideoRef.current.srcObject = stream;
        await screenVideoRef.current.play().catch(() => {});
      }
      setScreenActive(true);
      setStatusMessage('Đã cấp quyền chia sẻ màn hình. Mở app giao hàng thứ 3 rồi bấm "Quét màn hình này".');
    } catch {
      setErrorMessage('Bạn đã hủy hoặc trình duyệt chưa cho phép chia sẻ màn hình.');
    }
  };

  const handleCaptureScreenFrame = async () => {
    const videoEl = screenVideoRef.current;
    if (!videoEl || !screenActive || videoEl.videoWidth === 0) return;
    const maxW = 1280;
    const scale = Math.min(1, maxW / videoEl.videoWidth);
    const w = Math.max(1, Math.round(videoEl.videoWidth * scale));
    const h = Math.max(1, Math.round(videoEl.videoHeight * scale));
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(videoEl, 0, 0, w, h);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.85);
    await callExtractApi({ imageBase64: dataUrl, mimeType: 'image/jpeg' }, 'screen_scan');
  };

  const handleParsePasteLocal = () => {
    setErrorMessage('');
    const parsed = parsePastedOrdersText(rawText, zones, fallbackZoneId);
    if (parsed.length === 0) {
      setErrorMessage('Chưa tách được đơn nào. Thử bấm "Tách bằng AI" để đọc nội dung tự do.');
      return;
    }
    setPreviewOrders((prev) => [...prev, ...parsed]);
    setStatusMessage(`Đã tách ${parsed.length} đơn từ văn bản và tự gán khu vực.`);
  };

  const handleParsePasteAi = async () => {
    if (!rawText.trim()) {
      setErrorMessage('Vui lòng dán danh sách hoặc nội dung đơn hàng trước.');
      return;
    }
    await callExtractApi({ rawText: rawText.trim() }, 'paste');
  };

  const handleAddBlankRow = () => {
    setPreviewOrders((prev) => [
      {
        trackingCode: '',
        courierName: 'Khác',
        customerName: '',
        customerPhone: '',
        address: '',
        codAmount: 0,
        suggestedZoneId: fallbackZoneId,
        source: 'manual',
      },
      ...prev,
    ]);
  };

  const handleUpdateRow = (index: number, patch: Partial<ParsedImportedOrder>) => {
    setPreviewOrders((prev) =>
      prev.map((row, i) => (i === index ? { ...row, ...patch } : row)),
    );
  };

  const handleRemoveRow = (index: number) => {
    setPreviewOrders((prev) => prev.filter((_, i) => i !== index));
  };

  const handleConfirmImport = () => {
    const today = getTodayIso();
    const now = new Date().toISOString();
    const created: GroupedOrder[] = previewOrders
      .filter((p) => p.trackingCode.trim() || p.address.trim() || p.customerName.trim())
      .map((p) => ({
        id: createSafeId('go'),
        ownerId: 'local',
        zoneId: p.suggestedZoneId || fallbackZoneId,
        orderDate: today,
        trackingCode: normalizeTrackingCode(p.trackingCode),
        courierName: p.courierName || (p.trackingCode ? detectCourierName(p.trackingCode) : 'Khác'),
        customerName: p.customerName.trim(),
        customerPhone: p.customerPhone.trim(),
        address: p.address.trim(),
        codAmount: Math.max(0, Math.round(Number(p.codAmount) || 0)),
        status: 'pending',
        source: p.source,
        note: '',
        createdAt: now,
      }));
    if (created.length === 0) return;
    onImportOrders(created);
    stopScreenShare();
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/55 sm:p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="import-orders-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          stopScreenShare();
          onClose();
        }
      }}
    >
      <div className="w-full max-w-2xl max-h-[93vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-surface p-5 sm:p-6 border border-line shadow-xl space-y-4">
        <div className="mx-auto mb-1 h-1.5 w-10 rounded-full bg-line sm:hidden" />
        <div className="flex items-center justify-between">
          <h2 id="import-orders-title" className="text-lg font-bold text-ink">
            Quét &amp; gom đơn từ app khác
          </h2>
          <button
            type="button"
            onClick={() => {
              stopScreenShare();
              onClose();
            }}
            aria-label="Đóng hộp thoại quét đơn"
            className="flex h-10 w-10 items-center justify-center rounded-full text-ink-secondary hover:bg-surface-muted hover:text-ink cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Clear honest note about web vs Android background overlay permission */}
        <div className="flex items-start gap-2.5 rounded-2xl border border-line bg-canvas p-3 text-xs text-ink-secondary leading-relaxed">
          <Info className="h-4 w-4 text-brand shrink-0 mt-0.5" />
          <p>
            Trên trình duyệt web, hệ điều hành không cho phép tự đọc ngầm màn hình app giao hàng khác khi bạn mở app đó. Bạn có thể dùng <strong>Chia sẻ màn hình</strong> (cấp quyền 1 lần mỗi phiên), <strong>tải ảnh chụp màn hình</strong>, hoặc <strong>dán danh sách</strong> để AI tự bóc tách và gom vào từng khu vực.
          </p>
        </div>

        {/* Mode switcher */}
        <div role="tablist" aria-label="Chọn cách lấy đơn" className="grid grid-cols-4 gap-1 rounded-xl bg-surface-muted p-1">
          {([
            { id: 'screenshot', label: 'Ảnh màn hình', icon: ImageUp },
            { id: 'screen', label: 'Chia sẻ MH', icon: MonitorUp },
            { id: 'reader', label: 'Đọc app', icon: ScanText },
            { id: 'paste', label: 'Dán / Tay', icon: ClipboardPaste },
          ] as { id: ImportMode; label: string; icon: typeof ImageUp }[]).map((tab) => {
            const Icon = tab.icon;
            const active = mode === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => {
                  if (tab.id !== 'screen') stopScreenShare();
                  setMode(tab.id);
                  setErrorMessage('');
                }}
                className={`h-10 rounded-lg px-1 text-[11px] font-bold inline-flex items-center justify-center gap-1 whitespace-nowrap cursor-pointer ${
                  active ? 'bg-surface text-brand shadow-xs' : 'text-ink-secondary hover:text-ink'
                }`}
              >
                <Icon className="h-3.5 w-3.5 shrink-0" />
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Screenshot AI upload */}
        {mode === 'screenshot' && (
          <div className="space-y-2.5">
            <button
              type="button"
              disabled={loading}
              onClick={() => fileInputRef.current?.click()}
              className="w-full h-24 rounded-2xl border-2 border-dashed border-line bg-canvas hover:border-brand/60 hover:bg-brand-soft/40 transition-colors flex flex-col items-center justify-center gap-1.5 px-4 text-center disabled:opacity-60 cursor-pointer"
            >
              {loading ? (
                <Loader2 className="h-6 w-6 text-brand animate-spin" />
              ) : (
                <ImageUp className="h-6 w-6 text-brand" />
              )}
              <span className="text-sm font-semibold text-ink">
                {loading ? 'AI đang đọc ảnh...' : 'Chọn ảnh chụp màn hình J&T / SPX / GHN / GHTK'}
              </span>
              <span className="text-[11px] text-ink-muted">
                Có thể chọn nhiều ảnh (tối đa 4 ảnh/lần) — tự đọc mã, địa chỉ, SĐT &amp; tiền COD
              </span>
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              multiple
              onChange={(e) => void handleUploadScreenshots(e)}
              className="hidden"
            />
          </div>
        )}

        {/* Screen Share live capture */}
        {mode === 'screen' && (
          <div className="space-y-2.5">
            {screenActive ? (
              <div className="space-y-2.5">
                <div className="overflow-hidden rounded-2xl bg-ink aspect-video border border-line">
                  <video ref={screenVideoRef} autoPlay muted playsInline className="h-full w-full object-contain" />
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={loading}
                    onClick={() => void handleCaptureScreenFrame()}
                    className="h-11 flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-brand text-xs font-semibold text-white hover:bg-brand-hover disabled:opacity-50 cursor-pointer"
                  >
                    {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
                    Quét màn hình này
                  </button>
                  <button
                    type="button"
                    onClick={stopScreenShare}
                    className="h-11 rounded-xl border border-line px-4 text-xs font-semibold text-ink hover:bg-surface-muted cursor-pointer"
                  >
                    Dừng chia sẻ
                  </button>
                </div>
              </div>
            ) : (
              <div className="rounded-2xl border border-line bg-canvas p-4 text-center space-y-2.5">
                <MonitorUp className="h-7 w-7 text-brand mx-auto" />
                <p className="text-xs text-ink-secondary">
                  {canShareScreen
                    ? 'Cấp quyền chia sẻ màn hình / cửa sổ app giao hàng thứ 3, sau đó bấm Quét màn hình để gom đơn tự động.'
                    : 'Thiết bị hoặc trình duyệt này chưa hỗ trợ chia sẻ màn hình. Bạn hãy chuyển sang tab Ảnh màn hình để tải ảnh chụp từ app thứ 3.'}
                </p>
                <button
                  type="button"
                  disabled={!canShareScreen}
                  onClick={() => void handleStartScreenShare()}
                  className="h-10 inline-flex items-center gap-1.5 rounded-xl bg-brand px-4 text-xs font-semibold text-white hover:bg-brand-hover disabled:opacity-45 cursor-pointer"
                >
                  <MonitorUp className="h-4 w-4" />
                  Cấp quyền chia sẻ màn hình
                </button>
              </div>
            )}
          </div>
        )}

        {/* Paste / manual */}
        {mode === 'reader' && (
          <div className="space-y-2.5 text-xs text-ink-secondary leading-relaxed">
            {!native ? (
              <p className="rounded-xl bg-canvas border border-line p-3">
                Tính năng đọc app giao hàng khác chỉ có trong bản cài APK trên Android.
              </p>
            ) : (
              <>
                <p className="rounded-xl bg-canvas border border-line p-3">
                  <strong>Cách 1 – Chia sẻ:</strong> trong app J&amp;T / SPX / GHN / Viettel Post, chọn văn bản hoặc nút Chia sẻ rồi chọn <strong>Ship Tổng Hợp</strong>.
                  <br />
                  <strong>Cách 2 – Đọc màn hình:</strong> bật dịch vụ bên dưới, bấm Bắt đầu đọc, mở danh sách đơn của app kia và cuộn từ từ; xong bấm nút <strong>Xong</strong> nổi trên màn hình.
                </p>
                <p className={readerOn ? 'text-ok font-semibold' : 'text-danger font-semibold'}>
                  {readerOn ? 'Dịch vụ đọc màn hình: ĐÃ BẬT' : 'Dịch vụ đọc màn hình: CHƯA BẬT'}
                </p>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => void ShipBridge.openAccessibilitySettings()}
                    className="h-10 flex-1 min-w-[130px] rounded-xl border border-line bg-surface px-3 text-xs font-semibold text-ink cursor-pointer"
                  >
                    Mở cài đặt trợ năng
                  </button>
                  <button
                    type="button"
                    disabled={!readerOn}
                    onClick={() => void ShipBridge.startReading()}
                    className="h-10 flex-1 min-w-[130px] rounded-xl bg-brand px-3 text-xs font-semibold text-white disabled:opacity-45 cursor-pointer"
                  >
                    Bắt đầu đọc
                  </button>
                </div>
                <p className="text-[11px] text-ink-muted">
                  Trợ năng: Cài đặt → Trợ năng → Ứng dụng đã tải → Ship Tổng Hợp → Bật. Nếu máy báo &quot;cài đặt bị hạn chế&quot;, vào Thông tin ứng dụng → ⋮ → Cho phép cài đặt bị hạn chế. App chỉ đọc chữ trên màn hình khi bạn bấm Bắt đầu đọc, dữ liệu lưu trên máy.
                </p>
              </>
            )}
          </div>
        )}

        {mode === 'paste' && (
          <div className="space-y-2.5">
            <label htmlFor="paste-orders-area" className="block text-xs font-semibold text-ink-secondary">
              Dán danh sách đơn hàng (mỗi dòng 1 đơn)
            </label>
            <textarea
              id="paste-orders-area"
              rows={4}
              value={rawText}
              onChange={(e) => setRawText(e.target.value)}
              placeholder={'Ví dụ:\nJT88241092 | Chị Hoa | 0978223344 | Bản Cọ | 280.879đ\nSPXVN05922410 0912345678 Tổ 1 Trung Tâm 150k'}
              className="w-full rounded-xl border border-line bg-canvas px-3 py-2.5 text-xs text-ink placeholder:text-ink-muted focus:border-brand focus:bg-surface focus:outline-none"
            />
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={handleParsePasteLocal}
                className="h-10 flex-1 min-w-[120px] rounded-xl bg-brand px-3 text-xs font-semibold text-white hover:bg-brand-hover cursor-pointer"
              >
                Tách nhanh
              </button>
              <button
                type="button"
                disabled={loading}
                onClick={() => void handleParsePasteAi()}
                className="h-10 inline-flex items-center justify-center gap-1.5 rounded-xl border border-line bg-surface px-3.5 text-xs font-semibold text-ink hover:bg-surface-muted disabled:opacity-50 cursor-pointer"
              >
                {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin text-brand" /> : <Sparkles className="h-3.5 w-3.5 text-brand" />}
                Tách bằng AI
              </button>
              <button
                type="button"
                onClick={handleAddBlankRow}
                className="h-10 inline-flex items-center justify-center gap-1 rounded-xl border border-line bg-canvas px-3 text-xs font-semibold text-ink hover:bg-surface-muted cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                Thêm dòng tay
              </button>
            </div>
          </div>
        )}

        {statusMessage && (
          <p className="rounded-xl bg-ok-soft px-3 py-2 text-xs font-medium text-ok">
            {statusMessage}
          </p>
        )}
        {errorMessage && (
          <p className="rounded-xl bg-danger-soft px-3 py-2 text-xs font-medium text-danger">
            {errorMessage}
          </p>
        )}

        {/* Preview list before saving */}
        {previewOrders.length > 0 && (
          <div className="space-y-2.5 pt-1">
            <div className="flex items-center justify-between">
              <p className="text-xs font-bold text-ink">
                Danh sách chờ gom ({previewOrders.length} đơn)
              </p>
              <button
                type="button"
                onClick={() => setPreviewOrders([])}
                className="text-xs font-semibold text-ink-muted hover:text-danger cursor-pointer"
              >
                Xóa tất cả
              </button>
            </div>
            <div className="space-y-2 max-h-[34vh] overflow-y-auto pr-0.5">
              {previewOrders.map((row, idx) => (
                <div key={`${row.trackingCode}-${idx}`} className="rounded-xl border border-line bg-canvas p-2.5 space-y-2">
                  <div className="flex items-center gap-2">
                    <select
                      aria-label={`Chọn khu vực cho đơn ${idx + 1}`}
                      value={row.suggestedZoneId}
                      onChange={(e) => handleUpdateRow(idx, { suggestedZoneId: e.target.value })}
                      className="h-8 rounded-lg border border-line bg-surface px-2 text-xs font-bold text-ink focus:border-brand focus:outline-none"
                    >
                      {zones.map((z) => (
                        <option key={z.id} value={z.id}>
                          {z.name}
                        </option>
                      ))}
                    </select>
                    <input
                      type="text"
                      value={row.trackingCode}
                      onChange={(e) => handleUpdateRow(idx, { trackingCode: e.target.value.toUpperCase() })}
                      placeholder="Mã vận đơn"
                      aria-label={`Mã vận đơn dòng ${idx + 1}`}
                      className="flex-1 min-w-0 h-8 rounded-lg border border-line bg-surface px-2 font-mono text-xs text-ink uppercase focus:border-brand focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => handleRemoveRow(idx)}
                      aria-label={`Bỏ đơn ${idx + 1}`}
                      className="flex h-8 w-8 items-center justify-center rounded-lg text-ink-muted hover:bg-danger-soft hover:text-danger shrink-0 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5">
                    <input
                      type="text"
                      value={row.customerName}
                      onChange={(e) => handleUpdateRow(idx, { customerName: e.target.value })}
                      placeholder="Tên khách"
                      aria-label={`Tên khách dòng ${idx + 1}`}
                      className="h-8 rounded-lg border border-line bg-surface px-2 text-xs text-ink focus:border-brand focus:outline-none"
                    />
                    <input
                      type="text"
                      value={row.customerPhone}
                      onChange={(e) => handleUpdateRow(idx, { customerPhone: e.target.value })}
                      placeholder="SĐT"
                      aria-label={`SĐT dòng ${idx + 1}`}
                      className="h-8 rounded-lg border border-line bg-surface px-2 font-mono text-xs text-ink focus:border-brand focus:outline-none"
                    />
                    <input
                      type="number"
                      min={0}
                      value={row.codAmount}
                      onChange={(e) => handleUpdateRow(idx, { codAmount: Math.max(0, Number(e.target.value) || 0) })}
                      placeholder="COD (đ)"
                      aria-label={`Tiền COD dòng ${idx + 1}`}
                      className="h-8 rounded-lg border border-line bg-surface px-2 font-mono text-xs text-ink tabular-nums focus:border-brand focus:outline-none"
                    />
                  </div>
                  <input
                    type="text"
                    value={row.address}
                    onChange={(e) => handleUpdateRow(idx, { address: e.target.value })}
                    placeholder="Địa chỉ giao hàng"
                    aria-label={`Địa chỉ dòng ${idx + 1}`}
                    className="w-full h-8 rounded-lg border border-line bg-surface px-2 text-xs text-ink focus:border-brand focus:outline-none"
                  />
                </div>
              ))}
            </div>
            <p className="text-right font-mono text-xs font-semibold text-ink-secondary tabular-nums">
              Tổng COD chờ thêm: {formatCompactVnd(previewOrders.reduce((s, r) => s + r.codAmount, 0))}
            </p>
          </div>
        )}

        <div className="flex gap-2.5 pt-2 border-t border-line">
          <button
            type="button"
            onClick={() => {
              stopScreenShare();
              onClose();
            }}
            className="h-11 flex-1 rounded-xl border border-line bg-surface text-sm font-semibold text-ink-secondary hover:bg-surface-muted hover:text-ink cursor-pointer"
          >
            Đóng
          </button>
          <button
            type="button"
            disabled={previewOrders.length === 0}
            onClick={handleConfirmImport}
            className="h-11 flex-[1.8] rounded-xl bg-brand text-sm font-semibold text-white hover:bg-brand-hover disabled:opacity-45 cursor-pointer"
          >
            Thêm {previewOrders.length > 0 ? `${previewOrders.length} đơn ` : ''}vào sổ gom đơn
          </button>
        </div>
      </div>
    </div>
  );
}

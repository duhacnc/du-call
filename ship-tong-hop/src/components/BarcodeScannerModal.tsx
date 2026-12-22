import { useCallback, useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  Camera,
  Check,
  Copy,
  Flashlight,
  FlashlightOff,
  ImageUp,
  Loader2,
  PenLine,
  RefreshCw,
  ScanLine,
  Sparkles,
  Trash2,
  X,
  ZoomIn,
} from 'lucide-react';
import type { ScannedCodeItem, ScannedCodeSource } from '../types';
import {
  SCANNED_SOURCE_LABELS,
  appendUniqueScannedCode,
  detectCourierName,
  formatScannedBatchForCopy,
  normalizeTrackingCode,
  removeScannedCode,
} from '../utils/returnParcel';
import {
  applyContinuousFocus,
  captureViewfinderRoiBase64,
  computeFrameDiffScore,
  decodeBarcodeFromImageFile,
  fileToCompressedBase64,
  getCameraCapabilities,
  getPreferredCameraConstraints,
  playScanChime,
  recognizeHandwrittenTrackingCode,
  setTrackTorch,
  setTrackZoom,
  startEnhancedBarcodeScanner,
  type CameraControlCapabilities,
  type EnhancedScannerHandle,
  type OcrCodeResult,
} from '../utils/barcodeReader';

interface BarcodeScannerModalProps {
  open: boolean;
  title?: string;
  mode?: 'single' | 'batch';
  batchItems?: ScannedCodeItem[];
  onBatchChange?: (next: ScannedCodeItem[]) => void;
  onUseCode?: (code: string) => void;
  onClose: () => void;
  onDetected: (trackingCode: string) => void;
}

export function BarcodeScannerModal({
  open,
  title = 'Quét mã vận đơn',
  mode = 'single',
  batchItems,
  onBatchChange,
  onUseCode,
  onClose,
  onDetected,
}: BarcodeScannerModalProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const ocrFileRef = useRef<HTMLInputElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const scannerHandleRef = useRef<EnhancedScannerHandle | null>(null);
  const handledRef = useRef(false);
  const lastFeedbackRef = useRef<{ code: string; at: number }>({ code: '', at: 0 });
  const hitFlashTimerRef = useRef<number | null>(null);
  const aiAbortRef = useRef<AbortController | null>(null);
  const aiInFlightRef = useRef(false);
  const lastAiSigRef = useRef<Uint8Array | null>(null);

  const [scanMode, setScanMode] = useState<'single' | 'batch'>(mode);
  const [internalBatch, setInternalBatch] = useState<ScannedCodeItem[]>([]);
  const activeBatch = batchItems ?? internalBatch;
  const activeBatchRef = useRef<ScannedCodeItem[]>(activeBatch);
  activeBatchRef.current = activeBatch;

  const setBatch = useCallback(
    (next: ScannedCodeItem[]) => {
      activeBatchRef.current = next;
      if (onBatchChange) {
        onBatchChange(next);
      } else {
        setInternalBatch(next);
      }
    },
    [onBatchChange],
  );

  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  const [selectedDeviceId, setSelectedDeviceId] = useState('');
  const [statusMsg, setStatusMsg] = useState('Đang mở camera...');
  const [cameraError, setCameraError] = useState('');
  const [cameraReady, setCameraReady] = useState(false);
  const [cameraCaps, setCameraCaps] = useState<CameraControlCapabilities>({
    hasTorch: false,
    supportsZoom: false,
    minZoom: 1,
    maxZoom: 1,
  });
  const [torchOn, setTorchOn] = useState(false);
  const [zoomed, setZoomed] = useState(false);
  const [hitFlash, setHitFlash] = useState(false);
  const [manualInput, setManualInput] = useState('');
  const [scanningFile, setScanningFile] = useState(false);
  const [ocrLoading, setOcrLoading] = useState(false);
  const [aiAutoActive, setAiAutoActive] = useState(true);
  const [aiScanningNow, setAiScanningNow] = useState(false);
  const [scanEngine, setScanEngine] = useState<'auto' | 'ai_ink'>('auto');
  const [ocrSuggestions, setOcrSuggestions] = useState<string[]>([]);
  const [feedback, setFeedback] = useState<{ kind: 'added' | 'dup' | 'info' | 'error'; text: string } | null>(null);
  const [copiedAll, setCopiedAll] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);

  const scanModeRef = useRef(scanMode);
  scanModeRef.current = scanMode;
  const scanEngineRef = useRef(scanEngine);
  scanEngineRef.current = scanEngine;

  useEffect(() => {
    if (open) {
      setScanMode(mode);
      setFeedback(null);
      setOcrSuggestions([]);
      setCopiedAll(false);
      setConfirmClear(false);
      setTorchOn(false);
      setZoomed(false);
    }
  }, [open, mode]);

  const stopScanner = useCallback(() => {
    if (hitFlashTimerRef.current !== null) {
      window.clearTimeout(hitFlashTimerRef.current);
      hitFlashTimerRef.current = null;
    }
    if (aiAbortRef.current) {
      aiAbortRef.current.abort();
      aiAbortRef.current = null;
    }
    aiInFlightRef.current = false;
    lastAiSigRef.current = null;
    setAiScanningNow(false);
    const handle = scannerHandleRef.current;
    scannerHandleRef.current = null;
    if (handle) {
      handle.stop();
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    const videoEl = videoRef.current;
    if (videoEl && videoEl.srcObject) {
      const stream = videoEl.srcObject as MediaStream;
      stream.getTracks().forEach((track) => track.stop());
      videoEl.srcObject = null;
    }
    setCameraReady(false);
    setTorchOn(false);
    setZoomed(false);
    setHitFlash(false);
    setCameraCaps({ hasTorch: false, supportsZoom: false, minZoom: 1, maxZoom: 1 });
  }, []);

  const flashFeedback = useCallback(
    (kind: 'added' | 'dup' | 'info' | 'error', text: string) => {
      setFeedback({ kind, text });
    },
    [],
  );

  const processDetectedCode = useCallback(
    (rawText: string, source: ScannedCodeSource) => {
      const code = normalizeTrackingCode(rawText);
      if (!code || code.length < 3) return;

      if (scanModeRef.current === 'single') {
        if (handledRef.current) return;
        handledRef.current = true;
        playScanChime('new');
        stopScanner();
        onDetected(code);
        onClose();
        return;
      }

      // Batch continuous mode — strict deduplication
      const nowMs = Date.now();
      const outcome = appendUniqueScannedCode(activeBatchRef.current, code, source);
      if (outcome.duplicate) {
        // Throttle duplicate notifications only for rapid camera frame re-reads
        const isCameraSource = source === 'barcode' || source === 'qr';
        if (
          !isCameraSource ||
          lastFeedbackRef.current.code !== outcome.code ||
          nowMs - lastFeedbackRef.current.at > 1500
        ) {
          lastFeedbackRef.current = { code: outcome.code, at: nowMs };
          playScanChime('duplicate');
          flashFeedback('dup', `Mã ${outcome.code} đã có trong danh sách (bỏ qua lặp).`);
        }
        return;
      }

      if (outcome.added) {
        lastFeedbackRef.current = { code: outcome.code, at: nowMs };
        setBatch(outcome.nextList);
        playScanChime('new');
        navigator.vibrate?.(50);
        setHitFlash(true);
        if (hitFlashTimerRef.current !== null) window.clearTimeout(hitFlashTimerRef.current);
        hitFlashTimerRef.current = window.setTimeout(() => setHitFlash(false), 320);
        flashFeedback('added', `Đã thêm: ${outcome.code} (${outcome.item?.courierName || 'Khác'})`);
      }
    },
    [onDetected, onClose, stopScanner, setBatch, flashFeedback],
  );

  useEffect(() => {
    if (!open) {
      stopScanner();
      setSelectedDeviceId('');
      return;
    }
    handledRef.current = false;
    setCameraError('');
    setManualInput('');
    setCameraReady(false);
    setStatusMsg('Đang mở camera...');

    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError('Thiết bị không hỗ trợ mở camera trực tiếp. Bạn có thể chọn ảnh mã vạch/viết tay hoặc nhập mã bên dưới.');
      return;
    }

    let cancelled = false;

    async function waitForVideoFrame(video: HTMLVideoElement): Promise<void> {
      if (video.videoWidth > 0 && video.videoHeight > 0) return;
      await new Promise<void>((resolve) => {
        const done = () => {
          window.clearTimeout(timer);
          video.removeEventListener('loadedmetadata', onReady);
          video.removeEventListener('loadeddata', onReady);
          video.removeEventListener('canplay', onReady);
          resolve();
        };
        const onReady = () => {
          if (video.videoWidth > 0 && video.videoHeight > 0) done();
        };
        const timer = window.setTimeout(done, 4000);
        video.addEventListener('loadedmetadata', onReady);
        video.addEventListener('loadeddata', onReady);
        video.addEventListener('canplay', onReady);
      });
    }

    async function start() {
      try {
        let stream: MediaStream;
        try {
          stream = await navigator.mediaDevices.getUserMedia(
            getPreferredCameraConstraints(selectedDeviceId || undefined),
          );
        } catch {
          // Fallback to basic constraints if device rejects high resolution
          stream = await navigator.mediaDevices.getUserMedia({
            audio: false,
            video: selectedDeviceId
              ? { deviceId: { exact: selectedDeviceId } }
              : { facingMode: { ideal: 'environment' } },
          });
        }
        if (cancelled) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }
        streamRef.current = stream;

        if (navigator.mediaDevices.enumerateDevices) {
          try {
            const allDevices = await navigator.mediaDevices.enumerateDevices();
            if (!cancelled) {
              setDevices(allDevices.filter((d) => d.kind === 'videoinput'));
            }
          } catch {
            // Non-fatal
          }
        }

        const videoEl = videoRef.current;
        if (!videoEl || cancelled) {
          stream.getTracks().forEach((track) => track.stop());
          if (streamRef.current === stream) streamRef.current = null;
          return;
        }

        videoEl.srcObject = stream;
        await videoEl.play().catch(() => {});
        await waitForVideoFrame(videoEl);
        if (cancelled) {
          stopScanner();
          return;
        }

        if (videoEl.videoWidth === 0 || videoEl.videoHeight === 0) {
          stopScanner();
          setCameraError('Camera chưa gửi được hình ảnh. Hãy chọn ảnh chụp mã hoặc nhập mã thủ công.');
          return;
        }

        await applyContinuousFocus(stream);
        if (!cancelled) {
          setCameraCaps(getCameraCapabilities(stream));
          setCameraReady(true);
          setStatusMsg(
            scanModeRef.current === 'batch'
              ? 'Đưa mã vạch / QR vào khung (tự lấy nét, bỏ qua mã trùng).'
              : 'Đưa mã vạch hoặc QR vào khung để quét nhanh...',
          );
        }

        const handle = startEnhancedBarcodeScanner(
          videoEl,
          (text, source) => {
            if (!cancelled) {
              processDetectedCode(text, source);
            }
          },
          (engine) => {
            if (!cancelled && engine === 'native+zxing') {
              setStatusMsg(
                scanModeRef.current === 'batch'
                  ? 'Chế độ quét siêu nhạy — đưa lần lượt mã vào khung.'
                  : 'Chế độ quét siêu nhạy — hướng camera vào mã vạch / QR...',
              );
            }
          },
        );
        if (cancelled) {
          handle.stop();
          return;
        }
        scannerHandleRef.current = handle;
      } catch {
        if (!cancelled) {
          stopScanner();
          setCameraError(
            'Không mở được camera (thiếu quyền hoặc máy không có camera). Bạn vẫn có thể chọn ảnh mã vạch, đọc chữ viết tay hoặc nhập mã thủ công.',
          );
        }
      }
    }

    void start();

    return () => {
      cancelled = true;
      stopScanner();
    };
  }, [open, selectedDeviceId, processDetectedCode, stopScanner]);

  // Fast live AI auto-recognition loop for contiguous handwritten digit or alphanumeric codes
  useEffect(() => {
    if (!open || !cameraReady || cameraError || (!aiAutoActive && scanEngine !== 'ai_ink')) {
      if (aiAbortRef.current) {
        aiAbortRef.current.abort();
        aiAbortRef.current = null;
      }
      aiInFlightRef.current = false;
      setAiScanningNow(false);
      return;
    }

    let cancelled = false;
    let timerId: number | null = null;
    lastAiSigRef.current = null;

    const tickAi = async () => {
      if (cancelled || handledRef.current) return;
      const videoEl = videoRef.current;
      if (videoEl && videoEl.videoWidth > 0 && videoEl.readyState >= 2 && !aiInFlightRef.current) {
        const roi = captureViewfinderRoiBase64(videoEl, {
          cropRatioW: 0.88,
          cropRatioH: 0.48,
          maxWidth: 768,
          quality: 0.78,
          enhanceForInk: true,
        });
        if (roi) {
          const diff = computeFrameDiffScore(lastAiSigRef.current, roi.signature);
          const shouldCall = lastAiSigRef.current === null || diff >= 9;
          if (shouldCall) {
            lastAiSigRef.current = roi.signature;
            aiInFlightRef.current = true;
            setAiScanningNow(true);
            const controller = new AbortController();
            aiAbortRef.current = controller;
            try {
              const result = await recognizeHandwrittenTrackingCode(
                roi.base64,
                roi.mimeType,
                controller.signal,
              );
              if (!cancelled && !controller.signal.aborted && result.primaryCode) {
                const altSet = new Set<string>();
                for (const c of result.codes) {
                  for (const a of c.alternatives || []) {
                    if (a !== c.code) altSet.add(a);
                  }
                }
                setOcrSuggestions(Array.from(altSet).slice(0, 4));
                const source: ScannedCodeSource =
                  result.codes[0]?.source === 'barcode'
                    ? 'barcode'
                    : result.codes[0]?.source === 'qr'
                      ? 'qr'
                      : 'handwritten';
                processDetectedCode(result.primaryCode, source);
              }
            } catch {
              // Silent retry on next frame change (never interrupt live scanning)
            } finally {
              aiInFlightRef.current = false;
              if (aiAbortRef.current === controller) aiAbortRef.current = null;
              if (!cancelled) setAiScanningNow(false);
            }
          }
        }
      }

      if (!cancelled && !handledRef.current) {
        const intervalMs = scanEngineRef.current === 'ai_ink' ? 850 : 1350;
        timerId = window.setTimeout(() => {
          void tickAi();
        }, intervalMs);
      }
    };

    timerId = window.setTimeout(() => {
      void tickAi();
    }, 350);

    return () => {
      cancelled = true;
      if (timerId !== null) window.clearTimeout(timerId);
      if (aiAbortRef.current) {
        aiAbortRef.current.abort();
        aiAbortRef.current = null;
      }
      aiInFlightRef.current = false;
      setAiScanningNow(false);
    };
  }, [open, cameraReady, cameraError, aiAutoActive, scanEngine, processDetectedCode]);

  if (!open) return null;

  const handleImageUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setScanningFile(true);
    setFeedback(null);
    setOcrSuggestions([]);
    try {
      const decoded = await decodeBarcodeFromImageFile(file);
      if (decoded) {
        processDetectedCode(decoded.text, decoded.source);
      } else {
        flashFeedback('error', 'Không đọc được mã vạch/QR từ ảnh này. Thử ảnh rõ hơn hoặc bấm "Chữ viết tay".');
      }
    } catch {
      flashFeedback('error', 'Không đọc được mã vạch/QR từ ảnh này. Thử ảnh rõ hơn hoặc bấm "Chữ viết tay".');
    } finally {
      setScanningFile(false);
      e.target.value = '';
    }
  };

  const applyOcrCodes = (codes: OcrCodeResult[], primaryCode: string) => {
    if (!primaryCode) {
      setOcrSuggestions([]);
      flashFeedback('error', 'Không đọc thấy mã viết tay rõ nét. Chụp gần nét mực, đủ sáng và thử lại.');
      return;
    }

    const altSet = new Set<string>();
    for (const c of codes) {
      for (const a of c.alternatives || []) {
        if (a !== c.code) altSet.add(a);
      }
    }
    setOcrSuggestions(Array.from(altSet).slice(0, 4));

    if (scanModeRef.current === 'single') {
      processDetectedCode(primaryCode, 'handwritten');
      return;
    }
    let next = activeBatchRef.current;
    let addedCount = 0;
    let dupCount = 0;
    for (const c of codes) {
      const res = appendUniqueScannedCode(next, c.code, 'handwritten');
      if (res.added) {
        next = res.nextList;
        addedCount += 1;
      } else if (res.duplicate) {
        dupCount += 1;
      }
    }
    setBatch(next);
    if (addedCount > 0) {
      playScanChime('new');
      const hasAlts = altSet.size > 0;
      flashFeedback(
        'added',
        `Đã đọc & thêm ${addedCount} mã viết tay${dupCount > 0 ? ` (bỏ ${dupCount} trùng)` : ''}${hasAlts ? ' — kiểm tra gợi ý bên dưới nếu nét mực mờ.' : '.'}`,
      );
    } else if (dupCount > 0) {
      playScanChime('duplicate');
      flashFeedback('dup', `Các mã trong ảnh đã có sẵn (${dupCount} mã trùng).`);
    }
  };

  const handleOcrScan = async () => {
    const videoEl = videoRef.current;
    if (!videoEl || !cameraReady || videoEl.videoWidth === 0) {
      ocrFileRef.current?.click();
      return;
    }
    const frame = captureViewfinderRoiBase64(videoEl, {
      cropRatioW: 0.94,
      cropRatioH: 0.65,
      maxWidth: 960,
      quality: 0.84,
      enhanceForInk: true,
    });
    if (!frame) return;
    setOcrLoading(true);
    setOcrSuggestions([]);
    flashFeedback('info', 'AI đang đọc mã viết tay (dãy số / chữ + số)...');
    try {
      const result = await recognizeHandwrittenTrackingCode(frame.base64, frame.mimeType);
      applyOcrCodes(result.codes, result.primaryCode);
    } catch (err) {
      flashFeedback('error', err instanceof Error ? err.message : 'Không đọc được chữ viết tay lúc này.');
    } finally {
      setOcrLoading(false);
    }
  };

  const handleOcrFileUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setOcrLoading(true);
    setOcrSuggestions([]);
    flashFeedback('info', 'Đang tăng nét mực & đọc mã viết tay...');
    try {
      const { base64, mimeType } = await fileToCompressedBase64(file, 1600, true);
      const result = await recognizeHandwrittenTrackingCode(base64, mimeType);
      applyOcrCodes(result.codes, result.primaryCode);
    } catch (err) {
      flashFeedback('error', err instanceof Error ? err.message : 'Không đọc được chữ viết tay từ ảnh.');
    } finally {
      setOcrLoading(false);
      e.target.value = '';
    }
  };

  const handleManualSubmit = (e: FormEvent) => {
    e.preventDefault();
    const code = normalizeTrackingCode(manualInput);
    if (!code || code.length < 3) {
      flashFeedback('error', 'Mã vận đơn cần ít nhất 3 ký tự hợp lệ.');
      return;
    }
    processDetectedCode(code, 'manual');
    setManualInput('');
  };

  const handleCopyAll = async () => {
    if (activeBatch.length === 0) return;
    const text = formatScannedBatchForCopy(activeBatch);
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
    setCopiedAll(true);
    flashFeedback('added', `Đã sao chép ${activeBatch.length} mã vận đơn.`);
    window.setTimeout(() => setCopiedAll(false), 2000);
  };

  const handleRemoveOne = (code: string) => {
    const next = removeScannedCode(activeBatch, code);
    setBatch(next);
    flashFeedback('info', `Đã xóa mã ${code}.`);
  };

  const handleClearAll = () => {
    setBatch([]);
    setConfirmClear(false);
    flashFeedback('info', 'Đã xóa toàn bộ danh sách mã đã quét.');
  };

  const detectedCourier = manualInput.trim() ? detectCourierName(manualInput) : '';

  return (
    <div
      className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center bg-black/65 sm:p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="scanner-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          stopScanner();
          onClose();
        }
      }}
    >
      <div className="w-full max-w-lg max-h-[94vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-surface p-5 border border-line shadow-xl">
        <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-line sm:hidden" />
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2 min-w-0">
            <ScanLine className="h-5 w-5 text-brand shrink-0" />
            <h2 id="scanner-modal-title" className="text-base font-bold text-ink truncate">
              {title}
            </h2>
          </div>
          <button
            type="button"
            onClick={() => {
              stopScanner();
              onClose();
            }}
            aria-label="Đóng trình quét mã vận đơn"
            className="flex h-10 w-10 items-center justify-center rounded-full text-ink-secondary hover:bg-surface-muted hover:text-ink transition-colors shrink-0 cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Mode toggle: Single vs Continuous Batch */}
        <div
          role="tablist"
          aria-label="Chế độ quét mã"
          className="grid grid-cols-2 gap-1 rounded-xl bg-surface-muted p-1 mb-3.5"
        >
          <button
            type="button"
            role="tab"
            aria-selected={scanMode === 'batch'}
            onClick={() => {
              setScanMode('batch');
              setFeedback(null);
            }}
            className={`h-9 rounded-lg text-xs font-semibold cursor-pointer ${
              scanMode === 'batch' ? 'bg-surface text-ink shadow-xs' : 'text-ink-secondary hover:text-ink'
            }`}
          >
            Quét liên tục ({activeBatch.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={scanMode === 'single'}
            onClick={() => {
              setScanMode('single');
              setFeedback(null);
            }}
            className={`h-9 rounded-lg text-xs font-semibold cursor-pointer ${
              scanMode === 'single' ? 'bg-surface text-ink shadow-xs' : 'text-ink-secondary hover:text-ink'
            }`}
          >
            Quét 1 đơn
          </button>
        </div>

        {/* Camera Viewfinder */}
        <div
          className={`relative overflow-hidden rounded-2xl bg-ink flex items-center justify-center ${
            scanMode === 'batch' ? 'aspect-[16/9]' : 'aspect-[4/3]'
          }`}
        >
          <video
            ref={videoRef}
            muted
            playsInline
            className={`h-full w-full object-cover ${cameraError ? 'opacity-20' : ''}`}
          />

          {!cameraError && (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
              <div
                className={`relative h-36 w-64 max-w-[82%] transition-transform duration-150 ${
                  hitFlash ? 'scale-105' : 'scale-100'
                }`}
              >
                <span
                  className={`absolute left-0 top-0 h-6 w-6 border-l-3 border-t-3 rounded-tl-md ${
                    hitFlash ? 'border-ok' : 'border-brand'
                  }`}
                />
                <span
                  className={`absolute right-0 top-0 h-6 w-6 border-r-3 border-t-3 rounded-tr-md ${
                    hitFlash ? 'border-ok' : 'border-brand'
                  }`}
                />
                <span
                  className={`absolute left-0 bottom-0 h-6 w-6 border-l-3 border-b-3 rounded-bl-md ${
                    hitFlash ? 'border-ok' : 'border-brand'
                  }`}
                />
                <span
                  className={`absolute right-0 bottom-0 h-6 w-6 border-r-3 border-b-3 rounded-br-md ${
                    hitFlash ? 'border-ok' : 'border-brand'
                  }`}
                />
                <div
                  className={`absolute inset-x-2 top-1/2 h-0.5 ${
                    hitFlash ? 'bg-ok' : 'bg-brand/85'
                  }`}
                />
              </div>
            </div>
          )}

          {cameraError && (
            <div className="absolute inset-0 flex flex-col items-center justify-center p-5 text-center text-white">
              <Camera className="h-8 w-8 opacity-75 mb-2" />
              <p className="text-xs leading-relaxed opacity-90">{cameraError}</p>
            </div>
          )}

          {!cameraError && cameraReady && (
            <div className="absolute right-3 top-3 flex items-center gap-1.5">
              {cameraCaps.hasTorch && (
                <button
                  type="button"
                  onClick={() => {
                    const next = !torchOn;
                    void setTrackTorch(streamRef.current, next).then((ok) => {
                      if (ok) setTorchOn(next);
                    });
                  }}
                  aria-label={torchOn ? 'Tắt đèn flash' : 'Bật đèn flash'}
                  className={`flex h-9 w-9 items-center justify-center rounded-full text-white transition-colors cursor-pointer ${
                    torchOn ? 'bg-amber-500' : 'bg-black/55 hover:bg-black/75'
                  }`}
                >
                  {torchOn ? <Flashlight className="h-4 w-4" /> : <FlashlightOff className="h-4 w-4" />}
                </button>
              )}

              {cameraCaps.supportsZoom && (
                <button
                  type="button"
                  onClick={() => {
                    const next = !zoomed;
                    const targetZoom = next
                      ? Math.min(cameraCaps.maxZoom, Math.max(cameraCaps.minZoom, 2))
                      : cameraCaps.minZoom;
                    void setTrackZoom(streamRef.current, targetZoom).then((ok) => {
                      if (ok) setZoomed(next);
                    });
                  }}
                  aria-label={zoomed ? 'Thu nhỏ camera 1x' : 'Phóng to camera 2x'}
                  className={`flex h-9 px-2.5 items-center gap-1 justify-center rounded-full text-[11px] font-bold text-white transition-colors cursor-pointer ${
                    zoomed ? 'bg-brand' : 'bg-black/55 hover:bg-black/75'
                  }`}
                >
                  <ZoomIn className="h-3.5 w-3.5" />
                  {zoomed ? '2×' : '1×'}
                </button>
              )}

              {devices.length > 1 && (
                <button
                  type="button"
                  onClick={() => {
                    const activeTrackDeviceId =
                      streamRef.current?.getVideoTracks()[0]?.getSettings().deviceId || '';
                    const currentId = selectedDeviceId || activeTrackDeviceId;
                    const currentIdx = devices.findIndex((d) => d.deviceId === currentId);
                    const nextIdx = currentIdx >= 0 ? (currentIdx + 1) % devices.length : 0;
                    const nextId = devices[nextIdx]?.deviceId;
                    if (nextId) setSelectedDeviceId(nextId);
                  }}
                  aria-label="Đổi camera quét mã"
                  className="flex h-9 w-9 items-center justify-center rounded-full bg-black/55 text-white hover:bg-black/75 transition-colors cursor-pointer"
                >
                  <RefreshCw className="h-4 w-4" />
                </button>
              )}
            </div>
          )}

          {!cameraError && cameraReady && (aiAutoActive || scanEngine === 'ai_ink') && (
            <div className="pointer-events-none absolute left-3 bottom-2.5 inline-flex items-center gap-1.5 rounded-full bg-black/65 px-2.5 py-1 text-[11px] font-semibold text-white">
              <Sparkles className={`h-3 w-3 ${aiScanningNow ? 'text-amber-300 animate-pulse' : 'text-ok'}`} />
              <span>
                {aiScanningNow
                  ? 'AI đang đọc khung...'
                  : 'AI tự động nhận diện dãy số & chữ+số'}
              </span>
            </div>
          )}
        </div>

        {/* Fast AI Engine selector */}
        <div className="mt-2.5 grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={() => {
              setScanEngine('auto');
              setAiAutoActive(true);
            }}
            className={`h-8 inline-flex items-center justify-center gap-1 rounded-lg border text-[11px] font-semibold cursor-pointer ${
              scanEngine === 'auto'
                ? 'border-brand bg-brand-soft text-brand'
                : 'border-line bg-canvas text-ink-secondary hover:text-ink'
            }`}
          >
            <ScanLine className="h-3.5 w-3.5 shrink-0" />
            Tự động (QR/Vạch/AI)
          </button>
          <button
            type="button"
            onClick={() => {
              setScanEngine('ai_ink');
              setAiAutoActive(true);
            }}
            className={`h-8 inline-flex items-center justify-center gap-1 rounded-lg border text-[11px] font-semibold cursor-pointer ${
              scanEngine === 'ai_ink'
                ? 'border-brand bg-brand-soft text-brand'
                : 'border-line bg-canvas text-ink-secondary hover:text-ink'
            }`}
          >
            <Sparkles className="h-3.5 w-3.5 shrink-0" />
            AI viết tay tức thì
          </button>
        </div>

        {/* Live status or feedback */}
        {feedback ? (
          <div className="mt-2.5 space-y-1.5">
            <p
              role="status"
              aria-live="polite"
              className={`rounded-xl px-3 py-2 text-center text-xs font-semibold ${
                feedback.kind === 'added'
                  ? 'bg-ok-soft text-ok'
                  : feedback.kind === 'dup'
                    ? 'bg-warn-soft text-warn'
                    : feedback.kind === 'error'
                      ? 'bg-danger-soft text-danger'
                      : 'bg-canvas text-ink-secondary'
              }`}
            >
              {feedback.text}
            </p>
            {ocrSuggestions.length > 0 && (
              <div className="flex flex-wrap items-center justify-center gap-1.5 text-[11px]">
                <span className="text-ink-muted">Gợi ý nét mực khác:</span>
                {ocrSuggestions.map((alt) => (
                  <button
                    key={alt}
                    type="button"
                    onClick={() => processDetectedCode(alt, 'handwritten')}
                    className="rounded-md border border-line bg-canvas px-2 py-0.5 font-mono font-semibold text-ink hover:border-brand hover:text-brand cursor-pointer"
                  >
                    + {alt}
                  </button>
                ))}
              </div>
            )}
          </div>
        ) : (
          <p className="mt-2.5 text-center text-xs text-ink-secondary">
            {cameraError
              ? 'Hỗ trợ QR, mã vạch (Code 128, Code 39, EAN) và đọc chữ viết tay'
              : statusMsg}
          </p>
        )}

        {/* Photo barcode & Handwritten OCR actions */}
        <div className="mt-3 grid grid-cols-2 gap-2">
          <button
            type="button"
            disabled={scanningFile}
            onClick={() => fileRef.current?.click()}
            className="h-10 inline-flex items-center justify-center gap-1.5 rounded-xl border border-line bg-canvas text-xs font-semibold text-ink hover:bg-surface-muted disabled:opacity-60 whitespace-nowrap cursor-pointer"
          >
            <ImageUp className="h-4 w-4 text-brand shrink-0" />
            {scanningFile ? 'Đang quét ảnh...' : 'Ảnh mã vạch / QR'}
          </button>

          <button
            type="button"
            disabled={ocrLoading}
            onClick={() => void handleOcrScan()}
            className="h-10 inline-flex items-center justify-center gap-1.5 rounded-xl border border-line bg-surface text-xs font-semibold text-ink hover:bg-surface-muted disabled:opacity-60 whitespace-nowrap cursor-pointer"
          >
            {ocrLoading ? (
              <Loader2 className="h-4 w-4 text-brand animate-spin shrink-0" />
            ) : (
              <PenLine className="h-4 w-4 text-brand shrink-0" />
            )}
            {cameraReady ? 'Đọc chữ viết tay' : 'Ảnh chữ viết tay'}
          </button>

          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            onChange={(e) => void handleImageUpload(e)}
            className="hidden"
          />
          <input
            ref={ocrFileRef}
            type="file"
            accept="image/*"
            onChange={(e) => void handleOcrFileUpload(e)}
            className="hidden"
          />
        </div>

        {/* Manual entry fallback */}
        <form onSubmit={handleManualSubmit} className="mt-3.5 pt-3.5 border-t border-line space-y-2">
          <label htmlFor="manual-barcode-input" className="block text-xs font-semibold text-ink-secondary">
            {scanMode === 'batch' ? 'Thêm nhanh mã vào danh sách' : 'Hoặc nhập / dán nhanh mã vận đơn'}
          </label>
          <div className="flex gap-2">
            <input
              id="manual-barcode-input"
              type="text"
              value={manualInput}
              onChange={(e) => setManualInput(e.target.value)}
              placeholder="VD: JT88241092, SPXVN..."
              className="flex-1 min-w-0 h-10 rounded-xl border border-line bg-canvas px-3.5 font-mono text-sm uppercase text-ink placeholder:normal-case placeholder:font-sans placeholder:text-ink-muted focus:border-brand focus:bg-surface focus:outline-none"
            />
            <button
              type="submit"
              className="h-10 rounded-xl bg-brand px-4 text-xs font-semibold text-white hover:bg-brand-hover whitespace-nowrap shrink-0 cursor-pointer"
            >
              {scanMode === 'batch' ? 'Thêm' : 'Dùng mã'}
            </button>
          </div>
          {detectedCourier && (
            <p className="text-xs text-ink-muted">
              Hãng gợi ý: <span className="font-semibold text-ink">{detectedCourier}</span>
            </p>
          )}
        </form>

        {/* Continuous Batch List */}
        {scanMode === 'batch' && (
          <section aria-label="Danh sách mã đã quét" className="mt-4 pt-3.5 border-t border-line">
            <div className="flex items-center justify-between gap-2 mb-2.5">
              <p className="text-xs font-bold text-ink">
                Đã quét: <span className="font-mono text-brand tabular-nums">{activeBatch.length}</span> đơn
              </p>

              {activeBatch.length > 0 && (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => void handleCopyAll()}
                    className="h-8 inline-flex items-center gap-1 rounded-lg bg-brand px-2.5 text-xs font-semibold text-white hover:bg-brand-hover whitespace-nowrap cursor-pointer"
                  >
                    {copiedAll ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                    {copiedAll ? 'Đã chép' : 'Sao chép tất cả'}
                  </button>

                  {confirmClear ? (
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={handleClearAll}
                        className="h-8 rounded-lg bg-danger px-2 text-xs font-semibold text-white cursor-pointer"
                      >
                        Xóa hết
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmClear(false)}
                        className="h-8 rounded-lg px-1.5 text-xs text-ink-secondary hover:bg-surface-muted cursor-pointer"
                      >
                        Hủy
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmClear(true)}
                      aria-label="Xóa tất cả mã đã quét"
                      className="h-8 inline-flex items-center gap-1 rounded-lg border border-line px-2 text-xs font-semibold text-danger hover:bg-danger-soft cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Xóa hết
                    </button>
                  )}
                </div>
              )}
            </div>

            {activeBatch.length === 0 ? (
              <div className="rounded-xl border border-dashed border-line bg-canvas px-4 py-5 text-center text-xs text-ink-muted">
                Chưa có mã nào. Hướng camera vào mã vạch / QR hoặc nhập tay để quét liên tục — mã trùng sẽ tự động bỏ qua.
              </div>
            ) : (
              <ul className="max-h-48 overflow-y-auto divide-y divide-line rounded-xl border border-line bg-canvas">
                {activeBatch.map((item) => (
                  <li
                    key={item.code}
                    className="flex items-center justify-between gap-2 px-3 py-2 text-xs"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        if (onUseCode) {
                          stopScanner();
                          onUseCode(item.code);
                          onClose();
                        }
                      }}
                      className="min-w-0 flex-1 text-left cursor-pointer hover:text-brand"
                    >
                      <p className="font-mono font-bold text-ink truncate tabular-nums">
                        {item.code}
                      </p>
                      <p className="text-[11px] text-ink-muted truncate">
                        {item.courierName} · {SCANNED_SOURCE_LABELS[item.source]}
                      </p>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRemoveOne(item.code)}
                      aria-label={`Xóa mã ${item.code}`}
                      className="flex h-8 w-8 items-center justify-center rounded-lg text-ink-muted hover:bg-danger-soft hover:text-danger shrink-0 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}
      </div>
    </div>
  );
}

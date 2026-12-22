import { useCallback, useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  Camera,
  Circle,
  LocateFixed,
  Loader2,
  MapPin,
  Mic,
  MicOff,
  PenLine,
  RefreshCw,
  ScanLine,
  Square,
  Trash2,
  Upload,
  Video,
  X,
} from 'lucide-react';
import { FIELD_LIMITS, type ReturnReason, type ReturnVideoCategory } from '../types';
import {
  RETURN_VIDEO_CATEGORY_LABELS,
  buildReturnVideoFileName,
  detectCourierName,
  formatDurationSec,
  formatFileSize,
  formatWatermarkTimestamp,
  normalizeTrackingCode,
  pickSupportedVideoMimeType,
  validateReturnParcelInput,
} from '../utils/returnParcel';
import {
  applyContinuousFocus,
  captureViewfinderRoiBase64,
  computeFrameDiffScore,
  fetchCurrentLocationLabel,
  fileToCompressedBase64,
  playScanChime,
  recognizeHandwrittenTrackingCode,
  startEnhancedBarcodeScanner,
  type EnhancedScannerHandle,
  type OcrCodeResult,
} from '../utils/barcodeReader';
import { capturePosterFromVideoBlob, type StoredReturnPhotoItem } from '../lib/videoStore';
import { buildReturnPhotoFileName } from '../utils/orderGrouping';
import { createSafeId } from '../utils/ledger';
import { BarcodeScannerModal } from './BarcodeScannerModal';

interface ReturnVideoModalProps {
  open: boolean;
  initialTrackingCode?: string;
  initialCategory?: ReturnVideoCategory;
  onClose: () => void;
  onSave: (payload: {
    trackingCode: string;
    courierName: string;
    customerName: string;
    customerPhone: string;
    videoCategory: ReturnVideoCategory;
    reason: ReturnReason;
    note: string;
    durationSec: number;
    videoBlob: Blob | null;
    videoMimeType: string;
    thumbnailDataUrl: string;
    photos: StoredReturnPhotoItem[];
    locationLabel: string;
    fileName: string;
    recordedAt: string;
  }) => Promise<void>;
}

export function ReturnVideoModal({
  open,
  initialTrackingCode = '',
  initialCategory = 'recovery',
  onClose,
  onSave,
}: ReturnVideoModalProps) {
  const previewVideoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const autoScanHandleRef = useRef<EnhancedScannerHandle | null>(null);
  const rafRef = useRef<number | null>(null);
  const timerRef = useRef<number | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const ocrFileInputRef = useRef<HTMLInputElement>(null);
  const extraPhotoInputRef = useRef<HTMLInputElement>(null);

  const [trackingCode, setTrackingCode] = useState(initialTrackingCode);
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [videoCategory, setVideoCategory] = useState<ReturnVideoCategory>(initialCategory);
  const [note, setNote] = useState('');
  const [locationLabel, setLocationLabel] = useState('');
  const [locating, setLocating] = useState(false);
  const [locationError, setLocationError] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});

  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [audioEnabled, setAudioEnabled] = useState(true);
  const [watermarkEnabled, setWatermarkEnabled] = useState(true);
  const [autoScanEnabled, setAutoScanEnabled] = useState(true);
  const [lastAutoDetected, setLastAutoDetected] = useState('');
  const [ocrLoading, setOcrLoading] = useState(false);
  const [ocrMessage, setOcrMessage] = useState('');
  const [ocrCandidates, setOcrCandidates] = useState<string[]>([]);

  const [cameraError, setCameraError] = useState('');
  const [cameraReady, setCameraReady] = useState(false);
  const [recording, setRecording] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [clockText, setClockText] = useState(() => formatWatermarkTimestamp(new Date()));
  const [recordedBlob, setRecordedBlob] = useState<Blob | null>(null);
  const [recordedMime, setRecordedMime] = useState('');
  const [recordedUrl, setRecordedUrl] = useState('');
  const [recordedAt, setRecordedAt] = useState('');
  const [saving, setSaving] = useState(false);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [capturedPhotos, setCapturedPhotos] = useState<StoredReturnPhotoItem[]>([]);
  const [photoFlash, setPhotoFlash] = useState(false);
  const [zoomPhoto, setZoomPhoto] = useState<StoredReturnPhotoItem | null>(null);

  const watermarkDataRef = useRef({
    code: 'CHUA_CO_MA',
    categoryLabel: RETURN_VIDEO_CATEGORY_LABELS.recovery,
    location: '',
  });
  watermarkDataRef.current = {
    code: normalizeTrackingCode(trackingCode) || 'CHUA_CO_MA',
    categoryLabel: RETURN_VIDEO_CATEGORY_LABELS[videoCategory],
    location: locationLabel.trim(),
  };

  const stopAutoScanner = useCallback(() => {
    const handle = autoScanHandleRef.current;
    autoScanHandleRef.current = null;
    if (handle) {
      handle.stop();
    }
  }, []);

  const stopCameraTracks = useCallback(() => {
    stopAutoScanner();
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      try {
        recorderRef.current.stop();
      } catch {
        // Ignore
      }
    }
    recorderRef.current = null;
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (previewVideoRef.current) {
      previewVideoRef.current.srcObject = null;
    }
    setCameraReady(false);
  }, [stopAutoScanner]);

  const revokeRecordedUrl = useCallback(() => {
    setRecordedUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return '';
    });
  }, []);

  const requestLocation = useCallback(async () => {
    setLocating(true);
    setLocationError('');
    try {
      const result = await fetchCurrentLocationLabel();
      setLocationLabel(result.label);
    } catch {
      setLocationError('Chưa lấy được GPS (có thể nhập tay vị trí bên dưới).');
    } finally {
      setLocating(false);
    }
  }, []);

  // Reset state & fetch GPS when modal opens
  useEffect(() => {
    if (!open) {
      stopCameraTracks();
      revokeRecordedUrl();
      setRecording(false);
      setRecordedBlob(null);
      setElapsedSec(0);
      setLastAutoDetected('');
      setOcrMessage('');
      setOcrCandidates([]);
      setCapturedPhotos([]);
      setZoomPhoto(null);
      return;
    }
    setTrackingCode(initialTrackingCode);
    setCustomerName('');
    setCustomerPhone('');
    setVideoCategory(initialCategory);
    setNote('');
    setErrors({});
    setRecordedBlob(null);
    setRecordedMime('');
    setRecordedAt('');
    setElapsedSec(0);
    setCameraError('');
    setLastAutoDetected('');
    setOcrMessage('');
    setOcrCandidates([]);
    setCapturedPhotos([]);
    setZoomPhoto(null);
    setLocationLabel('');
    setLocationError('');
    void requestLocation();
  }, [open, initialTrackingCode, initialCategory, stopCameraTracks, revokeRecordedUrl, requestLocation]);

  // Keep live date/time clock updated on preview
  useEffect(() => {
    if (!open || recordedBlob) return;
    setClockText(formatWatermarkTimestamp(new Date()));
    const id = window.setInterval(() => {
      setClockText(formatWatermarkTimestamp(new Date()));
    }, 1000);
    return () => window.clearInterval(id);
  }, [open, recordedBlob]);

  // Open live camera when modal is open and no recorded video is loaded
  useEffect(() => {
    if (!open || recordedBlob || scannerOpen) {
      stopCameraTracks();
      return;
    }

    let cancelled = false;
    setCameraError('');
    setCameraReady(false);

    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError('Trình duyệt không hỗ trợ quay trực tiếp. Bạn có thể chọn video từ máy bên dưới.');
      return;
    }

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

    async function initCamera() {
      try {
        let stream: MediaStream;
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            video: { facingMode: { ideal: facingMode }, width: { ideal: 1280 }, height: { ideal: 720 } },
            audio: audioEnabled,
          });
        } catch {
          stream = await navigator.mediaDevices.getUserMedia({
            video: { facingMode: { ideal: facingMode } },
            audio: false,
          });
        }

        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        const videoEl = previewVideoRef.current;
        if (videoEl) {
          videoEl.srcObject = stream;
          await videoEl.play().catch(() => {});
          await waitForVideoFrame(videoEl);
          if (!cancelled && videoEl.videoWidth > 0) {
            await applyContinuousFocus(stream);
            setCameraReady(true);
          }
        }
      } catch {
        if (!cancelled) {
          setCameraError(
            'Không truy cập được camera (chưa cấp quyền hoặc máy không có camera). Bạn vẫn có thể chọn video có sẵn, chụp/tải ảnh mã viết tay hoặc lưu biên bản hàng hoàn.',
          );
        }
      }
    }

    void initCamera();

    return () => {
      cancelled = true;
      stopCameraTracks();
    };
  }, [open, facingMode, audioEnabled, recordedBlob, scannerOpen, stopCameraTracks]);

  // Continuously auto-scan barcodes/QR from live camera frame to stamp onto the video automatically
  useEffect(() => {
    if (!open || recordedBlob || scannerOpen || !autoScanEnabled || !cameraReady || cameraError) {
      stopAutoScanner();
      return;
    }
    const videoEl = previewVideoRef.current;
    if (!videoEl || videoEl.videoWidth === 0) return;

    let lastCode = '';
    const handle = startEnhancedBarcodeScanner(videoEl, (rawText) => {
      const code = normalizeTrackingCode(rawText);
      if (!code || code.length < 3) return;
      if (code === lastCode) return;
      lastCode = code;
      setTrackingCode(code);
      setLastAutoDetected(code);
      setErrors((prev) => ({ ...prev, trackingCode: '' }));
      playScanChime('new');
      navigator.vibrate?.(50);
    });
    autoScanHandleRef.current = handle;

    return () => {
      stopAutoScanner();
    };
  }, [open, recordedBlob, scannerOpen, autoScanEnabled, cameraReady, cameraError, stopAutoScanner]);

  // Also run lightweight ROI AI OCR automatically when autoScan is active so handwritten codes stamp immediately
  useEffect(() => {
    if (!open || recordedBlob || scannerOpen || !autoScanEnabled || !cameraReady || cameraError || recording) {
      return;
    }
    const videoEl = previewVideoRef.current;
    if (!videoEl) return;

    let cancelled = false;
    let inFlight = false;
    let lastSig: Uint8Array | null = null;
    let lastCode = '';
    let activeAbort: AbortController | null = null;
    let timerId: number | null = null;

    const tickAi = async () => {
      if (cancelled) return;
      if (videoEl.videoWidth > 0 && videoEl.readyState >= 2 && !inFlight) {
        const roi = captureViewfinderRoiBase64(videoEl, {
          cropRatioW: 0.88,
          cropRatioH: 0.5,
          maxWidth: 768,
          quality: 0.78,
          enhanceForInk: true,
        });
        if (roi) {
          const diff = computeFrameDiffScore(lastSig, roi.signature);
          if (lastSig === null || diff >= 10) {
            lastSig = roi.signature;
            inFlight = true;
            const controller = new AbortController();
            activeAbort = controller;
            try {
              const result = await recognizeHandwrittenTrackingCode(
                roi.base64,
                roi.mimeType,
                controller.signal,
              );
              const code = normalizeTrackingCode(result.primaryCode || '');
              if (!cancelled && !controller.signal.aborted && code.length >= 3 && code !== lastCode) {
                lastCode = code;
                setTrackingCode(code);
                setLastAutoDetected(code);
                setErrors((prev) => ({ ...prev, trackingCode: '' }));
                const uniq = new Set<string>();
                for (const c of result.codes) {
                  uniq.add(c.code);
                  for (const alt of c.alternatives || []) uniq.add(alt);
                }
                setOcrCandidates(Array.from(uniq).slice(0, 6));
                setOcrMessage(`AI tự nhận: ${code}`);
                playScanChime('new');
                navigator.vibrate?.(50);
              }
            } catch {
              // Silent background retry
            } finally {
              inFlight = false;
              if (activeAbort === controller) activeAbort = null;
            }
          }
        }
      }
      if (!cancelled) {
        timerId = window.setTimeout(() => {
          void tickAi();
        }, 1450);
      }
    };

    timerId = window.setTimeout(() => {
      void tickAi();
    }, 600);

    return () => {
      cancelled = true;
      if (timerId !== null) window.clearTimeout(timerId);
      if (activeAbort) activeAbort.abort();
    };
  }, [open, recordedBlob, scannerOpen, autoScanEnabled, cameraReady, cameraError, recording]);

  if (!open) return null;

  const applyOcrResponse = (codes: OcrCodeResult[], primaryCode: string) => {
    if (!primaryCode) {
      setOcrMessage('Không tìm thấy mã viết tay rõ nét trong ảnh. Hãy đưa gần hơn, đủ sáng và thử lại.');
      setOcrCandidates([]);
      return;
    }
    setTrackingCode(primaryCode);
    setLastAutoDetected(primaryCode);
    setErrors((prev) => ({ ...prev, trackingCode: '' }));
    const uniq = new Set<string>();
    for (const c of codes) {
      uniq.add(c.code);
      for (const alt of c.alternatives || []) uniq.add(alt);
    }
    const allCandidates = Array.from(uniq).slice(0, 6);
    setOcrCandidates(allCandidates);
    const primaryConfidence = codes[0]?.confidence;
    setOcrMessage(
      primaryConfidence === 'low'
        ? `Đã nhận diện: ${primaryCode} (nét mực mờ — kiểm tra lại hoặc chọn gợi ý bên dưới)`
        : `Đã nhận diện mã viết tay / in: ${primaryCode}`,
    );
    playScanChime('new');
  };

  const handleOcrFromCameraFrame = async () => {
    const videoEl = previewVideoRef.current;
    if (!videoEl || !cameraReady || videoEl.videoWidth === 0) {
      ocrFileInputRef.current?.click();
      return;
    }
    const frame = captureViewfinderRoiBase64(videoEl, {
      cropRatioW: 0.94,
      cropRatioH: 0.68,
      maxWidth: 960,
      quality: 0.84,
      enhanceForInk: true,
    });
    if (!frame) {
      setOcrMessage('Chưa chụp được khung hình camera.');
      return;
    }
    setOcrLoading(true);
    setOcrMessage('AI đang đọc mã viết tay (dãy số / chữ + số)...');
    setOcrCandidates([]);
    try {
      const result = await recognizeHandwrittenTrackingCode(frame.base64, frame.mimeType);
      applyOcrResponse(result.codes, result.primaryCode);
    } catch (err) {
      setOcrMessage(err instanceof Error ? err.message : 'Không đọc được mã từ khung hình.');
    } finally {
      setOcrLoading(false);
    }
  };

  const handleOcrImageUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setOcrLoading(true);
    setOcrMessage('Đang tăng nét mực & đọc mã viết tay...');
    setOcrCandidates([]);
    try {
      const { base64, mimeType } = await fileToCompressedBase64(file, 1600, true);
      const result = await recognizeHandwrittenTrackingCode(base64, mimeType);
      applyOcrResponse(result.codes, result.primaryCode);
    } catch (err) {
      setOcrMessage(err instanceof Error ? err.message : 'Không đọc được mã từ ảnh.');
    } finally {
      setOcrLoading(false);
      e.target.value = '';
    }
  };

  const drawWatermarkOnContext = (
    ctx: CanvasRenderingContext2D,
    vw: number,
    vh: number,
    stampTime: Date,
  ) => {
    const pad = Math.round(Math.max(12, vw * 0.02));
    const fontSize = Math.round(Math.max(13, vw * 0.026));
    const lineHeight = Math.round(fontSize * 1.42);
    const hasLocation = Boolean(watermarkDataRef.current.location);
    const linesCount = hasLocation ? 3 : 2;
    const boxH = lineHeight * linesCount + pad;
    const boxW = Math.min(vw - pad * 2, Math.round(vw * 0.86));
    const boxY = vh - boxH - pad;

    ctx.fillStyle = 'rgba(37, 24, 25, 0.78)';
    ctx.fillRect(pad, boxY, boxW, boxH);

    const textX = pad + 10;
    const maxTextW = boxW - 20;

    ctx.fillStyle = '#FFFFFF';
    ctx.font = `700 ${fontSize}px "IBM Plex Mono", monospace`;
    ctx.fillText(
      `${watermarkDataRef.current.code} · ${watermarkDataRef.current.categoryLabel}`,
      textX,
      boxY + lineHeight,
      maxTextW,
    );

    ctx.font = `600 ${Math.round(fontSize * 0.9)}px "IBM Plex Mono", monospace`;
    ctx.fillStyle = '#FCD34D';
    ctx.fillText(
      formatWatermarkTimestamp(stampTime),
      textX,
      boxY + lineHeight * 2,
      maxTextW,
    );

    if (hasLocation) {
      ctx.font = `500 ${Math.round(fontSize * 0.82)}px "Be Vietnam Pro", sans-serif`;
      ctx.fillStyle = '#E5E7EB';
      ctx.fillText(
        `📍 ${watermarkDataRef.current.location}`,
        textX,
        boxY + lineHeight * 3 - 2,
        maxTextW,
      );
    }
  };

  const handleSnapPhoto = () => {
    if (capturedPhotos.length >= FIELD_LIMITS.maxReturnPhotos) return;
    const videoEl = previewVideoRef.current;
    if (!videoEl || !cameraReady || videoEl.videoWidth === 0 || cameraError) {
      extraPhotoInputRef.current?.click();
      return;
    }

    const srcW = videoEl.videoWidth;
    const srcH = videoEl.videoHeight;
    const maxW = 1080;
    const scale = Math.min(1, maxW / srcW);
    const w = Math.max(1, Math.round(srcW * scale));
    const h = Math.max(1, Math.round(srcH * scale));

    const snapCanvas = document.createElement('canvas');
    snapCanvas.width = w;
    snapCanvas.height = h;
    const ctx = snapCanvas.getContext('2d');
    if (!ctx) return;

    ctx.drawImage(videoEl, 0, 0, w, h);
    const now = new Date();
    if (watermarkEnabled) {
      drawWatermarkOnContext(ctx, w, h, now);
    }
    const dataUrl = snapCanvas.toDataURL('image/jpeg', 0.82);
    const item: StoredReturnPhotoItem = {
      id: createSafeId('rimg'),
      dataUrl,
      fileName: buildReturnPhotoFileName(trackingCode, capturedPhotos.length, now),
      takenAt: now.toISOString(),
    };
    setCapturedPhotos((prev) => [...prev, item]);
    setPhotoFlash(true);
    window.setTimeout(() => setPhotoFlash(false), 180);
    navigator.vibrate?.(35);
    playScanChime('new');
  };

  const handleAddExtraPhotoFile = (e: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    const slots = Math.max(0, FIELD_LIMITS.maxReturnPhotos - capturedPhotos.length);
    const picked = files.slice(0, slots);

    picked.forEach((file, idx) => {
      const reader = new FileReader();
      reader.onload = () => {
        const result = typeof reader.result === 'string' ? reader.result : '';
        if (!result) return;
        const img = new Image();
        img.onload = () => {
          const maxW = 1080;
          const scale = Math.min(1, maxW / (img.width || 1));
          const w = Math.max(1, Math.round(img.width * scale));
          const h = Math.max(1, Math.round(img.height * scale));
          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d');
          if (!ctx) return;
          ctx.drawImage(img, 0, 0, w, h);
          const now = new Date();
          if (watermarkEnabled) {
            drawWatermarkOnContext(ctx, w, h, now);
          }
          const dataUrl = canvas.toDataURL('image/jpeg', 0.82);
          setCapturedPhotos((prev) => {
            if (prev.length >= FIELD_LIMITS.maxReturnPhotos) return prev;
            return [
              ...prev,
              {
                id: createSafeId('rimg'),
                dataUrl,
                fileName: buildReturnPhotoFileName(trackingCode, prev.length + idx, now),
                takenAt: now.toISOString(),
              },
            ];
          });
        };
        img.src = result;
      };
      reader.readAsDataURL(file);
    });
    e.target.value = '';
  };

  const handleRemovePhoto = (photoId: string) => {
    setCapturedPhotos((prev) => prev.filter((p) => p.id !== photoId));
    setZoomPhoto((prev) => (prev?.id === photoId ? null : prev));
  };

  const startRecording = () => {
    const stream = streamRef.current;
    const videoEl = previewVideoRef.current;
    if (!stream || !videoEl || typeof MediaRecorder === 'undefined') {
      setCameraError('Trình duyệt này chưa hỗ trợ ghi video trực tiếp. Hãy dùng nút chọn video từ máy.');
      return;
    }

    chunksRef.current = [];
    const nowIso = new Date().toISOString();
    setRecordedAt(nowIso);
    setElapsedSec(0);

    let recordStream = stream;

    // Burn live tracking code + reason + date/time + GPS location into the video canvas
    if (watermarkEnabled && canvasRef.current && typeof canvasRef.current.captureStream === 'function') {
      const canvas = canvasRef.current;
      const vw = videoEl.videoWidth || 640;
      const vh = videoEl.videoHeight || 480;
      canvas.width = vw;
      canvas.height = vh;
      const ctx = canvas.getContext('2d');

      if (ctx) {
        const drawFrame = () => {
          if (!previewVideoRef.current || !canvasRef.current) return;
          ctx.drawImage(previewVideoRef.current, 0, 0, vw, vh);

          const pad = Math.round(Math.max(12, vw * 0.02));
          const fontSize = Math.round(Math.max(13, vw * 0.026));
          const lineHeight = Math.round(fontSize * 1.42);
          const hasLocation = Boolean(watermarkDataRef.current.location);
          const linesCount = hasLocation ? 3 : 2;
          const boxH = lineHeight * linesCount + pad;
          const boxW = Math.min(vw - pad * 2, Math.round(vw * 0.86));
          const boxY = vh - boxH - pad;

          ctx.fillStyle = 'rgba(37, 24, 25, 0.78)';
          ctx.fillRect(pad, boxY, boxW, boxH);

          const textX = pad + 10;
          const maxTextW = boxW - 20;

          ctx.fillStyle = '#FFFFFF';
          ctx.font = `700 ${fontSize}px "IBM Plex Mono", monospace`;
          ctx.fillText(
            `${watermarkDataRef.current.code} · ${watermarkDataRef.current.categoryLabel}`,
            textX,
            boxY + lineHeight,
            maxTextW,
          );

          ctx.font = `600 ${Math.round(fontSize * 0.9)}px "IBM Plex Mono", monospace`;
          ctx.fillStyle = '#FCD34D';
          ctx.fillText(
            formatWatermarkTimestamp(new Date()),
            textX,
            boxY + lineHeight * 2,
            maxTextW,
          );

          if (hasLocation) {
            ctx.font = `500 ${Math.round(fontSize * 0.82)}px "Be Vietnam Pro", sans-serif`;
            ctx.fillStyle = '#E5E7EB';
            ctx.fillText(
              `📍 ${watermarkDataRef.current.location}`,
              textX,
              boxY + lineHeight * 3 - 2,
              maxTextW,
            );
          }

          rafRef.current = requestAnimationFrame(drawFrame);
        };
        drawFrame();

        const canvasStream = canvas.captureStream(24);
        const audioTracks = stream.getAudioTracks();
        if (audioTracks.length > 0) {
          canvasStream.addTrack(audioTracks[0]);
        }
        recordStream = canvasStream;
      }
    }

    const mimeType = pickSupportedVideoMimeType();
    const recorder = mimeType
      ? new MediaRecorder(recordStream, { mimeType })
      : new MediaRecorder(recordStream);

    recorder.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) {
        chunksRef.current.push(ev.data);
      }
    };

    recorder.onstop = () => {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      if (timerRef.current !== null) {
        window.clearInterval(timerRef.current);
        timerRef.current = null;
      }
      const finalMime = recorder.mimeType || mimeType || 'video/webm';
      const blob = new Blob(chunksRef.current, { type: finalMime });
      if (blob.size > 0) {
        const nextUrl = URL.createObjectURL(blob);
        setRecordedBlob(blob);
        setRecordedMime(finalMime);
        setRecordedUrl(nextUrl);
      }
      setRecording(false);
    };

    recorderRef.current = recorder;
    recorder.start(250);
    setRecording(true);

    timerRef.current = window.setInterval(() => {
      setElapsedSec((prev) => prev + 1);
    }, 1000);
  };

  const stopRecording = () => {
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      recorderRef.current.stop();
    }
  };

  const handleUploadVideo = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    revokeRecordedUrl();
    const url = URL.createObjectURL(file);
    setRecordedBlob(file);
    setRecordedMime(file.type || 'video/mp4');
    setRecordedUrl(url);
    setRecordedAt(new Date().toISOString());
    setElapsedSec(0);
    setCameraError('');
    e.target.value = '';
  };

  const handleRetake = () => {
    revokeRecordedUrl();
    setRecordedBlob(null);
    setRecordedMime('');
    setElapsedSec(0);
  };

  const effectiveRecordedAt = recordedAt || new Date().toISOString();
  const previewExt = recordedMime.includes('mp4') ? 'mp4' : 'webm';
  const savedFileNameBase = buildReturnVideoFileName(trackingCode, effectiveRecordedAt);
  const previewFullFileName = `${savedFileNameBase}.${previewExt}`;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const validation = validateReturnParcelInput({
      trackingCode,
      customerName,
      customerPhone,
      note,
    });
    if (!validation.valid) {
      setErrors(validation.errors);
      return;
    }

    setSaving(true);
    try {
      const normalized = normalizeTrackingCode(trackingCode);
      const finalRecordedAt = recordedAt || new Date().toISOString();
      const fileName = buildReturnVideoFileName(normalized, finalRecordedAt);
      const thumb =
        recordedBlob
          ? await capturePosterFromVideoBlob(recordedBlob)
          : capturedPhotos[0]?.dataUrl || '';
      await onSave({
        trackingCode: normalized,
        courierName: detectCourierName(normalized),
        customerName: customerName.trim(),
        customerPhone: customerPhone.trim(),
        videoCategory,
        reason: videoCategory === 'inspection' ? 'other' : 'no_answer',
        note: note.trim(),
        durationSec: elapsedSec,
        videoBlob: recordedBlob,
        videoMimeType: recordedMime,
        thumbnailDataUrl: thumb,
        photos: capturedPhotos,
        locationLabel: locationLabel.trim().slice(0, FIELD_LIMITS.locationLabel),
        fileName,
        recordedAt: finalRecordedAt,
      });
      stopCameraTracks();
      revokeRecordedUrl();
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <div
        className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/55 sm:p-4 backdrop-blur-xs"
        role="dialog"
        aria-modal="true"
        aria-labelledby="return-video-title"
        onClick={(e) => {
          if (e.target === e.currentTarget && !recording) {
            stopCameraTracks();
            revokeRecordedUrl();
            onClose();
          }
        }}
      >
        <div className="w-full max-w-3xl max-h-[94vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-surface p-5 sm:p-6 border border-line shadow-xl">
          <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-line sm:hidden" />
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <Video className="h-5 w-5 text-brand" />
              <h2 id="return-video-title" className="text-lg font-bold text-ink">
                Quay video hàng hoàn
              </h2>
            </div>
            <button
              type="button"
              disabled={recording}
              onClick={() => {
                stopCameraTracks();
                revokeRecordedUrl();
                onClose();
              }}
              aria-label="Đóng hộp thoại quay video hàng hoàn"
              className="flex h-10 w-10 items-center justify-center rounded-full text-ink-secondary hover:bg-surface-muted hover:text-ink disabled:opacity-40 transition-colors cursor-pointer"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-5">
            {/* Left: Camera / Recorded preview */}
            <div className="md:col-span-6 space-y-3">
              <div className="relative overflow-hidden rounded-2xl bg-ink aspect-[4/3] flex items-center justify-center">
                {recordedUrl ? (
                  <video
                    src={recordedUrl}
                    controls
                    playsInline
                    className="h-full w-full object-contain bg-black"
                  />
                ) : (
                  <>
                    <video
                      ref={previewVideoRef}
                      muted
                      playsInline
                      className={`h-full w-full object-cover ${cameraError ? 'opacity-20' : ''}`}
                    />
                    <canvas ref={canvasRef} className="hidden" />

                    {/* Live auto-detected badge */}
                    {!cameraError && lastAutoDetected && (
                      <div className="absolute right-2.5 top-2.5 rounded-lg bg-ok px-2 py-1 font-mono text-[11px] font-bold text-white shadow-xs">
                        Đã nhận: {lastAutoDetected}
                      </div>
                    )}

                    {/* Recording timer */}
                    {recording && (
                      <div className="absolute left-3 top-3 inline-flex items-center gap-1.5 rounded-lg bg-brand px-2.5 py-1 font-mono text-xs font-bold text-white tabular-nums">
                        <Circle className="h-2.5 w-2.5 fill-white" />
                        {formatDurationSec(elapsedSec)}
                      </div>
                    )}

                    {/* Live multi-line watermark preview */}
                    {!cameraError && watermarkEnabled && (
                      <div className="pointer-events-none absolute left-2.5 bottom-2.5 right-2.5 rounded-lg bg-ink/80 px-2.5 py-1.5 text-[11px] leading-snug text-white">
                        <p className="font-mono font-bold truncate">
                          {normalizeTrackingCode(trackingCode) || 'CHƯA CÓ MÃ'} · {RETURN_VIDEO_CATEGORY_LABELS[videoCategory]}
                        </p>
                        <p className="font-mono text-amber-300 tabular-nums">{clockText}</p>
                        {locationLabel.trim() && (
                          <p className="truncate text-white/90">📍 {locationLabel.trim()}</p>
                        )}
                      </div>
                    )}

                    {/* Camera shutter flash when snapping photo while recording */}
                    {photoFlash && (
                      <div className="pointer-events-none absolute inset-0 bg-white/75 transition-opacity" />
                    )}

                    {cameraError && (
                      <div className="absolute inset-0 flex flex-col items-center justify-center p-4 text-center text-white">
                        <Video className="h-8 w-8 opacity-75 mb-2" />
                        <p className="text-xs leading-relaxed opacity-90">{cameraError}</p>
                      </div>
                    )}
                  </>
                )}
              </div>

              {/* Camera controls */}
              {recordedBlob ? (
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-mono text-ink-secondary tabular-nums truncate">
                      {formatFileSize(recordedBlob.size)}
                      {elapsedSec > 0 ? ` · ${formatDurationSec(elapsedSec)}` : ''}
                      {capturedPhotos.length > 0 ? ` · ${capturedPhotos.length} ảnh` : ''}
                    </span>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        disabled={capturedPhotos.length >= FIELD_LIMITS.maxReturnPhotos}
                        onClick={() => extraPhotoInputRef.current?.click()}
                        className="h-9 inline-flex items-center gap-1 rounded-lg border border-line px-2.5 font-semibold text-ink hover:bg-surface-muted disabled:opacity-40 whitespace-nowrap cursor-pointer"
                      >
                        <Camera className="h-3.5 w-3.5 text-brand" />
                        Thêm ảnh
                      </button>
                      <button
                        type="button"
                        onClick={handleRetake}
                        className="h-9 rounded-lg border border-line px-3 font-semibold text-ink hover:bg-surface-muted transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        Quay lại
                      </button>
                    </div>
                  </div>
                  {capturedPhotos.length > 0 && (
                    <div className="flex gap-2 overflow-x-auto pb-0.5">
                      {capturedPhotos.map((photo, idx) => (
                        <div key={photo.id} className="relative shrink-0 h-16 w-16 rounded-lg overflow-hidden border border-line bg-canvas">
                          <button
                            type="button"
                            onClick={() => setZoomPhoto(photo)}
                            aria-label={`Xem phóng to ảnh ${idx + 1}`}
                            className="h-full w-full cursor-pointer"
                          >
                            <img
                              src={photo.dataUrl}
                              alt={`Ảnh chụp ${idx + 1}`}
                              className="h-full w-full object-cover"
                            />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleRemovePhoto(photo.id)}
                            aria-label={`Xóa ảnh ${idx + 1}`}
                            className="absolute right-0.5 top-0.5 flex h-5 w-5 items-center justify-center rounded-full bg-ink/80 text-white hover:bg-danger cursor-pointer"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                  <input
                    ref={extraPhotoInputRef}
                    type="file"
                    accept="image/*"
                    multiple
                    onChange={handleAddExtraPhotoFile}
                    className="hidden"
                  />
                </div>
              ) : (
                <div className="space-y-2.5">
                  <div className="flex items-center gap-2">
                    {recording ? (
                      <button
                        type="button"
                        onClick={stopRecording}
                        className="flex-1 h-11 inline-flex items-center justify-center gap-2 rounded-xl bg-ink text-xs font-semibold text-white hover:opacity-90 cursor-pointer"
                      >
                        <Square className="h-4 w-4 fill-white" />
                        Dừng quay ({formatDurationSec(elapsedSec)})
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={Boolean(cameraError)}
                        onClick={startRecording}
                        className="flex-1 h-11 inline-flex items-center justify-center gap-2 rounded-xl bg-brand text-xs font-semibold text-white hover:bg-brand-hover disabled:opacity-45 cursor-pointer"
                      >
                        <Circle className="h-3.5 w-3.5 fill-white" />
                        Bắt đầu quay
                      </button>
                    )}

                    {/* Snap photo button — works both idle AND while actively recording video */}
                    <button
                      type="button"
                      disabled={capturedPhotos.length >= FIELD_LIMITS.maxReturnPhotos}
                      onClick={handleSnapPhoto}
                      aria-label="Chụp ảnh kèm đơn hàng"
                      title="Chụp ảnh kèm đơn hàng (chụp được ngay khi đang quay)"
                      className="flex h-11 px-3 items-center justify-center gap-1.5 rounded-xl border border-line bg-surface text-xs font-semibold text-ink hover:bg-surface-muted disabled:opacity-40 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Camera className="h-4 w-4 text-brand shrink-0" />
                      <span>Chụp ảnh</span>
                      {capturedPhotos.length > 0 && (
                        <span className="font-mono text-[11px] text-brand tabular-nums">
                          {capturedPhotos.length}
                        </span>
                      )}
                    </button>

                    <button
                      type="button"
                      disabled={recording}
                      onClick={() => setAudioEnabled((v) => !v)}
                      aria-label={audioEnabled ? 'Tắt thu âm' : 'Bật thu âm'}
                      className="flex h-11 w-10 items-center justify-center rounded-xl border border-line bg-canvas text-ink-secondary hover:text-ink disabled:opacity-40 shrink-0 cursor-pointer"
                    >
                      {audioEnabled ? <Mic className="h-4 w-4" /> : <MicOff className="h-4 w-4" />}
                    </button>

                    <button
                      type="button"
                      disabled={recording}
                      onClick={() => setFacingMode((m) => (m === 'environment' ? 'user' : 'environment'))}
                      aria-label="Đổi camera trước sau"
                      className="flex h-11 w-10 items-center justify-center rounded-xl border border-line bg-canvas text-ink-secondary hover:text-ink disabled:opacity-40 shrink-0 cursor-pointer"
                    >
                      <RefreshCw className="h-4 w-4" />
                    </button>
                  </div>

                  {/* Captured photos thumbnail strip */}
                  {capturedPhotos.length > 0 && (
                    <div className="rounded-xl border border-line bg-canvas p-2.5 space-y-2">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-ink-secondary">
                          Ảnh đã chụp cùng đơn ({capturedPhotos.length}/{FIELD_LIMITS.maxReturnPhotos})
                        </span>
                        {capturedPhotos.length < FIELD_LIMITS.maxReturnPhotos && (
                          <button
                            type="button"
                            onClick={() => extraPhotoInputRef.current?.click()}
                            className="text-[11px] font-semibold text-brand hover:underline cursor-pointer"
                          >
                            + Thêm ảnh máy
                          </button>
                        )}
                      </div>
                      <div className="flex gap-2 overflow-x-auto pb-0.5">
                        {capturedPhotos.map((photo, idx) => (
                          <div key={photo.id} className="relative shrink-0 h-16 w-16 rounded-lg overflow-hidden border border-line bg-surface">
                            <button
                              type="button"
                              onClick={() => setZoomPhoto(photo)}
                              aria-label={`Xem phóng to ảnh ${idx + 1}`}
                              className="h-full w-full cursor-pointer"
                            >
                              <img
                                src={photo.dataUrl}
                                alt={`Ảnh chụp ${idx + 1}`}
                                className="h-full w-full object-cover"
                              />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleRemovePhoto(photo.id)}
                              aria-label={`Xóa ảnh ${idx + 1}`}
                              className="absolute right-0.5 top-0.5 flex h-5 w-5 items-center justify-center rounded-full bg-ink/80 text-white hover:bg-danger cursor-pointer"
                            >
                              <Trash2 className="h-3 w-3" />
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Handwritten OCR + upload row */}
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      disabled={ocrLoading}
                      onClick={() => void handleOcrFromCameraFrame()}
                      className="h-10 inline-flex items-center justify-center gap-1.5 rounded-xl border border-line bg-surface text-xs font-semibold text-ink hover:bg-surface-muted disabled:opacity-50 whitespace-nowrap cursor-pointer"
                    >
                      {ocrLoading ? (
                        <Loader2 className="h-4 w-4 text-brand animate-spin shrink-0" />
                      ) : (
                        <PenLine className="h-4 w-4 text-brand shrink-0" />
                      )}
                      {cameraReady ? 'Đọc chữ viết tay' : 'Ảnh chữ viết tay'}
                    </button>

                    <button
                      type="button"
                      disabled={recording}
                      onClick={() => fileInputRef.current?.click()}
                      className="h-10 inline-flex items-center justify-center gap-1.5 rounded-xl border border-line bg-canvas text-xs font-semibold text-ink hover:bg-surface-muted disabled:opacity-45 whitespace-nowrap cursor-pointer"
                    >
                      <Upload className="h-4 w-4 text-brand shrink-0" />
                      Chọn video máy
                    </button>
                  </div>

                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="video/*"
                    onChange={handleUploadVideo}
                    className="hidden"
                  />
                  <input
                    ref={ocrFileInputRef}
                    type="file"
                    accept="image/*"
                    onChange={(e) => void handleOcrImageUpload(e)}
                    className="hidden"
                  />
                  <input
                    ref={extraPhotoInputRef}
                    type="file"
                    accept="image/*"
                    multiple
                    onChange={handleAddExtraPhotoFile}
                    className="hidden"
                  />

                  <div className="space-y-1.5 text-xs pt-0.5">
                    <label className="flex items-center gap-2 text-ink-secondary cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={watermarkEnabled}
                        disabled={recording}
                        onChange={(e) => setWatermarkEnabled(e.target.checked)}
                        className="accent-brand h-4 w-4 rounded shrink-0"
                      />
                      <span>Gắn mã đơn, ngày giờ &amp; định vị GPS lên video</span>
                    </label>

                    <label className="flex items-center gap-2 text-ink-secondary cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={autoScanEnabled}
                        onChange={(e) => setAutoScanEnabled(e.target.checked)}
                        className="accent-brand h-4 w-4 rounded shrink-0"
                      />
                      <span>Tự động quét mã vạch, QR &amp; AI viết tay gán vào video</span>
                    </label>
                  </div>

                  {ocrMessage && (
                    <div className="rounded-xl bg-canvas border border-line px-3 py-2 text-xs text-ink-secondary">
                      <p>{ocrMessage}</p>
                      {ocrCandidates.length > 1 && (
                        <div className="mt-1.5 flex flex-wrap gap-1.5">
                          {ocrCandidates.map((cand) => (
                            <button
                              key={cand}
                              type="button"
                              onClick={() => {
                                setTrackingCode(cand);
                                setErrors((prev) => ({ ...prev, trackingCode: '' }));
                              }}
                              className={`rounded-md border px-2 py-0.5 font-mono text-[11px] font-semibold cursor-pointer ${
                                normalizeTrackingCode(trackingCode) === cand
                                  ? 'border-brand bg-brand-soft text-brand'
                                  : 'border-line bg-surface text-ink hover:bg-surface-muted'
                              }`}
                            >
                              {cand}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Right: Return parcel info form */}
            <form onSubmit={handleSubmit} className="md:col-span-6 space-y-3" noValidate>
              {/* Category switcher: Hàng thu hồi | Hàng đồng kiểm */}
              <div>
                <p className="text-xs font-semibold text-ink-secondary mb-1.5">Loại video</p>
                <div
                  role="tablist"
                  aria-label="Chọn loại video lưu"
                  className="grid grid-cols-2 gap-1 rounded-xl bg-surface-muted p-1"
                >
                  {(['recovery', 'inspection'] as ReturnVideoCategory[]).map((cat) => {
                    const active = videoCategory === cat;
                    return (
                      <button
                        key={cat}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => setVideoCategory(cat)}
                        className={`h-9 rounded-lg text-xs font-bold cursor-pointer ${
                          active
                            ? 'bg-surface text-brand shadow-xs'
                            : 'text-ink-secondary hover:text-ink'
                        }`}
                      >
                        {RETURN_VIDEO_CATEGORY_LABELS[cat]}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label htmlFor="ret-tracking" className="block text-xs font-semibold text-ink-secondary mb-1.5">
                  Mã vận đơn <span className="text-brand">*</span>
                </label>
                <div className="flex gap-2">
                  <input
                    id="ret-tracking"
                    type="text"
                    maxLength={FIELD_LIMITS.trackingCode}
                    value={trackingCode}
                    onChange={(e) => {
                      setTrackingCode(e.target.value);
                      if (errors.trackingCode) setErrors((prev) => ({ ...prev, trackingCode: '' }));
                    }}
                    placeholder="Tự quét hoặc nhập VD: JT88241092"
                    className="flex-1 min-w-0 h-11 rounded-xl border border-line bg-canvas px-3.5 font-mono text-sm uppercase text-ink placeholder:normal-case placeholder:font-sans placeholder:text-ink-muted focus:border-brand focus:bg-surface focus:outline-none"
                  />
                  <button
                    type="button"
                    disabled={recording}
                    onClick={() => setScannerOpen(true)}
                    aria-label="Quét mã vận đơn hàng hoàn"
                    className="h-11 inline-flex items-center gap-1.5 rounded-xl border border-line bg-surface px-3 text-xs font-semibold text-ink hover:bg-surface-muted disabled:opacity-40 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <ScanLine className="h-4 w-4 text-brand" />
                    Quét
                  </button>
                </div>
                {errors.trackingCode && (
                  <p className="mt-1 text-xs font-medium text-danger">{errors.trackingCode}</p>
                )}
              </div>

              {/* GPS Location */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label htmlFor="ret-location" className="text-xs font-semibold text-ink-secondary inline-flex items-center gap-1">
                    <MapPin className="h-3.5 w-3.5 text-brand" />
                    Địa điểm định vị (GPS)
                  </label>
                  <button
                    type="button"
                    disabled={locating}
                    onClick={() => void requestLocation()}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-brand hover:underline disabled:opacity-50 cursor-pointer"
                  >
                    {locating ? (
                      <Loader2 className="h-3 w-3 animate-spin" />
                    ) : (
                      <LocateFixed className="h-3 w-3" />
                    )}
                    {locating ? 'Đang định vị...' : 'Lấy lại GPS'}
                  </button>
                </div>
                <input
                  id="ret-location"
                  type="text"
                  maxLength={FIELD_LIMITS.locationLabel}
                  value={locationLabel}
                  onChange={(e) => setLocationLabel(e.target.value)}
                  placeholder="Tự động điền từ GPS hoặc nhập địa chỉ..."
                  className="w-full h-10 rounded-xl border border-line bg-canvas px-3 text-xs text-ink placeholder:text-ink-muted focus:border-brand focus:bg-surface focus:outline-none"
                />
                {locationError && (
                  <p className="mt-1 text-[11px] text-ink-muted">{locationError}</p>
                )}
              </div>

              {/* Generated filename preview */}
              <div className="rounded-xl border border-line bg-canvas px-3 py-2 text-[11px]">
                <p className="font-semibold text-ink-secondary">Tên file video lưu</p>
                <p className="mt-0.5 font-mono text-ink truncate" title={previewFullFileName}>
                  {previewFullFileName}
                </p>
              </div>

              <div>
                <label htmlFor="ret-phone" className="block text-xs font-semibold text-ink-secondary mb-1.5">
                  SĐT Zalo nhận video (không bắt buộc)
                </label>
                <input
                  id="ret-phone"
                  type="tel"
                  inputMode="tel"
                  maxLength={FIELD_LIMITS.customerPhone}
                  value={customerPhone}
                  onChange={(e) => {
                    setCustomerPhone(e.target.value);
                    if (errors.customerPhone) setErrors((prev) => ({ ...prev, customerPhone: '' }));
                  }}
                  placeholder="0912 345 678"
                  className="w-full h-11 rounded-xl border border-line bg-canvas px-3.5 font-mono text-sm text-ink tabular-nums placeholder:font-sans placeholder:text-ink-muted focus:border-brand focus:bg-surface focus:outline-none"
                />
                {errors.customerPhone && (
                  <p className="mt-1 text-xs font-medium text-danger">{errors.customerPhone}</p>
                )}
              </div>

              <div>
                <label htmlFor="ret-note" className="block text-xs font-semibold text-ink-secondary mb-1.5">
                  Ghi chú ({RETURN_VIDEO_CATEGORY_LABELS[videoCategory].toLowerCase()})
                </label>
                <textarea
                  id="ret-note"
                  rows={2}
                  maxLength={FIELD_LIMITS.note}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder={
                    videoCategory === 'inspection'
                      ? 'Mở hộp kiểm tra cùng khách, đủ sản phẩm...'
                      : 'Kiện còn nguyên tem, thu hồi về bưu cục...'
                  }
                  className="w-full rounded-xl border border-line bg-canvas px-3.5 py-2 text-sm text-ink placeholder:text-ink-muted focus:border-brand focus:bg-surface focus:outline-none resize-none"
                />
              </div>

              <div className="flex gap-2.5 pt-1">
                <button
                  type="button"
                  disabled={recording}
                  onClick={() => {
                    stopCameraTracks();
                    revokeRecordedUrl();
                    onClose();
                  }}
                  className="h-12 flex-1 rounded-xl border border-line bg-surface text-sm font-semibold text-ink-secondary hover:bg-surface-muted hover:text-ink disabled:opacity-40 cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={saving || recording}
                  className="h-12 flex-[2] rounded-xl bg-brand text-sm font-semibold text-white hover:bg-brand-hover disabled:opacity-50 cursor-pointer"
                >
                  {saving
                    ? 'Đang lưu...'
                    : recordedBlob && capturedPhotos.length > 0
                      ? `Lưu video & ${capturedPhotos.length} ảnh`
                      : recordedBlob
                        ? 'Lưu video & biên bản'
                        : capturedPhotos.length > 0
                          ? `Lưu ${capturedPhotos.length} ảnh & biên bản`
                          : 'Lưu biên bản hoàn'}
                </button>
              </div>
              <p className="text-[11px] text-ink-muted">
                Video &amp; ảnh chụp lưu cùng đơn tại máy (IndexedDB), tải về theo định dạng <span className="font-mono">{'{mã_đơn}_{ngày}_{giờ}'}</span>.
              </p>
            </form>
          </div>
        </div>
      </div>

      {zoomPhoto && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/80 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label="Xem phóng to ảnh chụp"
          onClick={() => setZoomPhoto(null)}
        >
          <div className="relative max-w-2xl w-full" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              onClick={() => setZoomPhoto(null)}
              aria-label="Đóng ảnh phóng to"
              className="absolute right-2 top-2 flex h-10 w-10 items-center justify-center rounded-full bg-black/60 text-white hover:bg-black/80 cursor-pointer"
            >
              <X className="h-5 w-5" />
            </button>
            <img
              src={zoomPhoto.dataUrl}
              alt={zoomPhoto.fileName}
              className="w-full max-h-[82vh] rounded-2xl object-contain bg-black"
            />
          </div>
        </div>
      )}

      <BarcodeScannerModal
        open={scannerOpen}
        mode="single"
        title="Quét mã vận đơn hàng hoàn"
        onClose={() => setScannerOpen(false)}
        onDetected={(code) => {
          setTrackingCode(code);
          if (errors.trackingCode) setErrors((prev) => ({ ...prev, trackingCode: '' }));
        }}
      />
    </>
  );
}

import { apiUrl } from '../lib/apiUrl';
import { BrowserMultiFormatReader } from '@zxing/browser';
import { BarcodeFormat, DecodeHintType } from '@zxing/library';
import type { ScannedCodeSource } from '../types';
import { rankAndDedupeOcrCodes } from './returnParcel';

const SUPPORTED_ZXING_FORMATS = [
  BarcodeFormat.CODE_128,
  BarcodeFormat.CODE_39,
  BarcodeFormat.CODE_93,
  BarcodeFormat.EAN_13,
  BarcodeFormat.EAN_8,
  BarcodeFormat.UPC_A,
  BarcodeFormat.UPC_E,
  BarcodeFormat.ITF,
  BarcodeFormat.CODABAR,
  BarcodeFormat.QR_CODE,
  BarcodeFormat.DATA_MATRIX,
];

const NATIVE_BARCODE_FORMATS = [
  'code_128',
  'code_39',
  'code_93',
  'ean_13',
  'ean_8',
  'upc_a',
  'upc_e',
  'itf',
  'codabar',
  'qr_code',
  'data_matrix',
  'aztec',
  'pdf417',
];

interface NativeBarcodeResult {
  rawValue: string;
  format?: string;
}

interface NativeBarcodeDetector {
  detect(source: ImageBitmapSource): Promise<NativeBarcodeResult[]>;
}

interface NativeBarcodeDetectorCtor {
  new (options?: { formats?: string[] }): NativeBarcodeDetector;
  getSupportedFormats?: () => Promise<string[]>;
}

/**
 * Creates a BrowserMultiFormatReader tuned for Vietnamese shipping labels
 * without TRY_HARDER (avoids @zxing/browser's broken OneDReader.rotate() canvas call).
 */
export function createShippingBarcodeReader(): BrowserMultiFormatReader {
  const hints = new Map<DecodeHintType, unknown>();
  hints.set(DecodeHintType.POSSIBLE_FORMATS, SUPPORTED_ZXING_FORMATS);

  return new BrowserMultiFormatReader(hints, {
    delayBetweenScanAttempts: 110,
    delayBetweenScanSuccess: 320,
  });
}

export function classifyBarcodeFormat(format: BarcodeFormat | undefined): ScannedCodeSource {
  if (format === BarcodeFormat.QR_CODE || format === BarcodeFormat.DATA_MATRIX) {
    return 'qr';
  }
  return 'barcode';
}

function classifyNativeFormat(format: string | undefined): ScannedCodeSource {
  const f = (format || '').toLowerCase();
  if (f === 'qr_code' || f === 'data_matrix' || f === 'aztec' || f === 'pdf417') {
    return 'qr';
  }
  return 'barcode';
}

let cachedNativeDetectorPromise: Promise<NativeBarcodeDetector | null> | null = null;

async function getNativeBarcodeDetector(): Promise<NativeBarcodeDetector | null> {
  if (cachedNativeDetectorPromise) return cachedNativeDetectorPromise;
  cachedNativeDetectorPromise = (async () => {
    try {
      const Ctor = (
        window as unknown as { BarcodeDetector?: NativeBarcodeDetectorCtor }
      ).BarcodeDetector;
      if (!Ctor) return null;
      if (typeof Ctor.getSupportedFormats === 'function') {
        const supported = await Ctor.getSupportedFormats();
        const formats = NATIVE_BARCODE_FORMATS.filter((f) => supported.includes(f));
        if (formats.length === 0) return null;
        return new Ctor({ formats });
      }
      return new Ctor({ formats: NATIVE_BARCODE_FORMATS });
    } catch {
      return null;
    }
  })();
  return cachedNativeDetectorPromise;
}

export function getPreferredCameraConstraints(selectedDeviceId?: string): MediaStreamConstraints {
  if (selectedDeviceId) {
    return {
      audio: false,
      video: {
        deviceId: { exact: selectedDeviceId },
        width: { ideal: 1920, min: 640 },
        height: { ideal: 1080, min: 480 },
      },
    };
  }
  return {
    audio: false,
    video: {
      facingMode: { ideal: 'environment' },
      width: { ideal: 1920, min: 640 },
      height: { ideal: 1080, min: 480 },
    },
  };
}

interface ExtendedTrackCapabilities extends MediaTrackCapabilities {
  focusMode?: string[];
  torch?: boolean;
  zoom?: { min: number; max: number; step?: number };
}

export interface CameraControlCapabilities {
  hasTorch: boolean;
  supportsZoom: boolean;
  minZoom: number;
  maxZoom: number;
}

export function getCameraCapabilities(stream: MediaStream | null): CameraControlCapabilities {
  const track = stream?.getVideoTracks()[0];
  if (!track || track.readyState !== 'live' || typeof track.getCapabilities !== 'function') {
    return { hasTorch: false, supportsZoom: false, minZoom: 1, maxZoom: 1 };
  }
  try {
    const caps = track.getCapabilities() as ExtendedTrackCapabilities;
    const hasTorch = Boolean(caps.torch);
    const minZoom = typeof caps.zoom?.min === 'number' ? caps.zoom.min : 1;
    const maxZoom = typeof caps.zoom?.max === 'number' ? caps.zoom.max : 1;
    return {
      hasTorch,
      supportsZoom: maxZoom > minZoom + 0.25,
      minZoom,
      maxZoom,
    };
  } catch {
    return { hasTorch: false, supportsZoom: false, minZoom: 1, maxZoom: 1 };
  }
}

/**
 * Safely enables continuous autofocus if the active camera track supports it.
 * Never touches torch or fillLightMode to avoid "setPhotoOptions failed".
 */
export async function applyContinuousFocus(stream: MediaStream | null): Promise<void> {
  const track = stream?.getVideoTracks()[0];
  if (!track || track.readyState !== 'live' || typeof track.getCapabilities !== 'function') {
    return;
  }
  try {
    const caps = track.getCapabilities() as ExtendedTrackCapabilities;
    if (Array.isArray(caps.focusMode) && caps.focusMode.includes('continuous')) {
      await track.applyConstraints({
        advanced: [{ focusMode: 'continuous' } as MediaTrackConstraintSet],
      });
    }
  } catch {
    // Ignore unsupported focus drivers silently
  }
}

export async function setTrackTorch(stream: MediaStream | null, enabled: boolean): Promise<boolean> {
  const track = stream?.getVideoTracks()[0];
  if (!track || track.readyState !== 'live' || typeof track.getCapabilities !== 'function') {
    return false;
  }
  try {
    const caps = track.getCapabilities() as ExtendedTrackCapabilities;
    if (!caps.torch) return false;
    await track.applyConstraints({
      advanced: [{ torch: enabled } as MediaTrackConstraintSet],
    });
    return true;
  } catch {
    return false;
  }
}

export async function setTrackZoom(stream: MediaStream | null, zoom: number): Promise<boolean> {
  const track = stream?.getVideoTracks()[0];
  if (!track || track.readyState !== 'live' || typeof track.getCapabilities !== 'function') {
    return false;
  }
  try {
    const caps = track.getCapabilities() as ExtendedTrackCapabilities;
    if (!caps.zoom) return false;
    const clamped = Math.max(caps.zoom.min, Math.min(caps.zoom.max, zoom));
    await track.applyConstraints({
      advanced: [{ zoom: clamped } as MediaTrackConstraintSet],
    });
    return true;
  } catch {
    return false;
  }
}

/**
 * Applies fast luminance contrast stretching on a canvas (in-place) to help
 * faint, shadowed, or glossy shipping barcodes/QR codes decode reliably.
 */
function boostGrayscaleContrast(ctx: CanvasRenderingContext2D, width: number, height: number): void {
  const img = ctx.getImageData(0, 0, width, height);
  const data = img.data;
  const totalPixels = width * height;
  const step = Math.max(1, Math.floor(totalPixels / 6000));
  const samples: number[] = [];

  for (let p = 0; p < totalPixels; p += step) {
    const i = p * 4;
    const lum = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
    samples.push(lum);
  }
  samples.sort((a, b) => a - b);
  const low = samples[Math.floor(samples.length * 0.05)] ?? 0;
  const high = samples[Math.floor(samples.length * 0.95)] ?? 255;
  const range = Math.max(24, high - low);
  const factor = 255 / range;

  for (let i = 0; i < data.length; i += 4) {
    const lum = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
    const stretched = Math.max(0, Math.min(255, (lum - low) * factor));
    // Gentle S-curve push around midpoint to crisp up bars
    const pushed = stretched < 128 ? Math.max(0, stretched * 0.85) : Math.min(255, 255 - (255 - stretched) * 0.85);
    data[i] = pushed;
    data[i + 1] = pushed;
    data[i + 2] = pushed;
  }
  ctx.putImageData(img, 0, 0);
}

/**
 * Color-preserving gentle auto-levels contrast enhancement for handwritten ink photos
 * (blue, black, or red ballpoint/gel/marker ink on brown cartons or white tape).
 */
function enhanceInkContrastColor(ctx: CanvasRenderingContext2D, width: number, height: number): void {
  const img = ctx.getImageData(0, 0, width, height);
  const data = img.data;
  const totalPixels = width * height;
  const step = Math.max(1, Math.floor(totalPixels / 8000));
  const samples: number[] = [];

  for (let p = 0; p < totalPixels; p += step) {
    const i = p * 4;
    const lum = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
    samples.push(lum);
  }
  samples.sort((a, b) => a - b);
  const low = samples[Math.floor(samples.length * 0.02)] ?? 0;
  const high = samples[Math.floor(samples.length * 0.98)] ?? 255;
  const range = high - low;
  if (range < 20 || (low < 15 && high > 240)) {
    return;
  }
  const scale = 255 / Math.max(40, range);
  for (let i = 0; i < data.length; i += 4) {
    data[i] = Math.max(0, Math.min(255, (data[i] - low) * scale));
    data[i + 1] = Math.max(0, Math.min(255, (data[i + 1] - low) * scale));
    data[i + 2] = Math.max(0, Math.min(255, (data[i + 2] - low) * scale));
  }
  ctx.putImageData(img, 0, 0);
}

function drawRegionToCanvas(
  source: CanvasImageSource,
  srcW: number,
  srcH: number,
  targetCanvas: HTMLCanvasElement,
  options: {
    cropRatioW: number;
    cropRatioH: number;
    maxWidth: number;
    rotate90?: boolean;
    boostContrast?: boolean;
  },
): boolean {
  const cw = Math.max(1, Math.round(srcW * options.cropRatioW));
  const ch = Math.max(1, Math.round(srcH * options.cropRatioH));
  const sx = Math.floor((srcW - cw) / 2);
  const sy = Math.floor((srcH - ch) / 2);

  const scale = Math.min(1.5, options.maxWidth / Math.max(cw, 1));
  const dw = Math.max(1, Math.round(cw * scale));
  const dh = Math.max(1, Math.round(ch * scale));

  if (options.rotate90) {
    targetCanvas.width = dh;
    targetCanvas.height = dw;
  } else {
    targetCanvas.width = dw;
    targetCanvas.height = dh;
  }

  const ctx = targetCanvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return false;

  ctx.save();
  if (options.rotate90) {
    ctx.translate(dh / 2, dw / 2);
    ctx.rotate(Math.PI / 2);
    ctx.drawImage(source, sx, sy, cw, ch, -dw / 2, -dh / 2, dw, dh);
  } else {
    ctx.drawImage(source, sx, sy, cw, ch, 0, 0, dw, dh);
  }
  ctx.restore();

  if (options.boostContrast) {
    boostGrayscaleContrast(ctx, targetCanvas.width, targetCanvas.height);
  }
  return true;
}

export interface EnhancedScannerHandle {
  stop: () => void;
  engine: 'native+zxing' | 'zxing-multipass';
}

/**
 * Starts a high-sensitivity, teardown-safe barcode & QR scanner loop.
 * Uses hardware-accelerated BarcodeDetector when available alongside a multi-pass
 * ZXing canvas fallback (center contrast crop, full frame, and 90°-rotated crop).
 */
export function startEnhancedBarcodeScanner(
  videoEl: HTMLVideoElement,
  onDetected: (text: string, source: ScannedCodeSource) => void,
  onEngineReady?: (engine: 'native+zxing' | 'zxing-multipass') => void,
): EnhancedScannerHandle {
  let stopped = false;
  let timerId: number | null = null;
  let passIndex = 0;
  let nativeDetector: NativeBarcodeDetector | null = null;

  const reader = createShippingBarcodeReader();
  const workCanvas = document.createElement('canvas');
  let engine: 'native+zxing' | 'zxing-multipass' = 'zxing-multipass';

  void getNativeBarcodeDetector().then((det) => {
    if (stopped) return;
    if (det) {
      nativeDetector = det;
      engine = 'native+zxing';
      onEngineReady?.(engine);
    } else {
      onEngineReady?.('zxing-multipass');
    }
  });

  const runZxingPass = (vw: number, vh: number): boolean => {
    const mode = passIndex % 3;
    passIndex += 1;

    try {
      const ok =
        mode === 0
          ? drawRegionToCanvas(videoEl, vw, vh, workCanvas, {
              cropRatioW: 0.74,
              cropRatioH: 0.56,
              maxWidth: 800,
              boostContrast: true,
            })
          : mode === 1
            ? drawRegionToCanvas(videoEl, vw, vh, workCanvas, {
                cropRatioW: 1,
                cropRatioH: 1,
                maxWidth: 960,
                boostContrast: false,
              })
            : drawRegionToCanvas(videoEl, vw, vh, workCanvas, {
                cropRatioW: 0.62,
                cropRatioH: 0.78,
                maxWidth: 760,
                rotate90: true,
                boostContrast: true,
              });
      if (!ok) return false;
      const result = reader.decodeFromCanvas(workCanvas);
      if (result) {
        onDetected(result.getText(), classifyBarcodeFormat(result.getBarcodeFormat()));
        return true;
      }
    } catch {
      // No barcode found in this pass — continue smoothly
    }
    return false;
  };

  const tick = async () => {
    if (stopped) return;
    const vw = videoEl.videoWidth;
    const vh = videoEl.videoHeight;

    let hit = false;
    if (vw > 0 && vh > 0 && videoEl.readyState >= 2) {
      if (nativeDetector) {
        try {
          const results = await nativeDetector.detect(videoEl);
          if (!stopped && results.length > 0 && results[0].rawValue) {
            hit = true;
            onDetected(results[0].rawValue, classifyNativeFormat(results[0].format));
          }
        } catch {
          // Hardware detector busy or failed for this frame; fall through to ZXing
        }
        // Reinforce native detector with targeted ZXing crop every 3rd tick for damaged 1D barcodes
        if (!hit && !stopped && passIndex % 3 === 0) {
          hit = runZxingPass(vw, vh);
        } else if (!hit) {
          passIndex += 1;
        }
      } else {
        hit = runZxingPass(vw, vh);
      }
    }

    if (!stopped) {
      const delay = hit ? 280 : nativeDetector ? 85 : 105;
      timerId = window.setTimeout(() => {
        void tick();
      }, delay);
    }
  };

  timerId = window.setTimeout(() => {
    void tick();
  }, 60);

  return {
    get engine() {
      return engine;
    },
    stop() {
      stopped = true;
      if (timerId !== null) {
        window.clearTimeout(timerId);
        timerId = null;
      }
    },
  };
}

/**
 * Decodes barcode/QR from an uploaded photo using native BarcodeDetector first,
 * then multi-pass ZXing (original, center high-contrast crop, and 90° rotation).
 */
export async function decodeBarcodeFromImageFile(
  file: File,
): Promise<{ text: string; source: ScannedCodeSource } | null> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Không đọc được ảnh.'));
      el.src = objectUrl;
    });

    const w = img.naturalWidth;
    const h = img.naturalHeight;
    if (!w || !h) return null;

    // 1. Hardware BarcodeDetector first
    const native = await getNativeBarcodeDetector();
    if (native) {
      try {
        const res = await native.detect(img);
        if (res.length > 0 && res[0].rawValue) {
          return {
            text: res[0].rawValue,
            source: classifyNativeFormat(res[0].format),
          };
        }
      } catch {
        // Fallback to ZXing
      }
    }

    const reader = createShippingBarcodeReader();
    const canvas = document.createElement('canvas');
    const passes: Array<{
      cropRatioW: number;
      cropRatioH: number;
      maxWidth: number;
      rotate90?: boolean;
      boostContrast?: boolean;
    }> = [
      { cropRatioW: 1, cropRatioH: 1, maxWidth: 1400, boostContrast: false },
      { cropRatioW: 1, cropRatioH: 1, maxWidth: 1200, boostContrast: true },
      { cropRatioW: 0.72, cropRatioH: 0.58, maxWidth: 1000, boostContrast: true },
      { cropRatioW: 1, cropRatioH: 1, maxWidth: 1200, rotate90: true, boostContrast: true },
    ];

    for (const p of passes) {
      if (!drawRegionToCanvas(img, w, h, canvas, p)) continue;
      try {
        const decoded = reader.decodeFromCanvas(canvas);
        if (decoded) {
          return {
            text: decoded.getText(),
            source: classifyBarcodeFormat(decoded.getBarcodeFormat()),
          };
        }
      } catch {
        // Try next pass
      }
    }

    return null;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

/**
 * Plays a gentle short beep on successful barcode/QR scan without failing in muted/headless browsers.
 */
export function playScanChime(kind: 'new' | 'duplicate' = 'new'): void {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = kind === 'new' ? 1046.5 : 320;
    gain.gain.value = 0.08;
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + (kind === 'new' ? 0.09 : 0.14));
    osc.onended = () => {
      void ctx.close().catch(() => {});
    };
  } catch {
    // Ignore autoplay or restricted audio contexts
  }
}

export function captureVideoFrameBase64(
  videoEl: HTMLVideoElement,
  maxWidth = 1440,
  enhanceForInk = false,
): { base64: string; mimeType: string } | null {
  const vw = videoEl.videoWidth;
  const vh = videoEl.videoHeight;
  if (!vw || !vh) return null;

  const scale = Math.min(1, maxWidth / vw);
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(vw * scale));
  canvas.height = Math.max(1, Math.round(vh * scale));
  const ctx = canvas.getContext('2d', { willReadFrequently: enhanceForInk });
  if (!ctx) return null;
  ctx.drawImage(videoEl, 0, 0, canvas.width, canvas.height);

  if (enhanceForInk) {
    enhanceInkContrastColor(ctx, canvas.width, canvas.height);
  }

  const dataUrl = canvas.toDataURL('image/jpeg', enhanceForInk ? 0.9 : 0.85);
  return {
    base64: dataUrl.slice(dataUrl.indexOf(',') + 1),
    mimeType: 'image/jpeg',
  };
}

export interface ViewfinderRoiFrame {
  base64: string;
  mimeType: string;
  signature: Uint8Array;
}

/**
 * Computes mean absolute luminance difference (0..255) between two tiny frame signatures.
 */
export function computeFrameDiffScore(prev: Uint8Array | null, next: Uint8Array): number {
  if (!prev || prev.length !== next.length || next.length === 0) return 255;
  let sum = 0;
  for (let i = 0; i < next.length; i += 1) {
    sum += Math.abs(prev[i] - next[i]);
  }
  return sum / next.length;
}

/**
 * Captures a compact, contrast-boosted crop of the central viewfinder box for
 * ultra-fast live AI handwritten tracking code OCR, plus a 32x16 grayscale signature.
 */
export function captureViewfinderRoiBase64(
  videoEl: HTMLVideoElement,
  options: {
    cropRatioW?: number;
    cropRatioH?: number;
    maxWidth?: number;
    quality?: number;
    enhanceForInk?: boolean;
  } = {},
): ViewfinderRoiFrame | null {
  const vw = videoEl.videoWidth;
  const vh = videoEl.videoHeight;
  if (!vw || !vh) return null;

  const cropRatioW = options.cropRatioW ?? 0.88;
  const cropRatioH = options.cropRatioH ?? 0.46;
  const maxWidth = options.maxWidth ?? 768;
  const quality = options.quality ?? 0.78;
  const enhanceForInk = options.enhanceForInk ?? true;

  const cw = Math.max(1, Math.round(vw * cropRatioW));
  const ch = Math.max(1, Math.round(vh * cropRatioH));
  const sx = Math.floor((vw - cw) / 2);
  const sy = Math.floor((vh - ch) / 2);

  // Build 32x16 luminance signature for instant change detection
  const sigW = 32;
  const sigH = 16;
  const sigCanvas = document.createElement('canvas');
  sigCanvas.width = sigW;
  sigCanvas.height = sigH;
  const sigCtx = sigCanvas.getContext('2d', { willReadFrequently: true });
  const signature = new Uint8Array(sigW * sigH);
  if (sigCtx) {
    sigCtx.drawImage(videoEl, sx, sy, cw, ch, 0, 0, sigW, sigH);
    const sigData = sigCtx.getImageData(0, 0, sigW, sigH).data;
    for (let p = 0; p < sigW * sigH; p += 1) {
      const i = p * 4;
      signature[p] = Math.round(0.299 * sigData[i] + 0.587 * sigData[i + 1] + 0.114 * sigData[i + 2]);
    }
  }

  const scale = Math.min(1, maxWidth / cw);
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(cw * scale));
  canvas.height = Math.max(1, Math.round(ch * scale));
  const ctx = canvas.getContext('2d', { willReadFrequently: enhanceForInk });
  if (!ctx) return null;

  ctx.drawImage(videoEl, sx, sy, cw, ch, 0, 0, canvas.width, canvas.height);
  if (enhanceForInk) {
    enhanceInkContrastColor(ctx, canvas.width, canvas.height);
  }

  const dataUrl = canvas.toDataURL('image/jpeg', quality);
  return {
    base64: dataUrl.slice(dataUrl.indexOf(',') + 1),
    mimeType: 'image/jpeg',
    signature,
  };
}

export async function fileToCompressedBase64(
  file: File,
  maxWidth = 1280,
  enhanceForInk = false,
): Promise<{ base64: string; mimeType: string }> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Không đọc được tệp ảnh.'));
      el.src = objectUrl;
    });
    const scale = Math.min(1, maxWidth / Math.max(img.naturalWidth, 1));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
    const ctx = canvas.getContext('2d', { willReadFrequently: enhanceForInk });
    if (!ctx) {
      throw new Error('Không khởi tạo được bộ xử lý ảnh.');
    }
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

    if (enhanceForInk) {
      enhanceInkContrastColor(ctx, canvas.width, canvas.height);
    }

    const dataUrl = canvas.toDataURL('image/jpeg', enhanceForInk ? 0.9 : 0.82);
    return {
      base64: dataUrl.slice(dataUrl.indexOf(',') + 1),
      mimeType: 'image/jpeg',
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export interface OcrCodeResult {
  code: string;
  source: string;
  confidence: 'high' | 'medium' | 'low';
  alternatives: string[];
}

export interface OcrTrackingResponse {
  codes: OcrCodeResult[];
  primaryCode: string;
}

export async function recognizeHandwrittenTrackingCode(
  imageBase64: string,
  mimeType: string,
  signal?: AbortSignal,
): Promise<OcrTrackingResponse> {
  const res = await fetch(apiUrl('/api/ocr-tracking'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ imageBase64, mimeType }),
    signal,
  });
  const data = (await res.json().catch(() => ({}))) as {
    error?: string;
    codes?: Array<{
      code: string;
      source?: string;
      confidence?: 'high' | 'medium' | 'low';
      alternatives?: string[];
    }>;
    primaryCode?: string;
  };
  if (!res.ok) {
    throw new Error(data.error || 'Không nhận diện được mã viết tay lúc này.');
  }
  const ranked = rankAndDedupeOcrCodes(Array.isArray(data.codes) ? data.codes : []);
  return {
    codes: ranked,
    primaryCode: ranked[0]?.code || (typeof data.primaryCode === 'string' ? data.primaryCode : ''),
  };
}

export async function fetchCurrentLocationLabel(): Promise<{
  label: string;
  lat: number;
  lng: number;
}> {
  if (!navigator.geolocation) {
    throw new Error('Thiết bị không hỗ trợ định vị GPS.');
  }
  const pos = await new Promise<GeolocationPosition>((resolve, reject) => {
    navigator.geolocation.getCurrentPosition(resolve, reject, {
      enableHighAccuracy: true,
      timeout: 8000,
      maximumAge: 60_000,
    });
  });

  const lat = pos.coords.latitude;
  const lng = pos.coords.longitude;
  const fallbackLabel = `${lat.toFixed(5)}, ${lng.toFixed(5)}`;

  try {
    const res = await fetch(
      apiUrl(`/api/reverse-geocode?lat=${encodeURIComponent(String(lat))}&lng=${encodeURIComponent(String(lng))}`),
    );
    if (!res.ok) return { label: fallbackLabel, lat, lng };
    const data = (await res.json()) as { address?: string };
    return {
      label: data.address?.trim() || fallbackLabel,
      lat,
      lng,
    };
  } catch {
    return { label: fallbackLabel, lat, lng };
  }
}

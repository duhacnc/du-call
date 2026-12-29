import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  QrCode,
  AlertCircle,
  Banknote,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Keyboard,
  Landmark,
  Maximize2,
  Mic,
  MicOff,
  Minimize2,
  Phone,
  Volume2,
  X,
} from 'lucide-react';
import { DailySummary, DebtOrder, PaymentStatus } from '../types/ledger';
import {
  buildCustomerReminderText,
  formatTimeShort,
  formatVnd,
  formatVndCompact,
  getRemainingDebt,
  parseNumericInput,
  QUICK_AMOUNT_INCREMENTS,
  QUICK_NOTE_CHIPS,
} from '../utils/ledgerHelpers';
import { getNativeRecognitionCtor } from '../utils/nativeSpeech';
import { parseVietnameseVoiceNote, VOICE_SAMPLE_PHRASES } from '../utils/voiceParser';

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}
interface SpeechRecognitionResultLike {
  isFinal: boolean;
  0: SpeechRecognitionAlternativeLike;
}
interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: ArrayLike<SpeechRecognitionResultLike>;
}
interface SpeechRecognitionErrorEventLike {
  error: string;
}
interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onstart: (() => void) | null;
  onend: (() => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}
type SpeechRecognitionConstructor = new () => SpeechRecognitionLike;

function getSpeechRecognitionCtor(): SpeechRecognitionConstructor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionConstructor;
    webkitSpeechRecognition?: SpeechRecognitionConstructor;
  };
  return (
    (getNativeRecognitionCtor() as SpeechRecognitionConstructor | null) ||
    w.SpeechRecognition ||
    w.webkitSpeechRecognition ||
    null
  );
}

interface BubbleNotice {
  type: 'saved' | 'error';
  title: string;
  detail?: string;
}

interface FloatingBubbleProps {
  todayOrders: DebtOrder[];
  todaySummary: DailySummary;
  isExpanded: boolean;
  onToggleExpanded: (open: boolean) => void;
  bubbleOnlyMode: boolean;
  onToggleBubbleOnlyMode: () => void;
  onAddOrder: (data: {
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
  }) => void;
  onMarkPaid: (id: string, method: 'qr' | 'transferred' | 'cash') => void;
  onShowToast: (msg: string) => void;
}

const BUBBLE_SIZE = 66;
const EDGE_MARGIN = 16;
const HOLD_DELAY_MS = 260;

export const FloatingBubble: React.FC<FloatingBubbleProps> = ({
  todayOrders,
  todaySummary,
  isExpanded,
  onToggleExpanded,
  bubbleOnlyMode,
  onToggleBubbleOnlyMode,
  onAddOrder,
  onMarkPaid,
  onShowToast,
}) => {
  const [pos, setPos] = useState<{ x: number; y: number }>(() => {
    if (typeof window === 'undefined') return { x: 24, y: 420 };
    return {
      x: Math.max(EDGE_MARGIN, window.innerWidth - BUBBLE_SIZE - EDGE_MARGIN),
      y: Math.min(window.innerHeight - 150, Math.max(120, window.innerHeight * 0.62)),
    };
  });

  const [isDragging, setIsDragging] = useState(false);
  const [snapping, setSnapping] = useState(false);
  const [activeTab, setActiveTab] = useState<'voice' | 'unpaid' | 'manual'>('voice');

  // Press-and-hold direct bubble voice recording state
  const [holdPhase, setHoldPhase] = useState<'idle' | 'starting' | 'ready' | 'processing'>('idle');
  const [holdTranscript, setHoldTranscript] = useState('');
  const [bubbleNotice, setBubbleNotice] = useState<BubbleNotice | null>(null);

  // Expanded modal voice state
  const speechSupported = useMemo(() => Boolean(getSpeechRecognitionCtor()), []);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const [isListening, setIsListening] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [autoSaveEnabled, setAutoSaveEnabled] = useState(true);
  const [autoSaveCountdown, setAutoSaveCountdown] = useState<number | null>(null);

  // Manual quick-add form state
  const [manualName, setManualName] = useState('');
  const [manualLocation, setManualLocation] = useState('');
  const [manualCount, setManualCount] = useState('1');
  const [manualAmountRaw, setManualAmountRaw] = useState('');
  const [manualNote, setManualNote] = useState('');
  const [manualStatus, setManualStatus] = useState<PaymentStatus>('unpaid');

  // Refs for gesture & hold-to-talk lifecycle
  const holdTimerRef = useRef<number | null>(null);
  const noticeTimerRef = useRef<number | null>(null);
  const holdFinalFlushTimerRef = useRef<number | null>(null);
  const holdTranscriptRef = useRef<string>('');
  const holdCommittedRef = useRef<boolean>(false);
  const holdReleasedRef = useRef<boolean>(false);

  const dragRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
    moved: boolean;
    holdTriggered: boolean;
  } | null>(null);

  const parsedVoice = useMemo(() => parseVietnameseVoiceNote(transcript), [transcript]);
  const parsedHoldVoice = useMemo(() => parseVietnameseVoiceNote(holdTranscript), [holdTranscript]);

  const showBubbleNotice = useCallback((notice: BubbleNotice, durationMs = 3800) => {
    setBubbleNotice(notice);
    if (noticeTimerRef.current) {
      window.clearTimeout(noticeTimerRef.current);
    }
    noticeTimerRef.current = window.setTimeout(() => {
      setBubbleNotice(null);
      noticeTimerRef.current = null;
    }, durationMs);
  }, []);

  // Keep bubble inside viewport on window resize
  useEffect(() => {
    const handleResize = () => {
      setPos((prev) => {
        const vw = window.innerWidth;
        const vh = window.innerHeight;
        const snappedX =
          prev.x + BUBBLE_SIZE / 2 < vw / 2
            ? EDGE_MARGIN
            : Math.max(EDGE_MARGIN, vw - BUBBLE_SIZE - EDGE_MARGIN);
        const clampedY = Math.min(Math.max(76, prev.y), Math.max(76, vh - BUBBLE_SIZE - 88));
        return { x: snappedX, y: clampedY };
      });
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  const stopRecognitionInstance = useCallback(() => {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // ignore
      }
      recognitionRef.current = null;
    }
    setIsListening(false);
  }, []);

  // Cleanup all timers on unmount
  useEffect(() => {
    return () => {
      if (holdTimerRef.current) window.clearTimeout(holdTimerRef.current);
      if (noticeTimerRef.current) window.clearTimeout(noticeTimerRef.current);
      if (holdFinalFlushTimerRef.current) window.clearTimeout(holdFinalFlushTimerRef.current);
      if (recognitionRef.current) {
        try {
          recognitionRef.current.abort();
        } catch {
          // ignore
        }
      }
    };
  }, []);

  // Finalize and save what was spoken during press-and-hold on the bubble
  const finalizeHoldVoice = useCallback(
    (rawSpoken: string) => {
      if (holdCommittedRef.current) return;
      holdCommittedRef.current = true;
      if (holdFinalFlushTimerRef.current) {
        window.clearTimeout(holdFinalFlushTimerRef.current);
        holdFinalFlushTimerRef.current = null;
      }

      const cleaned = rawSpoken.trim();
      setHoldPhase('idle');
      setHoldTranscript('');
      holdTranscriptRef.current = '';

      if (!cleaned) {
        showBubbleNotice(
          {
            type: 'error',
            title: 'Chưa nghe thấy giọng nói',
            detail: 'Giữ bong bóng và đọc tên khách + số tiền',
          },
          3000
        );
        return;
      }

      const parsed = parseVietnameseVoiceNote(cleaned);
      if (parsed.amount <= 0) {
        showBubbleNotice(
          {
            type: 'error',
            title: 'Chưa tách được số tiền',
            detail: `"${cleaned.slice(0, 42)}${cleaned.length > 42 ? '...' : ''}"`,
          },
          3600
        );
        return;
      }

      const fallbackIndex = todayOrders.length + 1;
      const finalName = parsed.customerName || `Khách đơn #${fallbackIndex}`;

      onAddOrder({
        customerName: finalName,
        location: parsed.location,
        phone: '',
        orderCode: '',
        orderCount: parsed.orderCount,
        amount: parsed.amount,
        status: parsed.status,
        note: parsed.note,
        voiceTranscript: cleaned,
        source: 'voice',
      });

      if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
        try {
          navigator.vibrate([20, 40, 20]);
        } catch {
          // ignore
        }
      }

      const locPart = parsed.location ? ` · ${parsed.location}` : '';
      const statusPart =
        parsed.status === 'unpaid'
          ? 'Chờ CK'
          : parsed.status === 'qr'
          ? 'QR cty'
          : parsed.status === 'transferred'
          ? 'Đã CK'
          : 'Tiền mặt';

      showBubbleNotice(
        {
          type: 'saved',
          title: `Đã lưu: ${finalName} · ${formatVndCompact(parsed.amount)}`,
          detail: `${parsed.orderCount} đơn${locPart} · ${statusPart}`,
        },
        4200
      );
    },
    [todayOrders.length, onAddOrder, showBubbleNotice]
  );

  // Start press-and-hold direct mic recording right on the bubble
  const startHoldVoiceRecording = useCallback(() => {
    const Ctor = getSpeechRecognitionCtor();
    setBubbleNotice(null);
    holdTranscriptRef.current = '';
    holdCommittedRef.current = false;
    holdReleasedRef.current = false;
    setHoldTranscript('');

    if (!Ctor) {
      setHoldPhase('idle');
      showBubbleNotice(
        {
          type: 'error',
          title: 'Trình duyệt chưa hỗ trợ Mic',
          detail: 'Chạm bong bóng để nhập hoặc thử câu mẫu',
        },
        3400
      );
      return;
    }

    stopRecognitionInstance();
    setHoldPhase('starting');

    if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      try {
        navigator.vibrate(30);
      } catch {
        // ignore
      }
    }

    try {
      const recognition = new Ctor();
      recognition.lang = 'vi-VN';
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.maxAlternatives = 1;

      recognition.onstart = () => {
        if (!holdReleasedRef.current) {
          setHoldPhase('ready');
        }
      };

      recognition.onresult = (event: SpeechRecognitionEventLike) => {
        let combined = '';
        for (let i = 0; i < event.results.length; i++) {
          combined += event.results[i][0]?.transcript || '';
        }
        const trimmed = combined.trim();
        holdTranscriptRef.current = trimmed;
        setHoldTranscript(trimmed);
      };

      recognition.onerror = (event: SpeechRecognitionErrorEventLike) => {
        recognitionRef.current = null;
        if (holdCommittedRef.current) return;
        holdCommittedRef.current = true;
        setHoldPhase('idle');
        setHoldTranscript('');

        if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
          showBubbleNotice(
            {
              type: 'error',
              title: 'Cần cấp quyền Micro',
              detail: 'Cho phép Micro trên trình duyệt để giữ và nói',
            },
            4000
          );
        } else if (event.error === 'no-speech') {
          showBubbleNotice(
            {
              type: 'error',
              title: 'Chưa nghe thấy giọng nói',
              detail: 'Giữ bong bóng và nói rõ tên + số tiền',
            },
            3000
          );
        } else if (event.error !== 'aborted') {
          showBubbleNotice(
            {
              type: 'error',
              title: 'Lỗi nhận diện giọng nói',
              detail: 'Thử giữ lại hoặc chạm bong bóng để nhập',
            },
            3200
          );
        }
      };

      recognition.onend = () => {
        recognitionRef.current = null;
        if (holdReleasedRef.current && !holdCommittedRef.current) {
          finalizeHoldVoice(holdTranscriptRef.current);
        } else if (!holdReleasedRef.current && !holdCommittedRef.current) {
          // Recognition ended naturally while user still holding (silence timeout)
          finalizeHoldVoice(holdTranscriptRef.current);
        }
      };

      recognitionRef.current = recognition;
      recognition.start();
    } catch {
      setHoldPhase('idle');
      showBubbleNotice(
        {
          type: 'error',
          title: 'Không bật được Micro',
          detail: 'Chạm bong bóng để mở cửa sổ ghi đơn',
        },
        3200
      );
    }
  }, [stopRecognitionInstance, showBubbleNotice, finalizeHoldVoice]);

  // Modal voice commit (inside expanded dialog)
  const commitParsedVoice = useCallback(
    (textToSave?: string) => {
      const targetText = (textToSave ?? transcript).trim();
      const parsed = parseVietnameseVoiceNote(targetText);
      if (parsed.amount <= 0) {
        setVoiceError('Chưa nghe rõ số tiền (VD: 168k, 245 nghìn). Hãy nói hoặc nhập thêm số tiền.');
        setAutoSaveCountdown(null);
        return;
      }

      const fallbackIndex = todayOrders.length + 1;
      const finalName = parsed.customerName || `Khách đơn #${fallbackIndex}`;
      onAddOrder({
        customerName: finalName,
        location: parsed.location,
        phone: '',
        orderCode: '',
        orderCount: parsed.orderCount,
        amount: parsed.amount,
        status: parsed.status,
        note: parsed.note,
        voiceTranscript: targetText,
        source: 'voice',
      });

      const locPart = parsed.location ? ` · ${parsed.location}` : '';
      const statusPart =
        parsed.status === 'unpaid'
          ? 'Chờ CK'
          : parsed.status === 'qr'
          ? 'QR cty'
          : parsed.status === 'transferred'
          ? 'Đã CK'
          : 'Tiền mặt';

      showBubbleNotice(
        {
          type: 'saved',
          title: `Đã lưu: ${finalName} · ${formatVndCompact(parsed.amount)}`,
          detail: `${parsed.orderCount} đơn${locPart} · ${statusPart}`,
        },
        4000
      );

      onShowToast(
        `Đã tự lưu: ${finalName}${locPart} · ${parsed.orderCount} đơn · ${formatVnd(parsed.amount)}`
      );
      setTranscript('');
      setVoiceError(null);
      setAutoSaveCountdown(null);
    },
    [transcript, todayOrders.length, onAddOrder, onShowToast, showBubbleNotice]
  );

  // Auto-save countdown timer for expanded voice overlay
  useEffect(() => {
    if (autoSaveCountdown === null) return;
    if (autoSaveCountdown <= 0) {
      commitParsedVoice();
      return;
    }
    const timer = window.setTimeout(() => {
      setAutoSaveCountdown((prev) => (prev === null ? null : prev - 1));
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [autoSaveCountdown, commitParsedVoice]);

  // Modal tap-to-listen mic
  const startModalListening = useCallback(() => {
    setVoiceError(null);
    setAutoSaveCountdown(null);
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      setVoiceError(
        'Trình duyệt này chưa hỗ trợ Mic giọng nói trực tiếp. Bạn có thể gõ câu nói hoặc bấm câu mẫu bên dưới.'
      );
      return;
    }

    stopRecognitionInstance();
    try {
      const recognition = new Ctor();
      recognition.lang = 'vi-VN';
      recognition.continuous = false;
      recognition.interimResults = true;
      recognition.maxAlternatives = 1;

      let latestFinalText = '';

      recognition.onstart = () => {
        setIsListening(true);
        setVoiceError(null);
      };

      recognition.onresult = (event: SpeechRecognitionEventLike) => {
        let combined = '';
        for (let i = 0; i < event.results.length; i++) {
          const piece = event.results[i][0]?.transcript || '';
          combined += piece;
          if (event.results[i].isFinal) {
            latestFinalText = combined.trim();
          }
        }
        setTranscript(combined.trim());
      };

      recognition.onerror = (event: SpeechRecognitionErrorEventLike) => {
        setIsListening(false);
        if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
          setVoiceError('Chưa được cấp quyền Micro. Hãy cho phép Micro hoặc nhập/chọn câu mẫu bên dưới.');
        } else if (event.error === 'no-speech') {
          setVoiceError('Chưa nghe thấy giọng nói. Bấm lại biểu tượng Mic để đọc đơn.');
        } else if (event.error !== 'aborted') {
          setVoiceError('Không nhận diện được giọng nói. Bạn có thể bấm Mic thử lại hoặc nhập trực tiếp.');
        }
      };

      recognition.onend = () => {
        setIsListening(false);
        recognitionRef.current = null;
        if (latestFinalText) {
          const parsed = parseVietnameseVoiceNote(latestFinalText);
          if (autoSaveEnabled && parsed.amount > 0) {
            setAutoSaveCountdown(2);
          }
        }
      };

      recognitionRef.current = recognition;
      recognition.start();
    } catch {
      setIsListening(false);
      setVoiceError('Không thể khởi động Micro trên thiết bị này.');
    }
  }, [autoSaveEnabled, stopRecognitionInstance]);

  useEffect(() => {
    if (!isExpanded) {
      if (holdPhase === 'idle') {
        stopRecognitionInstance();
      }
      setAutoSaveCountdown(null);
    }
  }, [isExpanded, holdPhase, stopRecognitionInstance]);

  const handleRunSampleVoice = (phrase: string) => {
    stopRecognitionInstance();
    setVoiceError(null);
    setTranscript(phrase);
    if (autoSaveEnabled) {
      setAutoSaveCountdown(2);
    }
  };

  // Pointer handlers: Press-and-Hold -> Voice Mic | Drag -> Move & Snap | Quick Tap -> Open Overlay
  const handlePointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    e.currentTarget.setPointerCapture(e.pointerId);
    setSnapping(false);

    if (holdTimerRef.current) {
      window.clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }

    dragRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      origX: pos.x,
      origY: pos.y,
      moved: false,
      holdTriggered: false,
    };

    // Start hold-to-talk timer: if user holds still for 260ms, turn on mic immediately
    if (!isExpanded) {
      holdTimerRef.current = window.setTimeout(() => {
        holdTimerRef.current = null;
        if (dragRef.current && !dragRef.current.moved) {
          dragRef.current.holdTriggered = true;
          startHoldVoiceRecording();
        }
      }, HOLD_DELAY_MS);
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (!dragRef.current) return;
    // Once hold-to-talk is active, lock position so fingers moving slightly while speaking won't drag the bubble
    if (dragRef.current.holdTriggered) return;

    const dx = e.clientX - dragRef.current.startX;
    const dy = e.clientY - dragRef.current.startY;
    if (!dragRef.current.moved && Math.hypot(dx, dy) > 8) {
      dragRef.current.moved = true;
      if (holdTimerRef.current) {
        window.clearTimeout(holdTimerRef.current);
        holdTimerRef.current = null;
      }
      setIsDragging(true);
    }
    if (dragRef.current.moved) {
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const nextX = Math.min(Math.max(8, dragRef.current.origX + dx), vw - BUBBLE_SIZE - 8);
      const nextY = Math.min(Math.max(64, dragRef.current.origY + dy), vh - BUBBLE_SIZE - 16);
      setPos({ x: nextX, y: nextY });
    }
  };

  const finishPointerInteraction = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (!dragRef.current) return;
    const { moved, holdTriggered, pointerId } = dragRef.current;

    if (holdTimerRef.current) {
      window.clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }

    try {
      e.currentTarget.releasePointerCapture(pointerId);
    } catch {
      // ignore
    }
    dragRef.current = null;
    setIsDragging(false);

    if (holdTriggered) {
      // Release hold -> stop mic, flush final transcript, auto-parse and save!
      holdReleasedRef.current = true;
      setHoldPhase('processing');
      if (recognitionRef.current) {
        try {
          recognitionRef.current.stop();
        } catch {
          // fallback below
        }
      }
      // Safety flush in case browser delays or skips onend
      holdFinalFlushTimerRef.current = window.setTimeout(() => {
        finalizeHoldVoice(holdTranscriptRef.current);
      }, 650);
      return;
    }

    if (moved) {
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      setSnapping(true);
      setPos((prev) => {
        const snapRight = prev.x + BUBBLE_SIZE / 2 >= vw / 2;
        const targetX = snapRight ? vw - BUBBLE_SIZE - EDGE_MARGIN : EDGE_MARGIN;
        const targetY = Math.min(Math.max(72, prev.y), Math.max(72, vh - BUBBLE_SIZE - 84));
        return { x: targetX, y: targetY };
      });
    } else {
      // Quick tap opens/closes full floating overlay
      const nextOpen = !isExpanded;
      onToggleExpanded(nextOpen);
      if (nextOpen) {
        setActiveTab('voice');
      }
    }
  };

  const parsedManualAmount = parseNumericInput(manualAmountRaw);

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    let finalAmount = parsedManualAmount;
    if (finalAmount > 0 && finalAmount < 1000) {
      finalAmount = finalAmount * 1000;
    }
    if (finalAmount <= 0) {
      onShowToast('Nhập số tiền trước khi lưu');
      return;
    }
    const countNum = Math.max(1, parseInt(manualCount, 10) || 1);
    const fallbackIndex = todayOrders.length + 1;
    const finalName = manualName.trim() || `Khách đơn #${fallbackIndex}`;
    onAddOrder({
      customerName: finalName,
      location: manualLocation.trim(),
      phone: '',
      orderCode: '',
      orderCount: countNum,
      amount: finalAmount,
      status: manualStatus,
      note: manualNote.trim() || (manualStatus === 'unpaid' ? 'Chờ chuyển khoản' : ''),
      source: 'manual',
    });

    setManualName('');
    setManualLocation('');
    setManualCount('1');
    setManualAmountRaw('');
    setManualNote('');
    setManualStatus('unpaid');
    showBubbleNotice({
      type: 'saved',
      title: `Đã lưu: ${finalName} · ${formatVndCompact(finalAmount)}`,
      detail: `${countNum} đơn`,
    });
    onShowToast(`Đã ghi nhanh ${formatVnd(finalAmount)} vào sổ`);
  };

  const unpaidToday = todayOrders.filter((o) => o.status === 'unpaid');
  const isRightSide =
    typeof window !== 'undefined' ? pos.x + BUBBLE_SIZE / 2 >= window.innerWidth / 2 : true;
  const isNearTop = pos.y < 170;

  const handleCopyReminder = async (order: DebtOrder) => {
    try {
      await navigator.clipboard.writeText(buildCustomerReminderText(order));
      onShowToast(`Đã chép tin nhắn nhắc ${order.customerName}`);
    } catch {
      onShowToast('Không thể sao chép tự động');
    }
  };

  const isHoldingActive = holdPhase !== 'idle';

  return (
    <>
      {/* Expanded Floating Voice Overlay (opened on quick tap) */}
      {isExpanded && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/35 backdrop-blur-[2px] flex items-end sm:items-center justify-center sm:p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) onToggleExpanded(false);
          }}
        >
          <div
            role="dialog"
            aria-label="Bong bóng nổi ghi âm giọng nói"
            className="w-full sm:w-[430px] max-h-[90vh] flex flex-col bg-white rounded-t-3xl sm:rounded-2xl border border-slate-200 shadow-2xl shadow-slate-900/25 overflow-hidden"
          >
            {/* Mobile grab handle */}
            <div className="sm:hidden pt-2.5 pb-1 flex justify-center">
              <div className="w-10 h-1 rounded-full bg-slate-300" />
            </div>

            {/* Header */}
            <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between gap-2 bg-slate-900 text-white">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-orange-500 flex items-center justify-center shrink-0">
                  <Mic className="w-4 h-4 text-white" />
                </div>
                <div className="min-w-0">
                  <div className="text-sm font-semibold leading-tight truncate">
                    Bong bóng giọng nói Shipper
                  </div>
                  <div className="text-xs text-slate-300 leading-tight mt-0.5 tabular-money">
                    Dư nợ hôm nay: {formatVnd(todaySummary.unpaidAmount)} ({todaySummary.unpaidEntries} khách)
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={onToggleBubbleOnlyMode}
                  title={bubbleOnlyMode ? 'Mở lại sổ đầy đủ' : 'Thu gọn app về nền bong bóng'}
                  className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-300 hover:text-white hover:bg-white/10 transition-colors"
                >
                  {bubbleOnlyMode ? (
                    <Maximize2 className="w-4 h-4" />
                  ) : (
                    <Minimize2 className="w-4 h-4" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => onToggleExpanded(false)}
                  aria-label="Thu gọn về bong bóng"
                  className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-300 hover:text-white hover:bg-white/10 transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* 3-Tab Switcher */}
            <div className="px-4 pt-3 pb-2 bg-slate-50 border-b border-slate-200">
              <div className="grid grid-cols-3 gap-1 p-1 bg-slate-200/75 rounded-xl">
                <button
                  type="button"
                  onClick={() => setActiveTab('voice')}
                  className={`min-h-[40px] px-2 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap flex items-center justify-center gap-1.5 ${
                    activeTab === 'voice'
                      ? 'bg-white text-orange-700 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Mic className="w-3.5 h-3.5 shrink-0" />
                  Nói nhanh
                </button>
                <button
                  type="button"
                  onClick={() => {
                    stopRecognitionInstance();
                    setActiveTab('unpaid');
                  }}
                  className={`min-h-[40px] px-2 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap flex items-center justify-center gap-1.5 ${
                    activeTab === 'unpaid'
                      ? 'bg-white text-red-700 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Clock className="w-3.5 h-3.5 shrink-0" />
                  Chờ CK ({unpaidToday.length})
                </button>
                <button
                  type="button"
                  onClick={() => {
                    stopRecognitionInstance();
                    setActiveTab('manual');
                  }}
                  className={`min-h-[40px] px-2 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap flex items-center justify-center gap-1.5 ${
                    activeTab === 'manual'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Keyboard className="w-3.5 h-3.5 shrink-0" />
                  Nhập tay
                </button>
              </div>
            </div>

            {/* Body */}
            <div className="flex-1 overflow-y-auto p-4">
              {activeTab === 'voice' ? (
                <div className="space-y-4">
                  <div className="rounded-2xl border border-slate-200 bg-slate-50/80 p-4 text-center space-y-3">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-slate-700">
                        {isListening ? 'Sẵn sàng · Đang nghe...' : 'Bấm mic hoặc bấm giữ trực tiếp bong bóng'}
                      </span>
                      <label className="flex items-center gap-1.5 cursor-pointer select-none text-slate-600">
                        <input
                          type="checkbox"
                          checked={autoSaveEnabled}
                          onChange={(e) => {
                            setAutoSaveEnabled(e.target.checked);
                            if (!e.target.checked) setAutoSaveCountdown(null);
                          }}
                          className="rounded accent-orange-600 w-3.5 h-3.5"
                        />
                        <span>Tự lưu</span>
                      </label>
                    </div>

                    <div className="flex flex-col items-center py-1">
                      <button
                        type="button"
                        onClick={() => (isListening ? stopRecognitionInstance() : startModalListening())}
                        aria-label={isListening ? 'Dừng ghi âm' : 'Bắt đầu nói ghi đơn'}
                        className={`w-20 h-20 rounded-full flex items-center justify-center transition-all active:scale-95 shadow-lg ${
                          isListening
                            ? 'bg-red-600 hover:bg-red-700 text-white shadow-red-600/30 ring-4 ring-red-100'
                            : 'bg-orange-600 hover:bg-orange-700 text-white shadow-orange-600/25'
                        }`}
                      >
                        {isListening ? <MicOff className="w-8 h-8" /> : <Mic className="w-8 h-8" />}
                      </button>

                      {isListening ? (
                        <div
                          aria-live="polite"
                          className="mt-3 flex items-center justify-center gap-1 h-5"
                        >
                          <span className="w-1 h-2.5 rounded-full bg-red-500 animate-bounce [animation-delay:0ms]" />
                          <span className="w-1 h-4 rounded-full bg-red-600 animate-bounce [animation-delay:120ms]" />
                          <span className="w-1 h-5 rounded-full bg-orange-600 animate-bounce [animation-delay:240ms]" />
                          <span className="w-1 h-3.5 rounded-full bg-red-500 animate-bounce [animation-delay:360ms]" />
                          <span className="w-1 h-2.5 rounded-full bg-red-600 animate-bounce [animation-delay:480ms]" />
                          <span className="ml-2 text-xs font-medium text-red-700">
                            Đang chuyển giọng nói thành văn bản...
                          </span>
                        </div>
                      ) : (
                        <p className="mt-2.5 text-xs text-slate-500 max-w-xs">
                          Mẹo nhanh: Đóng cửa sổ này và <strong>bấm giữ bong bóng cam</strong> để đọc ghi nợ ngay không cần mở app.
                        </p>
                      )}
                    </div>

                    {voiceError && (
                      <div className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2 text-left">
                        {voiceError}
                      </div>
                    )}
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label
                        htmlFor="voice-transcript-input"
                        className="text-xs font-semibold text-slate-700"
                      >
                        Nội dung giọng nói (có thể sửa hoặc gõ trực tiếp)
                      </label>
                      {transcript && (
                        <button
                          type="button"
                          onClick={() => {
                            setTranscript('');
                            setAutoSaveCountdown(null);
                          }}
                          className="text-xs font-medium text-slate-500 hover:text-slate-800"
                        >
                          Xóa
                        </button>
                      )}
                    </div>
                    <textarea
                      id="voice-transcript-input"
                      rows={2}
                      value={transcript}
                      onChange={(e) => {
                        setTranscript(e.target.value);
                        setAutoSaveCountdown(null);
                        setVoiceError(null);
                      }}
                      placeholder="VD: khách vũ văn an yên định 2 đơn tổng 168k chờ chuyển khoản"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-orange-500 focus:ring-2 focus:ring-orange-500/20 resize-none"
                    />
                  </div>

                  {transcript.trim().length > 0 && (
                    <div className="rounded-2xl border border-slate-200 bg-white p-3.5 space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-slate-900">
                          Tự động tách thông tin
                        </span>
                        <span
                          className={`text-xs font-semibold ${
                            parsedVoice.status === 'unpaid'
                              ? 'text-red-700'
                              : parsedVoice.status === 'qr'
                              ? 'text-violet-700'
                              : parsedVoice.status === 'transferred'
                              ? 'text-emerald-700'
                              : 'text-blue-700'
                          }`}
                        >
                          {parsedVoice.status === 'unpaid'
                            ? 'Chờ chuyển khoản'
                            : parsedVoice.status === 'qr'
                            ? 'Trả QR công ty'
                            : parsedVoice.status === 'transferred'
                            ? 'Đã chuyển khoản'
                            : 'Trả tiền mặt'}
                        </span>
                      </div>

                      <div className="grid grid-cols-2 gap-2 text-xs">
                        <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-100">
                          <div className="text-slate-500">Khách hàng</div>
                          <div className="font-bold text-slate-900 mt-0.5 truncate">
                            {parsedVoice.customerName || 'Chưa rõ tên'}
                          </div>
                        </div>
                        <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-100">
                          <div className="text-slate-500">Khu vực / Địa chỉ</div>
                          <div className="font-bold text-slate-900 mt-0.5 truncate">
                            {parsedVoice.location || '—'}
                          </div>
                        </div>
                        <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-100">
                          <div className="text-slate-500">Số đơn</div>
                          <div className="font-bold tabular-money text-slate-900 mt-0.5">
                            {parsedVoice.orderCount} đơn
                          </div>
                        </div>
                        <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-100">
                          <div className="text-slate-500">
                            {parsedVoice.status === 'unpaid' ? 'Tổng dư nợ' : 'Tổng tiền'}
                          </div>
                          <div
                            className={`font-bold tabular-money text-sm mt-0.5 ${
                              parsedVoice.amount > 0
                                ? parsedVoice.status === 'unpaid'
                                  ? 'text-red-700'
                                  : parsedVoice.status === 'qr'
                                  ? 'text-violet-700'
                                  : parsedVoice.status === 'transferred'
                                  ? 'text-emerald-700'
                                  : 'text-blue-700'
                                : 'text-slate-400'
                            }`}
                          >
                            {parsedVoice.amount > 0 ? formatVnd(parsedVoice.amount) : 'Chưa có tiền'}
                          </div>
                        </div>
                      </div>

                      {autoSaveCountdown !== null ? (
                        <div className="flex items-center gap-2 pt-1">
                          <button
                            type="button"
                            onClick={() => commitParsedVoice()}
                            className="flex-1 min-h-[44px] px-3 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-xs font-semibold flex items-center justify-center gap-1.5"
                          >
                            <Check className="w-4 h-4" />
                            Tự lưu sau {autoSaveCountdown}s — Lưu ngay
                          </button>
                          <button
                            type="button"
                            onClick={() => setAutoSaveCountdown(null)}
                            className="min-h-[44px] px-3.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold"
                          >
                            Sửa
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => commitParsedVoice()}
                          className="w-full min-h-[44px] px-4 rounded-xl bg-orange-600 hover:bg-orange-700 active:scale-[0.98] text-white text-sm font-semibold flex items-center justify-center gap-2 transition-transform"
                        >
                          <Check className="w-4 h-4" />
                          Lưu đơn này vào sổ
                        </button>
                      )}
                    </div>
                  )}

                  <div className="space-y-2 pt-1">
                    <div className="text-xs font-semibold text-slate-600 flex items-center gap-1.5">
                      <Volume2 className="w-3.5 h-3.5 text-orange-600" />
                      Bấm thử câu đọc mẫu (tự tách &amp; lưu ngay):
                    </div>
                    <div className="space-y-1.5">
                      {VOICE_SAMPLE_PHRASES.slice(0, 3).map((phrase) => (
                        <button
                          key={phrase}
                          type="button"
                          onClick={() => handleRunSampleVoice(phrase)}
                          className="w-full text-left px-3 py-2 rounded-xl border border-slate-200 bg-white hover:border-orange-300 hover:bg-orange-50/50 text-xs text-slate-700 transition-colors"
                        >
                          &ldquo;{phrase}&rdquo;
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              ) : activeTab === 'unpaid' ? (
                <div className="space-y-2.5">
                  {unpaidToday.length === 0 ? (
                    <div className="py-10 text-center">
                      <p className="text-sm font-semibold text-slate-800">
                        Không còn khách nợ hôm nay
                      </p>
                      <p className="text-xs text-slate-500 mt-1">
                        Toàn bộ dư nợ trong ngày đã về 0đ.
                      </p>
                      <button
                        type="button"
                        onClick={() => setActiveTab('voice')}
                        className="mt-4 min-h-[40px] px-4 rounded-xl bg-orange-600 text-white text-xs font-semibold"
                      >
                        Nói ghi đơn mới
                      </button>
                    </div>
                  ) : (
                    unpaidToday.map((order) => {
                      const debt = getRemainingDebt(order);
                      return (
                        <div
                          key={order.id}
                          className="p-3 rounded-xl border border-slate-200 bg-white space-y-2.5"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="text-sm font-semibold text-slate-900 truncate">
                                {order.customerName}
                              </div>
                              <div className="text-xs text-slate-500 mt-0.5 flex items-center flex-wrap gap-x-1.5">
                                {order.location && <span>{order.location}</span>}
                                {order.location && <span aria-hidden="true">·</span>}
                                <span>{order.orderCount} đơn</span>
                                <span aria-hidden="true">·</span>
                                <span>{formatTimeShort(order.createdAt)}</span>
                              </div>
                            </div>
                            <div className="text-right shrink-0">
                              <div className="text-sm font-bold tabular-money text-red-700">
                                Nợ {formatVnd(debt)}
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => onMarkPaid(order.id, 'qr')}
                              className="min-h-[40px] px-2.5 rounded-lg bg-violet-600 hover:bg-violet-700 text-white text-xs font-semibold flex items-center justify-center gap-1 active:scale-[0.98]"
                            >
                              <QrCode className="w-3.5 h-3.5 shrink-0" />
                              QR
                            </button>
                            <button
                              type="button"
                              onClick={() => onMarkPaid(order.id, 'transferred')}
                              className="flex-1 min-h-[40px] px-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold flex items-center justify-center gap-1 active:scale-[0.98]"
                            >
                              <Landmark className="w-3.5 h-3.5 shrink-0" />
                              Đã CK {formatVndCompact(debt)}
                            </button>
                            <button
                              type="button"
                              onClick={() => onMarkPaid(order.id, 'cash')}
                              className="min-h-[40px] px-2.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold flex items-center justify-center gap-1 active:scale-[0.98]"
                            >
                              <Banknote className="w-3.5 h-3.5 shrink-0" />
                              TM
                            </button>
                            <button
                              type="button"
                              onClick={() => handleCopyReminder(order)}
                              title="Chép tin nhắn nhắc CK"
                              className="min-h-[40px] min-w-[40px] rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100 flex items-center justify-center"
                            >
                              <Copy className="w-3.5 h-3.5" />
                            </button>
                            {order.phone && (
                              <a
                                href={`tel:${order.phone.replace(/\s+/g, '')}`}
                                title={`Gọi ${order.phone}`}
                                className="min-h-[40px] min-w-[40px] rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100 flex items-center justify-center"
                              >
                                <Phone className="w-3.5 h-3.5" />
                              </a>
                            )}
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              ) : (
                <form onSubmit={handleManualSubmit} className="space-y-3">
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="text-xs font-semibold text-slate-700">
                        Tổng tiền (VNĐ)
                      </label>
                      {parsedManualAmount > 0 && parsedManualAmount < 1000 && (
                        <button
                          type="button"
                          onClick={() => setManualAmountRaw(String(parsedManualAmount * 1000))}
                          className="text-xs font-semibold text-orange-600"
                        >
                          Đổi thành {formatVnd(parsedManualAmount * 1000)}
                        </button>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        inputMode="numeric"
                        value={
                          manualAmountRaw
                            ? new Intl.NumberFormat('vi-VN').format(parsedManualAmount)
                            : ''
                        }
                        onChange={(e) => setManualAmountRaw(e.target.value.replace(/[^\d]/g, ''))}
                        placeholder="VD: 168 hoặc 168000"
                        className="w-full h-12 px-3.5 rounded-xl border border-slate-300 text-lg font-bold tabular-money text-slate-900 placeholder:font-sans placeholder:text-sm placeholder:font-normal placeholder:text-slate-400 focus:outline-none focus:border-orange-500"
                      />
                      {parsedManualAmount > 0 && parsedManualAmount < 10000 && (
                        <button
                          type="button"
                          onClick={() => setManualAmountRaw(String(parsedManualAmount * 1000))}
                          className="h-12 px-3 rounded-xl bg-orange-50 text-orange-700 border border-orange-200 text-xs font-bold tabular-money shrink-0"
                        >
                          ×1.000
                        </button>
                      )}
                    </div>
                    <div className="grid grid-cols-3 gap-1.5 mt-2">
                      {QUICK_AMOUNT_INCREMENTS.map((inc) => (
                        <button
                          key={inc.value}
                          type="button"
                          onClick={() =>
                            setManualAmountRaw(String(parsedManualAmount + inc.value))
                          }
                          className="min-h-[38px] rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-semibold tabular-money text-slate-700"
                        >
                          {inc.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-2">
                    <div className="col-span-2">
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Tên khách hàng
                      </label>
                      <input
                        type="text"
                        value={manualName}
                        onChange={(e) => setManualName(e.target.value)}
                        placeholder="VD: Vũ Văn An"
                        className="w-full h-11 px-3 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-none focus:border-orange-500"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Số đơn
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={99}
                        value={manualCount}
                        onChange={(e) => setManualCount(e.target.value)}
                        className="w-full h-11 px-3 rounded-xl border border-slate-300 text-sm font-semibold tabular-money text-slate-900 focus:outline-none focus:border-orange-500"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Khu vực / Địa chỉ
                    </label>
                    <input
                      type="text"
                      value={manualLocation}
                      onChange={(e) => setManualLocation(e.target.value)}
                      placeholder="VD: Yên Định"
                      className="w-full h-11 px-3 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-none focus:border-orange-500"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={() => setManualStatus('qr')}
                      className={`min-h-[42px] px-2 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1 whitespace-nowrap ${
                        manualStatus === 'qr'
                          ? 'bg-violet-600 text-white border-violet-600'
                          : 'bg-white text-slate-700 border-slate-200'
                      }`}
                    >
                      <QrCode className="w-3.5 h-3.5 shrink-0" />
                      QR cty
                    </button>

                    <button
                      type="button"
                      onClick={() => setManualStatus('transferred')}
                      className={`min-h-[42px] px-2 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1 whitespace-nowrap ${
                        manualStatus === 'transferred'
                          ? 'bg-emerald-600 text-white border-emerald-600'
                          : 'bg-white text-slate-700 border-slate-200'
                      }`}
                    >
                      <Landmark className="w-3.5 h-3.5 shrink-0" />
                      Đã CK
                    </button>

                    <button
                      type="button"
                      onClick={() => setManualStatus('unpaid')}
                      className={`min-h-[42px] px-2 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1 whitespace-nowrap ${
                        manualStatus === 'unpaid'
                          ? 'bg-red-600 text-white border-red-600'
                          : 'bg-white text-slate-700 border-slate-200'
                      }`}
                    >
                      <Clock className="w-3.5 h-3.5 shrink-0" />
                      Chờ CK
                    </button>
                    <button
                      type="button"
                      onClick={() => setManualStatus('cash')}
                      className={`min-h-[42px] px-2 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1 whitespace-nowrap ${
                        manualStatus === 'cash'
                          ? 'bg-blue-600 text-white border-blue-600'
                          : 'bg-white text-slate-700 border-slate-200'
                      }`}
                    >
                      <Banknote className="w-3.5 h-3.5 shrink-0" />
                      Tiền mặt
                    </button>
                  </div>

                  <div>
                    <input
                      type="text"
                      value={manualNote}
                      onChange={(e) => setManualNote(e.target.value)}
                      placeholder="Ghi chú nhanh..."
                      className="w-full h-10 px-3 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-none focus:border-orange-500"
                    />
                    <div className="flex flex-wrap gap-1.5 mt-1.5">
                      {QUICK_NOTE_CHIPS.slice(0, 3).map((phrase) => (
                        <button
                          key={phrase}
                          type="button"
                          onClick={() => setManualNote(phrase)}
                          className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-xs font-medium text-slate-700"
                        >
                          {phrase}
                        </button>
                      ))}
                    </div>
                  </div>

                  <button
                    type="submit"
                    className="w-full h-12 rounded-xl bg-orange-600 hover:bg-orange-700 text-white font-semibold text-sm flex items-center justify-center gap-2"
                  >
                    <Check className="w-4 h-4" />
                    Lưu vào sổ
                  </button>
                </form>
              )}
            </div>

            {/* Footer totals */}
            <div className="px-4 py-2.5 border-t border-slate-200 bg-slate-50 flex items-center justify-between text-xs text-slate-600">
              <div className="flex items-center gap-2 tabular-money">
                <span>QR: {formatVndCompact(todaySummary.qrAmount)}</span>
                <span aria-hidden="true">·</span>
                <span>Đã CK: {formatVndCompact(todaySummary.transferredAmount)}</span>
                <span aria-hidden="true">·</span>
                <span>TM: {formatVndCompact(todaySummary.cashAmount)}</span>
              </div>
              <button
                type="button"
                onClick={() => onToggleExpanded(false)}
                className="font-semibold text-slate-800 hover:text-orange-600 whitespace-nowrap"
              >
                Thu nhỏ
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Draggable Edge-Snapping Floating Push-to-Talk Bubble */}
      <div
        style={{
          transform: `translate3d(${pos.x}px, ${pos.y}px, 0)`,
          transition: snapping ? 'transform 220ms cubic-bezier(0.16, 1, 0.3, 1)' : 'none',
        }}
        className="fixed top-0 left-0 z-40 select-none"
      >
        {/* Compact Live Voice HUD anchored right next to the bubble while holding */}
        {isHoldingActive && !isExpanded && (
          <div
            role="status"
            aria-live="polite"
            className={`absolute w-[276px] sm:w-[310px] rounded-2xl bg-slate-900 text-white border border-slate-700 shadow-2xl p-3.5 pointer-events-none ${
              isRightSide ? 'right-[78px]' : 'left-[78px]'
            } ${isNearTop ? 'top-0' : 'bottom-0'}`}
          >
            {/* Status line with real active audio bars */}
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <div className="flex items-end gap-0.5 h-3.5 shrink-0">
                  <span className="w-0.5 h-2 rounded-full bg-orange-400 animate-bounce [animation-delay:0ms]" />
                  <span className="w-0.5 h-3.5 rounded-full bg-red-400 animate-bounce [animation-delay:120ms]" />
                  <span className="w-0.5 h-2.5 rounded-full bg-orange-300 animate-bounce [animation-delay:240ms]" />
                </div>
                <span className="text-xs font-bold text-emerald-400 truncate">
                  {holdPhase === 'starting'
                    ? 'Đang bật mic...'
                    : holdPhase === 'processing'
                    ? 'Đang tách & lưu vào sổ...'
                    : 'Sẵn sàng · Đang nghe...'}
                </span>
              </div>
              <span className="text-[11px] text-slate-400 shrink-0">Thả tay để lưu</span>
            </div>

            {/* Live spoken transcript */}
            <div className="mt-2 min-h-[38px] text-xs leading-relaxed text-slate-100 bg-white/10 rounded-xl px-2.5 py-2">
              {holdTranscript ? (
                <span>&ldquo;{holdTranscript}&rdquo;</span>
              ) : (
                <span className="text-slate-400">
                  Đọc: Khách Vũ Văn An Yên Định 2 đơn tổng 168k chờ chuyển khoản...
                </span>
              )}
            </div>

            {/* Real-time parsed fields right inside the compact HUD */}
            {holdTranscript && (
              <div className="mt-2 pt-2 border-t border-white/10 text-[11px] space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-300 truncate">
                    {parsedHoldVoice.customerName || 'Đang nhận tên'}
                    {parsedHoldVoice.location ? ` · ${parsedHoldVoice.location}` : ''}
                  </span>
                  <span className="font-bold tabular-money text-orange-300 shrink-0">
                    {parsedHoldVoice.amount > 0 ? formatVnd(parsedHoldVoice.amount) : '...'}
                  </span>
                </div>
                <div className="text-slate-400 flex items-center gap-1.5">
                  <span>{parsedHoldVoice.orderCount} đơn</span>
                  <span aria-hidden="true">·</span>
                  <span>
                    {parsedHoldVoice.status === 'unpaid'
                      ? 'Chờ chuyển khoản'
                      : parsedHoldVoice.status === 'qr'
                      ? 'Trả QR công ty'
                      : parsedHoldVoice.status === 'transferred'
                      ? 'Đã chuyển khoản'
                      : 'Trả tiền mặt'}
                  </span>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Small Floating Confirmation Notice right on the bubble after saving */}
        {bubbleNotice && !isHoldingActive && !isExpanded && (
          <div
            role="status"
            aria-live="polite"
            className={`absolute max-w-[260px] rounded-xl px-3 py-2 shadow-xl border pointer-events-none ${
              bubbleNotice.type === 'saved'
                ? 'bg-emerald-700 text-white border-emerald-500'
                : 'bg-slate-900 text-white border-slate-700'
            } ${isRightSide ? 'right-[76px]' : 'left-[76px]'} top-1/2 -translate-y-1/2`}
          >
            <div className="flex items-center gap-1.5 text-xs font-bold whitespace-nowrap">
              {bubbleNotice.type === 'saved' ? (
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0 text-emerald-200" />
              ) : (
                <AlertCircle className="w-3.5 h-3.5 shrink-0 text-amber-300" />
              )}
              <span className="truncate">{bubbleNotice.title}</span>
            </div>
            {bubbleNotice.detail && (
              <div className="text-[11px] text-white/85 mt-0.5 truncate">{bubbleNotice.detail}</div>
            )}
          </div>
        )}

        {/* The Floating Bubble Button */}
        <button
          type="button"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={finishPointerInteraction}
          onPointerCancel={finishPointerInteraction}
          onContextMenu={(e) => e.preventDefault()}
          aria-label="Giữ để nói ghi nợ, chạm để mở sổ, kéo để di chuyển"
          style={{ touchAction: 'none' }}
          className={`relative w-[66px] h-[66px] rounded-full text-white shadow-xl border-2 border-white flex flex-col items-center justify-center transition-transform ${
            isHoldingActive
              ? 'bg-red-600 scale-110 shadow-red-600/40 ring-4 ring-red-200/80 cursor-pointer'
              : isDragging
              ? 'bg-orange-600 scale-105 shadow-orange-900/25 cursor-grabbing'
              : 'bg-orange-600 hover:bg-orange-500 shadow-orange-900/25 cursor-grab active:scale-95'
          }`}
        >
          <Mic className="w-5 h-5" />
          <span className="text-[10px] font-bold tabular-money leading-none mt-1">
            {isHoldingActive
              ? holdPhase === 'ready'
                ? 'Đang nghe'
                : 'Sẵn sàng'
              : todaySummary.unpaidAmount > 0
              ? formatVndCompact(todaySummary.unpaidAmount)
              : 'Giữ nói'}
          </span>

          {/* Live unpaid customer counter */}
          {!isHoldingActive && todaySummary.unpaidEntries > 0 && (
            <span className="absolute -top-1 -right-1 min-w-[22px] h-[22px] px-1 rounded-full bg-red-600 border-2 border-white text-[11px] font-bold tabular-money text-white flex items-center justify-center">
              {todaySummary.unpaidEntries}
            </span>
          )}
        </button>

        {/* Quiet hint in bubble-only mode when idle and no notice showing */}
        {bubbleOnlyMode && !isExpanded && !isHoldingActive && !bubbleNotice && (
          <div
            className={`absolute top-1/2 -translate-y-1/2 whitespace-nowrap text-xs font-medium text-slate-700 bg-white/95 border border-slate-200 rounded-lg px-2.5 py-1 shadow-sm pointer-events-none ${
              isRightSide ? 'right-[76px]' : 'left-[76px]'
            }`}
          >
            Giữ để nói ghi nợ · Chạm để mở · Kéo để dời
          </div>
        )}
      </div>
    </>
  );
};

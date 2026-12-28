import { useCallback, useEffect, useRef, useState } from 'react';

export type DubVoice = 'Kore' | 'Charon' | 'Puck' | 'Zephyr';
export type DubCaptureMode = 'hls' | 'tab' | 'mic';
export type DubStatus = 'idle' | 'starting' | 'listening' | 'speaking' | 'error';

export const DUB_VOICE_OPTIONS: { id: DubVoice; label: string }[] = [
  { id: 'Kore', label: 'Nữ truyền cảm' },
  { id: 'Charon', label: 'Nam trầm ấm' },
  { id: 'Puck', label: 'Nam năng động' },
  { id: 'Zephyr', label: 'Nữ nhẹ nhàng' },
];

interface QueuedDubItem {
  text: string;
  audioBase64: string;
  mimeType: string;
}

function pickSupportedRecorderMime(): string {
  if (typeof MediaRecorder === 'undefined') return '';
  const candidates = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/mp4',
    'audio/ogg;codecs=opus',
  ];
  for (const mime of candidates) {
    if (MediaRecorder.isTypeSupported(mime)) return mime;
  }
  return '';
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const comma = result.indexOf(',');
      resolve(comma >= 0 ? result.slice(comma + 1) : result);
    };
    reader.onerror = () => reject(new Error('Không thể đọc dữ liệu âm thanh.'));
    reader.readAsDataURL(blob);
  });
}

function base64ToAudioUrl(base64: string, mimeType: string): string {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  const blob = new Blob([bytes], { type: mimeType || 'audio/wav' });
  return URL.createObjectURL(blob);
}

export function useAutoDubbing() {
  const [isDubbing, setIsDubbing] = useState(false);
  const [status, setStatus] = useState<DubStatus>('idle');
  const [captureMode, setCaptureMode] = useState<DubCaptureMode | null>(null);
  const [voice, setVoice] = useState<DubVoice>('Kore');
  const [showSubtitles, setShowSubtitles] = useState(true);
  const [originalMix, setOriginalMix] = useState(0.16);
  const [currentSubtitle, setCurrentSubtitle] = useState('');
  const [detectedLang, setDetectedLang] = useState('');
  const [dubError, setDubError] = useState<string | null>(null);

  const runningRef = useRef(false);
  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const timerRef = useRef<number | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const voiceRef = useRef<DubVoice>(voice);
  const previousLineRef = useRef<string>('');
  const queueRef = useRef<QueuedDubItem[]>([]);
  const playingAudioRef = useRef<HTMLAudioElement | null>(null);
  const playingUrlRef = useRef<string | null>(null);
  const isPlayingQueueRef = useRef(false);
  const inFlightRef = useRef(false);

  useEffect(() => {
    voiceRef.current = voice;
  }, [voice]);

  const cleanupPlayback = useCallback(() => {
    queueRef.current = [];
    isPlayingQueueRef.current = false;
    if (playingAudioRef.current) {
      playingAudioRef.current.pause();
      playingAudioRef.current.onended = null;
      playingAudioRef.current.onerror = null;
      playingAudioRef.current = null;
    }
    if (playingUrlRef.current) {
      URL.revokeObjectURL(playingUrlRef.current);
      playingUrlRef.current = null;
    }
  }, []);

  const playNextInQueue = useCallback(() => {
    if (isPlayingQueueRef.current) return;
    const next = queueRef.current.shift();
    if (!next) {
      if (runningRef.current) setStatus('listening');
      return;
    }

    isPlayingQueueRef.current = true;
    setCurrentSubtitle(next.text);
    if (runningRef.current) setStatus('speaking');

    if (!next.audioBase64) {
      isPlayingQueueRef.current = false;
      window.setTimeout(() => playNextInQueue(), 2200);
      return;
    }

    try {
      const url = base64ToAudioUrl(next.audioBase64, next.mimeType);
      playingUrlRef.current = url;
      const audio = new Audio(url);
      playingAudioRef.current = audio;

      const finish = () => {
        if (playingUrlRef.current === url) {
          URL.revokeObjectURL(url);
          playingUrlRef.current = null;
        }
        playingAudioRef.current = null;
        isPlayingQueueRef.current = false;
        playNextInQueue();
      };

      audio.onended = finish;
      audio.onerror = finish;
      audio.play().catch(finish);
    } catch {
      isPlayingQueueRef.current = false;
      playNextInQueue();
    }
  }, []);

  const enqueueDubItem = useCallback(
    (item: QueuedDubItem) => {
      // Cap queue to 2 pending clips so live TV dubbing stays close to real-time
      if (queueRef.current.length >= 2) {
        queueRef.current.shift();
      }
      queueRef.current.push(item);
      playNextInQueue();
    },
    [playNextInQueue]
  );

  const stopDubbing = useCallback(() => {
    runningRef.current = false;
    inFlightRef.current = false;
    if (timerRef.current) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      try {
        recorderRef.current.stop();
      } catch {
        // ignore
      }
    }
    recorderRef.current = null;
    if (abortRef.current) {
      abortRef.current.abort();
      abortRef.current = null;
    }
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
    cleanupPlayback();
    previousLineRef.current = '';
    setIsDubbing(false);
    setCaptureMode(null);
    setStatus('idle');
    setCurrentSubtitle('');
    setDetectedLang('');
    setDubError(null);
  }, [cleanupPlayback]);

  const sendChunkForDubbing = useCallback(
    async (blob: Blob) => {
      if (!runningRef.current || blob.size < 1800) return;
      // Avoid piling up slow requests on congested mobile links
      if (inFlightRef.current) return;
      inFlightRef.current = true;

      const controller = new AbortController();
      abortRef.current = controller;

      try {
        const audioBase64 = await blobToBase64(blob);
        if (!runningRef.current) return;

        const res = await fetch('/api/dubbing/chunk', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({
            audioBase64,
            mimeType: blob.type || 'audio/webm',
            voice: voiceRef.current,
            previousLine: previousLineRef.current,
          }),
        });

        if (!res.ok) {
          const errData = (await res.json().catch(() => ({}))) as { error?: string };
          if (res.status === 429 || res.status === 403 || res.status === 503) {
            setDubError(errData.error || 'Dịch vụ lồng tiếng tạm thời bận.');
          }
          return;
        }

        const data = (await res.json()) as {
          hasSpeech?: boolean;
          originalLang?: string;
          viDub?: string;
          audioBase64?: string;
          mimeType?: string;
        };

        if (!runningRef.current) return;

        if (data.hasSpeech && data.viDub) {
          previousLineRef.current = data.viDub;
          if (data.originalLang) setDetectedLang(data.originalLang.toUpperCase());
          setDubError(null);
          enqueueDubItem({
            text: data.viDub,
            audioBase64: data.audioBase64 || '',
            mimeType: data.mimeType || 'audio/wav',
          });
        }
      } catch (err) {
        if ((err as Error)?.name !== 'AbortError') {
          setDubError('Kết nối lồng tiếng bị gián đoạn, đang thử nghe nhịp tiếp theo...');
        }
      } finally {
        inFlightRef.current = false;
      }
    },
    [enqueueDubItem]
  );

  const recordNextWindow = useCallback(
    (audioStream: MediaStream, mimeType: string) => {
      if (!runningRef.current) return;
      if (audioStream.getAudioTracks().every((t) => t.readyState === 'ended')) {
        stopDubbing();
        return;
      }

      const chunks: Blob[] = [];
      let recorder: MediaRecorder;
      try {
        recorder = mimeType
          ? new MediaRecorder(audioStream, { mimeType })
          : new MediaRecorder(audioStream);
      } catch {
        setDubError('Trình duyệt không hỗ trợ ghi âm trực tiếp luồng này.');
        stopDubbing();
        return;
      }

      recorderRef.current = recorder;

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          chunks.push(ev.data);
        }
      };

      recorder.onstop = () => {
        if (!runningRef.current) return;
        const completeBlob = new Blob(chunks, { type: mimeType || recorder.mimeType || 'audio/webm' });
        void sendChunkForDubbing(completeBlob);
        // Immediately start next standalone 5.5s clip so every clip has a valid container header
        recordNextWindow(audioStream, mimeType);
      };

      recorder.start();
      timerRef.current = window.setTimeout(() => {
        if (recorder.state === 'recording') {
          try {
            recorder.stop();
          } catch {
            // ignore
          }
        }
      }, 5500);
    },
    [sendChunkForDubbing, stopDubbing]
  );

  const startDubbing = useCallback(
    async (mode: DubCaptureMode, videoEl?: HTMLVideoElement | null) => {
      stopDubbing();
      setDubError(null);
      setStatus('starting');

      const mimeType = pickSupportedRecorderMime();
      if (!mimeType && typeof MediaRecorder === 'undefined') {
        setStatus('error');
        setDubError('Trình duyệt hiện tại chưa hỗ trợ bộ ghi âm MediaRecorder để lồng tiếng trực tiếp.');
        return;
      }

      try {
        let audioOnlyStream: MediaStream | null = null;

        if (mode === 'hls') {
          if (!videoEl) {
            throw new Error('Không tìm thấy luồng truyền hình đang phát.');
          }
          const capturable = videoEl as HTMLVideoElement & {
            captureStream?: () => MediaStream;
            mozCaptureStream?: () => MediaStream;
          };
          const rawStream = capturable.captureStream?.() ?? capturable.mozCaptureStream?.();
          if (!rawStream) {
            throw new Error(
              'Trình duyệt di động này không hỗ trợ tách âm thanh trực tiếp từ video. Hãy chọn chế độ "Nghe qua loa/micro".'
            );
          }
          const audioTracks = rawStream.getAudioTracks();
          if (!audioTracks.length) {
            throw new Error('Luồng kênh đang tải âm thanh, vui lòng đợi video phát rồi bật lại Lồng tiếng.');
          }
          audioOnlyStream = new MediaStream(audioTracks);
        } else if (mode === 'tab') {
          if (!navigator.mediaDevices?.getDisplayMedia) {
            throw new Error('Thiết bị không hỗ trợ thu âm thanh tab trình duyệt. Hãy dùng chế độ "Nghe qua loa/micro".');
          }
          const displayStream = await navigator.mediaDevices.getDisplayMedia({
            video: true,
            audio: true,
          });
          // Stop video track immediately — we only need audio for dubbing
          for (const vt of displayStream.getVideoTracks()) {
            vt.stop();
          }
          const audioTracks = displayStream.getAudioTracks();
          if (!audioTracks.length) {
            throw new Error('Bạn chưa bật tùy chọn "Chia sẻ âm thanh tab" khi chọn nguồn.');
          }
          audioOnlyStream = new MediaStream(audioTracks);
          audioTracks[0].onended = () => stopDubbing();
        } else {
          if (!navigator.mediaDevices?.getUserMedia) {
            throw new Error('Trình duyệt không hỗ trợ truy cập micro.');
          }
          audioOnlyStream = await navigator.mediaDevices.getUserMedia({
            audio: {
              echoCancellation: true,
              noiseSuppression: false,
              autoGainControl: true,
            },
          });
        }

        streamRef.current = audioOnlyStream;
        runningRef.current = true;
        setIsDubbing(true);
        setCaptureMode(mode);
        setStatus('listening');
        recordNextWindow(audioOnlyStream, mimeType);
      } catch (err) {
        const msg =
          err instanceof Error
            ? err.message
            : 'Không thể khởi động chế độ lồng tiếng tự động.';
        setStatus('error');
        setDubError(msg);
      }
    },
    [recordNextWindow, stopDubbing]
  );

  // Instant one-shot dubbing for pasted foreign text or subtitle lines
  const speakTranslatedText = useCallback(
    async (foreignText: string) => {
      const cleaned = foreignText.trim();
      if (!cleaned) return;
      setDubError(null);
      setStatus('starting');
      try {
        const tRes = await fetch('/api/dubbing/translate-subtitles', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ lines: [cleaned] }),
        });
        if (!tRes.ok) {
          const err = (await tRes.json().catch(() => ({}))) as { error?: string };
          throw new Error(err.error || 'Không thể dịch nội dung.');
        }
        const tData = (await tRes.json()) as { translated?: string[] };
        const viText = tData.translated?.[0]?.trim() || cleaned;

        const ttsRes = await fetch('/api/dubbing/tts', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ text: viText, voice: voiceRef.current }),
        });
        if (!ttsRes.ok) {
          const err = (await ttsRes.json().catch(() => ({}))) as { error?: string };
          throw new Error(err.error || 'Không thể tạo giọng đọc tiếng Việt.');
        }
        const ttsData = (await ttsRes.json()) as { audioBase64?: string; mimeType?: string };
        enqueueDubItem({
          text: viText,
          audioBase64: ttsData.audioBase64 || '',
          mimeType: ttsData.mimeType || 'audio/wav',
        });
      } catch (err) {
        setStatus('error');
        setDubError(err instanceof Error ? err.message : 'Lỗi lồng tiếng đoạn văn bản.');
      }
    },
    [enqueueDubItem]
  );

  useEffect(() => {
    return () => {
      stopDubbing();
    };
  }, [stopDubbing]);

  return {
    isDubbing,
    status,
    captureMode,
    voice,
    setVoice,
    showSubtitles,
    setShowSubtitles,
    originalMix,
    setOriginalMix,
    currentSubtitle,
    detectedLang,
    dubError,
    startDubbing,
    stopDubbing,
    speakTranslatedText,
  };
}

// Trong APK, WebView Android không có Web Speech API nên dùng bộ nhận giọng nói của máy
// thông qua plugin NativeSpeech (NativeSpeechPlugin.java).
type NativeEvent = {
  id: number;
  type: 'start' | 'result' | 'error' | 'end';
  transcript?: string;
  isFinal?: boolean;
  error?: string;
};

const sessions = new Map<number, NativeRecognition>();
let nextId = 0;
let listening = false;

const plugin = () => (window as any).Capacitor?.Plugins?.NativeSpeech;

class NativeRecognition {
  lang = 'vi-VN';
  continuous = false;
  interimResults = true;
  maxAlternatives = 1;
  onstart: (() => void) | null = null;
  onresult: ((e: any) => void) | null = null;
  onerror: ((e: any) => void) | null = null;
  onend: (() => void) | null = null;
  private id = ++nextId;

  start() {
    if (!listening) {
      listening = true;
      plugin().addListener('speech', (e: NativeEvent) => sessions.get(e.id)?.handle(e));
    }
    sessions.set(this.id, this);
    plugin()
      .start({ id: this.id, lang: this.lang })
      .catch(() => {
        this.handle({ id: this.id, type: 'error', error: 'service-not-allowed' });
        this.handle({ id: this.id, type: 'end' });
      });
  }

  stop() {
    plugin().stop({ id: this.id });
  }

  abort() {
    sessions.delete(this.id);
    plugin().abort({ id: this.id });
  }

  private handle(e: NativeEvent) {
    if (e.type === 'start') this.onstart?.();
    else if (e.type === 'error') this.onerror?.({ error: e.error });
    else if (e.type === 'result') {
      this.onresult?.({
        resultIndex: 0,
        results: [{ 0: { transcript: e.transcript ?? '' }, isFinal: Boolean(e.isFinal) }],
      });
    } else {
      sessions.delete(this.id);
      this.onend?.();
    }
  }
}

export function getNativeRecognitionCtor(): (new () => NativeRecognition) | null {
  return plugin() ? NativeRecognition : null;
}

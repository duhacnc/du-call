/** Cầu nối tới bong bóng nói nổi (BubblePlugin.java). Chỉ có trong bản APK. */
interface PendingItem {
  at: number;
  text: string;
}

interface BubblePlugin {
  status(): Promise<{ on: boolean }>;
  enable(): Promise<{ on: boolean }>;
  disable(): Promise<{ on: boolean }>;
  getPending(): Promise<{ items: PendingItem[] }>;
  clearPending(o: { upTo: number }): Promise<void>;
  addListener(ev: 'resume', cb: (s: { on: boolean }) => void): Promise<{ remove: () => void }> | { remove: () => void };
}

export function getBubble(): BubblePlugin | null {
  const p = (window as unknown as { Capacitor?: { Plugins?: { Bubble?: BubblePlugin } } }).Capacitor?.Plugins?.Bubble;
  return p ?? null;
}

/** Lấy các câu đã nói qua bong bóng và xóa khỏi hàng chờ. */
export async function takePendingTexts(): Promise<string[]> {
  const b = getBubble();
  if (!b) return [];
  try {
    const { items } = await b.getPending();
    if (!items?.length) return [];
    const upTo = Math.max(...items.map((i) => i.at));
    await b.clearPending({ upTo });
    return items.map((i) => i.text).filter((t) => typeof t === 'string' && t.trim());
  } catch {
    return [];
  }
}

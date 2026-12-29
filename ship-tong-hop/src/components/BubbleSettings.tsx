import { useEffect, useState } from 'react';
import { Mic } from 'lucide-react';
import { getBubble } from '../lib/bubble';

/** Bật/tắt bong bóng nói nổi trên mọi app (chỉ có trong bản APK). */
export function BubbleSettings() {
  const bubble = getBubble();
  const [on, setOn] = useState(false);

  useEffect(() => {
    if (!bubble) return;
    void bubble.status().then((s) => setOn(s.on)).catch(() => {});
    const sub = bubble.addListener('resume', (s) => setOn(s.on));
    return () => {
      void Promise.resolve(sub).then((h) => h?.remove());
    };
  }, [bubble]);

  if (!bubble) return null;

  return (
    <section className="rounded-2xl border border-line bg-surface p-5 space-y-3">
      <div className="flex items-center gap-2.5">
        <Mic className="h-5 w-5 text-brand" />
        <h2 className="text-base font-bold text-ink">Bong bóng nói nổi</h2>
      </div>
      <p className="text-sm text-ink-secondary">
        Giữ bong bóng ở bất kỳ app nào rồi nói, ví dụ "Nam nợ 120k tiền ship". Mở Ship Tổng Hợp sẽ có sẵn câu đó trong Trợ lý để bạn xác nhận ghi sổ. Cần cho phép hiển thị trên ứng dụng khác và micro.
      </p>
      <button
        type="button"
        onClick={() => void (on ? bubble.disable() : bubble.enable()).then((s) => setOn(s.on))}
        className={`h-12 w-full rounded-xl font-bold cursor-pointer ${on ? 'border border-line bg-surface text-ink' : 'bg-brand text-white'}`}
      >
        {on ? 'Tắt bong bóng' : 'Bật bong bóng'}
      </button>
      {!on && (
        <p className="text-xs text-ink-muted">
          Nếu bấm bật mà chưa thấy bong bóng, làm theo hộp thoại cấp quyền rồi bấm bật lần nữa.
        </p>
      )}
    </section>
  );
}

import React, { useEffect, useRef, useState } from 'react';

const plugin = () => (window as any).Capacitor?.Plugins?.Bubble;

interface Props {
  onVoiceNote: (text: string, at: number) => void;
}

/** Chỉ hiện trong APK: bật/tắt bong bóng hệ thống và nhập các câu đã nói khi ở ngoài app. */
export const SystemBubbleCard: React.FC<Props> = ({ onVoiceNote }) => {
  const [on, setOn] = useState(false);
  const handlerRef = useRef(onVoiceNote);
  handlerRef.current = onVoiceNote;

  useEffect(() => {
    if (!plugin()) return;
    let busy = false;
    const sync = async () => {
      if (busy) return;
      busy = true;
      try {
        setOn((await plugin().status()).on);
        const { items } = await plugin().getPending();
        if (items.length) {
          items.forEach((item: { text: string; at: number }) => handlerRef.current(item.text, item.at));
          await plugin().clearPending({ upTo: items[items.length - 1].at });
        }
      } finally {
        busy = false;
      }
    };
    plugin().addListener('resume', sync);
    sync();
  }, []);

  if (!plugin()) return null;

  return (
    <section className="mb-5 p-4 rounded-2xl border border-orange-200 bg-orange-50 flex items-center justify-between gap-3">
      <div className="min-w-0">
        <h2 className="text-sm font-bold text-slate-900">Bong bóng nổi trên mọi ứng dụng</h2>
        <p className="text-xs text-slate-600 mt-0.5">
          {on
            ? 'Đang bật. Thoát ra ngoài, giữ bong bóng để nói.'
            : 'Bấm Bật, cho phép “Hiển thị trên ứng dụng khác”, rồi quay lại đây.'}
        </p>
      </div>
      <button
        type="button"
        onClick={async () => setOn((await (on ? plugin().disable() : plugin().enable())).on)}
        className={`min-h-[44px] px-4 rounded-xl text-sm font-semibold shrink-0 ${
          on ? 'bg-white text-slate-700 border border-slate-300' : 'bg-orange-600 text-white'
        }`}
      >
        {on ? 'Tắt' : 'Bật'}
      </button>
    </section>
  );
};

import { useState } from 'react';
import {
  CheckCircle2,
  Download,
  MoreVertical,
  PlusSquare,
  Share,
  Smartphone,
  X,
} from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

export function PWAInstallCard() {
  const { isInstalled, isIOS, canPrompt, promptInstall } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  const handleInstallClick = async () => {
    if (canPrompt) {
      const outcome = await promptInstall();
      if (outcome === 'unavailable') {
        setShowGuide(true);
      }
      return;
    }
    setShowGuide(true);
  };

  return (
    <>
      <section className="rounded-2xl border border-line bg-surface p-5 space-y-3">
        <div className="flex items-center gap-2.5">
          <Smartphone className="h-5 w-5 text-brand shrink-0" />
          <h2 className="text-base font-bold text-ink">Cài app về điện thoại</h2>
        </div>

        {isInstalled ? (
          <p className="flex items-center gap-2 rounded-xl bg-ok-soft px-3.5 py-2.5 text-xs font-semibold text-ok">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            Đã cài đặt Ship Tổng Hợp trên màn hình chính.
          </p>
        ) : (
          <div className="space-y-3">
            <p className="text-xs leading-relaxed text-ink-secondary">
              Cài trực tiếp như ứng dụng điện thoại (mở toàn màn hình, lưu sẵn giao diện dùng nhanh kể cả khi sóng yếu). Không cần tải file APK thủ công.
            </p>
            <button
              type="button"
              onClick={() => void handleInstallClick()}
              className="w-full h-11 inline-flex items-center justify-center gap-2 rounded-xl bg-brand text-sm font-semibold text-white hover:bg-brand-hover transition-colors cursor-pointer"
            >
              <Download className="h-4 w-4 shrink-0" />
              {canPrompt
                ? 'Cài đặt ứng dụng ngay'
                : 'Hướng dẫn cài về màn hình chính'}
            </button>
          </div>
        )}
      </section>

      {showGuide && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/55 sm:p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="pwa-guide-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowGuide(false);
          }}
        >
          <div className="w-full max-w-md rounded-t-3xl sm:rounded-3xl border border-line bg-surface p-5 sm:p-6 shadow-xl space-y-4">
            <div className="mx-auto h-1.5 w-10 rounded-full bg-line sm:hidden" />
            <div className="flex items-center justify-between">
              <h3 id="pwa-guide-title" className="text-base font-bold text-ink">
                {isIOS
                  ? 'Cài trên iPhone / iPad (Safari)'
                  : 'Cài trên Android (Chrome)'}
              </h3>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                aria-label="Đóng hướng dẫn cài đặt"
                className="flex h-9 w-9 items-center justify-center rounded-full text-ink-secondary hover:bg-surface-muted hover:text-ink cursor-pointer"
              >
                <X className="h-4.5 w-4.5" />
              </button>
            </div>

            {isIOS ? (
              <ol className="space-y-3 text-sm text-ink-secondary leading-relaxed">
                <li className="flex items-start gap-2.5">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-brand-soft font-mono text-xs font-bold text-brand">
                    1
                  </span>
                  <span>
                    Mở ứng dụng bằng trình duyệt <strong>Safari</strong>, sau đó bấm biểu tượng{' '}
                    <Share className="inline h-4 w-4 text-brand -mt-0.5" /> <strong>Chia sẻ</strong> ở thanh dưới.
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-brand-soft font-mono text-xs font-bold text-brand">
                    2
                  </span>
                  <span>
                    Chọn{' '}
                    <PlusSquare className="inline h-4 w-4 text-brand -mt-0.5" />{' '}
                    <strong>Thêm vào MH chính</strong> (Add to Home Screen).
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-brand-soft font-mono text-xs font-bold text-brand">
                    3
                  </span>
                  <span>
                    Bấm <strong>Thêm</strong> ở góc trên bên phải để hoàn tất.
                  </span>
                </li>
              </ol>
            ) : (
              <ol className="space-y-3 text-sm text-ink-secondary leading-relaxed">
                <li className="flex items-start gap-2.5">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-brand-soft font-mono text-xs font-bold text-brand">
                    1
                  </span>
                  <span>
                    Mở đường dẫn ứng dụng đã xuất bản bằng <strong>Chrome</strong>, sau đó bấm nút menu{' '}
                    <MoreVertical className="inline h-4 w-4 text-brand -mt-0.5" /> ở góc trên bên phải.
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-brand-soft font-mono text-xs font-bold text-brand">
                    2
                  </span>
                  <span>
                    Chọn <strong>Cài đặt ứng dụng</strong> hoặc{' '}
                    <strong>Thêm vào màn hình chính</strong>.
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-brand-soft font-mono text-xs font-bold text-brand">
                    3
                  </span>
                  <span>
                    Bấm <strong>Cài đặt</strong> để thêm biểu tượng Ship Tổng Hợp vào điện thoại.
                  </span>
                </li>
              </ol>
            )}

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="w-full h-11 rounded-xl bg-brand text-sm font-semibold text-white hover:bg-brand-hover cursor-pointer"
            >
              Đã hiểu
            </button>
          </div>
        </div>
      )}
    </>
  );
}

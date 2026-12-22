import { X, Cloud, ShieldCheck, Loader2 } from 'lucide-react';
import mascotAvatar from '../assets/images/shipper_mascot_avatar_1797846042203.jpg';

interface AuthModalProps {
  open: boolean;
  onClose: () => void;
  onGoogleSignIn: () => Promise<void>;
  loading: boolean;
  error: string;
}

export function AuthModal({
  open,
  onClose,
  onGoogleSignIn,
  loading,
  error,
}: AuthModalProps) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="relative w-full max-w-md rounded-3xl bg-surface p-6 shadow-xl border border-line">
        <button
          type="button"
          onClick={onClose}
          aria-label="Đóng hộp thoại đăng nhập"
          className="absolute right-4 top-4 flex h-10 w-10 items-center justify-center rounded-full text-ink-secondary hover:bg-surface-muted hover:text-ink transition-colors cursor-pointer"
        >
          <X className="h-5 w-5" />
        </button>

        <div className="flex flex-col items-center text-center pt-2">
          <div className="h-20 w-20 rounded-full overflow-hidden border border-line bg-canvas mb-3">
            <img
              src={mascotAvatar}
              alt="Linh vật Ship Tổng Hợp"
              className="h-full w-full object-cover"
              referrerPolicy="no-referrer"
            />
          </div>
          <h2 id="auth-modal-title" className="text-xl font-extrabold text-brand tracking-tight">
            Ship Tổng Hợp
          </h2>
          <p className="mt-1 text-xs font-medium text-ink-secondary">
            Ghi nợ khách · quay hàng hoàn · chốt COD
          </p>
        </div>

        <div className="mt-5 rounded-2xl bg-canvas p-4 text-sm text-ink-secondary space-y-2.5">
          <div className="flex items-start gap-2.5">
            <Cloud className="h-4 w-4 text-brand mt-0.5 shrink-0" />
            <p>Đăng nhập Google để tự động đồng bộ sổ nợ và lịch sử chốt COD lên đám mây — đổi máy không mất sổ.</p>
          </div>
          <div className="flex items-start gap-2.5">
            <ShieldCheck className="h-4 w-4 text-ok mt-0.5 shrink-0" />
            <p>Dữ liệu khách hàng và tài khoản VietQR chỉ riêng tài khoản của bạn xem và sửa được.</p>
          </div>
        </div>

        {error && (
          <p className="mt-3 rounded-xl bg-danger-soft px-3.5 py-2.5 text-xs font-medium text-danger">
            {error}
          </p>
        )}

        <button
          type="button"
          disabled={loading}
          onClick={() => {
            void onGoogleSignIn();
          }}
          className="mt-5 flex w-full h-12 items-center justify-center gap-2.5 rounded-xl bg-brand text-sm font-semibold text-white hover:bg-brand-hover disabled:opacity-60 transition-colors cursor-pointer"
        >
          {loading ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Đang kết nối...
            </>
          ) : (
            'Đăng nhập bằng Google'
          )}
        </button>

        <button
          type="button"
          onClick={onClose}
          className="mt-2.5 w-full h-11 rounded-xl text-sm font-medium text-ink-secondary hover:bg-surface-muted hover:text-ink transition-colors cursor-pointer"
        >
          Tiếp tục dùng ngay trên máy này
        </button>
      </div>
    </div>
  );
}

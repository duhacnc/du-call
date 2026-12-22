import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { QrCode } from 'lucide-react';
import { buildVietQrPayload } from '../utils/vietqr';
import { formatVnd } from '../utils/ledger';

interface VietQrCanvasProps {
  bankBin: string;
  bankName: string;
  accountNumber: string;
  accountName: string;
  amount?: number;
  purpose?: string;
  size?: number;
}

export function VietQrCanvas({
  bankBin,
  bankName,
  accountNumber,
  accountName,
  amount,
  purpose,
  size = 220,
}: VietQrCanvasProps) {
  const [dataUrl, setDataUrl] = useState<string>('');
  const [error, setError] = useState<boolean>(false);

  const payload = buildVietQrPayload({
    bankBin,
    accountNumber,
    amount,
    purpose,
  });

  useEffect(() => {
    let active = true;
    if (!payload) {
      setDataUrl('');
      setError(false);
      return;
    }

    QRCode.toDataURL(payload, {
      width: size,
      margin: 2,
      color: {
        dark: '#251819',
        light: '#FFFFFF',
      },
      errorCorrectionLevel: 'M',
    })
      .then((url) => {
        if (!active) return;
        setDataUrl(url);
        setError(false);
      })
      .catch(() => {
        if (!active) return;
        setError(true);
      });

    return () => {
      active = false;
    };
  }, [payload, size]);

  if (!payload || error) {
    return (
      <div
        className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-line bg-canvas p-6 text-center"
        style={{ minHeight: size }}
      >
        <QrCode className="h-10 w-10 text-ink-muted mb-2" />
        <p className="text-sm font-medium text-ink">Chưa cấu hình tài khoản ngân hàng</p>
        <p className="mt-1 text-xs text-ink-secondary">
          Vào mục Cài đặt để thêm số tài khoản tạo mã VietQR.
        </p>
      </div>
    );
  }

  return (
    <div className="flex flex-col items-center rounded-2xl border border-line bg-surface p-4">
      <div className="flex items-center justify-between w-full mb-2 text-xs text-ink-secondary">
        <span className="font-semibold text-brand">VietQR · Napas 247</span>
        <span className="font-medium">{bankName}</span>
      </div>
      {dataUrl ? (
        <img
          src={dataUrl}
          alt={`Mã VietQR ${bankName} ${accountNumber}`}
          width={size}
          height={size}
          className="rounded-lg"
          referrerPolicy="no-referrer"
        />
      ) : (
        <div
          className="animate-pulse rounded-lg bg-surface-muted"
          style={{ width: size, height: size }}
        />
      )}
      <div className="mt-3 w-full border-t border-line pt-2.5 text-center text-xs">
        <p className="font-semibold text-ink">{accountName || 'CHỦ TÀI KHOẢN'}</p>
        <p className="mt-0.5 font-mono font-semibold text-ink-secondary tabular-nums">
          {accountNumber}
        </p>
        {typeof amount === 'number' && amount > 0 && (
          <p className="mt-1 font-mono text-sm font-bold text-brand tabular-nums">
            {formatVnd(amount)}
          </p>
        )}
      </div>
    </div>
  );
}

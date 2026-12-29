import { BubbleSettings } from './BubbleSettings';
import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  CheckCircle2,
  Cloud,
  Download,
  FileArchive,
  LogOut,
  RotateCcw,
  Upload,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import { FIELD_LIMITS, type CodShift, type DebtRecord, type UserSettings } from '../types';
import { VIETNAM_BANKS, findBankByBin } from '../utils/banks';
import { DEFAULT_ZALO_TEMPLATES, getTodayIso } from '../utils/ledger';
import { VietQrCanvas } from './VietQrCanvas';
import { PWAInstallCard } from './PWAInstallButton';

interface SettingsViewProps {
  settings: UserSettings;
  debts: DebtRecord[];
  shifts: CodShift[];
  user: User | null;
  syncing: boolean;
  onSaveSettings: (next: UserSettings) => Promise<void> | void;
  onOpenAuth: () => void;
  onSignOut: () => Promise<void>;
  onUploadLocalToCloud: () => Promise<void>;
  onImportBackup: (data: {
    debts: DebtRecord[];
    shifts: CodShift[];
    settings?: UserSettings;
  }) => Promise<void>;
  onLoadSampleData: () => void;
  onClearAllData: () => void;
}

export function SettingsView({
  settings,
  debts,
  shifts,
  user,
  syncing,
  onSaveSettings,
  onOpenAuth,
  onSignOut,
  onUploadLocalToCloud,
  onImportBackup,
  onLoadSampleData,
  onClearAllData,
}: SettingsViewProps) {
  const [draft, setDraft] = useState<UserSettings>(settings);
  const [savedMsg, setSavedMsg] = useState('');
  const [backupMsg, setBackupMsg] = useState('');
  const [confirmReset, setConfirmReset] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setDraft(settings);
  }, [settings]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const matchedBank = findBankByBin(draft.bankBin);
    const next: UserSettings = {
      ...draft,
      bankName: matchedBank?.shortName || draft.bankName,
      accountName: draft.accountName.toUpperCase(),
      updatedAt: new Date().toISOString(),
    };
    await onSaveSettings(next);
    setSavedMsg('Đã lưu thông tin VietQR và mẫu nhắc Zalo.');
    setTimeout(() => setSavedMsg(''), 3000);
  };

  const handleExportJson = () => {
    const payload = {
      version: 1,
      exportedAt: new Date().toISOString(),
      settings,
      debts,
      shifts,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `backup-so-no-shipper-${getTodayIso()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setBackupMsg('Đã tải file sao lưu JSON về máy.');
    setTimeout(() => setBackupMsg(''), 3000);
  };

  const handleImportFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      if (!Array.isArray(parsed.debts)) {
        setBackupMsg('File sao lưu không hợp lệ.');
        return;
      }
      await onImportBackup({
        debts: parsed.debts,
        shifts: Array.isArray(parsed.shifts) ? parsed.shifts : [],
        settings: parsed.settings,
      });
      setBackupMsg(`Đã khôi phục ${parsed.debts.length} khoản nợ từ file sao lưu.`);
    } catch {
      setBackupMsg('Không thể đọc file JSON. Vui lòng kiểm tra lại.');
    } finally {
      e.target.value = '';
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Left: Profile, VietQR & Zalo templates */}
      <form
        onSubmit={handleSubmit}
        className="lg:col-span-7 space-y-5 rounded-2xl border border-line bg-surface p-5 sm:p-6"
      >
        <div>
          <h2 className="text-lg font-bold text-ink">Thông tin shipper &amp; VietQR</h2>
          <p className="mt-0.5 text-xs text-ink-secondary">
            Dùng để tự tạo mã QR chuyển khoản khi nhắc khách qua Zalo.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div>
            <label htmlFor="set-shipper-name" className="block text-xs font-semibold text-ink-secondary mb-1.5">
              Tên shipper
            </label>
            <input
              id="set-shipper-name"
              type="text"
              maxLength={FIELD_LIMITS.shipperName}
              value={draft.shipperName}
              onChange={(e) => setDraft({ ...draft, shipperName: e.target.value })}
              className="w-full h-11 rounded-xl border border-line bg-canvas px-3.5 text-sm text-ink focus:border-brand focus:bg-surface focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="set-shipper-phone" className="block text-xs font-semibold text-ink-secondary mb-1.5">
              SĐT liên hệ
            </label>
            <input
              id="set-shipper-phone"
              type="tel"
              maxLength={FIELD_LIMITS.shipperPhone}
              value={draft.shipperPhone}
              onChange={(e) => setDraft({ ...draft, shipperPhone: e.target.value })}
              className="w-full h-11 rounded-xl border border-line bg-canvas px-3.5 font-mono text-sm text-ink tabular-nums focus:border-brand focus:bg-surface focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="set-bank" className="block text-xs font-semibold text-ink-secondary mb-1.5">
              Ngân hàng
            </label>
            <select
              id="set-bank"
              value={draft.bankBin}
              onChange={(e) => {
                const bank = findBankByBin(e.target.value);
                setDraft({
                  ...draft,
                  bankBin: e.target.value,
                  bankName: bank?.shortName || '',
                });
              }}
              className="w-full h-11 rounded-xl border border-line bg-canvas px-3 text-sm text-ink focus:border-brand focus:bg-surface focus:outline-none"
            >
              {VIETNAM_BANKS.map((bank) => (
                <option key={bank.bin} value={bank.bin}>
                  {bank.shortName} — {bank.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="set-account-no" className="block text-xs font-semibold text-ink-secondary mb-1.5">
              Số tài khoản
            </label>
            <input
              id="set-account-no"
              type="text"
              maxLength={FIELD_LIMITS.accountNumber}
              value={draft.accountNumber}
              onChange={(e) => setDraft({ ...draft, accountNumber: e.target.value })}
              placeholder="0909456789"
              className="w-full h-11 rounded-xl border border-line bg-canvas px-3.5 font-mono text-sm text-ink tabular-nums focus:border-brand focus:bg-surface focus:outline-none"
            />
          </div>
        </div>

        <div>
          <label htmlFor="set-account-name" className="block text-xs font-semibold text-ink-secondary mb-1.5">
            Tên chủ tài khoản (không dấu, in hoa)
          </label>
          <input
            id="set-account-name"
            type="text"
            maxLength={FIELD_LIMITS.accountName}
            value={draft.accountName}
            onChange={(e) => setDraft({ ...draft, accountName: e.target.value.toUpperCase() })}
            placeholder="NGUYEN MINH QUAN"
            className="w-full h-11 rounded-xl border border-line bg-canvas px-3.5 font-mono text-sm text-ink uppercase focus:border-brand focus:bg-surface focus:outline-none"
          />
        </div>

        <div className="border-t border-line pt-5 space-y-3.5">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-ink">Mẫu tin nhắn nhắc qua Zalo</h3>
              <p className="text-xs text-ink-muted mt-0.5">
                Biến hỗ trợ: {'{ten}'}, {'{so_tien}'}, {'{ma_don}'}, {'{so_don}'}, {'{han_tra}'}, {'{ngan_hang}'}
              </p>
            </div>
            <button
              type="button"
              onClick={() =>
                setDraft({
                  ...draft,
                  zaloGentleTemplate: DEFAULT_ZALO_TEMPLATES.gentle,
                  zaloRemindTemplate: DEFAULT_ZALO_TEMPLATES.remind,
                  zaloOverdueTemplate: DEFAULT_ZALO_TEMPLATES.overdue,
                })
              }
              className="text-xs font-semibold text-ink-secondary hover:text-brand underline underline-offset-2 whitespace-nowrap shrink-0 cursor-pointer"
            >
              Mặc định
            </button>
          </div>

          <div>
            <label htmlFor="tpl-gentle" className="block text-xs font-medium text-ink-secondary mb-1">
              Mẫu nhẹ nhàng
            </label>
            <textarea
              id="tpl-gentle"
              rows={2}
              maxLength={FIELD_LIMITS.zaloTemplate}
              value={draft.zaloGentleTemplate}
              onChange={(e) => setDraft({ ...draft, zaloGentleTemplate: e.target.value })}
              className="w-full rounded-xl border border-line bg-canvas p-3 text-xs leading-relaxed text-ink focus:border-brand focus:bg-surface focus:outline-none resize-none"
            />
          </div>

          <div>
            <label htmlFor="tpl-remind" className="block text-xs font-medium text-ink-secondary mb-1">
              Mẫu nhắc lại
            </label>
            <textarea
              id="tpl-remind"
              rows={2}
              maxLength={FIELD_LIMITS.zaloTemplate}
              value={draft.zaloRemindTemplate}
              onChange={(e) => setDraft({ ...draft, zaloRemindTemplate: e.target.value })}
              className="w-full rounded-xl border border-line bg-canvas p-3 text-xs leading-relaxed text-ink focus:border-brand focus:bg-surface focus:outline-none resize-none"
            />
          </div>

          <div>
            <label htmlFor="tpl-overdue" className="block text-xs font-medium text-ink-secondary mb-1">
              Mẫu quá hạn
            </label>
            <textarea
              id="tpl-overdue"
              rows={2}
              maxLength={FIELD_LIMITS.zaloTemplate}
              value={draft.zaloOverdueTemplate}
              onChange={(e) => setDraft({ ...draft, zaloOverdueTemplate: e.target.value })}
              className="w-full rounded-xl border border-line bg-canvas p-3 text-xs leading-relaxed text-ink focus:border-brand focus:bg-surface focus:outline-none resize-none"
            />
          </div>
        </div>

        {savedMsg && (
          <p className="flex items-center gap-2 rounded-xl bg-ok-soft px-3.5 py-2.5 text-xs font-semibold text-ok">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            {savedMsg}
          </p>
        )}

        <button
          type="submit"
          className="w-full h-12 rounded-xl bg-brand text-sm font-semibold text-white hover:bg-brand-hover transition-colors cursor-pointer"
        >
          Lưu cài đặt
        </button>
      </form>

      {/* Right: Cloud sync + Live QR preview + Backup */}
      <div className="lg:col-span-5 space-y-5">
        <BubbleSettings />
        {/* Cloud account */}
        <section className="rounded-2xl border border-line bg-surface p-5">
          <div className="flex items-center gap-2.5 mb-2">
            <Cloud className="h-5 w-5 text-brand" />
            <h2 className="text-base font-bold text-ink">Đồng bộ đám mây</h2>
          </div>

          {user ? (
            <div className="space-y-3">
              <p className="text-sm text-ink-secondary">
                Đang đồng bộ với <strong className="text-ink">{user.email}</strong>.
                Đổi điện thoại chỉ cần đăng nhập lại là có đủ sổ nợ.
              </p>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={syncing}
                  onClick={() => void onUploadLocalToCloud()}
                  className="flex-1 h-10 rounded-xl bg-canvas border border-line px-3 text-xs font-semibold text-ink hover:bg-surface-muted disabled:opacity-50 transition-colors cursor-pointer"
                >
                  {syncing ? 'Đang đồng bộ...' : 'Đồng bộ ngay'}
                </button>
                <button
                  type="button"
                  onClick={() => void onSignOut()}
                  className="h-10 inline-flex items-center gap-1.5 rounded-xl border border-line bg-surface px-3.5 text-xs font-semibold text-ink-secondary hover:text-danger transition-colors cursor-pointer"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  Đăng xuất
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <p className="text-sm text-ink-secondary">
                Sổ hiện đang lưu trên thiết bị này. Đăng nhập Google để sao lưu tự động lên đám mây.
              </p>
              <button
                type="button"
                onClick={onOpenAuth}
                className="w-full h-11 rounded-xl bg-ink text-sm font-semibold text-white hover:opacity-90 transition-opacity cursor-pointer"
              >
                Đăng nhập Google để đồng bộ
              </button>
            </div>
          )}
        </section>

        {/* Install as mobile app (PWA) */}
        <PWAInstallCard />

        {/* Live QR preview */}
        <section className="space-y-2">
          <h3 className="text-sm font-bold text-ink px-1">Xem trước mã VietQR</h3>
          <VietQrCanvas
            bankBin={draft.bankBin}
            bankName={draft.bankName}
            accountNumber={draft.accountNumber}
            accountName={draft.accountName}
            size={190}
          />
        </section>

        {/* Backup / Restore JSON */}
        <section className="rounded-2xl border border-line bg-surface p-5 space-y-3">
          <h3 className="text-sm font-bold text-ink">Sao lưu &amp; dữ liệu</h3>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={handleExportJson}
              className="h-10 inline-flex items-center justify-center gap-1.5 rounded-xl border border-line bg-canvas text-xs font-semibold text-ink hover:bg-surface-muted transition-colors cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" />
              Xuất JSON
            </button>
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="h-10 inline-flex items-center justify-center gap-1.5 rounded-xl border border-line bg-canvas text-xs font-semibold text-ink hover:bg-surface-muted transition-colors cursor-pointer"
            >
              <Upload className="h-3.5 w-3.5" />
              Khôi phục
            </button>
            <input
              ref={fileRef}
              type="file"
              accept="application/json"
              onChange={(e) => void handleImportFile(e)}
              className="hidden"
            />
          </div>

          {backupMsg && (
            <p className="text-xs font-medium text-ok">{backupMsg}</p>
          )}

          <a
            href="/api/download-source-zip"
            download="ship-tong-hop-source.zip"
            className="w-full h-10 inline-flex items-center justify-center gap-1.5 rounded-xl border border-line bg-surface text-xs font-semibold text-ink hover:bg-surface-muted transition-colors"
          >
            <FileArchive className="h-3.5 w-3.5 text-brand shrink-0" />
            Tải mã nguồn (.zip) để lưu trữ / Android Studio
          </a>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-line/70 text-xs">
            <button
              type="button"
              onClick={onLoadSampleData}
              className="inline-flex items-center gap-1 font-medium text-ink-secondary hover:text-brand cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Nạp dữ liệu mẫu
            </button>

            {confirmReset ? (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    onClearAllData();
                    setConfirmReset(false);
                  }}
                  className="font-semibold text-danger hover:underline cursor-pointer"
                >
                  Xác nhận xóa hết
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmReset(false)}
                  className="text-ink-secondary hover:text-ink cursor-pointer"
                >
                  Hủy
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmReset(true)}
                className="font-medium text-danger hover:underline cursor-pointer"
              >
                Xóa toàn bộ sổ
              </button>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}

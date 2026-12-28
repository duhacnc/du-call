import { useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  Download,
  FileText,
  Link2,
  Loader2,
  Play,
  Trash2,
  Tv,
  Upload,
} from 'lucide-react';
import type { CustomPlaylistMeta, TvChannel, YouTubeVideo } from '../types/media';
import { IPTV_PRESET_CARDS } from '../data/catalog';
import { parseClientM3U } from '../utils/urlParsers';
import { MediaImage } from './MediaImage';

interface PlaylistsViewProps {
  importedPlaylists: CustomPlaylistMeta[];
  customChannelCount: number;
  loadingPreset: string | null;
  queue: YouTubeVideo[];
  activeVideoId?: string;
  onLoadPreset: (presetKey: string) => Promise<void>;
  onImportM3uUrl: (url: string) => Promise<{ ok: boolean; message: string }>;
  onImportM3uChannels: (name: string, channels: TvChannel[]) => void;
  onClearCustomChannels: () => void;
  onPlayQueueItem: (video: YouTubeVideo) => void;
  onRemoveQueueItem: (videoId: string) => void;
  onClearQueue: () => void;
  onGoToTv: () => void;
}

export function PlaylistsView({
  importedPlaylists,
  customChannelCount,
  loadingPreset,
  queue,
  activeVideoId,
  onLoadPreset,
  onImportM3uUrl,
  onImportM3uChannels,
  onClearCustomChannels,
  onPlayQueueItem,
  onRemoveQueueItem,
  onClearQueue,
  onGoToTv,
}: PlaylistsViewProps) {
  const [m3uUrl, setM3uUrl] = useState('');
  const [rawM3uText, setRawM3uText] = useState('');
  const [showRawPaste, setShowRawPaste] = useState(false);
  const [submittingUrl, setSubmittingUrl] = useState(false);
  const [statusFeedback, setStatusFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleImportUrl = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = m3uUrl.trim();
    if (!trimmed) return;
    setSubmittingUrl(true);
    setStatusFeedback(null);
    const res = await onImportM3uUrl(trimmed);
    setStatusFeedback({ type: res.ok ? 'ok' : 'err', text: res.message });
    if (res.ok) setM3uUrl('');
    setSubmittingUrl(false);
  };

  const handleParseRawM3u = (e: FormEvent) => {
    e.preventDefault();
    setStatusFeedback(null);
    const parsed = parseClientM3U(rawM3uText, 100 + customChannelCount);
    if (!parsed.length) {
      setStatusFeedback({
        type: 'err',
        text: 'Không tìm thấy đường dẫn kênh hợp lệ trong nội dung M3U vừa dán.',
      });
      return;
    }
    onImportM3uChannels('Danh sách dán thủ công', parsed);
    setRawM3uText('');
    setShowRawPaste(false);
    setStatusFeedback({
      type: 'ok',
      text: `Đã thêm ${parsed.length} kênh truyền hình vào mục Truyền hình.`,
    });
  };

  const handleFileUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setStatusFeedback(null);
    try {
      const content = await file.text();
      const parsed = parseClientM3U(content, 100 + customChannelCount);
      if (!parsed.length) {
        setStatusFeedback({ type: 'err', text: 'Tệp không chứa đường dẫn kênh hợp lệ.' });
        return;
      }
      onImportM3uChannels(file.name, parsed);
      setStatusFeedback({
        type: 'ok',
        text: `Đã nhập ${parsed.length} kênh từ tệp ${file.name}.`,
      });
    } catch {
      setStatusFeedback({ type: 'err', text: 'Không thể đọc tệp danh sách kênh này.' });
    } finally {
      e.target.value = '';
    }
  };

  return (
    <div className="space-y-10">
      {/* Section 1: Public IPTV Packs */}
      <section>
        <div className="flex flex-col gap-2 border-b border-white/[0.08] pb-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-white">
              Kho danh sách kênh IPTV & Hàng đợi
            </h1>
            <p className="mt-1 text-sm text-[#9CA3AF]">
              Nạp nhanh các gói kênh truyền hình công khai miễn phí hoặc nhập tệp danh sách M3U/M3U8 của riêng bạn.
            </p>
          </div>
          {customChannelCount > 0 && (
            <div className="flex items-center gap-3 shrink-0">
              <button
                type="button"
                onClick={onGoToTv}
                className="inline-flex items-center gap-2 rounded-lg bg-[#E11D48] px-3.5 py-2 text-xs font-medium text-white transition-colors hover:bg-[#BE123C] whitespace-nowrap shrink-0"
              >
                <Tv className="h-3.5 w-3.5" />
                Xem {customChannelCount} kênh đã nhập
              </button>
              <button
                type="button"
                onClick={onClearCustomChannels}
                className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 px-3 py-2 text-xs font-medium text-[#9CA3AF] transition-colors hover:bg-white/[0.06] hover:text-white whitespace-nowrap shrink-0"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Xóa kênh nhập
              </button>
            </div>
          )}
        </div>

        <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {IPTV_PRESET_CARDS.map((pack) => {
            const isLoading = loadingPreset === pack.key;
            return (
              <div
                key={pack.key}
                className="flex flex-col justify-between rounded-xl border border-white/[0.08] bg-[#12141A] p-5"
              >
                <div>
                  <h2 className="text-base font-semibold text-[#F4F5F7]">{pack.title}</h2>
                  <p className="mt-1.5 text-sm leading-relaxed text-[#9CA3AF]">{pack.subtitle}</p>
                </div>
                <div className="mt-5">
                  <button
                    type="button"
                    disabled={loadingPreset !== null}
                    onClick={() => onLoadPreset(pack.key)}
                    className="inline-flex items-center gap-2 rounded-lg border border-white/12 bg-white/[0.04] px-3.5 py-2 text-xs font-medium text-white transition-colors hover:bg-white/[0.1] disabled:opacity-50 whitespace-nowrap"
                  >
                    {isLoading ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Download className="h-3.5 w-3.5 text-[#E11D48]" />
                    )}
                    {isLoading ? 'Đang nạp kênh...' : 'Nạp vào danh sách Tivi'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Section 2: Import Custom M3U URL / File / Text */}
      <section className="rounded-xl border border-white/[0.08] bg-[#12141A] p-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-base font-semibold text-white">Nhập danh sách M3U / M3U8 tùy chỉnh</h2>
            <p className="mt-1 text-sm text-[#9CA3AF]">
              Hỗ trợ liên kết .m3u trực tuyến, tải tệp từ máy tính hoặc dán trực tiếp nội dung danh sách kênh.
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <input
              ref={fileInputRef}
              type="file"
              accept=".m3u,.m3u8,.txt"
              onChange={handleFileUpload}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-2 rounded-lg border border-white/12 bg-[#0A0B0E] px-3.5 py-2 text-xs font-medium text-[#E5E7EB] transition-colors hover:bg-white/[0.06] whitespace-nowrap shrink-0"
            >
              <Upload className="h-3.5 w-3.5" />
              Tải tệp .m3u
            </button>
            <button
              type="button"
              onClick={() => setShowRawPaste((v) => !v)}
              className="inline-flex items-center gap-2 rounded-lg border border-white/12 bg-[#0A0B0E] px-3.5 py-2 text-xs font-medium text-[#E5E7EB] transition-colors hover:bg-white/[0.06] whitespace-nowrap shrink-0"
            >
              <FileText className="h-3.5 w-3.5" />
              {showRawPaste ? 'Ẩn khung dán' : 'Dán nội dung M3U'}
            </button>
          </div>
        </div>

        <form onSubmit={handleImportUrl} className="mt-5 flex flex-col gap-3 sm:flex-row">
          <div className="relative flex-1">
            <Link2 className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6B7280]" />
            <input
              type="url"
              value={m3uUrl}
              onChange={(e) => setM3uUrl(e.target.value)}
              placeholder="https://iptv-org.github.io/iptv/countries/vn.m3u"
              className="w-full rounded-lg border border-white/10 bg-[#0A0B0E] py-2.5 pl-10 pr-3.5 text-sm text-white placeholder-[#6B7280] focus:border-[#E11D48] focus:outline-none"
            />
          </div>
          <button
            type="submit"
            disabled={submittingUrl || !m3uUrl.trim()}
            className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-[#E11D48] px-5 text-sm font-medium text-white transition-colors hover:bg-[#BE123C] disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            {submittingUrl ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Nhập từ đường dẫn'}
          </button>
        </form>

        {showRawPaste && (
          <form onSubmit={handleParseRawM3u} className="mt-4 space-y-3 border-t border-white/[0.08] pt-4">
            <textarea
              rows={5}
              value={rawM3uText}
              onChange={(e) => setRawM3uText(e.target.value)}
              placeholder={`#EXTM3U\n#EXTINF:-1 group-title="Việt Nam",Tên Kênh\nhttps://example.com/stream/index.m3u8`}
              className="w-full rounded-lg border border-white/10 bg-[#0A0B0E] p-3 font-mono text-xs text-[#E5E7EB] placeholder-[#6B7280] focus:border-[#E11D48] focus:outline-none"
            />
            <button
              type="submit"
              className="rounded-lg bg-white px-4 py-2 text-xs font-semibold text-[#0A0B0E] transition-colors hover:bg-[#E5E7EB]"
            >
              Phân tích & Thêm kênh
            </button>
          </form>
        )}

        {statusFeedback && (
          <p
            className={`mt-4 rounded-lg border px-3.5 py-2.5 text-xs ${
              statusFeedback.type === 'ok'
                ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                : 'border-[#E11D48]/35 bg-[#E11D48]/10 text-[#FDA4AF]'
            }`}
          >
            {statusFeedback.text}
          </p>
        )}

        {importedPlaylists.length > 0 && (
          <div className="mt-5 border-t border-white/[0.08] pt-4">
            <h3 className="text-xs font-medium text-[#9CA3AF]">Các nguồn đã nạp gần đây</h3>
            <ul className="mt-2.5 divide-y divide-white/[0.06]">
              {importedPlaylists.map((pl) => (
                <li key={pl.id} className="flex items-center justify-between py-2.5 text-sm">
                  <span className="truncate text-[#E5E7EB]">{pl.name}</span>
                  <span className="text-xs text-[#9CA3AF] tabular-nums shrink-0 ml-4">
                    {pl.channelCount} kênh
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>

      {/* Section 3: YouTube Watch Queue */}
      <section>
        <div className="flex items-center justify-between gap-4 border-b border-white/[0.08] pb-3">
          <div>
            <h2 className="text-base font-semibold text-white">Hàng đợi phát YouTube</h2>
            <p className="mt-0.5 text-xs text-[#9CA3AF] tabular-nums">
              {queue.length} video đang chờ phát
            </p>
          </div>
          {queue.length > 0 && (
            <button
              type="button"
              onClick={onClearQueue}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#9CA3AF] transition-colors hover:text-white whitespace-nowrap shrink-0"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Xóa hàng đợi
            </button>
          )}
        </div>

        {queue.length === 0 ? (
          <div className="mt-4 rounded-xl border border-white/[0.08] bg-[#12141A] p-8 text-center">
            <p className="text-sm text-[#D1D5DB]">Hàng đợi phát đang trống.</p>
            <p className="mt-1 text-xs text-[#9CA3AF]">
              Nhấn biểu tượng thêm hàng đợi trên bất kỳ video YouTube nào để xếp lịch xem liên tục.
            </p>
          </div>
        ) : (
          <div className="mt-4 divide-y divide-white/[0.06] rounded-xl border border-white/[0.08] bg-[#12141A]">
            {queue.map((video, index) => {
              const isPlaying = video.videoId === activeVideoId;
              return (
                <div
                  key={video.videoId}
                  className={`flex items-center gap-4 p-3.5 transition-colors ${
                    isPlaying ? 'bg-[#191C24]' : 'hover:bg-white/[0.03]'
                  }`}
                >
                  <span className="w-6 text-center font-mono text-xs text-[#6B7280] tabular-nums">
                    {String(index + 1).padStart(2, '0')}
                  </span>

                  <button
                    type="button"
                    onClick={() => onPlayQueueItem(video)}
                    className="flex min-w-0 flex-1 items-center gap-3.5 text-left"
                  >
                    <div className="relative h-14 w-24 shrink-0 overflow-hidden rounded-lg border border-white/[0.08]">
                      <MediaImage
                        src={video.thumbnail}
                        alt={video.title}
                        kind="video"
                        className="h-full w-full object-cover"
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className={`truncate text-sm font-medium ${isPlaying ? 'text-[#F43F5E]' : 'text-[#F4F5F7]'}`}>
                        {video.title}
                      </p>
                      <p className="mt-0.5 truncate text-xs text-[#9CA3AF] tabular-nums">
                        {[video.channelName, video.duration].filter(Boolean).join(' · ')}
                      </p>
                    </div>
                  </button>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => onPlayQueueItem(video)}
                      aria-label={`Phát ${video.title}`}
                      className="flex h-8 w-8 items-center justify-center rounded-md text-[#D1D5DB] hover:bg-white/[0.06] hover:text-white"
                    >
                      <Play className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onRemoveQueueItem(video.videoId)}
                      aria-label={`Xóa ${video.title} khỏi hàng đợi`}
                      className="flex h-8 w-8 items-center justify-center rounded-md text-[#9CA3AF] hover:bg-white/[0.06] hover:text-[#F43F5E]"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}

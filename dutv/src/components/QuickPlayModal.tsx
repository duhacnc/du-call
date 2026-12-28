import { useState, type FormEvent } from 'react';
import { Globe, Link2, Loader2, Play, X } from 'lucide-react';
import type { FacebookVideo, TvChannel, YouTubeVideo } from '../types/media';
import {
  extractYouTubeInfo,
  isSafeHttpUrl,
  parseFacebookInput,
} from '../utils/urlParsers';

interface QuickPlayModalProps {
  open: boolean;
  onClose: () => void;
  onPlayYouTube: (video: YouTubeVideo) => void;
  onPlayFacebook: (video: FacebookVideo) => void;
  onOpenFacebookHub: (pageUrl?: string) => void;
  onPlayStream: (channel: TvChannel) => void;
}

export function QuickPlayModal({
  open,
  onClose,
  onPlayYouTube,
  onPlayFacebook,
  onOpenFacebookHub,
  onPlayStream,
}: QuickPlayModalProps) {
  const [urlInput, setUrlInput] = useState('');
  const [customTitle, setCustomTitle] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    const trimmed = urlInput.trim();
    if (!trimmed) {
      setError('Vui lòng nhập "Facebook", dán link YouTube, Facebook hoặc đường dẫn luồng .m3u8.');
      return;
    }

    // 1. Check Facebook keyword, public Page URL, or Video / Watch / Reels / fb.watch
    const fbParsed = parseFacebookInput(trimmed, false);
    if (fbParsed) {
      if (fbParsed.type === 'browse') {
        onOpenFacebookHub();
        setUrlInput('');
        setCustomTitle('');
        onClose();
        return;
      }

      if (fbParsed.type === 'page') {
        onOpenFacebookHub(fbParsed.url);
        setUrlInput('');
        setCustomTitle('');
        onClose();
        return;
      }

      setLoading(true);
      try {
        let resolvedUrl = fbParsed.url;
        let title = customTitle.trim() || (fbParsed.isReel ? 'Facebook Reel' : 'Video Facebook');
        let isReel = fbParsed.isReel;
        const res = await fetch(`/api/facebook/resolve?url=${encodeURIComponent(fbParsed.url)}`);
        if (res.ok) {
          const data = (await res.json()) as { url?: string; title?: string; isReel?: boolean };
          if (data.url) resolvedUrl = data.url;
          if (!customTitle.trim() && data.title) title = data.title;
          if (typeof data.isReel === 'boolean') isReel = data.isReel;
        }
        onPlayFacebook({
          id: `fb-${Date.now()}`,
          url: resolvedUrl,
          title,
          isReel,
          addedAt: Date.now(),
        });
        setUrlInput('');
        setCustomTitle('');
        onClose();
      } catch {
        onPlayFacebook({
          id: `fb-${Date.now()}`,
          url: fbParsed.url,
          title: customTitle.trim() || (fbParsed.isReel ? 'Facebook Reel' : 'Video Facebook'),
          isReel: fbParsed.isReel,
          addedAt: Date.now(),
        });
        setUrlInput('');
        setCustomTitle('');
        onClose();
      } finally {
        setLoading(false);
      }
      return;
    }

    // 2. Check YouTube URL or 11-char video ID
    const ytInfo = extractYouTubeInfo(trimmed);
    if (ytInfo.videoId) {
      setLoading(true);
      try {
        let title = customTitle.trim() || `Video YouTube (${ytInfo.videoId})`;
        let channelName = 'YouTube';
        const res = await fetch(`/api/youtube/oembed?videoId=${encodeURIComponent(ytInfo.videoId)}`);
        if (res.ok) {
          const data = (await res.json()) as { title?: string; channelName?: string };
          if (!customTitle.trim() && data.title) title = data.title;
          if (data.channelName) channelName = data.channelName;
        }
        onPlayYouTube({
          videoId: ytInfo.videoId,
          playlistId: ytInfo.playlistId ?? undefined,
          title,
          channelName,
          duration: '',
          views: 'Phát trực tiếp từ liên kết',
          thumbnail: `https://i.ytimg.com/vi/${ytInfo.videoId}/hqdefault.jpg`,
        });
        setUrlInput('');
        setCustomTitle('');
        onClose();
      } catch {
        onPlayYouTube({
          videoId: ytInfo.videoId,
          playlistId: ytInfo.playlistId ?? undefined,
          title: customTitle.trim() || `Video YouTube (${ytInfo.videoId})`,
          channelName: 'YouTube',
          duration: '',
          views: 'Phát trực tiếp từ liên kết',
          thumbnail: `https://i.ytimg.com/vi/${ytInfo.videoId}/hqdefault.jpg`,
        });
        setUrlInput('');
        setCustomTitle('');
        onClose();
      } finally {
        setLoading(false);
      }
      return;
    }

    // 3. Direct HLS / M3U8 stream URL
    if (isSafeHttpUrl(trimmed)) {
      const channel: TvChannel = {
        id: `direct-${Date.now()}`,
        number: '99',
        name: customTitle.trim() || 'Luồng phát trực tiếp',
        group: 'Tùy chỉnh',
        region: 'Trực tiếp',
        quality: 'HLS',
        description: `Phát trực tiếp từ liên kết ${new URL(trimmed).hostname}`,
        engine: 'hls',
        streamUrl: trimmed,
        isCustom: true,
      };
      onPlayStream(channel);
      setUrlInput('');
      setCustomTitle('');
      onClose();
      return;
    }

    setError(
      'Liên kết chưa đúng định dạng. Hãy dán link YouTube, Facebook Video/Reels (fb.watch) hoặc link luồng .m3u8.'
    );
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="quick-play-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg rounded-xl border border-white/12 bg-[#12141A] p-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 id="quick-play-title" className="text-lg font-semibold text-white">
              Dán liên kết để phát ngay
            </h2>
            <p className="mt-1 text-sm text-[#9CA3AF]">
              Gõ <span className="text-[#D1D5DB]">Facebook</span> để xem trang công khai không cần đăng nhập, hoặc dán link YouTube, Facebook Video/Reels, IPTV (.m3u8).
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng hộp thoại"
            className="flex h-9 w-9 items-center justify-center rounded-lg text-[#9CA3AF] transition-colors hover:bg-white/[0.06] hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div>
            <label htmlFor="quick-url-input" className="block text-xs font-medium text-[#D1D5DB]">
              Nhập &quot;Facebook&quot;, link trang/video Facebook, YouTube hoặc URL luồng (.m3u8)
            </label>
            <div className="relative mt-1.5">
              <Link2 className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6B7280]" />
              <input
                id="quick-url-input"
                type="text"
                autoFocus
                value={urlInput}
                onChange={(e) => setUrlInput(e.target.value)}
                placeholder="Gõ Facebook, dán facebook.com/..., youtube.com hoặc .../index.m3u8"
                className="w-full rounded-lg border border-white/12 bg-[#0A0B0E] py-2.5 pl-10 pr-3.5 text-sm text-white placeholder-[#6B7280] focus:border-[#E11D48] focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label htmlFor="quick-title-input" className="block text-xs font-medium text-[#D1D5DB]">
              Tên hiển thị (không bắt buộc)
            </label>
            <input
              id="quick-title-input"
              type="text"
              value={customTitle}
              onChange={(e) => setCustomTitle(e.target.value)}
              placeholder="Tự động lấy tiêu đề gốc nếu để trống"
              className="mt-1.5 w-full rounded-lg border border-white/12 bg-[#0A0B0E] px-3.5 py-2.5 text-sm text-white placeholder-[#6B7280] focus:border-[#E11D48] focus:outline-none"
            />
          </div>

          {error && (
            <p className="rounded-lg border border-[#E11D48]/35 bg-[#E11D48]/10 px-3.5 py-2.5 text-xs text-[#FDA4AF]">
              {error}
            </p>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2.5 pt-1">
            <button
              type="button"
              onClick={() => {
                onOpenFacebookHub();
                setUrlInput('');
                setCustomTitle('');
                onClose();
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-[#0A0B0E] px-3.5 py-2 text-xs font-medium text-[#D1D5DB] transition-colors hover:border-white/25 hover:text-white whitespace-nowrap shrink-0"
            >
              <Globe className="h-3.5 w-3.5 text-[#F43F5E]" />
              Mở trang Facebook không cần đăng nhập
            </button>

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg border border-white/10 px-4 py-2 text-sm font-medium text-[#D1D5DB] transition-colors hover:bg-white/[0.06] hover:text-white whitespace-nowrap shrink-0"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={loading}
                className="inline-flex items-center gap-2 rounded-lg bg-[#E11D48] px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-[#BE123C] disabled:opacity-60 whitespace-nowrap shrink-0"
              >
                {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />}
                Mở / Phát
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}

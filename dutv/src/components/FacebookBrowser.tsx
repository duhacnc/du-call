import { useEffect, useState, type FormEvent } from 'react';
import { ExternalLink, Film, Globe, Link2, Loader2, Play, Smartphone, Trash2 } from 'lucide-react';
import type { FacebookVideo } from '../types/media';
import {
  buildFacebookPagePluginUrl,
  parseFacebookInput,
} from '../utils/urlParsers';

interface CuratedFacebookPage {
  slug: string;
  name: string;
  category: string;
  url: string;
}

const VERIFIED_PUBLIC_FB_PAGES: CuratedFacebookPage[] = [
  { slug: 'tintucvtv24', name: 'VTV24', category: 'Tin tức & Video', url: 'https://www.facebook.com/tintucvtv24' },
  { slug: 'VTVgiaitri', name: 'VTV Giải Trí', category: 'Phim & Show', url: 'https://www.facebook.com/VTVgiaitri' },
  { slug: 'htv.com.vn', name: 'HTV', category: 'Truyền hình', url: 'https://www.facebook.com/htv.com.vn' },
  { slug: 'VieChannel.Official', name: 'Vie Channel', category: 'Giải trí', url: 'https://www.facebook.com/VieChannel.Official' },
  { slug: 'Theanh28.Entertainment', name: 'Theanh28', category: 'Video thịnh hành', url: 'https://www.facebook.com/Theanh28.Entertainment' },
  { slug: 'vtcnews.vn', name: 'VTC News', category: 'Thời sự', url: 'https://www.facebook.com/vtcnews.vn' },
  { slug: 'baodientuvtv', name: 'Báo VTV', category: 'Đài THVN', url: 'https://www.facebook.com/baodientuvtv' },
  { slug: 'congdongvnexpress', name: 'VnExpress', category: 'Tin nhanh', url: 'https://www.facebook.com/congdongvnexpress' },
  { slug: 'BaoTuoiTre', name: 'Tuổi Trẻ', category: 'Đời sống', url: 'https://www.facebook.com/BaoTuoiTre' },
  { slug: 'thanhnien', name: 'Thanh Niên', category: 'Thể thao & Tin', url: 'https://www.facebook.com/thanhnien' },
];

interface FacebookBrowserProps {
  savedVideos: FacebookVideo[];
  activeFacebookId?: string;
  initialPageUrl?: string | null;
  onPlayFacebook: (video: FacebookVideo) => void;
  onRemoveSaved: (id: string) => void;
}

export function FacebookBrowser({
  savedVideos,
  activeFacebookId,
  initialPageUrl,
  onPlayFacebook,
  onRemoveSaved,
}: FacebookBrowserProps) {
  const [inputValue, setInputValue] = useState('');
  const [titleInput, setTitleInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activePageUrl, setActivePageUrl] = useState<string>(
    initialPageUrl || VERIFIED_PUBLIC_FB_PAGES[0].url
  );
  const [activePageLabel, setActivePageLabel] = useState<string>(
    VERIFIED_PUBLIC_FB_PAGES[0].name
  );

  useEffect(() => {
    if (!initialPageUrl) return;
    const matched = VERIFIED_PUBLIC_FB_PAGES.find(
      (p) => p.url.toLowerCase() === initialPageUrl.toLowerCase()
    );
    setActivePageUrl(initialPageUrl);
    if (matched) {
      setActivePageLabel(matched.name);
    } else {
      const parsed = parseFacebookInput(initialPageUrl, true);
      if (parsed && parsed.type === 'page') {
        setActivePageLabel(parsed.slug);
      }
    }
  }, [initialPageUrl]);

  const handleSelectCuratedPage = (page: CuratedFacebookPage) => {
    setError(null);
    setActivePageUrl(page.url);
    setActivePageLabel(page.name);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    const parsed = parseFacebookInput(inputValue, true);

    if (!parsed) {
      setError(
        'Hãy nhập tên trang công khai (ví dụ: tintucvtv24, VTVgiaitri), gõ "facebook", hoặc dán link Facebook Video / Reels / fb.watch.'
      );
      return;
    }

    if (parsed.type === 'browse') {
      handleSelectCuratedPage(VERIFIED_PUBLIC_FB_PAGES[0]);
      setInputValue('');
      return;
    }

    if (parsed.type === 'page') {
      const matched = VERIFIED_PUBLIC_FB_PAGES.find(
        (p) => p.slug.toLowerCase() === parsed.slug.toLowerCase()
      );
      setActivePageUrl(parsed.url);
      setActivePageLabel(matched ? matched.name : parsed.slug);
      setInputValue('');
      return;
    }

    // Specific public video / Reels / fb.watch link -> play in main player with PiP / Floating / Background support
    setLoading(true);
    try {
      let resolvedUrl = parsed.url;
      let resolvedTitle = titleInput.trim() || (parsed.isReel ? 'Facebook Reel' : 'Video Facebook');
      let isReel = parsed.isReel;

      const res = await fetch(`/api/facebook/resolve?url=${encodeURIComponent(parsed.url)}`);
      if (res.ok) {
        const data = (await res.json()) as { url?: string; title?: string; isReel?: boolean };
        if (data.url) resolvedUrl = data.url;
        if (!titleInput.trim() && data.title) resolvedTitle = data.title;
        if (typeof data.isReel === 'boolean') isReel = data.isReel;
      }

      onPlayFacebook({
        id: `fb-${Date.now()}`,
        url: resolvedUrl,
        title: resolvedTitle,
        isReel,
        addedAt: Date.now(),
      });
      setInputValue('');
      setTitleInput('');
    } catch {
      onPlayFacebook({
        id: `fb-${Date.now()}`,
        url: parsed.url,
        title: titleInput.trim() || (parsed.isReel ? 'Facebook Reel' : 'Video Facebook'),
        isReel: parsed.isReel,
        addedAt: Date.now(),
      });
      setInputValue('');
      setTitleInput('');
    } finally {
      setLoading(false);
    }
  };

  const pagePluginSrc = buildFacebookPagePluginUrl(activePageUrl, 500, 640);

  return (
    <section aria-label="Xem video Facebook" className="space-y-6">
      {/* Unified Smart Input Bar */}
      <div className="rounded-xl border border-white/[0.08] bg-[#12141A] p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-white">Xem Video & Trang Facebook không cần đăng nhập</h2>
            <p className="mt-1 text-sm text-[#9CA3AF]">
              Chọn nhanh trang công khai bên dưới để lướt xem video trực tiếp không cần tài khoản, nhập tên trang (như <span className="text-[#D1D5DB]">VTVgiaitri</span>), hoặc dán link Video / Reels / fb.watch để phát nổi góc và chạy nền.
            </p>
          </div>
          <a
            href="https://www.facebook.com/watch/"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-white/10 bg-[#0A0B0E] px-3.5 text-xs font-medium text-[#D1D5DB] transition-colors hover:border-white/25 hover:text-white whitespace-nowrap shrink-0"
          >
            <ExternalLink className="h-3.5 w-3.5" />
            Mở Facebook Watch
          </a>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-3">
          <div className="flex flex-col gap-2.5 sm:flex-row">
            <div className="relative flex-1">
              <Link2 className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6B7280]" />
              <input
                type="text"
                value={inputValue}
                onChange={(e) => setInputValue(e.target.value)}
                placeholder="Nhập tên trang (tintucvtv24), link trang hoặc link video/reel/fb.watch..."
                className="w-full rounded-lg border border-white/10 bg-[#0A0B0E] py-2.5 pl-10 pr-3.5 text-sm text-white placeholder-[#6B7280] focus:border-[#E11D48] focus:outline-none"
              />
            </div>
            <input
              type="text"
              value={titleInput}
              onChange={(e) => setTitleInput(e.target.value)}
              placeholder="Tên ghi chú video (tùy chọn)"
              className="rounded-lg border border-white/10 bg-[#0A0B0E] px-3.5 py-2.5 text-sm text-white placeholder-[#6B7280] focus:border-[#E11D48] focus:outline-none sm:w-52"
            />
            <button
              type="submit"
              disabled={loading || !inputValue.trim()}
              className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-[#E11D48] px-5 text-sm font-medium text-white transition-colors hover:bg-[#BE123C] disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />}
              Mở / Phát
            </button>
          </div>

          {error && (
            <p className="rounded-lg border border-[#E11D48]/35 bg-[#E11D48]/10 px-3.5 py-2.5 text-xs text-[#FDA4AF]">
              {error}
            </p>
          )}
        </form>

        <p className="mt-3 text-xs text-[#6B7280]">
          Lưu ý: Facebook chặn nhúng toàn bộ trang chủ facebook.com/watch vào ứng dụng khác, nhưng cho phép xem trực tiếp các Trang công khai và Video/Reels công khai ngay tại đây mà không cần đăng nhập.
        </p>
      </div>

      {/* Live Public Facebook Pages Viewer (No Login Required) */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_520px]">
        {/* Left: Curated Verified Pages + Saved Videos */}
        <div className="space-y-6">
          <div>
            <div className="mb-3 flex items-center justify-between border-b border-white/[0.08] pb-2.5">
              <h3 className="text-base font-semibold text-white">Trang Facebook công khai xem ngay</h3>
              <span className="text-xs text-[#9CA3AF]">Không cần đăng nhập</span>
            </div>
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-2 xl:grid-cols-3">
              {VERIFIED_PUBLIC_FB_PAGES.map((page) => {
                const isSelected = activePageUrl.toLowerCase() === page.url.toLowerCase();
                return (
                  <button
                    key={page.slug}
                    type="button"
                    onClick={() => handleSelectCuratedPage(page)}
                    className={`flex flex-col items-start rounded-xl border p-3.5 text-left transition-colors ${
                      isSelected
                        ? 'border-[#E11D48] bg-[#191C24]'
                        : 'border-white/[0.08] bg-[#12141A] hover:border-white/20 hover:bg-[#171A22]'
                    }`}
                  >
                    <div className="flex w-full items-center justify-between gap-2">
                      <span
                        className={`truncate text-sm font-semibold ${
                          isSelected ? 'text-[#F43F5E]' : 'text-white'
                        }`}
                      >
                        {page.name}
                      </span>
                      <Globe className={`h-3.5 w-3.5 shrink-0 ${isSelected ? 'text-[#F43F5E]' : 'text-[#6B7280]'}`} />
                    </div>
                    <span className="mt-1 truncate text-xs text-[#9CA3AF]">{page.category}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Saved Facebook Videos */}
          <div>
            <div className="mb-3 flex items-center justify-between border-b border-white/[0.08] pb-2.5">
              <h3 className="text-base font-semibold text-white">Video Facebook đã phát & lưu</h3>
              <span className="text-xs text-[#9CA3AF] tabular-nums">{savedVideos.length} video</span>
            </div>

            {savedVideos.length === 0 ? (
              <div className="rounded-xl border border-white/[0.08] bg-[#12141A] p-6 text-center">
                <Film className="mx-auto h-5 w-5 text-[#6B7280]" />
                <p className="mt-2 text-sm text-[#D1D5DB]">Chưa có video Facebook nào đã lưu.</p>
                <p className="mt-1 text-xs text-[#9CA3AF]">
                  Dán link video hoặc Reels vào ô trên để phát trên trình phát chính với chế độ nổi góc & chạy nền.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-white/[0.06] rounded-xl border border-white/[0.08] bg-[#12141A]">
                {savedVideos.map((vid) => {
                  const isPlaying = vid.id === activeFacebookId;
                  return (
                    <div
                      key={vid.id}
                      className={`flex items-center justify-between gap-3 px-4 py-3 transition-colors ${
                        isPlaying ? 'bg-[#191C24]' : 'hover:bg-white/[0.03]'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => onPlayFacebook(vid)}
                        className="flex min-w-0 flex-1 items-center gap-3 text-left"
                      >
                        <div
                          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border ${
                            isPlaying
                              ? 'border-[#E11D48] bg-[#E11D48]/15 text-[#F43F5E]'
                              : 'border-white/[0.08] bg-[#0A0B0E] text-[#9CA3AF]'
                          }`}
                        >
                          {vid.isReel ? <Smartphone className="h-4 w-4" /> : <Play className="h-4 w-4" />}
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className={`truncate text-sm font-medium ${isPlaying ? 'text-[#F43F5E]' : 'text-white'}`}>
                            {vid.title}
                          </p>
                          <p className="mt-0.5 truncate text-xs text-[#9CA3AF]">
                            {vid.isReel ? 'Facebook Reels' : 'Facebook Video'} · {vid.url}
                          </p>
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={() => onRemoveSaved(vid.id)}
                        aria-label={`Xóa ${vid.title}`}
                        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-[#9CA3AF] hover:bg-white/[0.06] hover:text-[#F43F5E]"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Right: Embedded Public Facebook Page Feed (Official Facebook Page Plugin) */}
        <div className="rounded-xl border border-white/[0.08] bg-[#12141A] p-4">
          <div className="mb-3 flex items-center justify-between gap-2 border-b border-white/[0.08] pb-2.5">
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-white">Đang xem trang: {activePageLabel}</p>
              <p className="truncate text-xs text-[#9CA3AF]">Cuộn xuống để xem video & bài đăng công khai</p>
            </div>
            <a
              href={activePageUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex h-8 items-center gap-1 rounded-md border border-white/10 px-2.5 text-xs text-[#D1D5DB] hover:bg-white/[0.06] hover:text-white whitespace-nowrap shrink-0"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              Mở gốc
            </a>
          </div>

          <div className="flex justify-center overflow-hidden rounded-lg bg-white">
            <iframe
              key={pagePluginSrc}
              src={pagePluginSrc}
              title={`Trang Facebook ${activePageLabel}`}
              width={500}
              height={640}
              className="h-[600px] w-full max-w-[500px] border-0 sm:h-[640px]"
              scrolling="no"
              allow="autoplay; clipboard-write; encrypted-media; picture-in-picture; web-share"
              allowFullScreen
            />
          </div>
        </div>
      </div>
    </section>
  );
}

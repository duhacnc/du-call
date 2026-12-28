import { useState, type FormEvent } from 'react';
import { Bookmark, ListPlus, Loader2, Play, Search, X } from 'lucide-react';
import type { YouTubeVideo } from '../types/media';
import { CURATED_YOUTUBE_VIDEOS, YOUTUBE_QUICK_TOPICS } from '../data/catalog';
import { extractYouTubeInfo } from '../utils/urlParsers';
import { MediaImage } from './MediaImage';

interface YouTubeBrowserProps {
  activeVideoId?: string;
  favoriteVideoIds: string[];
  onPlayVideo: (video: YouTubeVideo) => void;
  onAddToQueue: (video: YouTubeVideo) => void;
  onToggleFavorite: (video: YouTubeVideo) => void;
}

export function YouTubeBrowser({
  activeVideoId,
  favoriteVideoIds,
  onPlayVideo,
  onAddToQueue,
  onToggleFavorite,
}: YouTubeBrowserProps) {
  const [queryInput, setQueryInput] = useState('');
  const [liveOnly, setLiveOnly] = useState(false);
  const [activeTopic, setActiveTopic] = useState<string | null>(null);
  const [searchResults, setSearchResults] = useState<YouTubeVideo[] | null>(null);
  const [searchLabel, setSearchLabel] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const runSearch = async (rawQuery: string, liveFlag = liveOnly, topicName: string | null = null) => {
    const trimmed = rawQuery.trim();
    if (!trimmed) {
      setSearchResults(null);
      setSearchLabel(null);
      setActiveTopic(null);
      setError(null);
      return;
    }

    // If user pasted a direct YouTube link inside the search bar, play immediately!
    const directInfo = extractYouTubeInfo(trimmed);
    if (directInfo.videoId) {
      setLoading(true);
      setError(null);
      try {
        let title = `Video YouTube (${directInfo.videoId})`;
        let channelName = 'YouTube';
        const res = await fetch(`/api/youtube/oembed?videoId=${encodeURIComponent(directInfo.videoId)}`);
        if (res.ok) {
          const meta = (await res.json()) as { title?: string; channelName?: string };
          if (meta.title) title = meta.title;
          if (meta.channelName) channelName = meta.channelName;
        }
        onPlayVideo({
          videoId: directInfo.videoId,
          playlistId: directInfo.playlistId ?? undefined,
          title,
          channelName,
          duration: '',
          views: 'Phát trực tiếp từ liên kết',
          thumbnail: `https://i.ytimg.com/vi/${directInfo.videoId}/hqdefault.jpg`,
        });
      } finally {
        setLoading(false);
      }
      return;
    }

    setLoading(true);
    setError(null);
    setActiveTopic(topicName);

    try {
      const params = new URLSearchParams({ q: trimmed });
      if (liveFlag) params.set('live', '1');
      const res = await fetch(`/api/youtube/search?${params.toString()}`);
      const data = (await res.json()) as { items?: YouTubeVideo[]; error?: string };

      if (!res.ok) {
        setError(data.error || 'Không thể tìm kiếm YouTube lúc này.');
        setSearchResults([]);
        setSearchLabel(trimmed);
        return;
      }

      setSearchResults(data.items ?? []);
      setSearchLabel(topicName || trimmed);
    } catch {
      setError('Không thể kết nối tìm kiếm YouTube. Bạn vẫn có thể dán trực tiếp link YouTube để xem ngay.');
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    runSearch(queryInput, liveOnly, null);
  };

  const resetToCurated = () => {
    setQueryInput('');
    setSearchResults(null);
    setSearchLabel(null);
    setActiveTopic(null);
    setError(null);
  };

  const displayedVideos = searchResults !== null ? searchResults : CURATED_YOUTUBE_VIDEOS;

  return (
    <section aria-label="Tìm kiếm và khám phá YouTube không quảng cáo" className="space-y-6">
      {/* Search Bar & Filter Row */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <form onSubmit={handleSubmit} className="relative flex flex-1 items-center gap-2">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6B7280]" />
            <input
              type="text"
              value={queryInput}
              onChange={(e) => setQueryInput(e.target.value)}
              placeholder="Tìm video YouTube hoặc dán link youtube.com / youtu.be..."
              className="w-full rounded-lg border border-white/10 bg-[#12141A] py-2.5 pl-10 pr-10 text-sm text-white placeholder-[#6B7280] focus:border-[#E11D48] focus:outline-none"
            />
            {queryInput && (
              <button
                type="button"
                onClick={resetToCurated}
                aria-label="Xóa từ khóa"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-[#9CA3AF] hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
          <button
            type="submit"
            disabled={loading}
            className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#E11D48] px-4 text-sm font-medium text-white transition-colors hover:bg-[#BE123C] disabled:opacity-60 whitespace-nowrap shrink-0"
          >
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Tìm kiếm'}
          </button>
        </form>

        {/* Interactive Mode Filter */}
        <div className="inline-flex items-center rounded-lg border border-white/[0.08] bg-[#12141A] p-1 shrink-0 self-start sm:self-auto">
          <button
            type="button"
            onClick={() => {
              setLiveOnly(false);
              if (queryInput.trim()) runSearch(queryInput, false, activeTopic);
            }}
            className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              !liveOnly ? 'bg-white text-[#0A0B0E]' : 'text-[#9CA3AF] hover:text-white'
            }`}
          >
            Tất cả
          </button>
          <button
            type="button"
            onClick={() => {
              setLiveOnly(true);
              if (queryInput.trim()) runSearch(queryInput, true, activeTopic);
            }}
            className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              liveOnly ? 'bg-white text-[#0A0B0E]' : 'text-[#9CA3AF] hover:text-white'
            }`}
          >
            Trực tiếp
          </button>
        </div>
      </div>

      {/* Quick Discovery Topic Tabs */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        <button
          type="button"
          onClick={resetToCurated}
          className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
            searchResults === null
              ? 'border-white/25 bg-white text-[#0A0B0E]'
              : 'border-white/[0.08] bg-[#12141A] text-[#D1D5DB] hover:bg-white/[0.06] hover:text-white'
          }`}
        >
          Tuyển chọn 4K & Mở
        </button>
        {YOUTUBE_QUICK_TOPICS.map((topic) => {
          const active = activeTopic === topic.label;
          return (
            <button
              key={topic.label}
              type="button"
              onClick={() => {
                setQueryInput(topic.query);
                runSearch(topic.query, liveOnly, topic.label);
              }}
              className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                active
                  ? 'border-white/25 bg-white text-[#0A0B0E]'
                  : 'border-white/[0.08] bg-[#12141A] text-[#D1D5DB] hover:bg-white/[0.06] hover:text-white'
              }`}
            >
              {topic.label}
            </button>
          );
        })}
      </div>

      {/* Section Title */}
      <div className="flex items-baseline justify-between gap-4 border-b border-white/[0.08] pb-3">
        <h2 className="text-base font-semibold text-[#F4F5F7]">
          {searchLabel ? `Kết quả sạch cho "${searchLabel}"` : 'Video tuyển chọn không quảng cáo'}
        </h2>
        {searchResults !== null && (
          <button
            type="button"
            onClick={resetToCurated}
            className="text-xs font-medium text-[#9CA3AF] transition-colors hover:text-white whitespace-nowrap shrink-0"
          >
            Về tuyển chọn
          </button>
        )}
      </div>

      {error && (
        <div className="rounded-xl border border-[#E11D48]/30 bg-[#E11D48]/10 px-4 py-3 text-sm text-[#FDA4AF]">
          {error}
        </div>
      )}

      {/* Loading Skeleton Grid */}
      {loading ? (
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 6 }).map((_, idx) => (
            <div key={idx} className="space-y-3">
              <div className="aspect-video w-full animate-pulse rounded-xl bg-[#161922]" />
              <div className="h-4 w-4/5 animate-pulse rounded bg-[#161922]" />
              <div className="h-3 w-1/2 animate-pulse rounded bg-[#161922]" />
            </div>
          ))}
        </div>
      ) : displayedVideos.length === 0 ? (
        <div className="rounded-xl border border-white/[0.08] bg-[#12141A] p-10 text-center">
          <p className="text-sm font-medium text-[#E5E7EB]">Không tìm thấy video nào cho từ khóa này.</p>
          <p className="mt-1 text-xs text-[#9CA3AF]">
            Hãy thử từ khóa khác hoặc dán trực tiếp đường dẫn YouTube vào ô tìm kiếm phía trên.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-x-5 gap-y-7 sm:grid-cols-2 xl:grid-cols-3">
          {displayedVideos.map((video) => {
            const isPlaying = video.videoId === activeVideoId;
            const isFav = favoriteVideoIds.includes(video.videoId);

            return (
              <article key={video.videoId} className="group flex flex-col">
                <button
                  type="button"
                  onClick={() => onPlayVideo(video)}
                  className={`relative aspect-video w-full overflow-hidden rounded-xl border text-left transition-colors ${
                    isPlaying
                      ? 'border-[#E11D48]'
                      : 'border-white/[0.08] group-hover:border-white/20'
                  }`}
                >
                  <MediaImage
                    src={video.thumbnail}
                    alt={video.title}
                    kind="video"
                    className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
                  />
                  <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-transparent" />

                  {/* Play overlay cue */}
                  <div className="pointer-events-none absolute inset-0 flex items-center justify-center opacity-0 transition-opacity duration-200 group-hover:opacity-100">
                    <span className="flex h-11 w-11 items-center justify-center rounded-full bg-black/75 text-white backdrop-blur-sm">
                      <Play className="h-5 w-5 translate-x-0.5 fill-white" />
                    </span>
                  </div>

                  {/* Clean bottom-right duration text */}
                  {video.duration && (
                    <span
                      className={`absolute bottom-2 right-2 rounded px-1.5 py-0.5 font-mono text-[11px] font-medium tabular-nums ${
                        video.isLive
                          ? 'bg-[#E11D48] text-white'
                          : 'bg-black/80 text-white'
                      }`}
                    >
                      {video.duration}
                    </span>
                  )}
                </button>

                <div className="mt-3 flex items-start justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => onPlayVideo(video)}
                    className="min-w-0 flex-1 text-left"
                  >
                    <h3
                      className={`line-clamp-2 text-sm font-medium leading-snug transition-colors ${
                        isPlaying ? 'text-[#F43F5E]' : 'text-[#F4F5F7] group-hover:text-white'
                      }`}
                    >
                      {video.title}
                    </h3>
                    <p className="mt-1 truncate text-xs text-[#9CA3AF] tabular-nums">
                      {[video.channelName, video.views, video.publishedTime].filter(Boolean).join(' · ')}
                    </p>
                  </button>

                  <div className="flex items-center gap-0.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => onAddToQueue(video)}
                      title="Thêm vào hàng đợi"
                      aria-label={`Thêm ${video.title} vào hàng đợi`}
                      className="flex h-8 w-8 items-center justify-center rounded-md text-[#9CA3AF] transition-colors hover:bg-white/[0.06] hover:text-white"
                    >
                      <ListPlus className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onToggleFavorite(video)}
                      title={isFav ? 'Bỏ lưu' : 'Lưu yêu thích'}
                      aria-label={isFav ? `Bỏ lưu ${video.title}` : `Lưu ${video.title}`}
                      className={`flex h-8 w-8 items-center justify-center rounded-md transition-colors hover:bg-white/[0.06] ${
                        isFav ? 'text-[#E11D48]' : 'text-[#9CA3AF] hover:text-white'
                      }`}
                    >
                      <Bookmark className={`h-3.5 w-3.5 ${isFav ? 'fill-[#E11D48]' : ''}`} />
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}

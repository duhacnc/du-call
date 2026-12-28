import { useEffect, useState } from 'react';
import { Download, ListPlus, Loader2, Play, Trophy } from 'lucide-react';
import type { TvChannel, YouTubeVideo } from '../types/media';
import { MediaImage } from './MediaImage';
import { StationLogoTile } from './TvGuidePanel';

interface SportsViewProps {
  channels: TvChannel[];
  activeChannelId?: string;
  favoriteChannelIds: string[];
  loadingPreset: string | null;
  onPlayChannel: (channel: TvChannel) => void;
  onPlayVideo: (video: YouTubeVideo) => void;
  onAddToQueue: (video: YouTubeVideo) => void;
  onToggleFavChannel: (channel: TvChannel) => void;
  onLoadSportsPack: () => void;
}

const SPORTS_TOPICS = [
  { label: 'Bóng đá hôm nay', query: 'highlight bóng đá mới nhất hôm nay' },
  { label: 'Ngoại Hạng Anh', query: 'highlight ngoại hạng anh mới nhất' },
  { label: 'Cúp C1 Châu Âu', query: 'highlight champions league mới nhất' },
  { label: 'Bóng đá Việt Nam', query: 'highlight đội tuyển việt nam v-league mới nhất' },
  { label: 'Bóng chuyền & Cầu lông', query: 'highlight cầu lông bóng chuyền mới nhất' },
  { label: 'Đua xe F1 & MotoGP', query: 'formula 1 motogp highlights' },
] as const;

export function SportsView({
  channels,
  activeChannelId,
  favoriteChannelIds,
  loadingPreset,
  onPlayChannel,
  onPlayVideo,
  onAddToQueue,
  onToggleFavChannel,
  onLoadSportsPack,
}: SportsViewProps) {
  const [selectedTopic, setSelectedTopic] = useState<string>(SPORTS_TOPICS[0].label);
  const [videos, setVideos] = useState<YouTubeVideo[]>([]);
  const [loadingVideos, setLoadingVideos] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const sportsChannels = channels.filter(
    (c) =>
      c.group.toLowerCase().includes('thể thao') ||
      c.group.toLowerCase().includes('sport') ||
      c.name.toLowerCase().includes('sport') ||
      c.name.toLowerCase().includes('golf') ||
      c.name.toLowerCase().includes('red bull')
  );

  const fetchSportsVideos = async (query: string) => {
    setLoadingVideos(true);
    setError(null);
    try {
      const res = await fetch(`/api/youtube/search?q=${encodeURIComponent(query)}`);
      const data = (await res.json()) as { items?: YouTubeVideo[]; error?: string };
      if (!res.ok) {
        setError(data.error || 'Không thể tải danh sách highlight thể thao lúc này.');
        setVideos([]);
        return;
      }
      setVideos((data.items ?? []).slice(0, 12));
    } catch {
      setError('Không thể kết nối tìm kiếm thể thao lúc này.');
      setVideos([]);
    } finally {
      setLoadingVideos(false);
    }
  };

  useEffect(() => {
    fetchSportsVideos(SPORTS_TOPICS[0].query);
  }, []);

  return (
    <div className="space-y-8">
      {/* Live Sports TV Channels */}
      <section>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.08] pb-3.5">
          <div>
            <h1 className="text-xl font-semibold tracking-tight text-white sm:text-2xl">
              Thể thao trực tiếp
            </h1>
            <p className="mt-0.5 text-xs text-[#9CA3AF]">
              Kênh truyền hình thể thao mở và tổng hợp highlight bóng đá không quảng cáo
            </p>
          </div>
          <button
            type="button"
            disabled={loadingPreset === 'sports'}
            onClick={onLoadSportsPack}
            className="inline-flex h-9 items-center gap-2 rounded-lg border border-white/12 bg-[#12141A] px-3.5 text-xs font-medium text-white transition-colors hover:bg-white/[0.08] disabled:opacity-60 whitespace-nowrap shrink-0"
          >
            {loadingPreset === 'sports' ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Download className="h-3.5 w-3.5 text-[#E11D48]" />
            )}
            Nạp thêm kênh Thể thao
          </button>
        </div>

        <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6">
          {sportsChannels.map((ch) => (
            <StationLogoTile
              key={ch.id}
              channel={ch}
              isActive={ch.id === activeChannelId}
              isFavorite={favoriteChannelIds.includes(ch.id)}
              onSelect={() => onPlayChannel(ch)}
              onToggleFavorite={() => onToggleFavChannel(ch)}
            />
          ))}
        </div>
      </section>

      {/* Clean Sports Highlights from YouTube */}
      <section>
        <div className="mb-3 flex items-center gap-5 overflow-x-auto border-b border-white/[0.08] pb-2.5">
          {SPORTS_TOPICS.map((topic) => {
            const active = selectedTopic === topic.label;
            return (
              <button
                key={topic.label}
                type="button"
                onClick={() => {
                  setSelectedTopic(topic.label);
                  fetchSportsVideos(topic.query);
                }}
                className={`relative pb-1 text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                  active ? 'text-white font-semibold' : 'text-[#9CA3AF] hover:text-white'
                }`}
              >
                {topic.label}
                {active && (
                  <span className="absolute inset-x-0 -bottom-2.5 h-0.5 bg-[#E11D48]" aria-hidden="true" />
                )}
              </button>
            );
          })}
        </div>

        {error && (
          <div className="rounded-xl border border-[#E11D48]/30 bg-[#E11D48]/10 px-4 py-3 text-sm text-[#FDA4AF]">
            {error}
          </div>
        )}

        {loadingVideos ? (
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 6 }).map((_, idx) => (
              <div key={idx} className="space-y-2.5">
                <div className="aspect-video w-full animate-pulse rounded-xl bg-[#161922]" />
                <div className="h-4 w-4/5 animate-pulse rounded bg-[#161922]" />
                <div className="h-3 w-1/2 animate-pulse rounded bg-[#161922]" />
              </div>
            ))}
          </div>
        ) : videos.length === 0 ? (
          <div className="rounded-xl border border-white/[0.08] bg-[#12141A] p-8 text-center">
            <Trophy className="mx-auto h-6 w-6 text-[#6B7280]" />
            <p className="mt-2 text-sm text-[#D1D5DB]">Chưa có video highlight cho mục này.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-x-5 gap-y-6 sm:grid-cols-2 lg:grid-cols-3">
            {videos.map((video) => (
              <article key={video.videoId} className="group flex flex-col">
                <button
                  type="button"
                  onClick={() => onPlayVideo(video)}
                  className="relative aspect-video w-full overflow-hidden rounded-xl border border-white/[0.08] text-left group-hover:border-white/25"
                >
                  <MediaImage
                    src={video.thumbnail}
                    alt={video.title}
                    kind="video"
                    className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
                  />
                  <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/20 opacity-0 transition-opacity group-hover:opacity-100">
                    <span className="flex h-11 w-11 items-center justify-center rounded-full bg-black/75 text-white">
                      <Play className="h-5 w-5 translate-x-0.5 fill-white" />
                    </span>
                  </div>
                  {video.duration && (
                    <span className="absolute bottom-2 right-2 rounded bg-black/80 px-1.5 py-0.5 font-mono text-[11px] text-white tabular-nums">
                      {video.duration}
                    </span>
                  )}
                </button>
                <div className="mt-2.5 flex items-start justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => onPlayVideo(video)}
                    className="min-w-0 flex-1 text-left"
                  >
                    <h3 className="line-clamp-2 text-sm font-medium leading-snug text-[#F4F5F7] group-hover:text-white">
                      {video.title}
                    </h3>
                    <p className="mt-1 truncate text-xs text-[#9CA3AF]">
                      {[video.channelName, video.views, video.publishedTime].filter(Boolean).join(' · ')}
                    </p>
                  </button>
                  <button
                    type="button"
                    onClick={() => onAddToQueue(video)}
                    aria-label={`Thêm ${video.title} vào hàng đợi`}
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-[#9CA3AF] hover:bg-white/[0.06] hover:text-white"
                  >
                    <ListPlus className="h-4 w-4" />
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

import { useEffect, useState } from 'react';
import { ChevronRight, Play, Tv } from 'lucide-react';
import type { FacebookVideo, TvChannel, WatchHistoryItem, YouTubeVideo } from '../types/media';
import { CURATED_YOUTUBE_VIDEOS, EDITORIAL_ASSETS } from '../data/catalog';
import { MediaImage } from './MediaImage';
import { StationLogoTile } from './TvGuidePanel';

interface HomeViewProps {
  channels: TvChannel[];
  activeChannelId?: string;
  favoriteChannelIds: string[];
  history: WatchHistoryItem[];
  onPlayChannel: (channel: TvChannel) => void;
  onPlayVideo: (video: YouTubeVideo) => void;
  onPlayFacebook: (video: FacebookVideo) => void;
  onToggleFavChannel: (channel: TvChannel) => void;
  onGoToTab: (tab: 'tv' | 'youtube' | 'sports' | 'library') => void;
}

interface HeroSlide {
  id: string;
  title: string;
  subtitle: string;
  meta: string;
  image: string;
  actionKind: 'tv' | 'youtube';
  tvIndex?: number;
  video?: YouTubeVideo;
}

const HERO_SLIDES: HeroSlide[] = [
  {
    id: 'hero-halong',
    title: 'Thiên nhiên 4K HDR',
    subtitle: 'Trải nghiệm khung hình điện ảnh 60fps siêu nét, không quảng cáo làm phiền',
    meta: '4K HDR · Khám phá · Miễn phí',
    image: EDITORIAL_ASSETS.halongCover,
    actionKind: 'youtube',
    video: CURATED_YOUTUBE_VIDEOS[0],
  },
  {
    id: 'hero-tv-live',
    title: 'Truyền hình Trực tiếp',
    subtitle: 'TVB Việt Nam, Đà Nẵng TV, Cần Thơ TV, France 24, DW và hơn 100 kênh mở',
    meta: 'Trực tiếp 24/7 · Full HD · Không quảng cáo',
    image: EDITORIAL_ASSETS.broadcastBackdrop,
    actionKind: 'tv',
    tvIndex: 0,
  },
  {
    id: 'hero-acoustic',
    title: 'Lofi & Acoustic 24/7',
    subtitle: 'Không gian âm nhạc thư giãn tập trung phát liên tục ngày đêm',
    meta: 'Trực tiếp · Âm nhạc · Phát nền mượt mà',
    image: EDITORIAL_ASSETS.acousticCover,
    actionKind: 'youtube',
    video: CURATED_YOUTUBE_VIDEOS[1],
  },
];

export function HomeView({
  channels,
  activeChannelId,
  favoriteChannelIds,
  history,
  onPlayChannel,
  onPlayVideo,
  onPlayFacebook,
  onToggleFavChannel,
  onGoToTab,
}: HomeViewProps) {
  const [slideIdx, setSlideIdx] = useState(0);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setSlideIdx((prev) => (prev + 1) % HERO_SLIDES.length);
    }, 6500);
    return () => window.clearInterval(timer);
  }, []);

  const currentSlide = HERO_SLIDES[slideIdx];
  const featuredTvChannels = channels.slice(0, 9);
  const sportsChannels = channels
    .filter((c) => c.group.toLowerCase().includes('thể thao') || c.group.toLowerCase().includes('sport'))
    .slice(0, 6);

  const handleHeroPlay = () => {
    if (currentSlide.actionKind === 'tv') {
      const ch = channels[currentSlide.tvIndex ?? 0] ?? channels[0];
      if (ch) onPlayChannel(ch);
    } else if (currentSlide.video) {
      onPlayVideo(currentSlide.video);
    }
  };

  return (
    <div className="space-y-8">
      {/* Editorial Full-Bleed Hero Banner */}
      <section aria-label="Nổi bật hôm nay" className="relative overflow-hidden rounded-2xl border border-white/[0.08] bg-[#12141A]">
        <div className="relative aspect-[4/3] w-full sm:aspect-[21/9]">
          <img
            src={currentSlide.image}
            alt={currentSlide.title}
            className="h-full w-full object-cover transition-opacity duration-500"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#0A0B0E] via-[#0A0B0E]/45 to-transparent" />
          <div className="absolute inset-0 bg-gradient-to-r from-[#0A0B0E]/85 via-[#0A0B0E]/30 to-transparent" />

          <div className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-4 p-5 sm:p-8">
            <div className="min-w-0 max-w-xl">
              <h1 className="font-display text-2xl font-bold tracking-tight text-white sm:text-4xl text-balance">
                {currentSlide.title}
              </h1>
              <p className="mt-1.5 line-clamp-2 text-sm text-[#D1D5DB] sm:text-base">
                {currentSlide.subtitle}
              </p>
              <p className="mt-2.5 text-xs font-medium text-[#9CA3AF] tabular-nums">
                {currentSlide.meta}
              </p>

              {/* Carousel indicator bar */}
              <div className="mt-4 flex items-center gap-1.5">
                {HERO_SLIDES.map((s, i) => (
                  <button
                    key={s.id}
                    type="button"
                    aria-label={`Xem mục nổi bật ${i + 1}`}
                    onClick={() => setSlideIdx(i)}
                    className={`h-1.5 rounded-full transition-all ${
                      i === slideIdx ? 'w-6 bg-white' : 'w-1.5 bg-white/35 hover:bg-white/60'
                    }`}
                  />
                ))}
              </div>
            </div>

            <button
              type="button"
              onClick={handleHeroPlay}
              aria-label={`Phát ${currentSlide.title}`}
              className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-[#E11D48] text-white shadow-lg transition-transform duration-200 hover:scale-105 hover:bg-[#BE123C] sm:h-16 sm:w-16"
            >
              <Play className="h-6 w-6 translate-x-0.5 fill-white sm:h-7 sm:w-7" />
            </button>
          </div>
        </div>
      </section>

      {/* Row 1: Featured Live TV Logo Grid */}
      <section aria-label="Kênh truyền hình nổi bật">
        <div className="mb-3.5 flex items-center justify-between gap-4">
          <h2 className="text-base font-semibold text-white sm:text-lg">Kênh truyền hình nổi bật</h2>
          <button
            type="button"
            onClick={() => onGoToTab('tv')}
            className="inline-flex items-center gap-1 text-xs font-medium text-[#9CA3AF] transition-colors hover:text-white whitespace-nowrap shrink-0"
          >
            Xem tất cả
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>

        <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6">
          {featuredTvChannels.map((ch) => (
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

      {/* Row 2: Recommended Ad-Free Movies & Videos (Horizontal Scroll Cards) */}
      <section aria-label="Phim và video đề xuất">
        <div className="mb-3.5 flex items-center justify-between gap-4">
          <h2 className="text-base font-semibold text-white sm:text-lg">Phim & Video đề xuất</h2>
          <button
            type="button"
            onClick={() => onGoToTab('youtube')}
            className="inline-flex items-center gap-1 text-xs font-medium text-[#9CA3AF] transition-colors hover:text-white whitespace-nowrap shrink-0"
          >
            Mở YouTube
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>

        <div className="flex gap-3.5 overflow-x-auto pb-2 snap-x">
          {CURATED_YOUTUBE_VIDEOS.map((video) => (
            <button
              key={video.videoId}
              type="button"
              onClick={() => onPlayVideo(video)}
              className="group w-[220px] shrink-0 snap-start text-left sm:w-[260px]"
            >
              <div className="relative aspect-video w-full overflow-hidden rounded-xl border border-white/[0.08] bg-[#14161D] group-hover:border-white/25">
                <MediaImage
                  src={video.thumbnail}
                  alt={video.title}
                  kind="video"
                  className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                />
                <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-transparent" />
                {video.duration && (
                  <span
                    className={`absolute bottom-2 right-2 rounded px-1.5 py-0.5 font-mono text-[10px] font-medium tabular-nums ${
                      video.isLive ? 'bg-[#E11D48] text-white' : 'bg-black/80 text-white'
                    }`}
                  >
                    {video.duration}
                  </span>
                )}
              </div>
              <p className="mt-2 line-clamp-2 text-sm font-medium leading-snug text-[#F4F5F7] group-hover:text-white">
                {video.title}
              </p>
              <p className="mt-0.5 truncate text-xs text-[#9CA3AF]">
                {video.channelName} · {video.views}
              </p>
            </button>
          ))}
        </div>
      </section>

      {/* Row 3: Sports Live Channels */}
      {sportsChannels.length > 0 && (
        <section aria-label="Thể thao trực tiếp">
          <div className="mb-3.5 flex items-center justify-between gap-4">
            <h2 className="text-base font-semibold text-white sm:text-lg">Thể thao & Sự kiện</h2>
            <button
              type="button"
              onClick={() => onGoToTab('sports')}
              className="inline-flex items-center gap-1 text-xs font-medium text-[#9CA3AF] transition-colors hover:text-white whitespace-nowrap shrink-0"
            >
              Xem thêm
              <ChevronRight className="h-4 w-4" />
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
      )}

      {/* Row 4: Continue Watching */}
      {history.length > 0 && (
        <section aria-label="Tiếp tục xem">
          <div className="mb-3.5 flex items-center justify-between gap-4">
            <h2 className="text-base font-semibold text-white sm:text-lg">Xem gần đây</h2>
            <button
              type="button"
              onClick={() => onGoToTab('library')}
              className="inline-flex items-center gap-1 text-xs font-medium text-[#9CA3AF] transition-colors hover:text-white whitespace-nowrap shrink-0"
            >
              Lịch sử
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {history.slice(0, 6).map((item) => (
              <button
                key={`${item.id}-${item.watchedAt}`}
                type="button"
                onClick={() => {
                  if (item.kind === 'tv' && item.tvChannel) onPlayChannel(item.tvChannel);
                  if (item.kind === 'youtube' && item.youtubeVideo) onPlayVideo(item.youtubeVideo);
                  if (item.kind === 'facebook' && item.facebookVideo) onPlayFacebook(item.facebookVideo);
                }}
                className="flex items-center gap-3 rounded-xl border border-white/[0.08] bg-[#12141A] p-3 text-left transition-colors hover:border-white/20 hover:bg-[#171A22]"
              >
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#0A0B0E] text-[#E11D48]">
                  {item.kind === 'tv' ? <Tv className="h-4 w-4" /> : <Play className="h-4 w-4 fill-[#E11D48]" />}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-white">{item.title}</p>
                  <p className="mt-0.5 truncate text-xs text-[#9CA3AF]">
                    {item.kind === 'tv'
                      ? 'Truyền hình'
                      : item.kind === 'youtube'
                        ? 'YouTube'
                        : 'Facebook'}{' '}
                    · {item.subtitle}
                  </p>
                </div>
              </button>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

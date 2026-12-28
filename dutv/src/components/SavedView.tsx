import { Bookmark, Clock, Play, Trash2, Tv } from 'lucide-react';
import type { FacebookVideo, TvChannel, WatchHistoryItem, YouTubeVideo } from '../types/media';
import { MediaImage } from './MediaImage';

interface SavedViewProps {
  favoriteChannels: TvChannel[];
  favoriteVideos: YouTubeVideo[];
  history: WatchHistoryItem[];
  onPlayChannel: (channel: TvChannel) => void;
  onPlayVideo: (video: YouTubeVideo) => void;
  onPlayFacebook: (video: FacebookVideo) => void;
  onRemoveFavChannel: (channel: TvChannel) => void;
  onRemoveFavVideo: (video: YouTubeVideo) => void;
  onClearHistory: () => void;
}

function formatRelativeTime(timestamp: number): string {
  const diffMin = Math.floor((Date.now() - timestamp) / 60000);
  if (diffMin < 1) return 'Vừa xem';
  if (diffMin < 60) return `${diffMin} phút trước`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr} giờ trước`;
  const diffDays = Math.floor(diffHr / 24);
  return `${diffDays} ngày trước`;
}

export function SavedView({
  favoriteChannels,
  favoriteVideos,
  history,
  onPlayChannel,
  onPlayVideo,
  onPlayFacebook,
  onRemoveFavChannel,
  onRemoveFavVideo,
  onClearHistory,
}: SavedViewProps) {
  return (
    <div className="space-y-10">
      <div className="border-b border-white/[0.08] pb-4">
        <h1 className="text-2xl font-semibold tracking-tight text-white">Thư viện đã lưu</h1>
        <p className="mt-1 text-sm text-[#9CA3AF]">
          Các kênh truyền hình, video YouTube yêu thích và lịch sử xem được lưu riêng tư ngay trên thiết bị của bạn.
        </p>
      </div>

      {/* Favorite TV Channels */}
      <section>
        <div className="flex items-center justify-between border-b border-white/[0.08] pb-3">
          <h2 className="text-base font-semibold text-[#F4F5F7]">Kênh truyền hình yêu thích</h2>
          <span className="text-xs text-[#9CA3AF] tabular-nums">{favoriteChannels.length} kênh</span>
        </div>

        {favoriteChannels.length === 0 ? (
          <div className="mt-4 rounded-xl border border-white/[0.08] bg-[#12141A] p-8 text-center">
            <Tv className="mx-auto h-6 w-6 text-[#6B7280]" />
            <p className="mt-2 text-sm text-[#D1D5DB]">Chưa có kênh truyền hình nào được lưu.</p>
            <p className="mt-1 text-xs text-[#9CA3AF]">
              Nhấn biểu tượng dấu trang bên cạnh tên kênh để mở lại nhanh bất cứ lúc nào.
            </p>
          </div>
        ) : (
          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {favoriteChannels.map((ch) => (
              <div
                key={ch.id}
                className="flex items-center justify-between gap-3 rounded-xl border border-white/[0.08] bg-[#12141A] p-4 transition-colors hover:border-white/20"
              >
                <button
                  type="button"
                  onClick={() => onPlayChannel(ch)}
                  className="flex min-w-0 flex-1 items-center gap-3 text-left"
                >
                  <span className="font-mono text-xs text-[#F43F5E] tabular-nums">{ch.number}</span>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-white">{ch.name}</p>
                    <p className="mt-0.5 truncate text-xs text-[#9CA3AF]">
                      {ch.group} · {ch.region} · {ch.quality}
                    </p>
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => onRemoveFavChannel(ch)}
                  aria-label={`Bỏ lưu ${ch.name}`}
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-[#E11D48] hover:bg-white/[0.06]"
                >
                  <Bookmark className="h-4 w-4 fill-[#E11D48]" />
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Favorite YouTube Videos */}
      <section>
        <div className="flex items-center justify-between border-b border-white/[0.08] pb-3">
          <h2 className="text-base font-semibold text-[#F4F5F7]">Video YouTube đã lưu</h2>
          <span className="text-xs text-[#9CA3AF] tabular-nums">{favoriteVideos.length} video</span>
        </div>

        {favoriteVideos.length === 0 ? (
          <div className="mt-4 rounded-xl border border-white/[0.08] bg-[#12141A] p-8 text-center">
            <Bookmark className="mx-auto h-6 w-6 text-[#6B7280]" />
            <p className="mt-2 text-sm text-[#D1D5DB]">Chưa có video YouTube nào được lưu.</p>
          </div>
        ) : (
          <div className="mt-4 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {favoriteVideos.map((video) => (
              <div key={video.videoId} className="group flex flex-col">
                <button
                  type="button"
                  onClick={() => onPlayVideo(video)}
                  className="relative aspect-video w-full overflow-hidden rounded-xl border border-white/[0.08] text-left group-hover:border-white/20"
                >
                  <MediaImage
                    src={video.thumbnail}
                    alt={video.title}
                    kind="video"
                    className="h-full w-full object-cover"
                  />
                  <div className="absolute inset-0 flex items-center justify-center bg-black/25 opacity-0 transition-opacity group-hover:opacity-100">
                    <Play className="h-8 w-8 fill-white text-white" />
                  </div>
                </button>
                <div className="mt-2.5 flex items-start justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => onPlayVideo(video)}
                    className="min-w-0 flex-1 text-left"
                  >
                    <p className="line-clamp-2 text-sm font-medium text-[#F4F5F7]">{video.title}</p>
                    <p className="mt-0.5 truncate text-xs text-[#9CA3AF]">{video.channelName}</p>
                  </button>
                  <button
                    type="button"
                    onClick={() => onRemoveFavVideo(video)}
                    aria-label={`Bỏ lưu ${video.title}`}
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-[#E11D48] hover:bg-white/[0.06]"
                  >
                    <Bookmark className="h-4 w-4 fill-[#E11D48]" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Watch History */}
      <section>
        <div className="flex items-center justify-between border-b border-white/[0.08] pb-3">
          <h2 className="text-base font-semibold text-[#F4F5F7]">Lịch sử xem gần đây</h2>
          {history.length > 0 && (
            <button
              type="button"
              onClick={onClearHistory}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#9CA3AF] transition-colors hover:text-white whitespace-nowrap shrink-0"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Xóa lịch sử
            </button>
          )}
        </div>

        {history.length === 0 ? (
          <div className="mt-4 rounded-xl border border-white/[0.08] bg-[#12141A] p-8 text-center">
            <Clock className="mx-auto h-6 w-6 text-[#6B7280]" />
            <p className="mt-2 text-sm text-[#D1D5DB]">Lịch sử xem của bạn đang trống.</p>
          </div>
        ) : (
          <div className="mt-4 divide-y divide-white/[0.06] rounded-xl border border-white/[0.08] bg-[#12141A]">
            {history.map((item) => (
              <button
                key={`${item.id}-${item.watchedAt}`}
                type="button"
                onClick={() => {
                  if (item.kind === 'tv' && item.tvChannel) onPlayChannel(item.tvChannel);
                  if (item.kind === 'youtube' && item.youtubeVideo) onPlayVideo(item.youtubeVideo);
                  if (item.kind === 'facebook' && item.facebookVideo) onPlayFacebook(item.facebookVideo);
                }}
                className="flex w-full items-center justify-between gap-4 px-4 py-3 text-left transition-colors hover:bg-white/[0.03]"
              >
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-[#F4F5F7]">{item.title}</p>
                  <p className="mt-0.5 truncate text-xs text-[#9CA3AF]">
                    {item.kind === 'tv'
                      ? 'Truyền hình'
                      : item.kind === 'youtube'
                        ? 'YouTube'
                        : 'Facebook'}{' '}
                    · {item.subtitle}
                  </p>
                </div>
                <span className="text-xs text-[#6B7280] tabular-nums whitespace-nowrap shrink-0">
                  {formatRelativeTime(item.watchedAt)}
                </span>
              </button>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

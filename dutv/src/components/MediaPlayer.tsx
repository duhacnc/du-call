import { useEffect, useRef, useState } from 'react';
import Hls from 'hls.js';
import {
  AlertCircle,
  Bookmark,
  ChevronLeft,
  ChevronRight,
  Clock,
  Headphones,
  Languages,
  ListPlus,
  Maximize2,
  Mic,
  Minimize2,
  MonitorSpeaker,
  Moon,
  MoveHorizontal,
  Pause,
  PictureInPicture2,
  Play,
  RefreshCw,
  Settings2,
  Smartphone,
  Subtitles,
  Tv,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type { ActiveMedia, FacebookVideo, TvChannel, YouTubeVideo } from '../types/media';
import {
  buildCleanYouTubeEmbedUrl,
  buildFacebookEmbedUrl,
  isSafeHttpUrl,
} from '../utils/urlParsers';
import { EDITORIAL_ASSETS } from '../data/catalog';
import { DUB_VOICE_OPTIONS, useAutoDubbing } from '../hooks/useAutoDubbing';

export type PlayerDisplayMode = 'full' | 'floating' | 'background';

interface MediaPlayerProps {
  media: ActiveMedia | null;
  displayMode: PlayerDisplayMode;
  theaterMode: boolean;
  dimLights: boolean;
  isFavorite: boolean;
  sleepMinutesLeft: number | null;
  compactInfo?: boolean;
  onChangeDisplayMode: (mode: PlayerDisplayMode) => void;
  onExpandToSourceTab: () => void;
  onCloseMedia: () => void;
  onToggleTheater: () => void;
  onToggleDimLights: () => void;
  onToggleFavorite: () => void;
  onAddToQueue?: (video: YouTubeVideo) => void;
  onSetSleepTimer: (minutes: number | null) => void;
  onPrev: () => void;
  onNext: () => void;
  canNavigate: boolean;
}

interface QualityLevel {
  index: number;
  label: string;
}

export function MediaPlayer({
  media,
  displayMode,
  theaterMode,
  dimLights,
  isFavorite,
  sleepMinutesLeft,
  compactInfo = false,
  onChangeDisplayMode,
  onExpandToSourceTab,
  onCloseMedia,
  onToggleTheater,
  onToggleDimLights,
  onToggleFavorite,
  onAddToQueue,
  onSetSleepTimer,
  onPrev,
  onNext,
  canNavigate,
}: MediaPlayerProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const hlsRef = useRef<Hls | null>(null);

  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [volume, setVolume] = useState(0.85);
  const [isLoading, setIsLoading] = useState(false);
  const [streamError, setStreamError] = useState<string | null>(null);
  const [proxyChannelId, setProxyChannelId] = useState<string | null>(null);
  const [forceYouTubeBackup, setForceYouTubeBackup] = useState(false);
  const [reloadSeed, setReloadSeed] = useState(0);
  const [qualityLevels, setQualityLevels] = useState<QualityLevel[]>([]);
  const [selectedLevel, setSelectedLevel] = useState<number>(-1);
  const [showQualityMenu, setShowQualityMenu] = useState(false);
  const [showSleepMenu, setShowSleepMenu] = useState(false);
  const [showDubMenu, setShowDubMenu] = useState(false);
  const [ytViCaptions, setYtViCaptions] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [fbReelView, setFbReelView] = useState(false);
  const [floatingCorner, setFloatingCorner] = useState<'right' | 'left'>('right');

  const dub = useAutoDubbing();

  const activeTv: TvChannel | undefined = media?.kind === 'tv' ? media.tvChannel : undefined;
  const activeYt: YouTubeVideo | undefined = media?.kind === 'youtube' ? media.youtubeVideo : undefined;
  const activeFb: FacebookVideo | undefined = media?.kind === 'facebook' ? media.facebookVideo : undefined;

  const shouldUseFacebookEmbed = media?.kind === 'facebook' && !!activeFb?.url;
  const shouldUseYouTubeEmbed =
    media?.kind === 'youtube' ||
    (activeTv && (activeTv.engine === 'youtube-live' || (forceYouTubeBackup && !!activeTv.youtubeVideoId)));

  const embedVideoId =
    media?.kind === 'youtube' ? activeYt?.videoId : activeTv?.youtubeVideoId;

  useEffect(() => {
    setForceYouTubeBackup(false);
    setProxyChannelId(null);
    setStreamError(null);
    setQualityLevels([]);
    setSelectedLevel(-1);
    setShowQualityMenu(false);
    setShowDubMenu(false);
    dub.stopDubbing();
    if (activeFb) {
      setFbReelView(activeFb.isReel);
    } else {
      setFbReelView(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [media?.kind, activeTv?.id, activeYt?.videoId, activeFb?.id]);

  useEffect(() => {
    const handleFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', handleFsChange);
    return () => document.removeEventListener('fullscreenchange', handleFsChange);
  }, []);

  // Register OS MediaSession controls for background playback (lock screen / notification bar)
  useEffect(() => {
    if (!media || typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
    const title =
      media.kind === 'tv'
        ? activeTv?.name ?? 'DuTv'
        : media.kind === 'youtube'
          ? activeYt?.title ?? 'YouTube'
          : activeFb?.title ?? 'Video Facebook';
    const artist =
      media.kind === 'tv'
        ? `${activeTv?.group ?? 'Truyền hình'} · DuTv`
        : media.kind === 'youtube'
          ? activeYt?.channelName ?? 'YouTube'
          : 'Facebook Video · DuTv';

    try {
      navigator.mediaSession.metadata = new MediaMetadata({
        title,
        artist,
        album: 'DuTv',
      });
      navigator.mediaSession.setActionHandler('play', () => {
        videoRef.current?.play().catch(() => {});
      });
      navigator.mediaSession.setActionHandler('pause', () => {
        videoRef.current?.pause();
      });
      if (canNavigate) {
        navigator.mediaSession.setActionHandler('previoustrack', onPrev);
        navigator.mediaSession.setActionHandler('nexttrack', onNext);
      }
    } catch {
      // Ignore unsupported MediaSession actions
    }
  }, [media, activeTv, activeYt, activeFb, canNavigate, onPrev, onNext]);

  // Initialize HLS.js stream when watching an HLS TV channel
  useEffect(() => {
    if (shouldUseYouTubeEmbed || shouldUseFacebookEmbed || !activeTv?.streamUrl) {
      if (hlsRef.current) {
        hlsRef.current.destroy();
        hlsRef.current = null;
      }
      return;
    }

    const videoEl = videoRef.current;
    if (!videoEl) return;

    const rawStreamUrl = activeTv.streamUrl;
    if (!isSafeHttpUrl(rawStreamUrl)) {
      setStreamError('Đường dẫn luồng phát không hợp lệ.');
      return;
    }

    const needsProxyImmediately =
      window.location.protocol === 'https:' && rawStreamUrl.toLowerCase().startsWith('http://');
    const usingProxy = proxyChannelId === activeTv.id || needsProxyImmediately;
    const effectiveSourceUrl = usingProxy
      ? `/api/iptv/proxy?url=${encodeURIComponent(rawStreamUrl)}`
      : rawStreamUrl;

    setIsLoading(true);
    setStreamError(null);
    setQualityLevels([]);
    setSelectedLevel(-1);

    let active = true;

    if (hlsRef.current) {
      hlsRef.current.destroy();
      hlsRef.current = null;
    }

    const handleNativePlay = () => {
      if (!active) return;
      setIsLoading(false);
      setIsPlaying(true);
    };
    const handleNativePause = () => {
      if (!active) return;
      setIsPlaying(false);
    };
    const handleNativeWaiting = () => {
      if (!active) return;
      setIsLoading(true);
    };

    const handleNativeError = () => {
      if (!active) return;
      if (!usingProxy) {
        setProxyChannelId(activeTv.id);
        return;
      }
      setIsLoading(false);
      if (activeTv.youtubeVideoId) {
        setForceYouTubeBackup(true);
      } else {
        setStreamError('Đài phát tạm thời ngừng tín hiệu hoặc bị giới hạn khu vực.');
      }
    };

    videoEl.addEventListener('playing', handleNativePlay);
    videoEl.addEventListener('pause', handleNativePause);
    videoEl.addEventListener('waiting', handleNativeWaiting);

    if (Hls.isSupported()) {
      const hls = new Hls({
        enableWorker: true,
        lowLatencyMode: false,
        backBufferLength: 30,
        maxBufferLength: 24,
        manifestLoadingTimeOut: 12000,
        levelLoadingTimeOut: 12000,
        fragLoadingTimeOut: 15000,
      });
      hlsRef.current = hls;

      hls.loadSource(effectiveSourceUrl);
      hls.attachMedia(videoEl);

      hls.on(Hls.Events.MANIFEST_PARSED, (_event, data) => {
        if (!active) return;
        const levels: QualityLevel[] = data.levels
          .map((lvl, idx) => ({
            index: idx,
            label: lvl.height ? `${lvl.height}p` : `${Math.round(lvl.bitrate / 1000)} kbps`,
          }))
          .filter((item, idx, arr) => arr.findIndex((other) => other.label === item.label) === idx)
          .sort((a, b) => parseInt(b.label, 10) - parseInt(a.label, 10));
        setQualityLevels(levels);
        videoEl.volume = volume;
        videoEl.muted = isMuted;
        videoEl.play().catch(() => {
          videoEl.muted = true;
          setIsMuted(true);
          videoEl.play().catch(() => setIsLoading(false));
        });
      });

      hls.on(Hls.Events.ERROR, (_event, data) => {
        if (!active) return;
        if (data.fatal) {
          if (data.type === Hls.ErrorTypes.NETWORK_ERROR) {
            if (!usingProxy) {
              setProxyChannelId(activeTv.id);
              return;
            }
            setIsLoading(false);
            if (activeTv.youtubeVideoId) {
              setForceYouTubeBackup(true);
            } else {
              setStreamError('Đài phát tạm thời ngừng tín hiệu hoặc bị giới hạn khu vực.');
            }
          } else if (data.type === Hls.ErrorTypes.MEDIA_ERROR) {
            hls.recoverMediaError();
          } else {
            setIsLoading(false);
            setStreamError('Không thể giải mã luồng video này trên trình duyệt hiện tại.');
          }
        }
      });
    } else if (videoEl.canPlayType('application/vnd.apple.mpegurl')) {
      videoEl.addEventListener('error', handleNativeError);
      videoEl.src = effectiveSourceUrl;
      videoEl.play().catch(() => {
        videoEl.muted = true;
        setIsMuted(true);
        videoEl.play().catch(() => setIsLoading(false));
      });
    } else {
      setIsLoading(false);
      setStreamError('Trình duyệt không hỗ trợ phát trực tiếp định dạng HLS (.m3u8).');
    }

    return () => {
      active = false;
      videoEl.removeEventListener('playing', handleNativePlay);
      videoEl.removeEventListener('pause', handleNativePause);
      videoEl.removeEventListener('waiting', handleNativeWaiting);
      videoEl.removeEventListener('error', handleNativeError);
      if (hlsRef.current) {
        hlsRef.current.destroy();
        hlsRef.current = null;
      }
      videoEl.removeAttribute('src');
      videoEl.load();
    };
  }, [
    shouldUseYouTubeEmbed,
    shouldUseFacebookEmbed,
    activeTv?.id,
    activeTv?.streamUrl,
    proxyChannelId,
    reloadSeed,
  ]);

  useEffect(() => {
    const videoEl = videoRef.current;
    if (!videoEl) return;
    const effectiveVolume = dub.isDubbing ? Math.min(volume, dub.originalMix) : volume;
    videoEl.volume = effectiveVolume;
    videoEl.muted = isMuted;
  }, [volume, isMuted, dub.isDubbing, dub.originalMix]);

  const togglePlayPause = () => {
    const videoEl = videoRef.current;
    if (!videoEl) return;
    if (videoEl.paused) videoEl.play().catch(() => {});
    else videoEl.pause();
  };

  const toggleMute = () => setIsMuted((prev) => !prev);

  const handleQualityChange = (levelIndex: number) => {
    setSelectedLevel(levelIndex);
    if (hlsRef.current) hlsRef.current.currentLevel = levelIndex;
    setShowQualityMenu(false);
  };

  const toggleFullscreen = async () => {
    const el = stageRef.current;
    if (!el) return;
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await el.requestFullscreen();
    } catch {
      // Ignore fullscreen denial
    }
  };

  const togglePiP = async () => {
    const videoEl = videoRef.current;
    if (videoEl && document.pictureInPictureEnabled) {
      try {
        if (document.pictureInPictureElement) {
          await document.exitPictureInPicture();
        } else {
          await videoEl.requestPictureInPicture();
        }
        return;
      } catch {
        // Fallback to in-app floating corner window
      }
    }
    onChangeDisplayMode(displayMode === 'floating' ? 'full' : 'floating');
  };

  if (!media) {
    if (displayMode !== 'full') return null;
    return (
      <div className="relative aspect-video w-full overflow-hidden rounded-xl border border-white/[0.08] bg-[#12141A]">
        <img
          src={EDITORIAL_ASSETS.broadcastBackdrop}
          alt="Màn hình chờ DuTv"
          className="h-full w-full object-cover opacity-45"
        />
        <div className="absolute inset-0 flex flex-col justify-end bg-gradient-to-t from-[#0A0B0E] via-[#0A0B0E]/40 to-transparent p-6">
          <h2 className="text-xl font-semibold text-white">Chọn kênh truyền hình hoặc video để bắt đầu</h2>
          <p className="mt-1 text-sm text-[#9CA3AF]">
            Phát trực tiếp không quảng cáo, hỗ trợ HLS/M3U8, YouTube sạch và Video Facebook.
          </p>
        </div>
      </div>
    );
  }

  const title =
    media.kind === 'tv'
      ? activeTv?.name ?? ''
      : media.kind === 'youtube'
        ? activeYt?.title ?? ''
        : activeFb?.title ?? 'Video Facebook';

  const metadataParts =
    media.kind === 'tv' && activeTv
      ? [
          `Kênh ${activeTv.number}`,
          activeTv.group,
          activeTv.region,
          forceYouTubeBackup ? 'Luồng dự phòng' : activeTv.quality,
        ]
      : media.kind === 'youtube' && activeYt
        ? [
            activeYt.channelName,
            activeYt.views,
            activeYt.duration && !activeYt.isLive
              ? activeYt.duration
              : activeYt.isLive
                ? 'Đang phát trực tiếp'
                : '',
            'Không quảng cáo',
          ].filter(Boolean)
        : activeFb
          ? ['Facebook Video', fbReelView ? 'Khung dọc Reels' : 'Khung ngang', 'Chế độ công khai']
          : [];

  const isFloating = displayMode === 'floating';
  const isBackground = displayMode === 'background';
  const isMini = isFloating || isBackground;
  const cornerPositionClass =
    floatingCorner === 'right'
      ? 'right-3 sm:right-5'
      : 'left-3 sm:left-5';

  // Core media viewport kept mounted at all times so switching full <-> floating <-> background never restarts playback
  const wrapperClassName = isMini
    ? `fixed bottom-16 md:bottom-5 ${cornerPositionClass} z-40 overflow-hidden rounded-xl border border-white/15 bg-[#12141A] shadow-2xl transition-all duration-200 ${
        isBackground ? 'w-[280px] sm:w-[340px]' : fbReelView ? 'w-[180px] sm:w-[220px]' : 'w-[248px] sm:w-[340px]'
      }`
    : `relative ${dimLights ? 'z-40' : 'z-10'}`;

  const stageAspectClass = isBackground
    ? 'h-px w-px overflow-hidden opacity-0 pointer-events-none absolute'
    : fbReelView
      ? isFloating
        ? 'aspect-[9/16] w-full max-h-[320px] bg-black'
        : 'mx-auto aspect-[9/16] w-full max-w-[360px] rounded-xl border border-white/[0.08] bg-black'
      : isFloating
        ? 'aspect-video w-full bg-black'
        : 'aspect-video w-full rounded-xl border border-white/[0.08] bg-black';

  return (
    <div className={wrapperClassName}>
      {/* Floating / Background Mini-Player Header Bar */}
      {isMini && (
        <div className="flex items-center justify-between gap-2 border-b border-white/[0.08] bg-[#161922] px-3 py-2">
          <div className="flex min-w-0 flex-1 items-center gap-2">
            {isBackground ? (
              <Headphones className="h-3.5 w-3.5 shrink-0 text-[#E11D48]" />
            ) : (
              <Tv className="h-3.5 w-3.5 shrink-0 text-[#E11D48]" />
            )}
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-semibold text-white">{title}</p>
              {isBackground && (
                <p className="truncate text-[10px] text-[#9CA3AF]">Đang chạy nền</p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-0.5 shrink-0">
            {!shouldUseYouTubeEmbed && !shouldUseFacebookEmbed && (
              <button
                type="button"
                onClick={togglePlayPause}
                title={isPlaying ? 'Tạm dừng' : 'Tiếp tục'}
                aria-label={isPlaying ? 'Tạm dừng' : 'Tiếp tục'}
                className="flex h-7 w-7 items-center justify-center rounded text-[#D1D5DB] hover:bg-white/10 hover:text-white"
              >
                {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
              </button>
            )}

            <button
              type="button"
              onClick={() => onChangeDisplayMode(isBackground ? 'floating' : 'background')}
              title={isBackground ? 'Hiện cửa sổ video nổi' : 'Thu gọn chạy nền chỉ âm thanh'}
              aria-label={isBackground ? 'Hiện video nổi' : 'Chạy nền'}
              className="flex h-7 w-7 items-center justify-center rounded text-[#D1D5DB] hover:bg-white/10 hover:text-white"
            >
              {isBackground ? <PictureInPicture2 className="h-3.5 w-3.5" /> : <Headphones className="h-3.5 w-3.5" />}
            </button>

            <button
              type="button"
              onClick={() => setFloatingCorner((c) => (c === 'right' ? 'left' : 'right'))}
              title="Đổi góc trái / phải"
              aria-label="Đổi góc màn hình"
              className="flex h-7 w-7 items-center justify-center rounded text-[#D1D5DB] hover:bg-white/10 hover:text-white"
            >
              <MoveHorizontal className="h-3.5 w-3.5" />
            </button>

            <button
              type="button"
              onClick={onExpandToSourceTab}
              title="Mở rộng toàn trình phát"
              aria-label="Mở rộng"
              className="flex h-7 w-7 items-center justify-center rounded text-[#D1D5DB] hover:bg-white/10 hover:text-white"
            >
              <Maximize2 className="h-3.5 w-3.5" />
            </button>

            <button
              type="button"
              onClick={onCloseMedia}
              title="Đóng trình phát"
              aria-label="Đóng"
              className="flex h-7 w-7 items-center justify-center rounded text-[#9CA3AF] hover:bg-white/10 hover:text-[#F43F5E]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Mounted Video / Embed Stage */}
      <div ref={stageRef} className={`group relative overflow-hidden ${stageAspectClass}`}>
        {shouldUseFacebookEmbed && activeFb ? (
          <iframe
            key={`${activeFb.id}-${reloadSeed}`}
            src={buildFacebookEmbedUrl(activeFb.url)}
            title={title}
            className="h-full w-full border-0 bg-black"
            allow="autoplay; clipboard-write; encrypted-media; picture-in-picture; web-share; fullscreen"
            allowFullScreen
            referrerPolicy="strict-origin-when-cross-origin"
          />
        ) : shouldUseYouTubeEmbed && embedVideoId ? (
          <iframe
            key={`${embedVideoId}-${activeYt?.playlistId ?? ''}-${ytViCaptions ? 'vi' : 'def'}-${reloadSeed}`}
            src={buildCleanYouTubeEmbedUrl(embedVideoId, activeYt?.playlistId, ytViCaptions)}
            title={title}
            className="h-full w-full border-0"
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen"
            allowFullScreen
            referrerPolicy="strict-origin-when-cross-origin"
          />
        ) : (
          <>
            <video
              ref={videoRef}
              crossOrigin="anonymous"
              className="h-full w-full object-contain bg-black"
              playsInline
              onClick={togglePlayPause}
            />

            {isLoading && !streamError && !isBackground && (
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center bg-black/55">
                <div className="h-8 w-8 animate-spin rounded-full border-2 border-white/20 border-t-[#E11D48]" />
                {!isFloating && (
                  <p className="mt-2.5 text-xs text-[#D1D5DB] sm:text-sm">Đang kết nối tín hiệu phát sóng...</p>
                )}
              </div>
            )}

            {streamError && !isBackground && (
              <div className="absolute inset-0 flex flex-col items-center justify-center overflow-y-auto bg-[#0A0B0E]/92 p-3 text-center sm:p-6">
                <AlertCircle className="h-5 w-5 shrink-0 text-[#E11D48] sm:h-8 sm:w-8" />
                <h3 className="mt-1.5 line-clamp-1 text-xs font-semibold text-white sm:text-base">
                  Không thể tải kênh {activeTv?.name}
                </h3>
                {!isFloating && (
                  <p className="mt-1 max-w-md text-xs text-[#9CA3AF] sm:text-sm">{streamError}</p>
                )}
                <div className="mt-2.5 flex flex-wrap items-center justify-center gap-2 sm:mt-4">
                  <button
                    type="button"
                    onClick={() => {
                      setProxyChannelId(null);
                      setReloadSeed((s) => s + 1);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#E11D48] px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-[#BE123C] whitespace-nowrap shrink-0"
                  >
                    <RefreshCw className="h-3 w-3" />
                    Thử lại
                  </button>
                  {canNavigate && (
                    <button
                      type="button"
                      onClick={onNext}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-white/12 px-3 py-1.5 text-xs font-medium text-[#D1D5DB] transition-colors hover:bg-white/[0.06] hover:text-white whitespace-nowrap shrink-0"
                    >
                      Kênh tiếp theo
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* Custom HLS Broadcast Controls (Full Mode only) */}
            {!streamError && !isMini && (
              <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 via-black/45 to-transparent px-4 pb-3 pt-10 opacity-100 transition-opacity duration-200 sm:opacity-0 sm:group-hover:opacity-100 sm:focus-within:opacity-100">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={togglePlayPause}
                      aria-label={isPlaying ? 'Tạm dừng' : 'Phát'}
                      className="flex h-9 w-9 items-center justify-center rounded-lg bg-white/10 text-white transition-colors hover:bg-white/20"
                    >
                      {isPlaying ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
                    </button>

                    <button
                      type="button"
                      onClick={toggleMute}
                      aria-label={isMuted ? 'Bật âm thanh' : 'Tắt tiếng'}
                      className="flex h-9 w-9 items-center justify-center rounded-lg text-white/90 transition-colors hover:bg-white/10"
                    >
                      {isMuted || volume === 0 ? (
                        <VolumeX className="h-4 w-4" />
                      ) : (
                        <Volume2 className="h-4 w-4" />
                      )}
                    </button>

                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.05}
                      value={isMuted ? 0 : volume}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        setVolume(val);
                        if (val > 0 && isMuted) setIsMuted(false);
                      }}
                      aria-label="Âm lượng"
                      className="hidden w-20 accent-[#E11D48] sm:block cursor-pointer"
                    />

                    <span className="ml-1 inline-flex items-center gap-1.5 text-xs font-medium text-white/90 tabular-nums whitespace-nowrap">
                      <span className="h-1.5 w-1.5 rounded-full bg-[#E11D48]" aria-hidden="true" />
                      Trực tiếp
                    </span>
                  </div>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setReloadSeed((s) => s + 1)}
                      title="Tải lại luồng phát"
                      aria-label="Tải lại luồng phát"
                      className="flex h-9 w-9 items-center justify-center rounded-lg text-white/85 transition-colors hover:bg-white/10 hover:text-white"
                    >
                      <RefreshCw className="h-4 w-4" />
                    </button>

                    {qualityLevels.length > 0 && (
                      <div className="relative">
                        <button
                          type="button"
                          onClick={() => setShowQualityMenu((v) => !v)}
                          aria-label="Chất lượng hình ảnh"
                          className="inline-flex h-9 items-center gap-1.5 rounded-lg px-2 text-xs font-medium text-white/90 transition-colors hover:bg-white/10 whitespace-nowrap"
                        >
                          <Settings2 className="h-4 w-4" />
                          <span>
                            {selectedLevel === -1
                              ? 'Tự động'
                              : qualityLevels.find((l) => l.index === selectedLevel)?.label ?? 'HD'}
                          </span>
                        </button>
                        {showQualityMenu && (
                          <div className="absolute bottom-11 right-0 z-30 min-w-[128px] rounded-lg border border-white/12 bg-[#12141A] p-1 shadow-xl">
                            <button
                              type="button"
                              onClick={() => handleQualityChange(-1)}
                              className={`flex w-full items-center rounded-md px-3 py-1.5 text-left text-xs transition-colors ${
                                selectedLevel === -1
                                  ? 'bg-[#E11D48] text-white font-medium'
                                  : 'text-[#D1D5DB] hover:bg-white/[0.06]'
                              }`}
                            >
                              Tự động
                            </button>
                            {qualityLevels.map((lvl) => (
                              <button
                                key={lvl.index}
                                type="button"
                                onClick={() => handleQualityChange(lvl.index)}
                                className={`flex w-full items-center rounded-md px-3 py-1.5 text-left text-xs tabular-nums transition-colors ${
                                  selectedLevel === lvl.index
                                    ? 'bg-[#E11D48] text-white font-medium'
                                    : 'text-[#D1D5DB] hover:bg-white/[0.06]'
                                }`}
                              >
                                {lvl.label}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    )}

                    <button
                      type="button"
                      onClick={togglePiP}
                      title="Hình nổi ngoài màn hình (PiP)"
                      aria-label="Hình trong hình"
                      className="flex h-9 w-9 items-center justify-center rounded-lg text-white/85 transition-colors hover:bg-white/10 hover:text-white"
                    >
                      <PictureInPicture2 className="h-4 w-4" />
                    </button>

                    <button
                      type="button"
                      onClick={toggleFullscreen}
                      title={isFullscreen ? 'Thoát toàn màn hình' : 'Toàn màn hình'}
                      aria-label={isFullscreen ? 'Thoát toàn màn hình' : 'Toàn màn hình'}
                      className="flex h-9 w-9 items-center justify-center rounded-lg text-white/85 transition-colors hover:bg-white/10 hover:text-white"
                    >
                      {isFullscreen ? (
                        <Minimize2 className="h-4 w-4" />
                      ) : (
                        <Maximize2 className="h-4 w-4" />
                      )}
                    </button>
                  </div>
                </div>
              </div>
            )}
          </>
        )}

        {/* Live Vietnamese Dubbing Subtitle Overlay */}
        {!isBackground && dub.showSubtitles && (dub.isDubbing || dub.currentSubtitle) && (
          <div
            className={`pointer-events-none absolute inset-x-3 z-20 flex justify-center ${
              isFloating ? 'bottom-2' : 'bottom-14 sm:bottom-16'
            }`}
          >
            <div className="max-w-2xl rounded-lg bg-black/82 px-3.5 py-2 text-center shadow-lg backdrop-blur-sm">
              {dub.currentSubtitle ? (
                <p className={`${isFloating ? 'text-[11px]' : 'text-xs sm:text-sm'} font-medium leading-snug text-white`}>
                  {dub.currentSubtitle}
                </p>
              ) : (
                <p className="text-xs text-[#D1D5DB]">
                  {dub.status === 'starting'
                    ? 'Đang khởi động bộ lồng tiếng Việt...'
                    : 'Đang lắng nghe thoại nước ngoài để tự động lồng tiếng Việt...'}
                </p>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Info & Clean Control Strip (Full Mode only) */}
      {!isMini && (
        <div
          className={`flex flex-col gap-3 border-b border-white/[0.08] lg:flex-row lg:items-center lg:justify-between ${
            compactInfo ? 'mt-3 pb-3' : 'mt-4 pb-5'
          }`}
        >
          <div className="min-w-0 flex-1">
            <h1
              className={`font-semibold leading-snug text-[#F4F5F7] text-balance ${
                compactInfo ? 'text-base sm:text-lg' : 'text-lg sm:text-xl'
              }`}
            >
              {title}
            </h1>
            <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#9CA3AF] tabular-nums">
              {metadataParts.map((part, idx) => (
                <span key={`${part}-${idx}`} className="inline-flex items-center gap-2">
                  {idx > 0 && <span aria-hidden="true">·</span>}
                  <span>{part}</span>
                </span>
              ))}
            </div>
            {!compactInfo && media.kind === 'tv' && activeTv?.description && (
              <p className="mt-2 max-w-3xl text-sm leading-relaxed text-[#9CA3AF]">
                {activeTv.description}
              </p>
            )}
          </div>

          {/* Utility Action Controls */}
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {canNavigate && (
              <div className="inline-flex items-center rounded-lg border border-white/[0.08] bg-[#12141A]">
                <button
                  type="button"
                  onClick={onPrev}
                  title="Trước đó"
                  aria-label="Phát mục trước"
                  className="flex h-9 w-9 items-center justify-center rounded-l-lg text-[#D1D5DB] transition-colors hover:bg-white/[0.06] hover:text-white"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <div className="h-4 w-px bg-white/[0.08]" />
                <button
                  type="button"
                  onClick={onNext}
                  title="Tiếp theo"
                  aria-label="Phát mục tiếp theo"
                  className="flex h-9 w-9 items-center justify-center rounded-r-lg text-[#D1D5DB] transition-colors hover:bg-white/[0.06] hover:text-white"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            )}

            {/* Auto Vietnamese Dubbing Control & Settings Popover */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setShowDubMenu((v) => !v)}
                title="Tự động lồng tiếng Việt cho video nước ngoài"
                className={`inline-flex h-9 items-center gap-1.5 rounded-lg border px-3 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  dub.isDubbing
                    ? 'border-[#E11D48]/60 bg-[#E11D48]/15 text-white'
                    : 'border-white/[0.08] bg-[#12141A] text-[#D1D5DB] hover:bg-white/[0.06] hover:text-white'
                }`}
              >
                <Languages className={`h-3.5 w-3.5 ${dub.isDubbing ? 'text-[#F43F5E]' : ''}`} />
                {dub.isDubbing ? 'Đang lồng tiếng' : 'Lồng tiếng'}
              </button>

              {showDubMenu && (
                <div className="absolute left-0 top-11 z-40 w-[min(310px,calc(100vw-2rem))] rounded-xl border border-white/12 bg-[#12141A] p-3.5 shadow-2xl sm:left-auto sm:right-0 sm:w-[320px]">
                  <div className="flex items-center justify-between border-b border-white/[0.08] pb-2.5">
                    <div>
                      <p className="text-xs font-semibold text-white">Tự động lồng tiếng Việt</p>
                      <p className="mt-0.5 text-[11px] text-[#9CA3AF]">
                        Dịch trực tiếp tiếng Anh, Trung, Hàn, Nhật, Pháp...
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowDubMenu(false)}
                      aria-label="Đóng bảng lồng tiếng"
                      className="flex h-6 w-6 items-center justify-center rounded text-[#9CA3AF] hover:bg-white/10 hover:text-white"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  {/* Start / Stop Action Buttons */}
                  <div className="mt-3 space-y-2">
                    {dub.isDubbing ? (
                      <button
                        type="button"
                        onClick={() => dub.stopDubbing()}
                        className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#E11D48] px-3 py-2 text-xs font-medium text-white transition-colors hover:bg-[#BE123C]"
                      >
                        <X className="h-3.5 w-3.5" />
                        Tắt lồng tiếng Việt
                      </button>
                    ) : (
                      <>
                        {!shouldUseYouTubeEmbed && !shouldUseFacebookEmbed ? (
                          <button
                            type="button"
                            onClick={() => {
                              void dub.startDubbing('hls', videoRef.current);
                            }}
                            className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#E11D48] px-3 py-2 text-xs font-medium text-white transition-colors hover:bg-[#BE123C]"
                          >
                            <Languages className="h-3.5 w-3.5" />
                            Bật lồng tiếng trực tiếp kênh này
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              if (shouldUseYouTubeEmbed) setYtViCaptions(true);
                              void dub.startDubbing('tab');
                            }}
                            className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#E11D48] px-3 py-2 text-xs font-medium text-white transition-colors hover:bg-[#BE123C]"
                          >
                            <MonitorSpeaker className="h-3.5 w-3.5" />
                            Lồng tiếng từ âm thanh tab (Máy tính)
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => {
                            if (shouldUseYouTubeEmbed) setYtViCaptions(true);
                            void dub.startDubbing('mic');
                          }}
                          className="flex w-full items-center justify-center gap-2 rounded-lg border border-white/10 bg-[#0A0B0E] px-3 py-2 text-xs font-medium text-[#D1D5DB] transition-colors hover:border-white/25 hover:text-white"
                        >
                          <Mic className="h-3.5 w-3.5 text-[#F43F5E]" />
                          Nghe âm thanh qua loa / micro (Điện thoại)
                        </button>
                      </>
                    )}
                  </div>

                  {/* Voice Picker */}
                  <div className="mt-3">
                    <p className="text-[11px] font-medium text-[#9CA3AF]">Giọng đọc tiếng Việt</p>
                    <div className="mt-1.5 grid grid-cols-2 gap-1.5">
                      {DUB_VOICE_OPTIONS.map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => dub.setVoice(opt.id)}
                          className={`rounded-md border px-2.5 py-1.5 text-left text-[11px] font-medium transition-colors ${
                            dub.voice === opt.id
                              ? 'border-[#E11D48] bg-[#E11D48]/15 text-white'
                              : 'border-white/[0.08] bg-[#0A0B0E] text-[#9CA3AF] hover:text-white'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Original Volume Mix (for HLS video) + Subtitles Toggle */}
                  <div className="mt-3 space-y-2 border-t border-white/[0.08] pt-2.5">
                    {!shouldUseYouTubeEmbed && !shouldUseFacebookEmbed && (
                      <div className="flex items-center justify-between gap-3">
                        <span className="text-[11px] text-[#9CA3AF]">
                          Âm thanh gốc: {Math.round(dub.originalMix * 100)}%
                        </span>
                        <input
                          type="range"
                          min={0}
                          max={0.5}
                          step={0.05}
                          value={dub.originalMix}
                          onChange={(e) => dub.setOriginalMix(Number(e.target.value))}
                          className="w-28 accent-[#E11D48] cursor-pointer"
                        />
                      </div>
                    )}

                    <label className="flex cursor-pointer items-center justify-between gap-2 text-[11px] text-[#D1D5DB]">
                      <span className="inline-flex items-center gap-1.5">
                        <Subtitles className="h-3.5 w-3.5 text-[#9CA3AF]" />
                        Hiện phụ đề tiếng Việt
                      </span>
                      <input
                        type="checkbox"
                        checked={dub.showSubtitles}
                        onChange={(e) => dub.setShowSubtitles(e.target.checked)}
                        className="accent-[#E11D48]"
                      />
                    </label>

                    {shouldUseYouTubeEmbed && (
                      <label className="flex cursor-pointer items-center justify-between gap-2 text-[11px] text-[#D1D5DB]">
                        <span>Ưu tiên phụ đề Việt trên YouTube</span>
                        <input
                          type="checkbox"
                          checked={ytViCaptions}
                          onChange={(e) => setYtViCaptions(e.target.checked)}
                          className="accent-[#E11D48]"
                        />
                      </label>
                    )}
                  </div>

                  {dub.dubError && (
                    <p className="mt-2.5 rounded-lg border border-[#E11D48]/35 bg-[#E11D48]/10 px-2.5 py-2 text-[11px] text-[#FDA4AF]">
                      {dub.dubError}
                    </p>
                  )}
                </div>
              )}
            </div>

            {/* Floating Corner Mini-Player Button */}
            <button
              type="button"
              onClick={() => onChangeDisplayMode('floating')}
              title="Thu nhỏ nổi ở góc màn hình"
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-white/[0.08] bg-[#12141A] px-3 text-xs font-medium text-[#D1D5DB] transition-colors hover:bg-white/[0.06] hover:text-white whitespace-nowrap shrink-0"
            >
              <PictureInPicture2 className="h-3.5 w-3.5" />
              Nổi góc
            </button>

            {/* Background Audio Mode Button */}
            <button
              type="button"
              onClick={() => onChangeDisplayMode('background')}
              title="Thu gọn chạy nền phát âm thanh"
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-white/[0.08] bg-[#12141A] px-3 text-xs font-medium text-[#D1D5DB] transition-colors hover:bg-white/[0.06] hover:text-white whitespace-nowrap shrink-0"
            >
              <Headphones className="h-3.5 w-3.5" />
              Chạy nền
            </button>

            {media.kind === 'facebook' && (
              <button
                type="button"
                onClick={() => setFbReelView((v) => !v)}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-white/[0.08] bg-[#12141A] px-3 text-xs font-medium text-[#D1D5DB] transition-colors hover:bg-white/[0.06] hover:text-white whitespace-nowrap shrink-0"
              >
                <Smartphone className="h-3.5 w-3.5" />
                {fbReelView ? 'Khung 16:9' : 'Khung Reels'}
              </button>
            )}

            <button
              type="button"
              onClick={onToggleFavorite}
              className={`inline-flex h-9 items-center gap-1.5 rounded-lg border px-3 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                isFavorite
                  ? 'border-[#E11D48]/50 bg-[#E11D48]/15 text-white'
                  : 'border-white/[0.08] bg-[#12141A] text-[#D1D5DB] hover:bg-white/[0.06] hover:text-white'
              }`}
            >
              <Bookmark className={`h-3.5 w-3.5 ${isFavorite ? 'fill-[#E11D48] text-[#E11D48]' : ''}`} />
              {isFavorite ? 'Đã lưu' : 'Yêu thích'}
            </button>

            {media.kind === 'youtube' && activeYt && onAddToQueue && (
              <button
                type="button"
                onClick={() => onAddToQueue(activeYt)}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-white/[0.08] bg-[#12141A] px-3 text-xs font-medium text-[#D1D5DB] transition-colors hover:bg-white/[0.06] hover:text-white whitespace-nowrap shrink-0"
              >
                <ListPlus className="h-3.5 w-3.5" />
                Hàng đợi
              </button>
            )}

            {/* Sleep Timer Dropdown */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setShowSleepMenu((v) => !v)}
                className={`inline-flex h-9 items-center gap-1.5 rounded-lg border px-3 text-xs font-medium transition-colors whitespace-nowrap shrink-0 tabular-nums ${
                  sleepMinutesLeft !== null
                    ? 'border-[#E11D48]/50 bg-[#E11D48]/15 text-white'
                    : 'border-white/[0.08] bg-[#12141A] text-[#D1D5DB] hover:bg-white/[0.06] hover:text-white'
                }`}
              >
                <Clock className="h-3.5 w-3.5" />
                {sleepMinutesLeft !== null ? `Tắt ${sleepMinutesLeft}p` : 'Hẹn giờ'}
              </button>
              {showSleepMenu && (
                <div className="absolute right-0 top-11 z-30 min-w-[148px] rounded-lg border border-white/12 bg-[#12141A] p-1 shadow-xl">
                  {[15, 30, 45, 60].map((mins) => (
                    <button
                      key={mins}
                      type="button"
                      onClick={() => {
                        onSetSleepTimer(mins);
                        setShowSleepMenu(false);
                      }}
                      className="flex w-full items-center rounded-md px-3 py-2 text-left text-xs text-[#D1D5DB] transition-colors hover:bg-white/[0.06] hover:text-white tabular-nums"
                    >
                      Sau {mins} phút
                    </button>
                  ))}
                  {sleepMinutesLeft !== null && (
                    <button
                      type="button"
                      onClick={() => {
                        onSetSleepTimer(null);
                        setShowSleepMenu(false);
                      }}
                      className="mt-1 flex w-full items-center border-t border-white/[0.08] px-3 py-2 text-left text-xs text-[#F43F5E] transition-colors hover:bg-white/[0.06]"
                    >
                      Hủy hẹn giờ
                    </button>
                  )}
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={onToggleDimLights}
              className={`inline-flex h-9 items-center gap-1.5 rounded-lg border px-3 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                dimLights
                  ? 'border-white/25 bg-white/15 text-white'
                  : 'border-white/[0.08] bg-[#12141A] text-[#D1D5DB] hover:bg-white/[0.06] hover:text-white'
              }`}
            >
              <Moon className="h-3.5 w-3.5" />
              {dimLights ? 'Bật đèn' : 'Tắt đèn'}
            </button>

            <button
              type="button"
              onClick={onToggleTheater}
              className={`hidden h-9 items-center gap-1.5 rounded-lg border px-3 text-xs font-medium transition-colors whitespace-nowrap shrink-0 lg:inline-flex ${
                theaterMode
                  ? 'border-white/25 bg-white/15 text-white'
                  : 'border-white/[0.08] bg-[#12141A] text-[#D1D5DB] hover:bg-white/[0.06] hover:text-white'
              }`}
            >
              {theaterMode ? 'Thu gọn' : 'Rạp chiếu'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Download, Home, LayoutGrid, Link2, Trophy, Tv, Youtube } from 'lucide-react';
import type {
  ActiveMedia,
  AppTab,
  CustomPlaylistMeta,
  FacebookVideo,
  TvChannel,
  WatchHistoryItem,
  YouTubeVideo,
} from './types/media';
import { CURATED_TV_CHANNELS, CURATED_YOUTUBE_VIDEOS } from './data/catalog';
import { HomeView } from './components/HomeView';
import { MediaPlayer, type PlayerDisplayMode } from './components/MediaPlayer';
import { TvGuidePanel } from './components/TvGuidePanel';
import { YouTubeBrowser } from './components/YouTubeBrowser';
import { FacebookBrowser } from './components/FacebookBrowser';
import { SportsView } from './components/SportsView';
import { PlaylistsView } from './components/PlaylistsView';
import { SavedView } from './components/SavedView';
import { QuickPlayModal } from './components/QuickPlayModal';

const STORAGE_KEYS = {
  customChannels: 'motv_custom_channels_v1',
  importedPlaylists: 'motv_imported_playlists_v1',
  favChannelIds: 'motv_fav_channel_ids_v1',
  favVideos: 'motv_fav_videos_v1',
  savedFacebook: 'motv_saved_facebook_v1',
  queue: 'motv_yt_queue_v1',
  history: 'motv_watch_history_v1',
};

function readStorage<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function classifyChannelGroup(name: string, rawGroup: string, presetKey?: string): string {
  const n = name.toLowerCase();
  const g = rawGroup.toLowerCase();
  if (/\bvtv\b|^vtv[0-9]|vtv\s?[0-9]/i.test(name)) return 'VTV';
  if (/\bhtv\b|^htv[0-9c]|htvc/i.test(name)) return 'HTV';
  if (/\bsctv/i.test(name)) return 'SCTV';
  if (/\bon\s+(sports|golf|vie|bibi|info|o2|e\s|trending|vfamily)/i.test(name)) return 'VTVcab & Giải trí';
  if (n.includes('sport') || n.includes('thể thao') || n.includes('golf') || g.includes('sport')) {
    return 'Thể thao';
  }
  if (
    n.includes('movie') ||
    n.includes('cinema') ||
    n.includes('phim') ||
    n.includes('hbo') ||
    n.includes('axn') ||
    n.includes('box hits') ||
    g.includes('movie')
  ) {
    return 'Phim truyện';
  }
  if (
    n.includes('kid') ||
    n.includes('cartoon') ||
    n.includes('cbeebies') ||
    n.includes('thiếu nhi') ||
    g.includes('kid') ||
    g.includes('anim')
  ) {
    return 'Thiếu nhi';
  }
  if (n.includes('music') || n.includes('nhạc') || g.includes('music')) return 'Âm nhạc';
  if (n.includes('news') || n.includes('tin tức') || n.includes('an ninh') || g.includes('news')) {
    return 'Tin tức';
  }
  if (presetKey === 'vn') return 'Địa phương VN';
  if (presetKey === 'movies') return 'Phim truyện';
  if (presetKey === 'sports') return 'Thể thao';
  if (presetKey === 'documentary') return 'Tài liệu';
  if (presetKey === 'kids') return 'Thiếu nhi';
  return rawGroup && rawGroup.toLowerCase() !== 'undefined' ? rawGroup : 'Tổng hợp';
}

export default function App() {
  const [activeTab, setActiveTab] = useState<AppTab>('home');
  const [videoSubTab, setVideoSubTab] = useState<'youtube' | 'facebook'>('youtube');
  const [activeFbPageUrl, setActiveFbPageUrl] = useState<string | null>(null);
  const [librarySubTab, setLibrarySubTab] = useState<'playlists' | 'saved'>('playlists');
  const [theaterMode, setTheaterMode] = useState(false);
  const [dimLights, setDimLights] = useState(false);
  const [quickPlayOpen, setQuickPlayOpen] = useState(false);
  const [loadingPreset, setLoadingPreset] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Persistent single-instance player state so audio/video keeps playing across tabs & mini-player modes
  const [activeMedia, setActiveMedia] = useState<ActiveMedia | null>(null);
  const [playerMode, setPlayerMode] = useState<PlayerDisplayMode>('full');

  // Persisted libraries (auto-clean known dead IPTV relay domains & duplicates of curated channels)
  const [customChannels, setCustomChannels] = useState<TvChannel[]>(() => {
    const raw = readStorage<TvChannel[]>(STORAGE_KEYS.customChannels, []);
    const deadHosts = [
      'freem3u.xyz',
      'antm.dynu.net',
      'dethich.pw',
      'liveh34.vtvprime.vn',
      'liveh12.vtvprime.vn',
      'vmttv.dpdns.org',
      'ott3.nethubtv.vn',
      'live.tvon.vn',
    ];
    const curatedUrls = new Set(CURATED_TV_CHANNELS.map((c) => c.streamUrl).filter(Boolean));
    return raw.filter((ch) => {
      if (!ch.streamUrl) return false;
      if (curatedUrls.has(ch.streamUrl)) return false;
      const lower = ch.streamUrl.toLowerCase();
      return !deadHosts.some((host) => lower.includes(host));
    });
  });
  const [importedPlaylists, setImportedPlaylists] = useState<CustomPlaylistMeta[]>(() =>
    readStorage<CustomPlaylistMeta[]>(STORAGE_KEYS.importedPlaylists, [])
  );
  const [favoriteChannelIds, setFavoriteChannelIds] = useState<string[]>(() =>
    readStorage<string[]>(STORAGE_KEYS.favChannelIds, [])
  );
  const [favoriteVideos, setFavoriteVideos] = useState<YouTubeVideo[]>(() =>
    readStorage<YouTubeVideo[]>(STORAGE_KEYS.favVideos, [])
  );
  const [savedFacebookVideos, setSavedFacebookVideos] = useState<FacebookVideo[]>(() =>
    readStorage<FacebookVideo[]>(STORAGE_KEYS.savedFacebook, [])
  );
  const [queue, setQueue] = useState<YouTubeVideo[]>(() =>
    readStorage<YouTubeVideo[]>(STORAGE_KEYS.queue, [])
  );
  const [history, setHistory] = useState<WatchHistoryItem[]>(() =>
    readStorage<WatchHistoryItem[]>(STORAGE_KEYS.history, [])
  );

  // Sleep timer state
  const [sleepEndTime, setSleepEndTime] = useState<number | null>(null);
  const [sleepMinutesLeft, setSleepMinutesLeft] = useState<number | null>(null);

  const allChannels = useMemo(
    () => [...CURATED_TV_CHANNELS, ...customChannels],
    [customChannels]
  );

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.customChannels, JSON.stringify(customChannels));
    } catch {
      // Ignore storage quota errors
    }
  }, [customChannels]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.importedPlaylists, JSON.stringify(importedPlaylists));
    } catch {
      // Ignore storage quota errors
    }
  }, [importedPlaylists]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.favChannelIds, JSON.stringify(favoriteChannelIds));
    } catch {
      // Ignore storage quota errors
    }
  }, [favoriteChannelIds]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.favVideos, JSON.stringify(favoriteVideos));
    } catch {
      // Ignore storage quota errors
    }
  }, [favoriteVideos]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.savedFacebook, JSON.stringify(savedFacebookVideos));
    } catch {
      // Ignore storage quota errors
    }
  }, [savedFacebookVideos]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.queue, JSON.stringify(queue));
    } catch {
      // Ignore storage quota errors
    }
  }, [queue]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.history, JSON.stringify(history));
    } catch {
      // Ignore storage quota errors
    }
  }, [history]);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
  }, []);

  useEffect(() => {
    if (!toastMessage) return;
    const timer = window.setTimeout(() => setToastMessage(null), 3200);
    return () => window.clearTimeout(timer);
  }, [toastMessage]);

  // Sleep timer countdown
  useEffect(() => {
    if (!sleepEndTime) {
      setSleepMinutesLeft(null);
      return;
    }

    const updateCountdown = () => {
      const remainingMs = sleepEndTime - Date.now();
      if (remainingMs <= 0) {
        setSleepEndTime(null);
        setSleepMinutesLeft(null);
        setActiveMedia(null);
        setPlayerMode('full');
        setDimLights(false);
        showToast('Đã tự động dừng phát theo lịch hẹn giờ tắt.');
      } else {
        setSleepMinutesLeft(Math.ceil(remainingMs / 60000));
      }
    };

    updateCountdown();
    const interval = window.setInterval(updateCountdown, 15000);
    return () => window.clearInterval(interval);
  }, [sleepEndTime, showToast]);

  const handleSetSleepTimer = useCallback(
    (minutes: number | null) => {
      if (minutes === null) {
        setSleepEndTime(null);
        setSleepMinutesLeft(null);
        showToast('Đã hủy hẹn giờ tắt.');
      } else {
        setSleepEndTime(Date.now() + minutes * 60000);
        setSleepMinutesLeft(minutes);
        showToast(`Sẽ tự động dừng phát sau ${minutes} phút.`);
      }
    },
    [showToast]
  );

  const pushHistory = useCallback((entry: WatchHistoryItem) => {
    setHistory((prev) => {
      const filtered = prev.filter((item) => item.id !== entry.id);
      return [entry, ...filtered].slice(0, 30);
    });
  }, []);

  const handlePlayChannel = useCallback(
    (channel: TvChannel) => {
      setActiveMedia({ kind: 'tv', tvChannel: channel });
      setPlayerMode('full');
      setActiveTab('tv');
      pushHistory({
        id: `tv:${channel.id}`,
        kind: 'tv',
        title: channel.name,
        subtitle: `${channel.group} · ${channel.region}`,
        watchedAt: Date.now(),
        tvChannel: channel,
      });
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    [pushHistory]
  );

  const handlePlayYouTube = useCallback(
    (video: YouTubeVideo) => {
      setActiveMedia({ kind: 'youtube', youtubeVideo: video });
      setPlayerMode('full');
      setVideoSubTab('youtube');
      setActiveTab('youtube');
      pushHistory({
        id: `yt:${video.videoId}`,
        kind: 'youtube',
        title: video.title,
        subtitle: video.channelName,
        thumbnail: video.thumbnail,
        watchedAt: Date.now(),
        youtubeVideo: video,
      });
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    [pushHistory]
  );

  const handlePlayFacebook = useCallback(
    (video: FacebookVideo) => {
      setActiveMedia({ kind: 'facebook', facebookVideo: video });
      setPlayerMode('full');
      setVideoSubTab('facebook');
      setActiveTab('youtube');
      setSavedFacebookVideos((prev) => {
        const deduped = prev.filter((item) => item.url !== video.url);
        return [video, ...deduped].slice(0, 40);
      });
      pushHistory({
        id: `fb:${video.url}`,
        kind: 'facebook',
        title: video.title,
        subtitle: video.isReel ? 'Facebook Reels' : 'Facebook Video',
        watchedAt: Date.now(),
        facebookVideo: video,
      });
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    [pushHistory]
  );

  const handleOpenFacebookHub = useCallback((pageUrl?: string) => {
    if (pageUrl) {
      setActiveFbPageUrl(pageUrl);
    }
    setVideoSubTab('facebook');
    setActiveTab('youtube');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const handlePlayCustomStream = useCallback(
    (channel: TvChannel) => {
      setCustomChannels((prev) => [channel, ...prev.filter((c) => c.streamUrl !== channel.streamUrl)]);
      handlePlayChannel(channel);
      showToast(`Đang phát: ${channel.name}`);
    },
    [handlePlayChannel, showToast]
  );

  const handleToggleFavChannel = useCallback((channel: TvChannel) => {
    setFavoriteChannelIds((prev) =>
      prev.includes(channel.id) ? prev.filter((id) => id !== channel.id) : [channel.id, ...prev]
    );
  }, []);

  const handleToggleFavVideo = useCallback((video: YouTubeVideo) => {
    setFavoriteVideos((prev) =>
      prev.some((v) => v.videoId === video.videoId)
        ? prev.filter((v) => v.videoId !== video.videoId)
        : [video, ...prev]
    );
  }, []);

  const handleAddToQueue = useCallback(
    (video: YouTubeVideo) => {
      setQueue((prev) => {
        if (prev.some((v) => v.videoId === video.videoId)) {
          showToast('Video này đã có trong hàng đợi.');
          return prev;
        }
        showToast('Đã thêm video vào hàng đợi phát.');
        return [...prev, video];
      });
    },
    [showToast]
  );

  const handleRemoveQueueItem = useCallback((videoId: string) => {
    setQueue((prev) => prev.filter((v) => v.videoId !== videoId));
  }, []);

  const handleImportChannelsBatch = useCallback(
    (sourceName: string, incoming: TvChannel[], sourceUrl?: string) => {
      setCustomChannels((prev) => {
        const existingUrls = new Set(prev.map((c) => c.streamUrl));
        const fresh = incoming.filter((c) => c.streamUrl && !existingUrls.has(c.streamUrl));
        const startNum = CURATED_TV_CHANNELS.length + prev.length + 1;
        const numbered = fresh.map((ch, idx) => ({
          ...ch,
          number: String(startNum + idx).padStart(2, '0'),
        }));
        return [...prev, ...numbered];
      });
      setImportedPlaylists((prev) => [
        {
          id: `pl-${Date.now()}`,
          name: sourceName,
          sourceUrl,
          channelCount: incoming.length,
          importedAt: Date.now(),
        },
        ...prev.slice(0, 11),
      ]);
    },
    []
  );

  const handleLoadPreset = useCallback(
    async (presetKey: string) => {
      setLoadingPreset(presetKey);
      try {
        const res = await fetch(`/api/iptv/playlist?preset=${encodeURIComponent(presetKey)}`);
        const data = (await res.json()) as {
          sourceLabel?: string;
          channels?: Array<{
            id: string;
            name: string;
            group: string;
            logo?: string;
            streamUrl: string;
            country?: string;
          }>;
          error?: string;
        };

        if (!res.ok || !data.channels?.length) {
          showToast(data.error || 'Không thể tải danh sách kênh từ nguồn công khai lúc này.');
          return;
        }

        const mapped: TvChannel[] = data.channels.map((ch, idx) => ({
          id: `preset-${presetKey}-${idx}-${ch.id}`,
          number: String(idx + 1).padStart(2, '0'),
          name: ch.name,
          group: classifyChannelGroup(ch.name, ch.group || '', presetKey),
          region: presetKey === 'vn' ? 'VN' : ch.country || 'Quốc tế',
          quality: 'HLS',
          description: `Kênh truyền hình công khai từ ${data.sourceLabel || 'IPTV-Org'}.`,
          engine: 'hls',
          streamUrl: ch.streamUrl,
          logo: ch.logo,
          isCustom: true,
        }));

        handleImportChannelsBatch(data.sourceLabel || `Gói ${presetKey}`, mapped);
        showToast(`Đã nạp ${mapped.length} kênh từ ${data.sourceLabel || 'IPTV-Org'}.`);
      } catch {
        showToast('Lỗi kết nối khi nạp danh sách kênh.');
      } finally {
        setLoadingPreset(null);
      }
    },
    [handleImportChannelsBatch, showToast]
  );

  const handleImportM3uUrl = useCallback(
    async (url: string): Promise<{ ok: boolean; message: string }> => {
      try {
        const res = await fetch(`/api/iptv/playlist?url=${encodeURIComponent(url)}`);
        const data = (await res.json()) as {
          sourceLabel?: string;
          channels?: Array<{
            id: string;
            name: string;
            group: string;
            logo?: string;
            streamUrl: string;
            country?: string;
          }>;
          error?: string;
        };

        if (!res.ok || !data.channels?.length) {
          return {
            ok: false,
            message: data.error || 'Không tìm thấy kênh hợp lệ tại đường dẫn này.',
          };
        }

        const mapped: TvChannel[] = data.channels.map((ch, idx) => ({
          id: `url-${Date.now()}-${idx}`,
          number: String(idx + 1).padStart(2, '0'),
          name: ch.name,
          group: classifyChannelGroup(ch.name, ch.group || 'M3U Tùy chỉnh'),
          region: ch.country || 'IPTV',
          quality: 'HLS',
          description: 'Kênh truyền hình nhập từ danh sách M3U tùy chỉnh.',
          engine: 'hls',
          streamUrl: ch.streamUrl,
          logo: ch.logo,
          isCustom: true,
        }));

        const hostName = (() => {
          try {
            return new URL(url).hostname;
          } catch {
            return 'Danh sách M3U';
          }
        })();

        handleImportChannelsBatch(hostName, mapped, url);
        return {
          ok: true,
          message: `Đã nhập thành công ${mapped.length} kênh truyền hình.`,
        };
      } catch {
        return { ok: false, message: 'Không thể kết nối để tải đường dẫn M3U này.' };
      }
    },
    [handleImportChannelsBatch]
  );

  const handleNavigate = useCallback(
    (direction: -1 | 1) => {
      if (!activeMedia) return;
      if (activeMedia.kind === 'tv' && activeMedia.tvChannel) {
        const idx = allChannels.findIndex((c) => c.id === activeMedia.tvChannel?.id);
        if (idx === -1 || allChannels.length <= 1) return;
        const nextIdx = (idx + direction + allChannels.length) % allChannels.length;
        handlePlayChannel(allChannels[nextIdx]);
      } else if (activeMedia.kind === 'youtube' && activeMedia.youtubeVideo) {
        const list = queue.length > 0 ? queue : CURATED_YOUTUBE_VIDEOS;
        const idx = list.findIndex((v) => v.videoId === activeMedia.youtubeVideo?.videoId);
        const nextIdx = idx === -1 ? 0 : (idx + direction + list.length) % list.length;
        handlePlayYouTube(list[nextIdx]);
      } else if (activeMedia.kind === 'facebook' && activeMedia.facebookVideo && savedFacebookVideos.length > 1) {
        const idx = savedFacebookVideos.findIndex((v) => v.url === activeMedia.facebookVideo?.url);
        const nextIdx = idx === -1 ? 0 : (idx + direction + savedFacebookVideos.length) % savedFacebookVideos.length;
        handlePlayFacebook(savedFacebookVideos[nextIdx]);
      }
    },
    [activeMedia, allChannels, queue, savedFacebookVideos, handlePlayChannel, handlePlayYouTube, handlePlayFacebook]
  );

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (quickPlayOpen) setQuickPlayOpen(false);
        else if (dimLights) setDimLights(false);
      } else if (e.altKey && e.key === 'ArrowUp' && activeTab === 'tv') {
        e.preventDefault();
        handleNavigate(-1);
      } else if (e.altKey && e.key === 'ArrowDown' && activeTab === 'tv') {
        e.preventDefault();
        handleNavigate(1);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [quickPlayOpen, dimLights, activeTab, handleNavigate]);

  const activeIsFavorite = useMemo(() => {
    if (!activeMedia) return false;
    if (activeMedia.kind === 'tv' && activeMedia.tvChannel) {
      return favoriteChannelIds.includes(activeMedia.tvChannel.id);
    }
    if (activeMedia.kind === 'youtube' && activeMedia.youtubeVideo) {
      return favoriteVideos.some((v) => v.videoId === activeMedia.youtubeVideo?.videoId);
    }
    if (activeMedia.kind === 'facebook' && activeMedia.facebookVideo) {
      return savedFacebookVideos.some((v) => v.url === activeMedia.facebookVideo?.url);
    }
    return false;
  }, [activeMedia, favoriteChannelIds, favoriteVideos, savedFacebookVideos]);

  const handleToggleActiveFavorite = () => {
    if (!activeMedia) return;
    if (activeMedia.kind === 'tv' && activeMedia.tvChannel) {
      handleToggleFavChannel(activeMedia.tvChannel);
    } else if (activeMedia.kind === 'youtube' && activeMedia.youtubeVideo) {
      handleToggleFavVideo(activeMedia.youtubeVideo);
    } else if (activeMedia.kind === 'facebook' && activeMedia.facebookVideo) {
      const fb = activeMedia.facebookVideo;
      setSavedFacebookVideos((prev) =>
        prev.some((v) => v.url === fb.url) ? prev.filter((v) => v.url !== fb.url) : [fb, ...prev]
      );
    }
  };

  const favoriteChannelsList = useMemo(
    () => allChannels.filter((ch) => favoriteChannelIds.includes(ch.id)),
    [allChannels, favoriteChannelIds]
  );

  const navItems: Array<{ id: AppTab; label: string; icon: typeof Home }> = [
    { id: 'home', label: 'Trang chủ', icon: Home },
    { id: 'tv', label: 'Truyền hình', icon: Tv },
    { id: 'youtube', label: 'YouTube', icon: Youtube },
    { id: 'sports', label: 'Thể thao', icon: Trophy },
    { id: 'library', label: 'Danh mục', icon: LayoutGrid },
  ];

  const handleSwitchTab = (tab: AppTab) => {
    setActiveTab(tab);
    if (tab === 'tv' && !activeMedia) {
      setActiveMedia({ kind: 'tv', tvChannel: allChannels[0] });
      setPlayerMode('full');
    } else if (tab === 'youtube' && !activeMedia) {
      setActiveMedia({ kind: 'youtube', youtubeVideo: CURATED_YOUTUBE_VIDEOS[0] });
      setPlayerMode('full');
    }
    window.scrollTo({ top: 0, behavior: 'instant' });
  };

  // Determine whether the persistent MediaPlayer docks at the top of this tab or floats in the corner
  const tabHostsCurrentMedia =
    (activeTab === 'tv' && activeMedia?.kind === 'tv') ||
    (activeTab === 'youtube' && (activeMedia?.kind === 'youtube' || activeMedia?.kind === 'facebook'));

  const effectivePlayerMode: PlayerDisplayMode = !activeMedia
    ? 'full'
    : playerMode !== 'full'
      ? playerMode
      : tabHostsCurrentMedia
        ? 'full'
        : 'floating';

  const shouldRenderPlayer = Boolean(activeMedia) || activeTab === 'tv' || activeTab === 'youtube';

  const handleExpandToSourceTab = () => {
    if (activeMedia?.kind === 'tv') {
      setActiveTab('tv');
    } else if (activeMedia?.kind === 'youtube') {
      setVideoSubTab('youtube');
      setActiveTab('youtube');
    } else if (activeMedia?.kind === 'facebook') {
      setVideoSubTab('facebook');
      setActiveTab('youtube');
    }
    setPlayerMode('full');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleChangeDisplayMode = (mode: PlayerDisplayMode) => {
    setPlayerMode(mode);
    if (mode === 'floating') {
      setDimLights(false);
      showToast('Đã thu nhỏ video nổi ở góc màn hình.');
    } else if (mode === 'background') {
      setDimLights(false);
      showToast('Đang chạy nền — bạn có thể thoải mái duyệt mục khác.');
    }
  };

  return (
    <div className="min-h-screen bg-[#0A0B0E] text-[#F4F5F7] flex flex-col">
      {/* Ambient Dim Lights Overlay */}
      {dimLights && effectivePlayerMode === 'full' && (
        <div
          onClick={() => setDimLights(false)}
          aria-hidden="true"
          className="fixed inset-0 z-30 bg-black/90 transition-opacity duration-200"
        />
      )}

      {/* Strict 3-Zone Top Navigation Bar */}
      <header className="sticky top-0 z-20 h-14 border-b border-white/[0.08] bg-[#0A0B0E]/95 backdrop-blur-md">
        <div className="mx-auto flex h-full max-w-[1440px] items-center justify-between gap-8 px-4 sm:px-6">
          <button
            type="button"
            onClick={() => handleSwitchTab('home')}
            className="font-display text-xl font-bold tracking-tight text-white whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E11D48] rounded"
          >
            DuTv
          </button>

          <nav aria-label="Điều hướng chính" className="hidden md:flex items-center gap-7">
            {navItems.map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleSwitchTab(item.id)}
                  className={`relative py-4 text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                    active ? 'text-white' : 'text-[#9CA3AF] hover:text-white'
                  }`}
                >
                  {item.label}
                  {active && (
                    <span className="absolute inset-x-0 bottom-0 h-0.5 bg-[#E11D48]" aria-hidden="true" />
                  )}
                </button>
              );
            })}
          </nav>

          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={() => setQuickPlayOpen(true)}
              className="inline-flex h-9 items-center gap-2 rounded-lg bg-[#E11D48] px-4 text-xs font-semibold text-white transition-colors hover:bg-[#BE123C] whitespace-nowrap shrink-0"
            >
              <Link2 className="h-3.5 w-3.5" />
              Dán link phát
            </button>
          </div>
        </div>
      </header>

      {/* Main Content Container */}
      <main className="mx-auto w-full max-w-[1440px] flex-1 px-4 pb-24 pt-4 sm:px-6 md:pb-12">
        {/* Single Persistent MediaPlayer (docks at top or floats in corner / background without reloading) */}
        {shouldRenderPlayer && (
          <div
            className={
              effectivePlayerMode === 'full'
                ? theaterMode
                  ? 'mb-5'
                  : 'mx-auto mb-5 max-w-5xl'
                : ''
            }
          >
            <MediaPlayer
              media={activeMedia}
              displayMode={effectivePlayerMode}
              theaterMode={theaterMode}
              dimLights={dimLights && effectivePlayerMode === 'full'}
              isFavorite={activeIsFavorite}
              sleepMinutesLeft={sleepMinutesLeft}
              compactInfo={activeTab === 'tv'}
              onChangeDisplayMode={handleChangeDisplayMode}
              onExpandToSourceTab={handleExpandToSourceTab}
              onCloseMedia={() => {
                setActiveMedia(null);
                setPlayerMode('full');
                setDimLights(false);
              }}
              onToggleTheater={() => setTheaterMode((v) => !v)}
              onToggleDimLights={() => setDimLights((v) => !v)}
              onToggleFavorite={handleToggleActiveFavorite}
              onAddToQueue={handleAddToQueue}
              onSetSleepTimer={handleSetSleepTimer}
              onPrev={() => handleNavigate(-1)}
              onNext={() => handleNavigate(1)}
              canNavigate={
                activeMedia?.kind === 'tv'
                  ? allChannels.length > 1
                  : activeMedia?.kind === 'youtube'
                    ? true
                    : savedFacebookVideos.length > 1
              }
            />
          </div>
        )}

        {activeTab === 'home' && (
          <HomeView
            channels={allChannels}
            activeChannelId={activeMedia?.kind === 'tv' ? activeMedia.tvChannel?.id : undefined}
            favoriteChannelIds={favoriteChannelIds}
            history={history}
            onPlayChannel={handlePlayChannel}
            onPlayVideo={handlePlayYouTube}
            onPlayFacebook={handlePlayFacebook}
            onToggleFavChannel={handleToggleFavChannel}
            onGoToTab={handleSwitchTab}
          />
        )}

        {activeTab === 'tv' && (
          <div className={theaterMode ? '' : 'mx-auto max-w-5xl'}>
            <TvGuidePanel
              channels={allChannels}
              activeChannelId={activeMedia?.kind === 'tv' ? activeMedia.tvChannel?.id : undefined}
              favoriteChannelIds={favoriteChannelIds}
              loadingPreset={loadingPreset}
              onSelectChannel={handlePlayChannel}
              onToggleFavorite={handleToggleFavChannel}
              onQuickLoadVietnam={() => handleLoadPreset('vn')}
            />
          </div>
        )}

        {activeTab === 'youtube' && (
          <div className="space-y-6">
            {/* Clean 2-tab switch: YouTube | Video Facebook */}
            <div className="inline-flex items-center rounded-lg border border-white/[0.08] bg-[#12141A] p-1">
              <button
                type="button"
                onClick={() => setVideoSubTab('youtube')}
                className={`rounded-md px-4 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  videoSubTab === 'youtube'
                    ? 'bg-white text-[#0A0B0E]'
                    : 'text-[#9CA3AF] hover:text-white'
                }`}
              >
                YouTube không quảng cáo
              </button>
              <button
                type="button"
                onClick={() => setVideoSubTab('facebook')}
                className={`rounded-md px-4 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  videoSubTab === 'facebook'
                    ? 'bg-white text-[#0A0B0E]'
                    : 'text-[#9CA3AF] hover:text-white'
                }`}
              >
                Video Facebook & Reels
              </button>
            </div>

            {videoSubTab === 'youtube' ? (
              <YouTubeBrowser
                activeVideoId={
                  activeMedia?.kind === 'youtube' ? activeMedia.youtubeVideo?.videoId : undefined
                }
                favoriteVideoIds={favoriteVideos.map((v) => v.videoId)}
                onPlayVideo={handlePlayYouTube}
                onAddToQueue={handleAddToQueue}
                onToggleFavorite={handleToggleFavVideo}
              />
            ) : (
              <FacebookBrowser
                savedVideos={savedFacebookVideos}
                activeFacebookId={
                  activeMedia?.kind === 'facebook' ? activeMedia.facebookVideo?.id : undefined
                }
                initialPageUrl={activeFbPageUrl}
                onPlayFacebook={handlePlayFacebook}
                onRemoveSaved={(id) =>
                  setSavedFacebookVideos((prev) => prev.filter((v) => v.id !== id))
                }
              />
            )}
          </div>
        )}

        {activeTab === 'sports' && (
          <SportsView
            channels={allChannels}
            activeChannelId={activeMedia?.kind === 'tv' ? activeMedia.tvChannel?.id : undefined}
            favoriteChannelIds={favoriteChannelIds}
            loadingPreset={loadingPreset}
            onPlayChannel={handlePlayChannel}
            onPlayVideo={handlePlayYouTube}
            onAddToQueue={handleAddToQueue}
            onToggleFavChannel={handleToggleFavChannel}
            onLoadSportsPack={() => handleLoadPreset('sports')}
          />
        )}

        {activeTab === 'library' && (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="inline-flex items-center rounded-lg border border-white/[0.08] bg-[#12141A] p-1">
                <button
                  type="button"
                  onClick={() => setLibrarySubTab('playlists')}
                  className={`rounded-md px-4 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    librarySubTab === 'playlists'
                      ? 'bg-white text-[#0A0B0E]'
                      : 'text-[#9CA3AF] hover:text-white'
                  }`}
                >
                  Kho kênh M3U & Hàng đợi
                </button>
                <button
                  type="button"
                  onClick={() => setLibrarySubTab('saved')}
                  className={`rounded-md px-4 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    librarySubTab === 'saved'
                      ? 'bg-white text-[#0A0B0E]'
                      : 'text-[#9CA3AF] hover:text-white'
                  }`}
                >
                  Đã lưu & Lịch sử
                </button>
              </div>
            </div>

            {librarySubTab === 'playlists' ? (
              <PlaylistsView
                importedPlaylists={importedPlaylists}
                customChannelCount={customChannels.length}
                loadingPreset={loadingPreset}
                queue={queue}
                activeVideoId={
                  activeMedia?.kind === 'youtube' ? activeMedia.youtubeVideo?.videoId : undefined
                }
                onLoadPreset={handleLoadPreset}
                onImportM3uUrl={handleImportM3uUrl}
                onImportM3uChannels={(name, channels) => handleImportChannelsBatch(name, channels)}
                onClearCustomChannels={() => {
                  setCustomChannels([]);
                  setImportedPlaylists([]);
                  showToast('Đã xóa toàn bộ kênh M3U đã nhập.');
                }}
                onPlayQueueItem={handlePlayYouTube}
                onRemoveQueueItem={handleRemoveQueueItem}
                onClearQueue={() => {
                  setQueue([]);
                  showToast('Đã xóa hàng đợi phát.');
                }}
                onGoToTv={() => handleSwitchTab('tv')}
              />
            ) : (
              <SavedView
                favoriteChannels={favoriteChannelsList}
                favoriteVideos={favoriteVideos}
                history={history}
                onPlayChannel={handlePlayChannel}
                onPlayVideo={handlePlayYouTube}
                onPlayFacebook={handlePlayFacebook}
                onRemoveFavChannel={handleToggleFavChannel}
                onRemoveFavVideo={handleToggleFavVideo}
                onClearHistory={() => {
                  setHistory([]);
                  showToast('Đã xóa lịch sử xem.');
                }}
              />
            )}
          </div>
        )}
      </main>

      {/* Quiet Editorial Footer */}
      <footer className="hidden border-t border-white/[0.06] py-5 text-xs text-[#6B7280] md:block">
        <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-4 px-6">
          <span>DuTv · Xem truyền hình mở HLS, YouTube sạch & Video Facebook không quảng cáo</span>
          <span>Phím tắt: Alt + ↑ / ↓ chuyển kênh · Esc thoát chế độ tắt đèn</span>
        </div>
      </footer>

      {/* Mobile 5-Tab Bottom Navigation Bar */}
      <nav
        aria-label="Điều hướng di động"
        className="fixed inset-x-0 bottom-0 z-20 flex h-14 items-center justify-around border-t border-white/[0.08] bg-[#0A0B0E]/95 backdrop-blur-md md:hidden"
      >
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleSwitchTab(item.id)}
              className={`flex flex-1 flex-col items-center justify-center gap-0.5 py-1 text-[10px] font-medium transition-colors ${
                active ? 'text-[#F43F5E]' : 'text-[#9CA3AF]'
              }`}
            >
              <Icon className="h-4 w-4" />
              <span className="whitespace-nowrap">{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Quick Link Modal */}
      <QuickPlayModal
        open={quickPlayOpen}
        onClose={() => setQuickPlayOpen(false)}
        onPlayYouTube={handlePlayYouTube}
        onPlayFacebook={handlePlayFacebook}
        onOpenFacebookHub={handleOpenFacebookHub}
        onPlayStream={handlePlayCustomStream}
      />

      {/* Non-intrusive Toast Feedback */}
      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-16 left-1/2 z-50 -translate-x-1/2 rounded-lg border border-white/12 bg-[#161922] px-4 py-2.5 text-xs font-medium text-white shadow-xl md:bottom-6 whitespace-nowrap"
        >
          {toastMessage}
        </div>
      )}
    </div>
  );
}

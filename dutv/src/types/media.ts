export type AppTab = 'home' | 'tv' | 'youtube' | 'sports' | 'library';

export type TvEngine = 'hls' | 'youtube-live';

export interface TvChannel {
  id: string;
  number: string;
  name: string;
  group: string;
  region: string;
  quality: string;
  description: string;
  engine: TvEngine;
  streamUrl?: string;
  youtubeVideoId?: string;
  logo?: string;
  coverImage?: string;
  isCustom?: boolean;
}

export interface YouTubeVideo {
  videoId: string;
  title: string;
  channelName: string;
  duration: string;
  views: string;
  publishedTime?: string;
  category?: string;
  thumbnail: string;
  isLive?: boolean;
  playlistId?: string;
}

export interface FacebookVideo {
  id: string;
  url: string;
  title: string;
  isReel: boolean;
  addedAt: number;
}

export interface ActiveMedia {
  kind: 'tv' | 'youtube' | 'facebook';
  tvChannel?: TvChannel;
  youtubeVideo?: YouTubeVideo;
  facebookVideo?: FacebookVideo;
}

export interface WatchHistoryItem {
  id: string;
  kind: 'tv' | 'youtube' | 'facebook';
  title: string;
  subtitle: string;
  thumbnail?: string;
  watchedAt: number;
  tvChannel?: TvChannel;
  youtubeVideo?: YouTubeVideo;
  facebookVideo?: FacebookVideo;
}

export interface CustomPlaylistMeta {
  id: string;
  name: string;
  sourceUrl?: string;
  channelCount: number;
  importedAt: number;
}

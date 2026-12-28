import type { TvChannel } from '../types/media';

const YT_ID_REGEX = /^[a-zA-Z0-9_-]{11}$/;
const YT_LIST_REGEX = /^[a-zA-Z0-9_-]{10,64}$/;

export function isSafeHttpUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw.trim());
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function extractYouTubeInfo(input: string): { videoId: string | null; playlistId: string | null } {
  const trimmed = input.trim();
  if (!trimmed) return { videoId: null, playlistId: null };

  if (YT_ID_REGEX.test(trimmed)) {
    return { videoId: trimmed, playlistId: null };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed.startsWith('http') ? trimmed : `https://${trimmed}`);
  } catch {
    return { videoId: null, playlistId: null };
  }

  const host = parsed.hostname.replace(/^www\./, '').toLowerCase();
  const isYouTubeHost =
    host === 'youtube.com' ||
    host === 'm.youtube.com' ||
    host === 'music.youtube.com' ||
    host === 'youtu.be' ||
    host === 'youtube-nocookie.com';

  if (!isYouTubeHost) {
    return { videoId: null, playlistId: null };
  }

  const listParam = parsed.searchParams.get('list');
  const playlistId = listParam && YT_LIST_REGEX.test(listParam) ? listParam : null;

  let videoId: string | null = null;
  if (host === 'youtu.be') {
    const seg = parsed.pathname.split('/').filter(Boolean)[0] ?? '';
    if (YT_ID_REGEX.test(seg)) videoId = seg;
  } else {
    const vParam = parsed.searchParams.get('v');
    if (vParam && YT_ID_REGEX.test(vParam)) {
      videoId = vParam;
    } else {
      const segments = parsed.pathname.split('/').filter(Boolean);
      if (segments.length >= 2 && ['embed', 'shorts', 'live', 'v'].includes(segments[0])) {
        if (YT_ID_REGEX.test(segments[1])) {
          videoId = segments[1];
        }
      }
    }
  }

  return { videoId, playlistId };
}

export function buildCleanYouTubeEmbedUrl(
  videoId: string,
  playlistId?: string,
  enableViCaptions = false
): string {
  const params = new URLSearchParams({
    autoplay: '1',
    rel: '0',
    modestbranding: '1',
    iv_load_policy: '3',
    playsinline: '1',
    hl: 'vi',
  });
  if (enableViCaptions) {
    params.set('cc_load_policy', '1');
    params.set('cc_lang_pref', 'vi');
  }
  if (playlistId && YT_LIST_REGEX.test(playlistId)) {
    params.set('list', playlistId);
  }
  return `https://www.youtube-nocookie.com/embed/${encodeURIComponent(videoId)}?${params.toString()}`;
}

const FB_HOSTS = new Set([
  'facebook.com',
  'www.facebook.com',
  'm.facebook.com',
  'web.facebook.com',
  'fb.watch',
  'www.fb.watch',
]);

export type FacebookParsedInput =
  | { type: 'browse' }
  | { type: 'video'; url: string; isReel: boolean }
  | { type: 'page'; url: string; slug: string };

const FB_RESERVED_PATHS = new Set([
  '',
  'watch',
  'reel',
  'reels',
  'videos',
  'video',
  'share',
  'login',
  'home.php',
  'permalink.php',
  'story.php',
  'photo',
  'photo.php',
  'groups',
  'marketplace',
  'gaming',
  'events',
]);

export function parseFacebookInput(input: string, allowBareSlug = false): FacebookParsedInput | null {
  const trimmed = input.trim();
  if (!trimmed) return null;

  const lower = trimmed.toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/\/+$/, '');
  if (
    lower === 'facebook' ||
    lower === 'fb' ||
    lower === 'facebook.com' ||
    lower === 'm.facebook.com' ||
    lower === 'facebook watch' ||
    lower === 'fb watch' ||
    lower === 'facebook.com/watch' ||
    lower === 'm.facebook.com/watch' ||
    lower === 'fb.watch'
  ) {
    return { type: 'browse' };
  }

  // Optional bare page username in Facebook browser input (e.g. "@tintucvtv24" or "VTVgiaitri")
  if (allowBareSlug && !trimmed.includes('/') && !trimmed.includes(' ')) {
    const slug = trimmed.replace(/^@/, '');
    if (/^[a-zA-Z0-9._-]{3,80}$/.test(slug) && !slug.includes('..')) {
      return {
        type: 'page',
        url: `https://www.facebook.com/${encodeURIComponent(slug)}`,
        slug,
      };
    }
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed.startsWith('http') ? trimmed : `https://${trimmed}`);
  } catch {
    return null;
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
  const host = parsed.hostname.toLowerCase();
  if (!FB_HOSTS.has(host)) return null;

  const path = parsed.pathname.replace(/\/+$/, '');
  const segments = path.split('/').filter(Boolean);

  // fb.watch/<shortCode>
  if (host === 'fb.watch' || host === 'www.fb.watch') {
    if (segments.length === 0) return { type: 'browse' };
    return { type: 'video', url: parsed.toString(), isReel: false };
  }

  // Specific video / watch / reel / share video links
  const isReel = /\/reel\/|\/share\/r\//i.test(parsed.pathname);
  const isSpecificVideo =
    isReel ||
    Boolean(parsed.searchParams.get('v')) ||
    /\/videos\/|\/video\.php|\/share\/v\/|\/watch\/live/i.test(parsed.pathname);

  if (isSpecificVideo) {
    return { type: 'video', url: parsed.toString(), isReel };
  }

  // Public Facebook Page link (e.g. facebook.com/tintucvtv24 or facebook.com/VTVgiaitri/videos)
  const firstSeg = segments[0] ?? '';
  if (firstSeg && !FB_RESERVED_PATHS.has(firstSeg.toLowerCase())) {
    const cleanPageUrl = `https://www.facebook.com/${encodeURIComponent(firstSeg)}`;
    return { type: 'page', url: cleanPageUrl, slug: firstSeg };
  }

  return { type: 'browse' };
}

export function parseFacebookVideoUrl(input: string): { url: string; isReel: boolean } | null {
  const parsed = parseFacebookInput(input, false);
  if (parsed && parsed.type === 'video') {
    return { url: parsed.url, isReel: parsed.isReel };
  }
  return null;
}

export function buildFacebookEmbedUrl(videoUrl: string): string {
  const params = new URLSearchParams({
    href: videoUrl,
    show_text: 'false',
    autoplay: 'true',
    t: '0',
  });
  return `https://www.facebook.com/plugins/video.php?${params.toString()}`;
}

export function buildFacebookPagePluginUrl(pageUrl: string, width = 500, height = 640): string {
  const parsed = parseFacebookInput(pageUrl, false);
  const safeHref =
    parsed && parsed.type === 'page' ? parsed.url : 'https://www.facebook.com/tintucvtv24';
  const clampedW = Math.min(500, Math.max(280, Math.round(width)));
  const clampedH = Math.min(900, Math.max(420, Math.round(height)));
  const params = new URLSearchParams({
    href: safeHref,
    tabs: 'timeline',
    width: String(clampedW),
    height: String(clampedH),
    small_header: 'false',
    adapt_container_width: 'true',
    hide_cover: 'false',
    show_facepile: 'false',
  });
  return `https://www.facebook.com/plugins/page.php?${params.toString()}`;
}

export function parseClientM3U(content: string, startIndex = 100): TvChannel[] {
  const lines = content.split(/\r?\n/);
  const result: TvChannel[] = [];
  let pending: { name: string; group: string; logo?: string; country?: string } | null = null;

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i].trim();
    if (!line) continue;

    if (line.startsWith('#EXTINF:')) {
      const logoMatch = line.match(/tvg-logo="([^"]*)"/i);
      const groupMatch = line.match(/group-title="([^"]*)"/i);
      const countryMatch = line.match(/tvg-country="([^"]*)"/i);
      const commaIdx = line.lastIndexOf(',');
      const name = commaIdx >= 0 ? line.slice(commaIdx + 1).trim() : `Kênh ${result.length + 1}`;
      const logoCandidate = logoMatch?.[1]?.trim();

      pending = {
        name: name || `Kênh ${result.length + 1}`,
        group: groupMatch?.[1]?.trim() || 'Danh sách M3U',
        logo: logoCandidate && isSafeHttpUrl(logoCandidate) ? logoCandidate : undefined,
        country: countryMatch?.[1]?.trim() || 'IPTV',
      };
    } else if (!line.startsWith('#') && isSafeHttpUrl(line)) {
      const meta = pending ?? {
        name: `Kênh ${result.length + 1}`,
        group: 'Danh sách M3U',
        country: 'IPTV',
      };
      const chNum = String(startIndex + result.length).padStart(2, '0');
      result.push({
        id: `custom-${Date.now()}-${result.length}`,
        number: chNum,
        name: meta.name,
        group: meta.group,
        region: meta.country || 'IPTV',
        quality: 'HLS',
        description: 'Kênh truyền hình nhập từ danh sách M3U/HLS',
        engine: 'hls',
        streamUrl: line,
        logo: meta.logo,
        isCustom: true,
      });
      pending = null;
      if (result.length >= 250) break;
    }
  }

  return result;
}

import { useMemo, useState } from 'react';
import { Bookmark, Download, Loader2, Radio, Search, X } from 'lucide-react';
import type { TvChannel } from '../types/media';

interface TvGuidePanelProps {
  channels: TvChannel[];
  activeChannelId?: string;
  favoriteChannelIds: string[];
  loadingPreset: string | null;
  onSelectChannel: (channel: TvChannel) => void;
  onToggleFavorite: (channel: TvChannel) => void;
  onQuickLoadVietnam: () => void;
}

const CALLSIGN_STYLE: Record<string, { code: string; accent: string }> = {
  'tv-vtv1': { code: 'VTV 1', accent: 'text-rose-400' },
  'tv-vtv2': { code: 'VTV 2', accent: 'text-emerald-400' },
  'tv-vtv3': { code: 'VTV 3', accent: 'text-sky-400' },
  'tv-vtv4': { code: 'VTV 4', accent: 'text-amber-400' },
  'tv-vtv5': { code: 'VTV 5', accent: 'text-emerald-300' },
  'tv-vtv5-tnb': { code: 'VTV5 TNB', accent: 'text-cyan-400' },
  'tv-vtv5-tn': { code: 'VTV5 TN', accent: 'text-amber-300' },
  'tv-vtv-cantho': { code: 'VTV CT', accent: 'text-sky-300' },
  'tv-vtv7': { code: 'VTV 7', accent: 'text-amber-400' },
  'tv-vtv8': { code: 'VTV 8', accent: 'text-rose-300' },
  'tv-vtv9': { code: 'VTV 9', accent: 'text-blue-400' },
  'tv-tvb-vn': { code: 'TVB', accent: 'text-emerald-400' },
  'tv-sctv2': { code: 'SCTV 2', accent: 'text-sky-400' },
  'tv-sctv3': { code: 'SCTV 3', accent: 'text-amber-300' },
  'tv-sctv4': { code: 'SCTV 4', accent: 'text-rose-400' },
  'tv-sctv6': { code: 'SCTV 6', accent: 'text-cyan-400' },
  'tv-sctv7': { code: 'SCTV 7', accent: 'text-amber-400' },
  'tv-sctv9': { code: 'SCTV 9', accent: 'text-emerald-400' },
  'tv-sctv11': { code: 'SCTV 11', accent: 'text-blue-400' },
  'tv-sctv12': { code: 'SCTV 12', accent: 'text-emerald-300' },
  'tv-sctv13': { code: 'SCTV 13', accent: 'text-pink-400' },
  'tv-sctv14': { code: 'SCTV 14', accent: 'text-rose-400' },
  'tv-sctv16': { code: 'SCTV 16', accent: 'text-sky-300' },
  'tv-sctv18': { code: 'SCTV 18', accent: 'text-amber-400' },
  'tv-sctv19': { code: 'SCTV 19', accent: 'text-cyan-300' },
  'tv-sctv20': { code: 'SCTV 20', accent: 'text-emerald-400' },
  'tv-on-bibi': { code: 'ON BiBi', accent: 'text-amber-300' },
  'tv-danang-1': { code: 'DRT 1', accent: 'text-sky-400' },
  'tv-danang-2': { code: 'DRT 2', accent: 'text-cyan-400' },
  'tv-cantho-2': { code: 'CTV 2', accent: 'text-amber-400' },
  'tv-nghean': { code: 'NTV', accent: 'text-rose-400' },
  'tv-tayninh': { code: 'TTV 11', accent: 'text-blue-400' },
  'tv-hagiang': { code: 'HGTV', accent: 'text-emerald-400' },
  'tv-daklak': { code: 'DRT', accent: 'text-amber-400' },
  'tv-angiang': { code: 'ATV 1', accent: 'text-sky-400' },
  'tv-quangngai': { code: 'PTQ', accent: 'text-rose-400' },
  'tv-laocai': { code: 'THLC', accent: 'text-emerald-300' },
  'tv-dienbien': { code: 'ĐTV', accent: 'text-blue-400' },
  'tv-langson': { code: 'LSTV', accent: 'text-cyan-400' },
  'tv-camau': { code: 'CTV', accent: 'text-amber-400' },
  'tv-gialai': { code: 'THGL', accent: 'text-emerald-400' },
  'tv-24h-movies': { code: '24H FILM', accent: 'text-rose-400' },
  'tv-30a-movies': { code: '30A', accent: 'text-amber-300' },
  'tv-afra-film': { code: 'AFRA', accent: 'text-sky-300' },
  'tv-france24-en': { code: 'F24 EN', accent: 'text-sky-400' },
  'tv-france24-fr': { code: 'F24 FR', accent: 'text-blue-400' },
  'tv-dw-english': { code: 'DW', accent: 'text-sky-300' },
  'tv-cgtn-news': { code: 'CGTN', accent: 'text-red-400' },
  'tv-redbull': { code: 'RED BULL', accent: 'text-rose-400' },
  'tv-30a-golf': { code: 'GOLF', accent: 'text-emerald-400' },
  'tv-bicolor-sports': { code: 'BICOLOR+', accent: 'text-amber-400' },
  'tv-cgtn-doc': { code: 'CGTN DOC', accent: 'text-amber-300' },
  'tv-arirang': { code: 'ARIRANG', accent: 'text-sky-300' },
  'tv-afrobeat-music': { code: 'AFROBEAT', accent: 'text-rose-400' },
  'tv-aljazeera-yt': { code: 'AJE', accent: 'text-amber-400' },
  'tv-sky-news-yt': { code: 'SKY NEWS', accent: 'text-red-400' },
  'tv-lofi-radio': { code: 'LOFI 24/7', accent: 'text-emerald-300' },
  'tv-synthwave-radio': { code: 'SYNTH', accent: 'text-sky-300' },
  'tv-nasa-earth': { code: 'NASA 4K', accent: 'text-blue-400' },
  'tv-3abn-kids': { code: 'KIDS TV', accent: 'text-amber-300' },
};

function getStationCode(channel: TvChannel): { code: string; accent: string } {
  if (CALLSIGN_STYLE[channel.id]) return CALLSIGN_STYLE[channel.id];
  const cleaned = channel.name
    .replace(/\([^)]*\)/g, '')
    .replace(/\[[^\]]*\]/g, '')
    .trim();
  const words = cleaned.split(/\s+/).filter(Boolean);
  const code =
    words.length <= 2
      ? cleaned.slice(0, 9).toUpperCase()
      : words
          .slice(0, 3)
          .map((w) => w[0])
          .join('')
          .toUpperCase();
  return { code: code || channel.number, accent: 'text-white' };
}

export interface StationLogoTileProps {
  channel: TvChannel;
  isActive: boolean;
  isFavorite: boolean;
  onSelect: () => void;
  onToggleFavorite: () => void;
}

export function StationLogoTile({
  channel,
  isActive,
  isFavorite,
  onSelect,
  onToggleFavorite,
}: StationLogoTileProps) {
  const [logoError, setLogoError] = useState(false);
  const station = getStationCode(channel);

  return (
    <div
      className={`group relative overflow-hidden rounded-lg border transition-colors ${
        isActive
          ? 'border-[#E11D48] bg-[#1A151B]'
          : 'border-white/[0.06] bg-[#14161D] hover:border-white/20 hover:bg-[#191C25]'
      }`}
    >
      <button
        type="button"
        onClick={onSelect}
        className="flex h-[78px] w-full flex-col items-center justify-center px-2.5 py-2 text-center sm:h-[86px]"
      >
        {channel.logo && !logoError ? (
          <img
            src={channel.logo}
            alt={channel.name}
            referrerPolicy="no-referrer"
            loading="lazy"
            onError={() => setLogoError(true)}
            className="max-h-9 max-w-[78%] object-contain"
          />
        ) : (
          <span
            className={`font-display text-base font-bold tracking-tight sm:text-lg ${
              isActive ? 'text-white' : station.accent
            }`}
          >
            {station.code}
          </span>
        )}
        <span className="mt-1.5 w-full truncate text-[11px] font-medium text-[#9CA3AF] group-hover:text-[#E5E7EB]">
          {channel.name}
        </span>
      </button>

      <button
        type="button"
        onClick={onToggleFavorite}
        aria-label={isFavorite ? `Bỏ lưu ${channel.name}` : `Lưu ${channel.name}`}
        className={`absolute right-1 top-1 flex h-6 w-6 items-center justify-center rounded transition-colors ${
          isFavorite
            ? 'text-[#E11D48]'
            : 'text-[#6B7280]/70 hover:text-white'
        }`}
      >
        <Bookmark className={`h-3 w-3 ${isFavorite ? 'fill-[#E11D48]' : ''}`} />
      </button>
    </div>
  );
}

export function TvGuidePanel({
  channels,
  activeChannelId,
  favoriteChannelIds,
  loadingPreset,
  onSelectChannel,
  onToggleFavorite,
  onQuickLoadVietnam,
}: TvGuidePanelProps) {
  const [selectedTab, setSelectedTab] = useState<string>('Tất cả');
  const [searchTerm, setSearchTerm] = useState('');
  const [showSearch, setShowSearch] = useState(false);

  const groups = useMemo(() => {
    const names = new Set<string>();
    for (const ch of channels) {
      names.add(ch.group || 'Khác');
    }
    return ['Tất cả', ...Array.from(names), 'Yêu thích'];
  }, [channels]);

  const hasImportedVietnam = useMemo(
    () => channels.some((c) => c.isCustom && c.region === 'VN'),
    [channels]
  );

  const filteredChannels = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return channels.filter((ch) => {
      if (selectedTab === 'Yêu thích' && !favoriteChannelIds.includes(ch.id)) {
        return false;
      }
      if (selectedTab !== 'Tất cả' && selectedTab !== 'Yêu thích' && (ch.group || 'Khác') !== selectedTab) {
        return false;
      }
      if (!q) return true;
      return (
        ch.name.toLowerCase().includes(q) ||
        ch.group.toLowerCase().includes(q) ||
        ch.region.toLowerCase().includes(q) ||
        ch.number.includes(q)
      );
    });
  }, [channels, selectedTab, favoriteChannelIds, searchTerm]);

  const groupedSections = useMemo(() => {
    const map = new Map<string, TvChannel[]>();
    for (const ch of filteredChannels) {
      const grp = ch.group || 'Khác';
      const arr = map.get(grp);
      if (arr) arr.push(ch);
      else map.set(grp, [ch]);
    }
    return Array.from(map.entries());
  }, [filteredChannels]);

  return (
    <section aria-label="Danh sách kênh truyền hình" className="space-y-4">
      {/* TV360-style Horizontal Clean Text Tabs + Compact Tools */}
      <div className="flex items-center justify-between gap-3 border-b border-white/[0.08] pb-2.5">
        <div className="flex flex-1 items-center gap-5 overflow-x-auto pb-0.5">
          {groups.map((tab) => {
            const active = selectedTab === tab;
            return (
              <button
                key={tab}
                type="button"
                onClick={() => setSelectedTab(tab)}
                className={`relative pb-1 text-sm transition-colors whitespace-nowrap shrink-0 ${
                  active ? 'font-semibold text-white' : 'font-medium text-[#9CA3AF] hover:text-white'
                }`}
              >
                {tab}
                {active && (
                  <span className="absolute inset-x-0 -bottom-2.5 h-0.5 bg-[#E11D48]" aria-hidden="true" />
                )}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {!hasImportedVietnam && (
            <button
              type="button"
              disabled={loadingPreset === 'vn'}
              onClick={onQuickLoadVietnam}
              title="Nạp thêm danh sách đài Việt Nam"
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-white/10 bg-[#14161D] px-2.5 text-xs font-medium text-[#E5E7EB] transition-colors hover:bg-white/[0.08] disabled:opacity-60 whitespace-nowrap shrink-0"
            >
              {loadingPreset === 'vn' ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Download className="h-3.5 w-3.5 text-[#E11D48]" />
              )}
              <span className="hidden sm:inline">Nạp thêm đài VN</span>
              <span className="sm:hidden">+ VN</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setShowSearch((prev) => {
                if (prev) setSearchTerm('');
                return !prev;
              });
            }}
            aria-label="Tìm kênh"
            className={`flex h-8 w-8 items-center justify-center rounded-lg border transition-colors ${
              showSearch
                ? 'border-white/25 bg-white text-[#0A0B0E]'
                : 'border-white/10 bg-[#14161D] text-[#D1D5DB] hover:text-white'
            }`}
          >
            {showSearch ? <X className="h-3.5 w-3.5" /> : <Search className="h-3.5 w-3.5" />}
          </button>
        </div>
      </div>

      {showSearch && (
        <div className="relative">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6B7280]" />
          <input
            type="search"
            autoFocus
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Tìm nhanh tên đài, số kênh..."
            className="w-full rounded-lg border border-white/10 bg-[#12141A] py-2 pl-10 pr-3.5 text-sm text-white placeholder-[#6B7280] focus:border-[#E11D48] focus:outline-none"
          />
        </div>
      )}

      {/* Grouped 3-Column Station Logo Tile Grid */}
      {filteredChannels.length === 0 ? (
        <div className="rounded-xl border border-white/[0.08] bg-[#12141A] p-8 text-center">
          <Radio className="mx-auto h-6 w-6 text-[#6B7280]" />
          <p className="mt-2 text-sm text-[#D1D5DB]">
            {selectedTab === 'Yêu thích'
              ? 'Chưa có kênh truyền hình nào được đánh dấu yêu thích.'
              : 'Không tìm thấy kênh phù hợp.'}
          </p>
        </div>
      ) : selectedTab === 'Tất cả' && !searchTerm.trim() ? (
        <div className="space-y-6">
          {groupedSections.map(([groupName, items]) => (
            <div key={groupName}>
              <div className="mb-2.5 flex items-baseline justify-between gap-2">
                <h2 className="text-sm font-semibold text-white sm:text-base">
                  Kênh {groupName}
                </h2>
                <span className="text-xs text-[#9CA3AF] tabular-nums">{items.length} kênh</span>
              </div>
              <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6">
                {items.map((channel) => (
                  <StationLogoTile
                    key={channel.id}
                    channel={channel}
                    isActive={channel.id === activeChannelId}
                    isFavorite={favoriteChannelIds.includes(channel.id)}
                    onSelect={() => onSelectChannel(channel)}
                    onToggleFavorite={() => onToggleFavorite(channel)}
                  />
                ))}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6">
          {filteredChannels.map((channel) => (
            <StationLogoTile
              key={channel.id}
              channel={channel}
              isActive={channel.id === activeChannelId}
              isFavorite={favoriteChannelIds.includes(channel.id)}
              onSelect={() => onSelectChannel(channel)}
              onToggleFavorite={() => onToggleFavorite(channel)}
            />
          ))}
        </div>
      )}
    </section>
  );
}

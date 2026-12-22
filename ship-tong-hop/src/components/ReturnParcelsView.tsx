import { useEffect, useMemo, useState, type MouseEvent } from 'react';
import {
  Camera,
  Download,
  Film,
  MapPin,
  MessageCircle,
  Play,
  ScanLine,
  Search,
  Trash2,
  Video,
  X,
} from 'lucide-react';
import type { ReturnParcelRecord, ReturnVideoCategory } from '../types';
import {
  RETURN_VIDEO_CATEGORY_LABELS,
  buildReturnVideoFileName,
  filterReturnParcels,
  formatDateTimeVi,
  formatDurationSec,
  formatFileSize,
  formatReturnVideoShareText,
  resolveReturnVideoCategory,
} from '../utils/returnParcel';
import { buildZaloLink } from '../utils/ledger';
import { getReturnPhotos, getReturnVideo, type StoredReturnPhotoItem } from '../lib/videoStore';

interface ReturnParcelsViewProps {
  parcels: ReturnParcelRecord[];
  activeCategory: ReturnVideoCategory;
  onCategoryChange: (category: ReturnVideoCategory) => void;
  onRecordNew: (initialTrackingCode?: string, category?: ReturnVideoCategory) => void;
  onQuickScan: () => void;
  onDelete: (parcel: ReturnParcelRecord) => void;
  onNotify: (message: string) => void;
}

const VIDEO_SECTIONS: { id: ReturnVideoCategory; label: string; emptyHint: string }[] = [
  {
    id: 'recovery',
    label: 'Hàng thu hồi',
    emptyHint: 'Chưa có video hàng thu hồi nào.',
  },
  {
    id: 'inspection',
    label: 'Hàng đồng kiểm',
    emptyHint: 'Chưa có video hàng đồng kiểm nào.',
  },
];

export function ReturnParcelsView({
  parcels,
  activeCategory,
  onCategoryChange,
  onRecordNew,
  onQuickScan,
  onDelete,
  onNotify,
}: ReturnParcelsViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [thumbnails, setThumbnails] = useState<Record<string, string>>({});
  const [playingParcel, setPlayingParcel] = useState<ReturnParcelRecord | null>(null);
  const [playingUrl, setPlayingUrl] = useState('');
  const [playingPhotos, setPlayingPhotos] = useState<StoredReturnPhotoItem[]>([]);
  const [zoomPhoto, setZoomPhoto] = useState<StoredReturnPhotoItem | null>(null);
  const [loadingVideo, setLoadingVideo] = useState(false);

  useEffect(() => {
    let active = true;
    const missing = parcels.filter((p) => p.hasLocalVideo && !thumbnails[p.id]);
    if (missing.length === 0) return;

    Promise.all(
      missing.map(async (p) => {
        const stored = await getReturnVideo(p.id);
        return stored?.thumbnailDataUrl ? [p.id, stored.thumbnailDataUrl] : null;
      }),
    ).then((pairs) => {
      if (!active) return;
      const updates: Record<string, string> = {};
      for (const pair of pairs) {
        if (pair) updates[pair[0]] = pair[1];
      }
      if (Object.keys(updates).length > 0) {
        setThumbnails((prev) => ({ ...prev, ...updates }));
      }
    });

    return () => {
      active = false;
    };
  }, [parcels, thumbnails]);

  const counts = useMemo(() => {
    let recovery = 0;
    let inspection = 0;
    for (const p of parcels) {
      if (resolveReturnVideoCategory(p) === 'inspection') inspection += 1;
      else recovery += 1;
    }
    return { recovery, inspection };
  }, [parcels]);

  const filtered = useMemo(
    () => filterReturnParcels(parcels, activeCategory, searchQuery),
    [parcels, activeCategory, searchQuery],
  );

  const handleOpenVideo = async (parcel: ReturnParcelRecord) => {
    setPlayingParcel(parcel);
    setLoadingVideo(true);
    const [stored, photos] = await Promise.all([
      parcel.hasLocalVideo ? getReturnVideo(parcel.id) : Promise.resolve(null),
      parcel.photoCount && parcel.photoCount > 0 ? getReturnPhotos(parcel.id) : Promise.resolve([]),
    ]);
    if (stored?.blob) {
      setPlayingUrl(URL.createObjectURL(stored.blob));
    } else {
      setPlayingUrl('');
    }
    setPlayingPhotos(photos);
    setLoadingVideo(false);
  };

  const closePlayer = () => {
    if (playingUrl) URL.revokeObjectURL(playingUrl);
    setPlayingUrl('');
    setPlayingPhotos([]);
    setZoomPhoto(null);
    setPlayingParcel(null);
  };

  const downloadDataUrl = (dataUrl: string, fileName: string) => {
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = fileName;
    a.click();
  };

  const downloadBlob = (blob: Blob, fileName: string) => {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleDownloadVideo = async (parcel: ReturnParcelRecord) => {
    const stored = await getReturnVideo(parcel.id);
    if (!stored?.blob) return;
    const ext = stored.mimeType.includes('mp4') ? 'mp4' : 'webm';
    const baseName =
      parcel.fileName || buildReturnVideoFileName(parcel.trackingCode, parcel.recordedAt);
    downloadBlob(stored.blob, `${baseName}.${ext}`);
  };

  const copySummaryText = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    }
  };

  const handleSendViaZalo = async (
    e: MouseEvent<HTMLAnchorElement>,
    parcel: ReturnParcelRecord,
  ) => {
    const summaryText = formatReturnVideoShareText(parcel);
    const stored = parcel.hasLocalVideo ? await getReturnVideo(parcel.id) : undefined;
    const ext = stored?.mimeType.includes('mp4') ? 'mp4' : 'webm';
    const baseName =
      parcel.fileName || buildReturnVideoFileName(parcel.trackingCode, parcel.recordedAt);
    const fullName = `${baseName}.${ext}`;

    // Prefer native file share sheet on mobile so the actual video file goes straight into Zalo
    if (stored?.blob && typeof navigator.share === 'function' && typeof File !== 'undefined') {
      const file = new File([stored.blob], fullName, {
        type: stored.mimeType || 'video/webm',
      });
      if (typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] })) {
        e.preventDefault();
        void copySummaryText(summaryText);
        try {
          await navigator.share({
            title: `${RETURN_VIDEO_CATEGORY_LABELS[resolveReturnVideoCategory(parcel)]} ${parcel.trackingCode}`,
            text: summaryText,
            files: [file],
          });
          onNotify(`Đã mở chia sẻ video ${parcel.trackingCode} qua Zalo.`);
        } catch {
          // User cancelled share sheet
        }
        return;
      }
    }

    // Fallback: copy details, download local video if available, and follow <a href="https://zalo.me/...">
    await copySummaryText(summaryText);
    if (stored?.blob) {
      downloadBlob(stored.blob, fullName);
      onNotify(`Đã tải video & chép mã ${parcel.trackingCode} — đính kèm gửi qua Zalo.`);
    } else {
      onNotify(`Đã chép thông tin đơn ${parcel.trackingCode} để gửi qua Zalo.`);
    }
  };

  const activeMeta = VIDEO_SECTIONS.find((s) => s.id === activeCategory) || VIDEO_SECTIONS[0];

  return (
    <div className="space-y-4">
      {/* Two clean sub-sections: Hàng thu hồi | Hàng đồng kiểm */}
      <div
        role="tablist"
        aria-label="Chọn loại video"
        className="grid grid-cols-2 gap-1.5 rounded-2xl bg-surface-muted p-1.5"
      >
        {VIDEO_SECTIONS.map((sec) => {
          const active = activeCategory === sec.id;
          const count = sec.id === 'inspection' ? counts.inspection : counts.recovery;
          return (
            <button
              key={sec.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => onCategoryChange(sec.id)}
              className={`h-11 rounded-xl px-3 text-sm font-bold flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer ${
                active
                  ? 'bg-surface text-brand shadow-xs'
                  : 'text-ink-secondary hover:text-ink'
              }`}
            >
              <span>{sec.label}</span>
              <span
                className={`font-mono text-xs tabular-nums ${
                  active ? 'text-brand' : 'text-ink-muted'
                }`}
              >
                ({count})
              </span>
            </button>
          );
        })}
      </div>

      {/* Compact search */}
      <div className="relative">
        <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-ink-muted" />
        <label htmlFor="return-search" className="sr-only">
          Tìm mã vận đơn
        </label>
        <input
          id="return-search"
          type="search"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Tìm mã vận đơn, vị trí, tên file..."
          className="w-full h-11 rounded-xl border border-line bg-surface pl-10 pr-4 text-sm text-ink placeholder:text-ink-muted focus:border-brand focus:outline-none"
        />
      </div>

      {/* Video List */}
      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-line bg-surface px-5 py-12 text-center">
          <p className="text-base font-semibold text-ink">
            {searchQuery.trim() ? 'Không tìm thấy video phù hợp' : activeMeta.emptyHint}
          </p>
          <p className="mt-1.5 text-sm text-ink-secondary">
            Quay video kèm mã vận đơn, ngày giờ và định vị để lưu bằng chứng và gửi nhanh qua Zalo.
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-2.5">
            <button
              type="button"
              onClick={() => onRecordNew('', activeCategory)}
              className="h-11 inline-flex items-center gap-2 rounded-xl bg-brand px-4 text-sm font-semibold text-white hover:bg-brand-hover cursor-pointer"
            >
              <Video className="h-4 w-4" />
              Quay {activeMeta.label.toLowerCase()}
            </button>
            <button
              type="button"
              onClick={onQuickScan}
              className="h-11 inline-flex items-center gap-2 rounded-xl border border-line bg-surface px-4 text-sm font-semibold text-ink hover:bg-surface-muted cursor-pointer"
            >
              <ScanLine className="h-4 w-4 text-brand" />
              Quét mã
            </button>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {filtered.map((parcel) => {
            const thumb = thumbnails[parcel.id];
            const zaloUrl = buildZaloLink(parcel.customerPhone) || 'https://zalo.me/';
            const isConfirming = confirmDeleteId === parcel.id;
            const ext = parcel.videoMimeType.includes('mp4') ? 'mp4' : 'webm';
            const displayFileName = `${parcel.fileName || buildReturnVideoFileName(parcel.trackingCode, parcel.recordedAt)}.${ext}`;

            return (
              <article
                key={parcel.id}
                className="rounded-2xl border border-line bg-surface p-3.5 sm:p-4 flex flex-col gap-3"
              >
                <div className="flex gap-3 flex-1">
                  {/* Thumbnail */}
                  <button
                    type="button"
                    onClick={() =>
                      (parcel.hasLocalVideo || (parcel.photoCount || 0) > 0) &&
                      void handleOpenVideo(parcel)
                    }
                    disabled={!parcel.hasLocalVideo && !(parcel.photoCount && parcel.photoCount > 0)}
                    aria-label={
                      parcel.hasLocalVideo
                        ? `Xem video ${parcel.trackingCode}`
                        : (parcel.photoCount || 0) > 0
                          ? `Xem ảnh ${parcel.trackingCode}`
                          : `Chưa có file video cho ${parcel.trackingCode}`
                    }
                    className="relative h-24 w-20 rounded-xl overflow-hidden bg-canvas border border-line shrink-0 flex items-center justify-center disabled:cursor-default cursor-pointer"
                  >
                    {thumb ? (
                      <img
                        src={thumb}
                        alt={`Ảnh xem trước ${parcel.trackingCode}`}
                        className="h-full w-full object-cover"
                        referrerPolicy="no-referrer"
                      />
                    ) : (
                      <Film className="h-6 w-6 text-ink-muted" />
                    )}
                    {parcel.hasLocalVideo && (
                      <span className="absolute inset-0 flex items-center justify-center bg-black/30 text-white">
                        <Play className="h-5 w-5 fill-white" />
                      </span>
                    )}
                  </button>

                  {/* Essential info — crisp hierarchy, no orphan middots */}
                  <div className="min-w-0 flex-1 space-y-1">
                    <h3 className="font-mono text-base font-bold text-ink truncate tabular-nums">
                      {parcel.trackingCode}
                    </h3>

                    <p className="text-xs font-mono text-ink-secondary tabular-nums">
                      {formatDateTimeVi(parcel.recordedAt)}
                    </p>

                    {parcel.locationLabel && (
                      <p className="text-xs text-ink-secondary flex items-center gap-1 min-w-0">
                        <MapPin className="h-3.5 w-3.5 text-brand shrink-0" />
                        <span className="truncate">{parcel.locationLabel}</span>
                      </p>
                    )}

                    <p
                      className="text-[11px] font-mono text-ink-muted truncate"
                      title={displayFileName}
                    >
                      {[
                        parcel.hasLocalVideo ? formatFileSize(parcel.videoSizeBytes) : '',
                        parcel.hasLocalVideo && parcel.durationSec > 0 ? formatDurationSec(parcel.durationSec) : '',
                        parcel.photoCount && parcel.photoCount > 0 ? `${parcel.photoCount} ảnh kèm` : '',
                        displayFileName,
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </p>

                    {parcel.note && (
                      <p className="text-xs text-ink-muted line-clamp-1">{parcel.note}</p>
                    )}
                  </div>
                </div>

                {/* Action row with clear "Gửi qua Zalo" button on every video */}
                <div className="mt-auto flex items-center justify-between gap-2 pt-2.5 border-t border-line/70">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <a
                      href={zaloUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={(e) => void handleSendViaZalo(e, parcel)}
                      aria-label={`Gửi video ${parcel.trackingCode} qua Zalo`}
                      className="h-9 inline-flex items-center gap-1.5 rounded-lg bg-zalo px-3 text-xs font-semibold text-white hover:opacity-92 whitespace-nowrap cursor-pointer"
                    >
                      <MessageCircle className="h-3.5 w-3.5 shrink-0" />
                      Gửi qua Zalo
                    </a>

                    {(parcel.hasLocalVideo || (parcel.photoCount || 0) > 0) && (
                      <>
                        <button
                          type="button"
                          onClick={() => void handleOpenVideo(parcel)}
                          className="h-9 inline-flex items-center gap-1 rounded-lg bg-brand px-2.5 text-xs font-semibold text-white hover:bg-brand-hover whitespace-nowrap cursor-pointer"
                        >
                          {parcel.hasLocalVideo ? (
                            <>
                              <Play className="h-3.5 w-3.5 fill-white" />
                              Xem
                            </>
                          ) : (
                            <>
                              <Camera className="h-3.5 w-3.5" />
                              Xem ảnh ({parcel.photoCount})
                            </>
                          )}
                        </button>
                        {parcel.hasLocalVideo && (
                          <button
                            type="button"
                            onClick={() => void handleDownloadVideo(parcel)}
                            aria-label={`Tải video ${parcel.trackingCode}`}
                            className="h-9 inline-flex items-center gap-1 rounded-lg border border-line px-2.5 text-xs font-semibold text-ink-secondary hover:text-ink hover:bg-canvas whitespace-nowrap cursor-pointer"
                          >
                            <Download className="h-3.5 w-3.5" />
                            Tải
                          </button>
                        )}
                      </>
                    )}
                  </div>

                  {isConfirming ? (
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          onDelete(parcel);
                          setConfirmDeleteId(null);
                        }}
                        className="h-8 rounded-lg bg-danger px-2.5 text-xs font-semibold text-white cursor-pointer"
                      >
                        Xóa
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="h-8 rounded-lg px-2 text-xs text-ink-secondary hover:bg-surface-muted cursor-pointer"
                      >
                        Hủy
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(parcel.id)}
                      aria-label={`Xóa video ${parcel.trackingCode}`}
                      className="flex h-9 w-9 items-center justify-center rounded-lg text-ink-muted hover:bg-danger-soft hover:text-danger shrink-0 cursor-pointer"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Video Player Modal */}
      {playingParcel && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="video-player-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) closePlayer();
          }}
        >
          <div className="w-full max-w-xl rounded-3xl bg-surface p-5 border border-line shadow-xl">
            <div className="flex items-center justify-between gap-3 mb-3">
              <div className="min-w-0">
                <h2 id="video-player-title" className="font-mono text-base font-bold text-ink truncate">
                  {playingParcel.trackingCode}
                </h2>
                <p className="text-xs text-ink-secondary">
                  {RETURN_VIDEO_CATEGORY_LABELS[resolveReturnVideoCategory(playingParcel)]} · {formatDateTimeVi(playingParcel.recordedAt)}
                </p>
                {playingParcel.locationLabel && (
                  <p className="mt-0.5 text-[11px] text-ink-secondary flex items-center gap-1">
                    <MapPin className="h-3 w-3 text-brand shrink-0" />
                    <span className="truncate">{playingParcel.locationLabel}</span>
                  </p>
                )}
                <p className="mt-0.5 font-mono text-[11px] text-ink-muted truncate">
                  {playingParcel.fileName ||
                    buildReturnVideoFileName(playingParcel.trackingCode, playingParcel.recordedAt)}
                  .{playingParcel.videoMimeType.includes('mp4') ? 'mp4' : 'webm'}
                </p>
              </div>
              <button
                type="button"
                onClick={closePlayer}
                aria-label="Đóng trình phát video"
                className="flex h-10 w-10 items-center justify-center rounded-full text-ink-secondary hover:bg-surface-muted hover:text-ink shrink-0 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {loadingVideo ? (
              <div className="h-64 rounded-2xl bg-canvas flex items-center justify-center text-sm text-ink-secondary">
                Đang tải video &amp; ảnh từ máy...
              </div>
            ) : (
              <div className="space-y-3">
                {playingUrl ? (
                  <video
                    src={playingUrl}
                    controls
                    autoPlay
                    playsInline
                    className="w-full max-h-[55vh] rounded-2xl bg-black"
                  />
                ) : playingPhotos.length === 0 ? (
                  <div className="h-48 rounded-2xl bg-canvas flex items-center justify-center p-4 text-center text-sm text-ink-secondary">
                    Không tìm thấy file video gốc trên thiết bị này.
                  </div>
                ) : null}

                {playingPhotos.length > 0 && (
                  <div className="rounded-2xl border border-line bg-canvas p-3 space-y-2">
                    <p className="text-xs font-semibold text-ink-secondary">
                      Ảnh chụp kèm đơn ({playingPhotos.length})
                    </p>
                    <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
                      {playingPhotos.map((photo, idx) => (
                        <div key={photo.id} className="relative rounded-xl overflow-hidden border border-line bg-surface aspect-square">
                          <button
                            type="button"
                            onClick={() => setZoomPhoto(photo)}
                            aria-label={`Xem phóng to ảnh ${idx + 1}`}
                            className="h-full w-full cursor-pointer"
                          >
                            <img
                              src={photo.dataUrl}
                              alt={`Ảnh ${idx + 1} của đơn ${playingParcel.trackingCode}`}
                              className="h-full w-full object-cover"
                            />
                          </button>
                          <button
                            type="button"
                            onClick={() => downloadDataUrl(photo.dataUrl, photo.fileName)}
                            aria-label={`Tải ảnh ${idx + 1}`}
                            className="absolute bottom-1 right-1 flex h-7 w-7 items-center justify-center rounded-lg bg-ink/80 text-white hover:bg-brand cursor-pointer"
                          >
                            <Download className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            <div className="mt-4 flex flex-wrap items-center justify-end gap-2">
              <a
                href={buildZaloLink(playingParcel.customerPhone) || 'https://zalo.me/'}
                target="_blank"
                rel="noopener noreferrer"
                onClick={(e) => void handleSendViaZalo(e, playingParcel)}
                className="h-10 inline-flex items-center gap-1.5 rounded-xl bg-zalo px-4 text-xs font-semibold text-white hover:opacity-92 cursor-pointer"
              >
                <MessageCircle className="h-4 w-4" />
                Gửi qua Zalo
              </a>
              {playingUrl && (
                <button
                  type="button"
                  onClick={() => void handleDownloadVideo(playingParcel)}
                  className="h-10 inline-flex items-center gap-1.5 rounded-xl bg-brand px-4 text-xs font-semibold text-white hover:bg-brand-hover cursor-pointer"
                >
                  <Download className="h-4 w-4" />
                  Tải video
                </button>
              )}
              <button
                type="button"
                onClick={closePlayer}
                className="h-10 rounded-xl border border-line px-4 text-xs font-semibold text-ink hover:bg-surface-muted cursor-pointer"
              >
                Đóng
              </button>
            </div>
          </div>
        </div>
      )}

      {zoomPhoto && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/80 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label="Xem ảnh phóng to"
          onClick={() => setZoomPhoto(null)}
        >
          <div className="relative max-w-2xl w-full space-y-2" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              onClick={() => setZoomPhoto(null)}
              aria-label="Đóng ảnh phóng to"
              className="absolute right-2 top-2 flex h-10 w-10 items-center justify-center rounded-full bg-black/60 text-white hover:bg-black/80 cursor-pointer"
            >
              <X className="h-5 w-5" />
            </button>
            <img
              src={zoomPhoto.dataUrl}
              alt={zoomPhoto.fileName}
              className="w-full max-h-[78vh] rounded-2xl object-contain bg-black"
            />
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => downloadDataUrl(zoomPhoto.dataUrl, zoomPhoto.fileName)}
                className="h-10 inline-flex items-center gap-1.5 rounded-xl bg-brand px-4 text-xs font-semibold text-white hover:bg-brand-hover cursor-pointer"
              >
                <Download className="h-4 w-4" />
                Tải ảnh này
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

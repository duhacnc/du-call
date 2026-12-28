import {
  LUNAR_MONTH_NAMES,
  type DayDetailInfo,
  type UpcomingHolidayItem,
} from './vietnameseLunar';
import type { VietnamLandscape } from './vietnamLandscapes';

export type WidgetPreset = 'icon_1x1' | 'widget_2x2' | 'widget_4x2' | 'widget_4x4';
export type WidgetBackdropMode = 'scenic' | 'crimson' | 'paper' | 'lacquer';

export interface WidgetExportConfig {
  preset: WidgetPreset;
  backdropMode: WidgetBackdropMode;
  showLunar: boolean;
  showHolidayCountdown: boolean;
  showHoangDao: boolean;
  goldFrame: boolean;
}

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function roundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawCoverImage(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  x: number,
  y: number,
  w: number,
  h: number,
  zoom = 1,
) {
  const scale = Math.max(w / img.width, h / img.height) * zoom;
  const dw = img.width * scale;
  const dh = img.height * scale;
  const dx = x + (w - dw) / 2;
  const dy = y + (h - dh) / 2;
  ctx.drawImage(img, dx, dy, dw, dh);
}

/**
 * Generates crisp Retina PNG files for Home Screen App Icons (512x512)
 * and Calendar Widgets (2x2, 4x2, 4x4) ready for iOS/Android/Desktop utility widgets.
 */
export async function exportWidgetOrIconPng(
  detail: DayDetailInfo,
  landscape: VietnamLandscape,
  nextDayOff: UpcomingHolidayItem | null,
  config: WidgetExportConfig,
): Promise<void> {
  const dims: Record<WidgetPreset, { w: number; h: number; radius: number; slug: string }> = {
    icon_1x1: { w: 512, h: 512, radius: 112, slug: 'icon-lich-viet' },
    widget_2x2: { w: 720, h: 720, radius: 72, slug: 'widget-2x2-lich-viet' },
    widget_4x2: { w: 1440, h: 720, radius: 72, slug: 'widget-4x2-lich-viet' },
    widget_4x4: { w: 1080, h: 1080, radius: 72, slug: 'widget-4x4-lich-viet' },
  };

  const { w, h, radius, slug } = dims[config.preset];
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const isRed = detail.weekdayIndex === 0 || detail.holidays.some((item) => item.isMajor || item.isDayOff);
  const img = config.backdropMode === 'scenic' ? await loadImage(landscape.src) : null;

  ctx.save();
  roundedRectPath(ctx, 0, 0, w, h, radius);
  ctx.clip();

  // Background Fill
  if (config.backdropMode === 'scenic' && img) {
    drawCoverImage(ctx, img, 0, 0, w, h, landscape.zoom ?? 1.04);
    const scrim = ctx.createLinearGradient(0, 0, 0, h);
    scrim.addColorStop(0, 'rgba(20, 14, 11, 0.56)');
    scrim.addColorStop(0.45, 'rgba(20, 14, 11, 0.36)');
    scrim.addColorStop(1, 'rgba(18, 12, 9, 0.84)');
    ctx.fillStyle = scrim;
    ctx.fillRect(0, 0, w, h);
  } else if (config.backdropMode === 'crimson') {
    const grad = ctx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, '#991B1B');
    grad.addColorStop(1, '#5B1111');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
  } else if (config.backdropMode === 'lacquer') {
    const grad = ctx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, '#221C18');
    grad.addColorStop(1, '#120F0D');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
  } else {
    ctx.fillStyle = '#F9F6F0';
    ctx.fillRect(0, 0, w, h);
  }

  const isLightSurface = config.backdropMode === 'paper';
  const primaryText = isLightSurface ? '#1C1917' : '#FFFFFF';
  const secondaryText = isLightSurface ? '#57534E' : 'rgba(255, 248, 235, 0.88)';
  const accentText = isLightSurface ? '#B91C1C' : '#FDE68A';

  if (config.preset === 'icon_1x1') {
    // Classic Vietnamese Lịch Bloc Icon (Crimson spine + brass rivets + big Solar & Lunar date)
    ctx.fillStyle = '#B91C1C';
    ctx.fillRect(0, 0, w, 136);

    // Gold hairline under top bar
    ctx.fillStyle = '#F59E0B';
    ctx.fillRect(0, 132, w, 5);

    // Brass rivets
    ctx.fillStyle = '#FDE68A';
    ctx.beginPath();
    ctx.arc(82, 68, 12, 0, Math.PI * 2);
    ctx.arc(w - 82, 68, 12, 0, Math.PI * 2);
    ctx.fill();

    // Month header
    ctx.fillStyle = '#FFFBEB';
    ctx.font = '700 34px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`THÁNG ${detail.solar.month}`, w / 2, 70);

    // Big day number
    ctx.fillStyle = isLightSurface ? (isRed ? '#B91C1C' : '#1C1917') : '#FFFFFF';
    ctx.font = '700 218px "Playfair Display", Georgia, serif';
    ctx.fillText(String(detail.solar.day), w / 2, 286);

    // Weekday & Lunar date bottom strip
    ctx.fillStyle = accentText;
    ctx.font = '700 30px "Plus Jakarta Sans", sans-serif';
    const subLine = config.showLunar
      ? `${detail.weekdayName} · ${detail.lunar.day}/${detail.lunar.month} ÂL`
      : detail.weekdayName;
    ctx.fillText(subLine, w / 2, 434);
  } else if (config.preset === 'widget_2x2') {
    // Top crimson bloc binding
    ctx.fillStyle = 'rgba(153, 27, 27, 0.92)';
    ctx.fillRect(0, 0, w, 118);

    ctx.fillStyle = '#FDE68A';
    ctx.beginPath();
    ctx.arc(64, 59, 9, 0, Math.PI * 2);
    ctx.arc(w - 64, 59, 9, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#FFFBEB';
    ctx.font = '700 28px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`THÁNG ${detail.solar.month} · ${detail.solar.year}`, w / 2, 60);

    ctx.fillStyle = isLightSurface ? (isRed ? '#B91C1C' : '#57534E') : '#FDE68A';
    ctx.font = '700 32px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(detail.weekdayName.toUpperCase(), w / 2, 184);

    ctx.fillStyle = isLightSurface ? (isRed ? '#B91C1C' : '#1C1917') : '#FFFFFF';
    ctx.font = '700 240px "Playfair Display", Georgia, serif';
    ctx.fillText(String(detail.solar.day), w / 2, 355);

    if (config.showLunar) {
      ctx.fillStyle = primaryText;
      ctx.font = '700 36px "Playfair Display", Georgia, serif';
      ctx.fillText(
        `Âm lịch: ${detail.lunar.day} ${LUNAR_MONTH_NAMES[detail.lunar.month]}`,
        w / 2,
        542,
      );
      ctx.fillStyle = secondaryText;
      ctx.font = '500 26px "Plus Jakarta Sans", sans-serif';
      ctx.fillText(`Ngày ${detail.dayCanChi} · ${detail.dayStatus === 'hoang_dao' ? 'Hoàng Đạo' : 'Hắc Đạo'}`, w / 2, 592);
    }

    if (config.showHolidayCountdown && nextDayOff) {
      ctx.fillStyle = accentText;
      ctx.font = '600 24px "Plus Jakarta Sans", sans-serif';
      const label =
        nextDayOff.daysRemaining === 0
          ? `Hôm nay: ${nextDayOff.name}`
          : `${nextDayOff.name}: còn ${nextDayOff.daysRemaining} ngày`;
      ctx.fillText(label, w / 2, 654);
    }
  } else if (config.preset === 'widget_4x2') {
    // Left crimson binding edge + Wide Horizontal Layout
    ctx.fillStyle = 'rgba(153, 27, 27, 0.92)';
    ctx.fillRect(0, 0, w, 92);

    ctx.fillStyle = '#FDE68A';
    ctx.beginPath();
    ctx.arc(54, 46, 8, 0, Math.PI * 2);
    ctx.arc(w - 54, 46, 8, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#FFFBEB';
    ctx.font = '700 26px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(`LỊCH VIỆT · THÁNG ${detail.solar.month}/${detail.solar.year}`, 92, 46);
    ctx.textAlign = 'right';
    ctx.fillText(
      config.backdropMode === 'scenic' ? landscape.name : `Năm ${detail.yearCanChi}`,
      w - 92,
      46,
    );

    // Left Solar block
    ctx.textAlign = 'center';
    ctx.fillStyle = isLightSurface ? (isRed ? '#B91C1C' : '#57534E') : '#FDE68A';
    ctx.font = '700 32px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(detail.weekdayName.toUpperCase(), 290, 210);

    ctx.fillStyle = isLightSurface ? (isRed ? '#B91C1C' : '#1C1917') : '#FFFFFF';
    ctx.font = '700 280px "Playfair Display", Georgia, serif';
    ctx.fillText(String(detail.solar.day), 290, 415);

    ctx.fillStyle = secondaryText;
    ctx.font = '600 26px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(
      detail.dayStatus === 'hoang_dao' ? `Hoàng Đạo · ${detail.truc.name}` : `Hắc Đạo · ${detail.truc.name}`,
      290,
      610,
    );

    // Vertical divider
    ctx.strokeStyle = isLightSurface ? 'rgba(28, 25, 23, 0.16)' : 'rgba(255, 255, 255, 0.25)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(560, 155);
    ctx.lineTo(560, h - 75);
    ctx.stroke();

    // Right column details
    const rx = 620;
    ctx.textAlign = 'left';
    let cy = 205;

    if (config.showLunar) {
      ctx.fillStyle = accentText;
      ctx.font = '700 24px "Plus Jakarta Sans", sans-serif';
      ctx.fillText('ÂM LỊCH VIỆT NAM', rx, cy);
      cy += 56;

      ctx.fillStyle = primaryText;
      ctx.font = '700 54px "Playfair Display", Georgia, serif';
      ctx.fillText(
        `Ngày ${detail.lunar.day} ${LUNAR_MONTH_NAMES[detail.lunar.month]}${detail.lunar.leap ? ' (Nhuận)' : ''}`,
        rx,
        cy,
      );
      cy += 52;

      ctx.fillStyle = secondaryText;
      ctx.font = '500 28px "Plus Jakarta Sans", sans-serif';
      ctx.fillText(
        `Ngày ${detail.dayCanChi} · Tháng ${detail.monthCanChi} · Năm ${detail.yearCanChi}`,
        rx,
        cy,
      );
      cy += 64;
    }

    if (config.showHoangDao) {
      ctx.fillStyle = accentText;
      ctx.font = '700 24px "Plus Jakarta Sans", sans-serif';
      ctx.fillText('GIỜ HOÀNG ĐẠO TRONG NGÀY', rx, cy);
      cy += 42;

      ctx.fillStyle = primaryText;
      ctx.font = '600 26px "Plus Jakarta Sans", sans-serif';
      const hrs = detail.hoangDaoHours.map((item) => `${item.chi} (${item.startHour}-${item.endHour}h)`).join(' · ');
      ctx.fillText(hrs, rx, cy);
      cy += 62;
    }

    if (config.showHolidayCountdown && nextDayOff) {
      ctx.fillStyle = isLightSurface ? 'rgba(185, 28, 28, 0.09)' : 'rgba(255, 255, 255, 0.14)';
      roundedRectPath(ctx, rx, cy - 28, w - rx - 72, 74, 18);
      ctx.fill();

      ctx.fillStyle = accentText;
      ctx.font = '700 26px "Plus Jakarta Sans", sans-serif';
      const msg =
        nextDayOff.daysRemaining === 0
          ? `Nghỉ lễ hôm nay: ${nextDayOff.name}`
          : `Nhắc ngày nghỉ lễ: ${nextDayOff.name} (${nextDayOff.solar.day}/${nextDayOff.solar.month}) — còn ${nextDayOff.daysRemaining} ngày`;
      ctx.fillText(msg, rx + 24, cy + 10);
    }
  } else {
    // 4x4 Full Lịch Bloc Square Widget (1080x1080)
    ctx.fillStyle = 'rgba(153, 27, 27, 0.94)';
    ctx.fillRect(0, 0, w, 126);

    ctx.fillStyle = '#FDE68A';
    ctx.beginPath();
    ctx.arc(82, 63, 11, 0, Math.PI * 2);
    ctx.arc(w - 82, 63, 11, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#FFFBEB';
    ctx.font = '700 32px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`THÁNG ${detail.solar.month} NĂM ${detail.solar.year} · ${detail.yearCanChi.toUpperCase()}`, w / 2, 63);

    ctx.fillStyle = isLightSurface ? (isRed ? '#B91C1C' : '#57534E') : '#FDE68A';
    ctx.font = '700 40px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(detail.weekdayName.toUpperCase(), w / 2, 214);

    ctx.fillStyle = isLightSurface ? (isRed ? '#B91C1C' : '#1C1917') : '#FFFFFF';
    ctx.font = '700 320px "Playfair Display", Georgia, serif';
    ctx.fillText(String(detail.solar.day), w / 2, 430);

    if (config.showLunar) {
      ctx.fillStyle = primaryText;
      ctx.font = '700 48px "Playfair Display", Georgia, serif';
      ctx.fillText(
        `Âm lịch: Ngày ${detail.lunar.day} ${LUNAR_MONTH_NAMES[detail.lunar.month]}${detail.lunar.leap ? ' (Nhuận)' : ''}`,
        w / 2,
        660,
      );
      ctx.fillStyle = secondaryText;
      ctx.font = '500 30px "Plus Jakarta Sans", sans-serif';
      ctx.fillText(`Ngày ${detail.dayCanChi} (${detail.dayNapAm}) · Tiết ${detail.solarTerm}`, w / 2, 720);
    }

    if (config.showHoangDao) {
      ctx.fillStyle = accentText;
      ctx.font = '600 26px "Plus Jakarta Sans", sans-serif';
      const hrs = detail.hoangDaoHours.map((item) => `${item.chi} (${item.startHour}-${item.endHour}h)`).join(' · ');
      ctx.fillText(`Giờ Hoàng Đạo: ${hrs}`, w / 2, 795);
    }

    if (config.showHolidayCountdown && nextDayOff) {
      ctx.fillStyle = isLightSurface ? 'rgba(185, 28, 28, 0.1)' : 'rgba(0, 0, 0, 0.36)';
      roundedRectPath(ctx, 84, 855, w - 168, 86, 22);
      ctx.fill();

      ctx.fillStyle = accentText;
      ctx.font = '700 28px "Plus Jakarta Sans", sans-serif';
      const label =
        nextDayOff.daysRemaining === 0
          ? `Hôm nay là ngày lễ: ${nextDayOff.name}`
          : `Nhắc ngày nghỉ lễ: ${nextDayOff.name} (${nextDayOff.solar.day}/${nextDayOff.solar.month}) — còn ${nextDayOff.daysRemaining} ngày`;
      ctx.fillText(label, w / 2, 899);
    }

    ctx.fillStyle = secondaryText;
    ctx.font = 'italic 500 26px "Playfair Display", Georgia, serif';
    ctx.fillText(`“${detail.quote.text}”`, w / 2, 1005);
  }

  // Optional gold traditional frame
  if (config.goldFrame) {
    ctx.strokeStyle = 'rgba(245, 198, 92, 0.65)';
    ctx.lineWidth = config.preset === 'icon_1x1' ? 10 : 6;
    roundedRectPath(ctx, 14, 14, w - 28, h - 28, Math.max(18, radius - 14));
    ctx.stroke();
  }

  ctx.restore();

  canvas.toBlob((blob) => {
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${slug}-${String(detail.solar.day).padStart(2, '0')}-${String(detail.solar.month).padStart(2, '0')}-${detail.solar.year}.png`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }, 'image/png');
}

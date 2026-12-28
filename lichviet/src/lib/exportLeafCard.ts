import { LUNAR_MONTH_NAMES, type DayDetailInfo } from './vietnameseLunar';
import type { BlocBackdropStyle, VietnamLandscape } from './vietnamLandscapes';

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function wrapLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
): string[] {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let current = '';
  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines;
}

function drawCover(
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
 * Renders a high-resolution 1080x1350 authentic Vietnamese Lịch Bloc Quyển PNG leaf
 * with crimson-gold top binding bar, brass rivets, scenic Vietnam landscape,
 * Solar/Lunar dates, holidays, Hoàng Đạo hours, and Ca Dao quote.
 */
export async function exportDailyLeafPng(
  detail: DayDetailInfo,
  landscape: VietnamLandscape,
  style: BlocBackdropStyle = 'full_scenic',
): Promise<void> {
  const width = 1080;
  const height = 1350;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const img = await loadImage(landscape.src);
  const isFullScenic = style === 'full_scenic';
  const isRed =
    detail.weekdayIndex === 0 || detail.holidays.some((h) => h.isMajor || h.isDayOff);

  // 1. Base Background
  if (isFullScenic && img) {
    drawCover(ctx, img, 0, 118, width, height - 118, landscape.zoom ?? 1.04);
    const scrim = ctx.createLinearGradient(0, 118, 0, height);
    scrim.addColorStop(0, 'rgba(20, 14, 11, 0.54)');
    scrim.addColorStop(0.42, 'rgba(20, 14, 11, 0.34)');
    scrim.addColorStop(0.74, 'rgba(18, 12, 9, 0.72)');
    scrim.addColorStop(1, 'rgba(18, 12, 9, 0.88)');
    ctx.fillStyle = scrim;
    ctx.fillRect(0, 118, width, height - 118);
  } else {
    ctx.fillStyle = '#F9F6F0';
    ctx.fillRect(0, 0, width, height);

    // Panoramic scenic top artwork
    const artY = 128;
    const artH = 360;
    ctx.save();
    ctx.beginPath();
    ctx.rect(36, artY, width - 72, artH);
    ctx.clip();
    if (img) {
      drawCover(ctx, img, 36, artY, width - 72, artH, landscape.zoom ?? 1.04);
    } else {
      ctx.fillStyle = '#3D2F27';
      ctx.fillRect(36, artY, width - 72, artH);
    }
    const artScrim = ctx.createLinearGradient(0, artY, 0, artY + artH);
    artScrim.addColorStop(0, 'rgba(18, 14, 11, 0.25)');
    artScrim.addColorStop(1, 'rgba(18, 14, 11, 0.78)');
    ctx.fillStyle = artScrim;
    ctx.fillRect(36, artY, width - 72, artH);
    ctx.restore();

    // Caption over top art
    ctx.fillStyle = '#FFFBEB';
    ctx.font = '600 24px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`${landscape.name} · ${landscape.location}`, 64, artY + artH - 28);
  }

  // 2. Top Lacquered Crimson Lịch Bloc Spine & Brass Rivets
  const spineGrad = ctx.createLinearGradient(0, 0, width, 118);
  spineGrad.addColorStop(0, '#991B1B');
  spineGrad.addColorStop(0.5, '#B91C1C');
  spineGrad.addColorStop(1, '#7F1D1D');
  ctx.fillStyle = spineGrad;
  ctx.fillRect(0, 0, width, 118);

  // Gold bar under spine
  ctx.fillStyle = '#EAB308';
  ctx.fillRect(0, 114, width, 5);

  // Brass rivets
  for (const rx of [96, width - 96]) {
    ctx.fillStyle = '#FDE68A';
    ctx.beginPath();
    ctx.arc(rx, 59, 14, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#92400E';
    ctx.lineWidth = 3;
    ctx.stroke();
  }

  ctx.fillStyle = '#FFFBEB';
  ctx.font = '700 28px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(
    `LỊCH BLOC VIỆT NAM · NĂM ${detail.yearCanChi.toUpperCase()} (${detail.lunar.year})`,
    width / 2,
    68,
  );

  // Perforation dots right below spine
  ctx.fillStyle = isFullScenic ? 'rgba(255, 255, 255, 0.4)' : 'rgba(28, 25, 23, 0.25)';
  for (let px = 28; px < width - 20; px += 22) {
    ctx.beginPath();
    ctx.arc(px, 132, 2.5, 0, Math.PI * 2);
    ctx.fill();
  }

  const fgPrimary = isFullScenic ? '#FFFFFF' : '#1C1917';
  const fgMuted = isFullScenic ? 'rgba(255, 248, 235, 0.86)' : '#6B6258';
  const fgRed = isFullScenic ? '#FCA5A5' : '#B91C1C';
  const fgGold = isFullScenic ? '#FDE68A' : '#A16207';
  const ruleColor = isFullScenic ? 'rgba(255, 255, 255, 0.26)' : '#DFD6C3';

  // Inner decorative bloc border
  ctx.strokeStyle = ruleColor;
  ctx.lineWidth = 2;
  ctx.strokeRect(36, 148, width - 72, height - 184);

  const headerY = isFullScenic ? 212 : 548;

  // 3. Solar Month / Location / Solar Term Row
  ctx.fillStyle = fgPrimary;
  ctx.font = '700 32px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(`THÁNG ${detail.solar.month} / ${detail.solar.year}`, 76, headerY);

  ctx.textAlign = 'right';
  ctx.fillStyle = fgGold;
  ctx.font = '600 26px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(`Tiết ${detail.solarTerm} · ${landscape.name}`, width - 76, headerY);

  // 4. Giant Monumental Bloc Solar Day Numeral
  const weekdayY = isFullScenic ? 320 : 624;
  ctx.textAlign = 'center';
  ctx.fillStyle = isRed ? (isFullScenic ? '#FDE68A' : '#B91C1C') : fgMuted;
  ctx.font = '700 36px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(detail.weekdayName.toUpperCase(), width / 2, weekdayY);

  const numY = isFullScenic ? 610 : 842;
  ctx.fillStyle = isRed ? (isFullScenic ? '#FFFFFF' : '#B91C1C') : fgPrimary;
  ctx.font = `700 ${isFullScenic ? 300 : 235}px "Playfair Display", Georgia, serif`;
  ctx.fillText(String(detail.solar.day), width / 2, numY);

  // Hoàng Đạo & Trực status line
  const statusY = isFullScenic ? 678 : 898;
  ctx.fillStyle = detail.dayStatus === 'hoang_dao' ? fgGold : fgMuted;
  ctx.font = '600 28px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(
    `${detail.dayStatus === 'hoang_dao' ? 'Ngày Hoàng Đạo' : 'Ngày Hắc Đạo'} · Sao ${detail.dayStarName} · ${detail.truc.name}`,
    width / 2,
    statusY,
  );

  // 5. Traditional Framed Lunar Seal Panel
  const boxY = isFullScenic ? 730 : 936;
  const boxH = 165;
  ctx.fillStyle = isFullScenic ? 'rgba(20, 14, 11, 0.56)' : 'rgba(185, 28, 28, 0.05)';
  ctx.fillRect(88, boxY, width - 176, boxH);
  ctx.strokeStyle = isFullScenic ? 'rgba(253, 230, 138, 0.5)' : '#D6C7A9';
  ctx.lineWidth = 2;
  ctx.strokeRect(88, boxY, width - 176, boxH);

  ctx.fillStyle = isFullScenic ? '#FDE68A' : '#B91C1C';
  ctx.font = '700 44px "Playfair Display", Georgia, serif';
  ctx.fillText(
    `Âm lịch: Ngày ${detail.lunar.day} ${LUNAR_MONTH_NAMES[detail.lunar.month]}${detail.lunar.leap ? ' (Nhuận)' : ''}`,
    width / 2,
    boxY + 66,
  );

  ctx.fillStyle = fgPrimary;
  ctx.font = '500 26px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(
    `Ngày ${detail.dayCanChi} (${detail.dayNapAm}) · Tháng ${detail.monthCanChi} · ${detail.lunarMonthLength === 30 ? 'Tháng đủ' : 'Tháng thiếu'}`,
    width / 2,
    boxY + 122,
  );

  // 6. Auspicious Hours & Holidays
  let nextY = boxY + boxH + 54;
  ctx.fillStyle = fgMuted;
  ctx.font = '500 23px "Plus Jakarta Sans", sans-serif';
  const hrs = detail.hoangDaoHours
    .map((h) => `${h.chi} (${h.startHour}-${h.endHour}h)`)
    .join(' · ');
  ctx.fillText(`Giờ Hoàng Đạo: ${hrs}`, width / 2, nextY);
  nextY += 48;

  if (detail.holidays.length > 0) {
    const h = detail.holidays[0];
    ctx.fillStyle = h.isDayOff ? (isFullScenic ? '#FDE68A' : '#B91C1C') : fgRed;
    ctx.font = '700 28px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(
      h.isDayOff ? `NGHỈ LỄ VIỆT NAM: ${h.name}` : h.name,
      width / 2,
      nextY,
    );
    nextY += 48;
  }

  // 7. Ca Dao Quote
  ctx.strokeStyle = ruleColor;
  ctx.beginPath();
  ctx.moveTo(220, nextY - 8);
  ctx.lineTo(width - 220, nextY - 8);
  ctx.stroke();

  const quoteY = nextY + 42;
  ctx.fillStyle = fgPrimary;
  ctx.font = 'italic 500 31px "Playfair Display", Georgia, serif';
  const lines = wrapLines(ctx, `“${detail.quote.text}”`, width - 190);
  lines.slice(0, 2).forEach((line, idx) => {
    ctx.fillText(line, width / 2, quoteY + idx * 42);
  });

  ctx.fillStyle = fgMuted;
  ctx.font = '500 22px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(`— ${detail.quote.author}`, width / 2, quoteY + Math.min(lines.length, 2) * 42 + 8);

  // Footer credit
  ctx.fillStyle = fgMuted;
  ctx.font = '500 20px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(
    `Lịch Việt · ${landscape.name} (${landscape.location})`,
    width / 2,
    height - 54,
  );

  canvas.toBlob((blob) => {
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `lich-bloc-viet-${String(detail.solar.day).padStart(2, '0')}-${String(detail.solar.month).padStart(2, '0')}-${detail.solar.year}.png`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }, 'image/png');
}

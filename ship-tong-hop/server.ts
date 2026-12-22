import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import { execFile } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

// Simple in-memory rate limiter for OCR route (per IP, 60 requests / minute for live auto-scan)
const ocrHits = new Map<string, number[]>();
function isRateLimited(ip: string): boolean {
  const now = Date.now();
  const windowMs = 60_000;
  const recent = (ocrHits.get(ip) || []).filter((ts) => now - ts < windowMs);
  if (recent.length >= 60) {
    ocrHits.set(ip, recent);
    return true;
  }
  recent.push(now);
  ocrHits.set(ip, recent);
  return false;
}

const zipHits = new Map<string, number[]>();
function isZipRateLimited(ip: string): boolean {
  const now = Date.now();
  const windowMs = 60_000;
  const recent = (zipHits.get(ip) || []).filter((ts) => now - ts < windowMs);
  if (recent.length >= 6) {
    zipHits.set(ip, recent);
    return true;
  }
  recent.push(now);
  zipHits.set(ip, recent);
  return false;
}

let cachedGeminiClient: GoogleGenAI | null = null;
let cachedGeminiKey = '';
function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return null;
  if (cachedGeminiClient && cachedGeminiKey === apiKey) {
    return cachedGeminiClient;
  }
  cachedGeminiKey = apiKey;
  cachedGeminiClient = new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
  return cachedGeminiClient;
}

function sanitizeTrackingCandidate(raw: string): string {
  return raw
    .trim()
    .split(/[\r\n\t]+/)[0]
    .replace(/\s+/g, '')
    .toUpperCase()
    .replace(/[^A-Z0-9._-]/g, '')
    .slice(0, 60);
}

const ALLOWED_IMAGE_MIMES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
]);

async function startServer() {
  const app = express();
  app.set('trust proxy', true);
  app.use(express.json({ limit: '8mb' }));

  // Server-side handwritten / printed tracking code OCR using Gemini Vision (Interactions API)
  app.post('/api/ocr-tracking', async (req: Request, res: Response) => {
    const clientIp = req.ip || 'unknown';
    if (isRateLimited(clientIp)) {
      res.status(429).json({
        error: 'Bạn thao tác hơi nhanh. Vui lòng thử lại sau vài giây.',
      });
      return;
    }

    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error:
          'Chưa cấu hình dịch vụ nhận diện chữ viết tay. Vui lòng kiểm tra khóa API trong Settings > Secrets.',
      });
      return;
    }

    const body = req.body as { imageBase64?: unknown; mimeType?: unknown };
    const rawBase64 = typeof body.imageBase64 === 'string' ? body.imageBase64.trim() : '';
    const mimeType =
      typeof body.mimeType === 'string' && ALLOWED_IMAGE_MIMES.has(body.mimeType.toLowerCase())
        ? body.mimeType.toLowerCase() === 'image/jpg'
          ? 'image/jpeg'
          : body.mimeType.toLowerCase()
        : 'image/jpeg';

    if (!rawBase64 || rawBase64.length > 7_000_000) {
      res.status(400).json({ error: 'Ảnh không hợp lệ hoặc dung lượng quá lớn (tối đa 5MB).' });
      return;
    }

    // Strip optional data URL prefix if sent
    const base64Data = rawBase64.includes(',')
      ? rawBase64.slice(rawBase64.indexOf(',') + 1)
      : rawBase64;

    if (!/^[A-Za-z0-9+/=\s]+$/.test(base64Data)) {
      res.status(400).json({ error: 'Định dạng dữ liệu ảnh không hợp lệ.' });
      return;
    }

    try {
      const interaction = await ai.interactions.create({
        model: 'gemini-3.5-flash-lite',
        store: false,
        generation_config: {
          thinking_level: 'minimal',
        },
        system_instruction: [
          'Nhiệm vụ: đọc NHANH và CHÍNH XÁC mã đơn hàng viết tay bằng bút mực (bi xanh/đen/đỏ, bút lông, bút gel) trên hàng hóa hoặc phiếu gửi tại Việt Nam.',
          'Mã là MỘT DÃY LIỀN không khoảng trắng gồm: CHỈ CHỮ SỐ (VD: 8421059921, 56201849, 10293), HOẶC CẢ CHỮ LẪN SỐ (VD: JT88241092, SPXVN05922410, DH092, A12B34, G84K9), HOẶC CHỈ CHỮ CÁI (>=3 ký tự).',
          'Phân biệt kỹ nét bút mực: 0/O, 1/I/l/7 (7 VN thường có gạch ngang), 2/Z, 5/S, 6/G/b, 8/B, 4/A/9, U/V. Ghi cách đọc thay thế vào "alternatives" nếu dễ nhầm.',
          'Ưu tiên mã viết tay; nếu không có chữ viết tay thì đọc mã in cạnh mã vạch/QR. Bỏ qua SĐT VN (10 số bắt đầu 09/03/07/08/05 trừ khi ghi rõ là mã đơn), tiền (50k, COD), ngày tháng. Viết hoa, bỏ khoảng trắng thừa, trả mảng rỗng nếu không thấy mã rõ.',
        ].join(' '),
        input: [
          {
            type: 'image',
            mime_type: mimeType,
            data: base64Data.replace(/\s+/g, ''),
          },
          {
            type: 'text',
            text: 'Đọc ngay mã đơn hàng liền mạch (dãy số hoặc chữ+số viết tay/in) trong khung ảnh.',
          },
        ],
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              codes: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    code: {
                      type: 'string',
                      description: 'Mã đơn hàng viết hoa, liền mạch không khoảng trắng (tối thiểu 3 ký tự).',
                    },
                    source: {
                      type: 'string',
                      enum: ['handwritten', 'printed', 'barcode', 'qr'],
                      description: 'Nguồn gốc mã đọc được.',
                    },
                    confidence: {
                      type: 'string',
                      enum: ['high', 'medium', 'low'],
                      description: 'Độ chắc chắn của nét chữ đọc được.',
                    },
                    alternatives: {
                      type: 'array',
                      items: { type: 'string' },
                      description: 'Tối đa 2 phương án đọc thay thế nếu nét mực dễ nhầm (VD: O vs 0, S vs 5).',
                    },
                  },
                  required: ['code', 'source', 'confidence'],
                },
              },
            },
            required: ['codes'],
          },
        },
      });

      const rawText = interaction.output_text?.trim() || '{"codes":[]}';
      let parsed: {
        codes?: Array<{
          code?: string;
          source?: string;
          confidence?: string;
          alternatives?: unknown;
        }>;
      } = {};
      try {
        parsed = JSON.parse(rawText);
      } catch {
        parsed = {};
      }

      const confWeight = (c?: string) => (c === 'high' ? 3 : c === 'medium' ? 2 : 1);
      const srcWeight = (s?: string) => (s === 'handwritten' ? 2 : 1);
      const ordered = [...(parsed.codes || [])].sort(
        (a, b) =>
          confWeight(b.confidence) * 10 +
          srcWeight(b.source) -
          (confWeight(a.confidence) * 10 + srcWeight(a.source)),
      );

      const seen = new Set<string>();
      const cleanedCodes: Array<{
        code: string;
        source: string;
        confidence: 'high' | 'medium' | 'low';
        alternatives: string[];
      }> = [];

      for (const item of ordered) {
        const normalized = sanitizeTrackingCandidate(String(item?.code || ''));
        if (normalized.length >= 3 && !seen.has(normalized)) {
          seen.add(normalized);
          const alts: string[] = [];
          if (Array.isArray(item?.alternatives)) {
            for (const rawAlt of item.alternatives) {
              const alt = sanitizeTrackingCandidate(String(rawAlt || ''));
              if (alt.length >= 3 && alt !== normalized && !alts.includes(alt)) {
                alts.push(alt);
              }
              if (alts.length >= 2) break;
            }
          }
          const confidence: 'high' | 'medium' | 'low' =
            item?.confidence === 'high' || item?.confidence === 'medium' || item?.confidence === 'low'
              ? item.confidence
              : 'medium';
          cleanedCodes.push({
            code: normalized,
            source: typeof item?.source === 'string' ? item.source : 'handwritten',
            confidence,
            alternatives: alts,
          });
        }
      }

      res.json({
        codes: cleanedCodes,
        primaryCode: cleanedCodes[0]?.code || '',
      });
    } catch (err) {
      console.error('OCR Gemini error:', err);
      res.status(502).json({
        error: 'Không đọc được ảnh lúc này. Vui lòng chụp rõ hơn hoặc nhập mã thủ công.',
      });
    }
  });

  // Server-side extraction of delivery orders from 3rd-party app screenshots or pasted text
  app.post('/api/extract-orders', async (req: Request, res: Response) => {
    const clientIp = req.ip || 'unknown';
    if (isRateLimited(clientIp)) {
      res.status(429).json({
        error: 'Bạn thao tác hơi nhanh. Vui lòng thử lại sau vài giây.',
      });
      return;
    }

    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error:
          'Chưa cấu hình dịch vụ quét thông minh. Bạn vẫn có thể dán danh sách đơn hoặc thêm tay.',
      });
      return;
    }

    const body = req.body as {
      imageBase64?: unknown;
      mimeType?: unknown;
      rawText?: unknown;
      zoneHints?: unknown;
    };

    const rawText = typeof body.rawText === 'string' ? body.rawText.trim().slice(0, 12_000) : '';
    const rawBase64 = typeof body.imageBase64 === 'string' ? body.imageBase64.trim() : '';
    const mimeType =
      typeof body.mimeType === 'string' && ALLOWED_IMAGE_MIMES.has(body.mimeType.toLowerCase())
        ? body.mimeType.toLowerCase() === 'image/jpg'
          ? 'image/jpeg'
          : body.mimeType.toLowerCase()
        : 'image/jpeg';

    const zoneHints = Array.isArray(body.zoneHints)
      ? body.zoneHints
          .map((z) => String(z || '').trim().slice(0, 80))
          .filter(Boolean)
          .slice(0, 25)
      : [];

    if (!rawBase64 && !rawText) {
      res.status(400).json({ error: 'Vui lòng gửi ảnh chụp màn hình hoặc nội dung văn bản đơn hàng.' });
      return;
    }

    if (rawBase64 && rawBase64.length > 7_000_000) {
      res.status(400).json({ error: 'Ảnh quá lớn (tối đa 5MB).' });
      return;
    }

    const inputBlocks: Array<
      | { type: 'image'; mime_type: string; data: string }
      | { type: 'text'; text: string }
    > = [];

    if (rawBase64) {
      const base64Data = rawBase64.includes(',')
        ? rawBase64.slice(rawBase64.indexOf(',') + 1)
        : rawBase64;
      if (!/^[A-Za-z0-9+/=\s]+$/.test(base64Data)) {
        res.status(400).json({ error: 'Định dạng ảnh không hợp lệ.' });
        return;
      }
      inputBlocks.push({
        type: 'image',
        mime_type: mimeType,
        data: base64Data.replace(/\s+/g, ''),
      });
    }

    const zoneHintLine =
      zoneHints.length > 0 ? `Danh sách khu vực tham khảo: ${zoneHints.join(', ')}.` : '';

    inputBlocks.push({
      type: 'text',
      text: rawText
        ? `Trích xuất toàn bộ đơn hàng giao trong ngày từ nội dung sau:\n${rawText}\n${zoneHintLine}`
        : `Đọc ảnh chụp màn hình app giao hàng (J&T, SPX, GHN, GHTK, Viettel Post, VNPost...) và trích xuất TẤT CẢ đơn hàng hiển thị trong ảnh. ${zoneHintLine}`,
    });

    try {
      const interaction = await ai.interactions.create({
        model: 'gemini-3.5-flash-lite',
        store: false,
        generation_config: {
          thinking_level: 'minimal',
        },
        system_instruction: [
          'Bạn là trợ lý bóc tách đơn hàng cho shipper Việt Nam.',
          'Với mỗi đơn hàng nhìn thấy trong ảnh chụp màn hình app thứ 3 hoặc đoạn văn bản, hãy trích xuất:',
          '- trackingCode: mã vận đơn viết hoa liền mạch (nếu không có mã rõ ràng thì tạo mã tạm không dấu hoặc để chuỗi rỗng nếu thiếu hẳn đơn).',
          '- customerName: tên người nhận (bỏ tiền tố thừa như "Người nhận:").',
          '- customerPhone: SĐT Việt Nam (chỉ chữ số, giữ nguyên 0 đầu; bỏ qua nếu bị che dấu *).',
          '- address: địa chỉ giao hàng đầy đủ nhất có thể để tự nhóm theo khu vực.',
          '- codAmount: số tiền thu hộ COD tính bằng VND (số nguyên >= 0; VD: "280.879đ" -> 280879, "150k" -> 150000, không thu hộ/0đ -> 0).',
          '- courierName: tên hãng vận chuyển nếu nhận ra (J&T Express, SPX Express, GHN, GHTK, Viettel Post, VNPost, Ninja Van, hoặc Khác).',
          '- suggestedZone: tên khu vực phù hợp nhất trong danh sách khu vực tham khảo nếu địa chỉ khớp, không chắc thì để chuỗi rỗng.',
          'Không bịa đơn không có trong ảnh/văn bản. Trả về mảng rỗng nếu không thấy đơn hàng.',
        ].join(' '),
        input: inputBlocks,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              orders: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    trackingCode: { type: 'string' },
                    customerName: { type: 'string' },
                    customerPhone: { type: 'string' },
                    address: { type: 'string' },
                    codAmount: { type: 'integer' },
                    courierName: { type: 'string' },
                    suggestedZone: { type: 'string' },
                  },
                  required: ['trackingCode', 'customerName', 'customerPhone', 'address', 'codAmount'],
                },
              },
            },
            required: ['orders'],
          },
        },
      });

      const outText = interaction.output_text?.trim() || '{"orders":[]}';
      let parsed: { orders?: Array<Record<string, unknown>> } = {};
      try {
        parsed = JSON.parse(outText);
      } catch {
        parsed = {};
      }

      const orders = (Array.isArray(parsed.orders) ? parsed.orders : [])
        .map((item) => {
          const trackingCode = sanitizeTrackingCandidate(String(item.trackingCode || ''));
          const customerName = String(item.customerName || '').trim().slice(0, 100);
          const customerPhone = String(item.customerPhone || '')
            .replace(/[^\d+]/g, '')
            .slice(0, 20);
          const address = String(item.address || '').trim().slice(0, 180);
          const rawCod = Number(item.codAmount);
          const codAmount = Number.isFinite(rawCod)
            ? Math.max(0, Math.min(1_000_000_000, Math.round(rawCod)))
            : 0;
          const courierName = String(item.courierName || '').trim().slice(0, 40);
          const suggestedZone = String(item.suggestedZone || '').trim().slice(0, 60);
          return {
            trackingCode,
            customerName,
            customerPhone,
            address,
            codAmount,
            courierName,
            suggestedZone,
          };
        })
        .filter((o) => o.trackingCode.length >= 3 || o.address.length >= 4 || o.customerName.length >= 2)
        .slice(0, 80);

      res.json({ orders });
    } catch (err) {
      console.error('Extract orders Gemini error:', err);
      res.status(502).json({
        error: 'Chưa đọc được thông tin đơn hàng. Vui lòng chụp rõ hơn hoặc dán danh sách chữ.',
      });
    }
  });

  // Reverse geocoding helper proxy for Vietnamese street/ward/district label
  app.get('/api/reverse-geocode', async (req: Request, res: Response) => {
    const lat = Number(req.query.lat);
    const lng = Number(req.query.lng);
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) {
      res.status(400).json({ error: 'Tọa độ không hợp lệ.' });
      return;
    }

    const fallback = `${lat.toFixed(5)}, ${lng.toFixed(5)}`;
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 5000);
    try {
      const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${encodeURIComponent(
        String(lat),
      )}&lon=${encodeURIComponent(String(lng))}&zoom=17&accept-language=vi`;
      const upstream = await fetch(url, {
        signal: controller.signal,
        headers: {
          'User-Agent': 'ShipTongHop/1.0 (local courier log app)',
        },
      });
      if (!upstream.ok) {
        res.json({ address: fallback });
        return;
      }
      const data = (await upstream.json()) as {
        display_name?: string;
        address?: Record<string, string | undefined>;
      };
      const addr = data.address || {};
      const parts = [
        [addr.house_number, addr.road].filter(Boolean).join(' ').trim(),
        addr.suburb || addr.quarter || addr.neighbourhood || addr.village,
        addr.city_district || addr.district || addr.county,
        addr.city || addr.town || addr.state,
      ].filter((p): p is string => Boolean(p && p.trim()));

      const concise = parts.length > 0 ? parts.join(', ') : data.display_name || fallback;
      res.json({ address: concise.slice(0, 150) });
    } catch {
      res.json({ address: fallback });
    } finally {
      clearTimeout(timeoutId);
    }
  });

  // Safe allowlisted source code ZIP download (excludes secrets, .env, node_modules, dist, chat screenshots)
  app.get('/api/download-source-zip', (req: Request, res: Response) => {
    const clientIp = req.ip || 'unknown';
    if (isZipRateLimited(clientIp)) {
      res.status(429).json({
        error: 'Bạn tải hơi nhanh. Vui lòng thử lại sau ít giây.',
      });
      return;
    }

    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ship-zip-'));
    const zipPath = path.join(tempDir, 'ship-tong-hop-source.zip');
    const cleanup = () => {
      try {
        fs.rmSync(tempDir, { recursive: true, force: true });
      } catch {
        // Ignore cleanup errors
      }
    };

    const pythonScript = `
import os, sys, zipfile
root = os.path.realpath(sys.argv[1])
out_zip = sys.argv[2]
allow_files = [
  'package.json',
  'bun.lock',
  'index.html',
  'tsconfig.json',
  'vite.config.ts',
  'eslint.config.js',
  'server.ts',
  'firestore.rules',
  'firebase-blueprint.json',
  'firebase-applet-config.json',
  'metadata.json',
  '.env.example',
  '.gitignore',
  'README.md',
]
allow_dirs = ['src', 'public']
skip_prefixes = ('public/assets/aistudio/',)
skip_dirs = {'node_modules', 'dist', 'dev-dist', '.git', '.aistudio', '.playwright-cli'}

with zipfile.ZipFile(out_zip, 'w', compression=zipfile.ZIP_DEFLATED, compresslevel=6) as zf:
  for rel in allow_files:
    full = os.path.realpath(os.path.join(root, rel))
    if full.startswith(root + os.sep) and os.path.isfile(full):
      zf.write(full, arcname=os.path.join('ship-tong-hop', rel))
  for d in allow_dirs:
    base = os.path.join(root, d)
    if not os.path.isdir(base):
      continue
    for cur, dirs, files in os.walk(base, followlinks=False):
      dirs[:] = [x for x in dirs if x not in skip_dirs and not x.startswith('.')]
      for name in files:
        if name.startswith('.env') and name != '.env.example':
          continue
        full = os.path.realpath(os.path.join(cur, name))
        if not full.startswith(root + os.sep) or not os.path.isfile(full):
          continue
        rel = os.path.relpath(full, root).replace(os.sep, '/')
        if any(rel.startswith(p) for p in skip_prefixes):
          continue
        zf.write(full, arcname='ship-tong-hop/' + rel)
`;

    execFile(
      'python3',
      ['-c', pythonScript, __dirname, zipPath],
      { timeout: 15_000 },
      (err) => {
        if (err || !fs.existsSync(zipPath)) {
          cleanup();
          console.error('Source zip generation error:', err);
          res.status(500).json({ error: 'Không tạo được file ZIP lúc này.' });
          return;
        }
        res.setHeader('Cache-Control', 'no-store');
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.download(zipPath, 'ship-tong-hop-source.zip', (sendErr) => {
          cleanup();
          if (sendErr && !res.headersSent) {
            res.status(500).end();
          }
        });
      },
    );
  });

  if (isProduction) {
    const distPath = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.use((_req, res) => {
        res.sendFile(path.join(distPath, 'index.html'));
      });
    }
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Ship Tổng Hợp server running on http://0.0.0.0:${PORT}`);
  });
}

void startServer();

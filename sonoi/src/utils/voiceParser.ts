import { ParsedVoiceOrder, PaymentStatus } from '../types/ledger';

const VIETNAMESE_SURNAMES = new Set([
  'nguyen', 'nguyễn',
  'tran', 'trần',
  'le', 'lê',
  'pham', 'phạm',
  'hoang', 'hoàng',
  'huynh', 'huỳnh',
  'phan',
  'vu', 'vũ',
  'vo', 'võ',
  'dang', 'đặng',
  'bui', 'bùi',
  'do', 'đỗ',
  'ho', 'hồ',
  'ngo', 'ngô',
  'duong', 'dương',
  'ly', 'lý',
  'dao', 'đào',
  'doan', 'đoàn',
  'trinh', 'trịnh',
  'dinh', 'đinh',
  'mai',
  'lam', 'lâm',
  'ta', 'tạ',
  'cao',
  'chu',
  'ha', 'hà',
  'luong', 'lương',
  'truong', 'trương',
  'phung', 'phùng',
  'vuong', 'vương',
  'to', 'tô',
  'thai', 'thái',
  'chau', 'châu',
  'quach', 'quách',
  'la', 'la',
  'kieu', 'kiều',
  'nghiem', 'nghiêm',
  'mac', 'mạc',
]);

const VIETNAMESE_TITLES = new Set([
  'anh', 'a', 'chị', 'chi', 'c', 'cô', 'co', 'chú', 'chu', 'bác', 'bac', 'em', 'bạn', 'ban', 'ông', 'ong', 'bà', 'ba',
]);

const LOCATION_MARKERS = [
  'ở', 'o', 'tại', 'tai', 'địa chỉ', 'dia chi', 'thôn', 'thon', 'xã', 'xa',
  'phường', 'phuong', 'xóm', 'xom', 'ngõ', 'ngo', 'ngách', 'ngach',
  'đường', 'duong', 'phố', 'pho', 'tòa', 'toa', 'chung cư', 'chung cu',
  'khu', 'chợ', 'cho', 'làng', 'lang', 'ấp', 'ap', 'tổ', 'to', 'số', 'so',
  'quán', 'quan', 'tiệm', 'tiem', 'cổng', 'cong', 'trường', 'truong', 'bệnh viện', 'benh vien',
];

const SPOKEN_DIGITS: Record<string, number> = {
  'một': 1, 'mot': 1,
  'hai': 2,
  'ba': 3,
  'bốn': 4, 'bon': 4, 'tư': 4, 'tu': 4,
  'năm': 5, 'nam': 5, 'lăm': 5,
  'sáu': 6, 'sau': 6,
  'bảy': 7, 'bay': 7, 'bẩy': 7,
  'tám': 8, 'tam': 8,
  'chín': 9, 'chin': 9,
  'mười': 10, 'muoi': 10,
};

function toVietnameseTitleCase(str: string): string {
  return str
    .trim()
    .replace(/\s+/g, ' ')
    .split(' ')
    .filter(Boolean)
    .map((word) => {
      if (/^[A-Z0-9]{2,}$/.test(word)) return word; // keep codes like CT2B
      return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
    })
    .join(' ');
}

function extractPaymentStatus(lower: string): { status: PaymentStatus; matchedPhrase: string } {
  // Check cash first
  const cashPatterns = [
    /đã\s*(trả|thu|nhận|đưa)?\s*tiền\s*mặt/i,
    /trả\s*tiền\s*mặt/i,
    /thu\s*tiền\s*mặt/i,
    /đưa\s*tiền\s*mặt/i,
    /tiền\s*mặt/i,
  ];
  for (const regex of cashPatterns) {
    const m = lower.match(regex);
    if (m) return { status: 'cash', matchedPhrase: m[0] };
  }

  // Check unpaid / pending transfer BEFORE transferred (because "chờ chuyển khoản" contains "chuyển khoản"!)
  const unpaidPatterns = [
    /(chờ|chưa|đợi|hẹn|nợ|ghi\s*nợ|khất|tối|trưa|chiều|mai)\s*(khách\s*)?(chuyển\s*khoản|chuyển\s*khoảng|ck|chuyển\s*tiền|trả)/i,
    /chờ\s*ck/i,
    /chưa\s*ck/i,
    /đợi\s*ck/i,
    /ghi\s*nợ/i,
    /còn\s*nợ/i,
    /nợ\s*lại/i,
  ];
  for (const regex of unpaidPatterns) {
    const m = lower.match(regex);
    if (m) return { status: 'unpaid', matchedPhrase: m[0] };
  }

  // Khách quét mã QR của công ty
  const qrPatterns = [
    /(đã\s*)?((trả|quét|chuyển)\s*(qua\s*)?)?(mã\s*)?(qr|q\s*r|quy\s*a|quy\s*rờ)(\s*(của\s*)?(công\s*ty|cty))?/i,
    /(đã\s*)?quét\s*mã(\s*(của\s*)?(công\s*ty|cty))?/i,
  ];
  for (const regex of qrPatterns) {
    const m = lower.match(regex);
    if (m) {
      const pending = /(chờ|chưa|đợi|hẹn)\s*$/.test(lower.slice(0, m.index));
      return pending
        ? { status: 'unpaid', matchedPhrase: lower.slice(0, m.index).match(/(chờ|chưa|đợi|hẹn)\s*$/)![0] + m[0] }
        : { status: 'qr', matchedPhrase: m[0] };
    }
  }

  // Check already transferred
  const transferredPatterns = [
    /đã\s*(chuyển\s*khoản|chuyển\s*khoảng|ck|chuyển\s*tiền)/i,
    /(chuyển\s*khoản|chuyển\s*khoảng|ck)\s*(rồi|xong|đủ)/i,
    /đã\s*nhận\s*(tiền|ck|chuyển\s*khoản)/i,
    /vào\s*tài\s*khoản\s*rồi/i,
  ];
  for (const regex of transferredPatterns) {
    const m = lower.match(regex);
    if (m) return { status: 'transferred', matchedPhrase: m[0] };
  }

  // Default for shipper bubble voice notes: unpaid / waiting for bank transfer
  return { status: 'unpaid', matchedPhrase: '' };
}

function extractOrderCount(text: string): { orderCount: number; cleaned: string } {
  // Pattern: "2 đơn", "3 kiện", "hai đơn"
  const numericMatch = text.match(/\b(\d{1,2})\s*(đơn|don|kiện|kien|gói|goi|món|mon)\b/i);
  if (numericMatch) {
    const count = Math.max(1, parseInt(numericMatch[1], 10));
    return {
      orderCount: count,
      cleaned: text.replace(numericMatch[0], ' ').replace(/\s+/g, ' ').trim(),
    };
  }

  const wordRegex = new RegExp(
    `\\b(${Object.keys(SPOKEN_DIGITS).join('|')})\\s*(đơn|don|kiện|kien|gói|goi)\\b`,
    'i'
  );
  const wordMatch = text.match(wordRegex);
  if (wordMatch) {
    const count = SPOKEN_DIGITS[wordMatch[1].toLowerCase()] || 1;
    return {
      orderCount: count,
      cleaned: text.replace(wordMatch[0], ' ').replace(/\s+/g, ' ').trim(),
    };
  }

  return { orderCount: 1, cleaned: text };
}

function extractAmount(text: string): { amount: number; cleaned: string } {
  // 1. Millions with decimals/sub-units: "1 triệu 2", "1tr2", "1,5 triệu", "2 triệu 350"
  const millionCombo = text.match(
    /(?:tổng\s*(?:tiền\s*)?(?:là\s*)?|hết\s*|tiền\s*)?(\d+(?:[.,]\d+)?)\s*(?:triệu|trieu|tr|củ|cu)\s*(\d{1,3})?(?:\s*(?:k|nghìn|nghin|ngàn|ngan))?/i
  );
  if (millionCombo) {
    const mainVal = parseFloat(millionCombo[1].replace(',', '.'));
    let subVal = 0;
    if (millionCombo[2]) {
      const subStr = millionCombo[2];
      if (subStr.length === 1) subVal = parseInt(subStr, 10) * 100_000;
      else if (subStr.length === 2) subVal = parseInt(subStr, 10) * 10_000;
      else subVal = parseInt(subStr, 10) * 1_000;
    }
    const amount = Math.round(mainVal * 1_000_000 + subVal);
    return {
      amount,
      cleaned: text.replace(millionCombo[0], ' ').replace(/\s+/g, ' ').trim(),
    };
  }

  // 2. Thousands shorthand: "168k", "168 nghìn", "168 ngàn", "168 cành", "245,5k"
  const kMatch = text.match(
    /(?:tổng\s*(?:tiền\s*)?(?:là\s*)?|hết\s*|giá\s*|thu\s*|nợ\s*)?(\d+(?:[.,]\d+)?)\s*(k|nghìn|nghin|ngàn|ngan|cành|canh|ka)\b/i
  );
  if (kMatch) {
    const val = parseFloat(kMatch[1].replace(',', '.'));
    const amount = Math.round(val * 1000);
    return {
      amount,
      cleaned: text.replace(kMatch[0], ' ').replace(/\s+/g, ' ').trim(),
    };
  }

  // 3. Explicit formatted VND: "168.000", "168,000đ", "168000 đồng", "168000"
  const fullVndMatch = text.match(
    /(?:tổng\s*(?:tiền\s*)?(?:là\s*)?|hết\s*|thu\s*|nợ\s*)?(\d{1,3}(?:[.,]\d{3})+|\d{4,7})\s*(?:đồng|dong|đ|d|vnd|vnđ)?\b/i
  );
  if (fullVndMatch) {
    const digits = fullVndMatch[1].replace(/[.,]/g, '');
    const amount = parseInt(digits, 10);
    return {
      amount,
      cleaned: text.replace(fullVndMatch[0], ' ').replace(/\s+/g, ' ').trim(),
    };
  }

  // 4. Bare number preceded by "tổng / hết / thu / nợ": e.g. "tổng 168" -> 168.000đ
  const bareWithCue = text.match(/(?:tổng\s*(?:tiền\s*)?|hết\s*|thu\s*|nợ\s*)(\d{2,4})\b/i);
  if (bareWithCue) {
    const rawNum = parseInt(bareWithCue[1], 10);
    const amount = rawNum < 1000 ? rawNum * 1000 : rawNum;
    return {
      amount,
      cleaned: text.replace(bareWithCue[0], ' ').replace(/\s+/g, ' ').trim(),
    };
  }

  // 5. Fallback: any remaining standalone 2-4 digit number (not phone)
  const bareFallback = text.match(/\b(\d{2,4})\b/);
  if (bareFallback) {
    const rawNum = parseInt(bareFallback[1], 10);
    const amount = rawNum < 1000 ? rawNum * 1000 : rawNum;
    return {
      amount,
      cleaned: text.replace(bareFallback[0], ' ').replace(/\s+/g, ' ').trim(),
    };
  }

  return { amount: 0, cleaned: text };
}

function splitCustomerAndLocation(rawSegment: string): {
  customerName: string;
  location: string;
} {
  // Strip filler prefixes and trailing punctuation
  let cleaned = rawSegment
    .replace(/^[,.\-:\s]+|[,.\-:\s]+$/g, '')
    .replace(/^(khách\s*hàng|khách|đơn\s*của|giao\s*cho|ghi\s*nợ\s*cho|ghi\s*nợ|anh\s*chị|nhà)\s+/i, '')
    .replace(/\b(tổng|tổng\s*tiền|là|của|bị|đang|đã|với|và)\s*$/i, '')
    .replace(/\s+/g, ' ')
    .trim();

  if (!cleaned) {
    return { customerName: '', location: '' };
  }

  // Check if separated by comma or dash: "Vũ Văn An, Yên Định"
  if (cleaned.includes(',') || cleaned.includes(' - ')) {
    const parts = cleaned.split(/,|\s-\s/).map((p) => p.trim()).filter(Boolean);
    if (parts.length >= 2) {
      return {
        customerName: toVietnameseTitleCase(parts[0]),
        location: toVietnameseTitleCase(parts.slice(1).join(', ')),
      };
    }
  }

  const words = cleaned.split(' ').filter(Boolean);

  // Check explicit location markers ("ở", "tại", "thôn", "xã", "ngõ", "tòa", ...)
  for (let i = 1; i < words.length; i++) {
    const wLower = words[i].toLowerCase();
    const twoWord = i + 1 < words.length ? `${wLower} ${words[i + 1].toLowerCase()}` : '';
    if (LOCATION_MARKERS.includes(twoWord)) {
      const namePart = words.slice(0, i).join(' ');
      const locPart = words.slice(i).join(' ').replace(/^(ở|o|tại|tai|địa chỉ|dia chi)\s+/i, '');
      return {
        customerName: toVietnameseTitleCase(namePart),
        location: toVietnameseTitleCase(locPart),
      };
    }
    if (LOCATION_MARKERS.includes(wLower)) {
      const namePart = words.slice(0, i).join(' ');
      const locPart =
        wLower === 'ở' || wLower === 'o' || wLower === 'tại' || wLower === 'tai'
          ? words.slice(i + 1).join(' ')
          : words.slice(i).join(' ');
      return {
        customerName: toVietnameseTitleCase(namePart),
        location: toVietnameseTitleCase(locPart),
      };
    }
  }

  // Smart Vietnamese Name + Location split when spoken continuously without prepositions!
  // Example: "vũ văn an yên định" (5 words) -> Surname "Vũ" + middle "Văn" + given "An" (3 words) + location "Yên Định" (2 words)
  const firstLower = words[0].toLowerCase();

  // Case A: Starts with a title like "Anh Tuấn Yên Định" (4+ words) or "Chị Ngọc Lan Yên Định" (5+ words)
  if (VIETNAMESE_TITLES.has(firstLower)) {
    if (words.length >= 4) {
      // Check if 2nd word is a Vietnamese surname: "Anh Vũ Văn An Yên Định"
      if (words.length >= 5 && VIETNAMESE_SURNAMES.has(words[1].toLowerCase())) {
        return {
          customerName: toVietnameseTitleCase(words.slice(0, 4).join(' ')),
          location: toVietnameseTitleCase(words.slice(4).join(' ')),
        };
      }
      // "Chị Lan Yên Định" -> name: "Chị Lan" (2 words), location: "Yên Định"
      return {
        customerName: toVietnameseTitleCase(words.slice(0, 2).join(' ')),
        location: toVietnameseTitleCase(words.slice(2).join(' ')),
      };
    }
    return { customerName: toVietnameseTitleCase(cleaned), location: '' };
  }

  // Case B: Starts with a Vietnamese surname like "Vũ Văn An Yên Định" (4+ words)
  if (VIETNAMESE_SURNAMES.has(firstLower)) {
    if (words.length >= 5) {
      // Typical 3-word Vietnamese full name (Họ + Đệm + Tên) + Location (2+ words)
      return {
        customerName: toVietnameseTitleCase(words.slice(0, 3).join(' ')),
        location: toVietnameseTitleCase(words.slice(3).join(' ')),
      };
    }
    if (words.length === 4) {
      // Could be 2-word name + 2-word place or 4-word name (e.g. Nguyễn Thị Lan Anh).
      // Common middle names "Thị" / "Văn" / "Minh" / "Quang" / "Đức" / "Hoàng" / "Ngọc" / "Thanh"
      const secondLower = words[1].toLowerCase();
      if (['thị', 'thi', 'văn', 'van'].includes(secondLower)) {
        // Keep full 4-word name unless 4th looks like a single-word place? Better keep 4-word name cleanly
        return { customerName: toVietnameseTitleCase(cleaned), location: '' };
      }
      return {
        customerName: toVietnameseTitleCase(words.slice(0, 2).join(' ')),
        location: toVietnameseTitleCase(words.slice(2).join(' ')),
      };
    }
    return { customerName: toVietnameseTitleCase(cleaned), location: '' };
  }

  // Case C: Generic 4+ words without known surname — take first 2 words as name, rest as location
  if (words.length >= 4) {
    return {
      customerName: toVietnameseTitleCase(words.slice(0, 2).join(' ')),
      location: toVietnameseTitleCase(words.slice(2).join(' ')),
    };
  }

  return { customerName: toVietnameseTitleCase(cleaned), location: '' };
}

// Đổi số đọc bằng chữ đứng trước "nghìn/triệu" thành chữ số
const D = '(?:một|hai|ba|bốn|năm|sáu|bảy|bẩy|tám|chín)';
const U = '(?:một|mốt|hai|ba|bốn|tư|năm|lăm|sáu|bảy|bẩy|tám|chín)';
const TAIL = `(?:(?:linh|lẻ) ${U}|mười(?: ${U})?|${D} mươi(?: ${U})?|${D} ${U}|${U})`;
const NUM = `(?:${D} trăm(?: (?:rưỡi|${TAIL}))?|${TAIL})`;

function wordsToNumber(words: string): number {
  const w = words.toLowerCase().split(' ');
  const digit = (s: string) => SPOKEN_DIGITS[s] ?? (s === 'mốt' ? 1 : 0);
  let hundreds = 0;
  if (w[1] === 'trăm') {
    hundreds = digit(w[0]) * 100;
    w.splice(0, 2);
  }
  if (w.length === 0) return hundreds;
  if (w[0] === 'rưỡi') return hundreds + 50;
  if (w[0] === 'linh' || w[0] === 'lẻ') return hundreds + digit(w[1]);
  if (w[0] === 'mười') return hundreds + 10 + (w[1] ? digit(w[1]) : 0);
  if (w[1] === 'mươi') return hundreds + digit(w[0]) * 10 + (w[2] ? digit(w[2]) : 0);
  if (w.length === 2) return hundreds + digit(w[0]) * 10 + digit(w[1]);
  return hundreds + (hundreds ? digit(w[0]) * 10 : digit(w[0]));
}

export function normalizeSpokenNumbers(text: string): string {
  const before = new RegExp(`(?<!\\p{L})(${NUM}) (nghìn|ngàn|triệu|củ)(?!\\p{L})`, 'giu');
  const afterMillion = new RegExp(`(\\d+ (?:triệu|củ)) (rưỡi|${NUM})(?!\\p{L})(?! (?:đơn|kiện|gói))`, 'giu');
  return text
    .normalize('NFC')
    .replace(before, (_, n: string, unit: string) => `${wordsToNumber(n)} ${unit}`)
    .replace(afterMillion, (_, head: string, n: string) => {
      if (n.toLowerCase() === 'rưỡi') return `${head} 5`;
      const value = wordsToNumber(n);
      return n.includes(' ') ? `${head} ${value} nghìn` : `${head} ${value}`;
    });
}

export function parseVietnameseVoiceNote(rawInput: string): ParsedVoiceOrder {
  const rawText = normalizeSpokenNumbers(rawInput.trim().replace(/\s+/g, ' '));
  if (!rawText) {
    return {
      rawText: '',
      customerName: '',
      location: '',
      orderCount: 1,
      amount: 0,
      status: 'unpaid',
      note: '',
      confidence: 'low',
    };
  }

  const lower = rawText.toLowerCase();

  // 1. Detect payment status & remove matched status phrase from working text
  const { status, matchedPhrase } = extractPaymentStatus(lower);
  let working = rawText;
  if (matchedPhrase) {
    const escaped = matchedPhrase.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    working = working.replace(new RegExp(escaped, 'i'), ' ').replace(/\s+/g, ' ').trim();
  }

  // 2. Extract order count ("2 đơn")
  const { orderCount, cleaned: afterCount } = extractOrderCount(working);
  working = afterCount;

  // 3. Extract monetary amount ("tổng 168k", "168 nghìn", "1 triệu 2")
  const { amount, cleaned: afterAmount } = extractAmount(working);
  working = afterAmount;

  // Remove stray currency/summary words left behind
  working = working
    .replace(/\b(tổng|tổng\s*tiền|tổng\s*cộng|hết|tiền|đồng|vnđ|vnd|chuyển\s*khoản|chuyển\s*khoảng|ck)\b/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  // 4. Extract customer name & location from remaining text
  const { customerName, location } = splitCustomerAndLocation(working);

  // Build clean human-readable note
  const note =
    status === 'unpaid'
      ? matchedPhrase
        ? toVietnameseTitleCase(matchedPhrase).replace(/Khoảng/gi, 'khoản')
        : 'Chờ chuyển khoản'
      : status === 'qr'
      ? 'Trả QR công ty'
      : status === 'transferred'
      ? 'Đã chuyển khoản'
      : 'Trả tiền mặt';

  const confidence: 'high' | 'medium' | 'low' =
    amount > 0 && customerName ? 'high' : amount > 0 ? 'medium' : 'low';

  return {
    rawText,
    customerName,
    location,
    orderCount,
    amount,
    status,
    note,
    confidence,
  };
}

export const VOICE_SAMPLE_PHRASES = [
  'Khách Vũ Văn An Yên Định 2 đơn tổng 168k chờ chuyển khoản',
  'Chị Ngọc Lan ở Cầu Giấy 1 đơn 245k chờ chuyển khoản',
  'Anh Hùng 3 đơn tổng 420k trả tiền mặt',
  'Cô Mai Yên Định 1 đơn 95k đã chuyển khoản',
];

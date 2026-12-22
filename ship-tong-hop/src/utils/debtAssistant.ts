import type { DebtRecord, DebtType } from '../types';

export interface AssistantCommand {
  kind: 'debt' | 'pay';
  customerName: string;
  amount: number;
  note: string;
  debtType: DebtType;
}

export type AssistantParse =
  | { ok: true; command: AssistantCommand }
  | { ok: false; reason: string };

export function foldVi(s: string): string {
  return s
    .toLowerCase()
    .replace(/đ/g, 'd')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Find the money amount in text. Returns the amount and the matched text. */
export function extractAmount(text: string): { amount: number; raw: string } | null {
  // 1tr2, 1tr250, 1 triệu, 1,5 triệu, 2 triệu rưỡi
  let m = text.match(/(\d+(?:[.,]\d+)?)\s*(?:tr|triệu|trieu|củ|cu)(?![\p{L}])\s*(rưỡi|ruoi)?(\d{1,3})?/iu);
  if (m) {
    let v = parseFloat(m[1].replace(',', '.')) * 1_000_000;
    if (m[2]) v += 500_000;
    else if (m[3]) v += Number(m[3].length === 1 ? m[3] + '00000' : m[3].length === 2 ? m[3] + '0000' : m[3] + '000');
    return { amount: Math.round(v), raw: m[0] };
  }
  m = text.match(/(\d+(?:[.,]\d+)?)\s*(?:k|nghìn|nghin|ngàn|ngan)(?![\p{L}])/iu);
  if (m) return { amount: Math.round(parseFloat(m[1].replace(',', '.')) * 1000), raw: m[0] };
  m = text.match(/\b\d{1,3}(?:[.,]\d{3})+\s*(?:đ|d|vnd|vnđ)?/i);
  if (m) return { amount: Number(m[0].replace(/[^\d]/g, '')), raw: m[0] };
  m = text.match(/\b\d{4,9}\b\s*(?:đ|d|vnd|vnđ)?/i);
  if (m) return { amount: Number(m[0].replace(/[^\d]/g, '')), raw: m[0] };
  return null;
}

const VERB_RE =
  /(?<![\p{L}\p{N}])(ghi nợ|ghi no|nợ|no|thiếu|thieu|mượn|muon|ứng|ung|trả|tra|thanh toán|thanh toan|đưa|dua|thu|chuyển khoản|chuyen khoan|ck)(?![\p{L}\p{N}])/iu;
const PAY_WORDS = /^(trả|tra|thanh toán|thanh toan|đưa|dua|thu|chuyển khoản|chuyen khoan|ck)$/i;

export function parseDebtCommand(input: string, debts: DebtRecord[]): AssistantParse {
  const text = input.replace(/\s+/g, ' ').trim();
  if (!text) return { ok: false, reason: 'Bạn nhập nội dung giúp mình nhé.' };

  const amt = extractAmount(text);
  if (!amt || amt.amount <= 0) {
    return { ok: false, reason: 'Mình chưa thấy số tiền. Ví dụ: "Nam nợ 120k tiền ship".' };
  }
  if (amt.amount > 1_000_000_000) return { ok: false, reason: 'Số tiền quá lớn, bạn kiểm tra lại.' };

  const withoutAmount = text.replace(amt.raw, ' ').replace(/\s+/g, ' ').trim();
  const vm = withoutAmount.match(VERB_RE);
  if (!vm || vm.index === undefined) {
    return { ok: false, reason: 'Mình chưa rõ là ghi nợ hay thu tiền. Hãy dùng từ "nợ" hoặc "trả".' };
  }
  const kind: 'debt' | 'pay' = PAY_WORDS.test(vm[1]) ? 'pay' : 'debt';
  const before = withoutAmount.slice(0, vm.index).trim();
  const after = withoutAmount.slice(vm.index + vm[0].length).trim();

  const known = Array.from(new Set(debts.map((d) => d.customerName.trim()).filter(Boolean)));
  let name = '';
  let note = '';
  if (before) {
    name = before;
    note = after;
  } else {
    const foldedAfter = foldVi(after);
    const hit = known
      .filter((k) => foldedAfter.startsWith(foldVi(k)))
      .sort((a, b) => b.length - a.length)[0];
    if (hit) {
      name = hit;
      note = after.slice(hit.length).trim();
    } else {
      const words = after.split(' ');
      const take = Math.min(2, words.length);
      name = words.slice(0, take).join(' ');
      note = words.slice(take).join(' ');
    }
  }
  name = name.replace(/^(anh|chị|chi|cô|co|chú|chu|bác|bac|em)\s+/i, (p) => p).trim();
  note = note.replace(/^(tiền|tien|vì|vi|cho|là|la)\s+/i, '').trim();
  if (!name) return { ok: false, reason: 'Mình chưa thấy tên khách. Ví dụ: "Nam nợ 120k".' };
  name = name.charAt(0).toUpperCase() + name.slice(1);

  // use stored spelling if the customer exists
  const foldedName = foldVi(name);
  const same = known.find((k) => foldVi(k) === foldedName);
  if (same) name = same;

  const foldedAll = foldVi(text);
  const debtType: DebtType = /\bcod\b/.test(foldedAll)
    ? 'cod'
    : /\b(ship|van chuyen)\b/.test(foldedAll)
      ? 'ship'
      : 'advance';

  return { ok: true, command: { kind, customerName: name.slice(0, 100), amount: amt.amount, note: note.slice(0, 300), debtType } };
}

export function findOpenDebtsForCustomer(debts: DebtRecord[], name: string): DebtRecord[] {
  const f = foldVi(name);
  return debts
    .filter((d) => d.status !== 'paid' && foldVi(d.customerName) === f)
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

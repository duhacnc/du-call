/**
 * Pure EMVCo / NAPAS VietQR payload builder (CRC16-CCITT).
 * Generates offline-scannable Vietnamese bank transfer QR payloads
 * without relying on third-party image hosts.
 */

function tlv(id: string, value: string): string {
  const len = value.length.toString().padStart(2, '0');
  return `${id}${len}${value}`;
}

export function crc16Ccitt(payload: string): string {
  let crc = 0xffff;
  for (let i = 0; i < payload.length; i++) {
    crc ^= payload.charCodeAt(i) << 8;
    for (let j = 0; j < 8; j++) {
      if ((crc & 0x8000) !== 0) {
        crc = ((crc << 1) ^ 0x1021) & 0xffff;
      } else {
        crc = (crc << 1) & 0xffff;
      }
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}

export function stripVietnameseDiacritics(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .replace(/[^a-zA-Z0-9 .,-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export interface VietQrParams {
  bankBin: string;
  accountNumber: string;
  amount?: number;
  purpose?: string;
}

export function buildVietQrPayload({
  bankBin,
  accountNumber,
  amount,
  purpose,
}: VietQrParams): string {
  const cleanBin = bankBin.replace(/\D/g, '');
  const cleanAccount = accountNumber.replace(/\s+/g, '');
  if (!cleanBin || !cleanAccount) {
    return '';
  }

  const normalizedAmount =
    typeof amount === 'number' && Number.isFinite(amount) && amount > 0
      ? Math.round(amount)
      : 0;

  const merchantBeneficiary =
    tlv('00', cleanBin) + tlv('01', cleanAccount);

  const merchantAccountInfo =
    tlv('00', 'A000000727') +
    tlv('01', merchantBeneficiary) +
    tlv('02', 'QRIBFTTA');

  let body = '';
  body += tlv('00', '01'); // Payload Format Indicator
  body += tlv('01', normalizedAmount > 0 ? '12' : '11'); // 12 = dynamic, 11 = static
  body += tlv('38', merchantAccountInfo);
  body += tlv('53', '704'); // VND currency code

  if (normalizedAmount > 0) {
    body += tlv('54', String(normalizedAmount));
  }

  body += tlv('58', 'VN'); // Country code

  const safePurpose = purpose
    ? stripVietnameseDiacritics(purpose).slice(0, 50)
    : '';
  if (safePurpose) {
    body += tlv('62', tlv('08', safePurpose));
  }

  const rawForCrc = `${body}6304`;
  return `${rawForCrc}${crc16Ccitt(rawForCrc)}`;
}

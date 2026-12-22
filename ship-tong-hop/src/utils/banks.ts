export interface VietnamBank {
  bin: string;
  shortName: string;
  name: string;
}

export const VIETNAM_BANKS: VietnamBank[] = [
  { bin: '970422', shortName: 'MBBank', name: 'Ngân hàng TMCP Quân đội' },
  { bin: '970436', shortName: 'Vietcombank', name: 'Ngân hàng Ngoại thương Việt Nam' },
  { bin: '970407', shortName: 'Techcombank', name: 'Ngân hàng Kỹ thương Việt Nam' },
  { bin: '970415', shortName: 'VietinBank', name: 'Ngân hàng Công thương Việt Nam' },
  { bin: '970418', shortName: 'BIDV', name: 'Ngân hàng Đầu tư và Phát triển VN' },
  { bin: '970405', shortName: 'Agribank', name: 'Ngân hàng NN&PTNT Việt Nam' },
  { bin: '970416', shortName: 'ACB', name: 'Ngân hàng Á Châu' },
  { bin: '970432', shortName: 'VPBank', name: 'Ngân hàng Việt Nam Thịnh Vượng' },
  { bin: '970423', shortName: 'TPBank', name: 'Ngân hàng Tiên Phong' },
  { bin: '970403', shortName: 'Sacombank', name: 'Ngân hàng Sài Gòn Thương Tín' },
  { bin: '970441', shortName: 'VIB', name: 'Ngân hàng Quốc tế Việt Nam' },
  { bin: '970437', shortName: 'HDBank', name: 'Ngân hàng Phát triển TP.HCM' },
  { bin: '970448', shortName: 'OCB', name: 'Ngân hàng Phương Đông' },
  { bin: '970426', shortName: 'MSB', name: 'Ngân hàng Hàng hải Việt Nam' },
  { bin: '970443', shortName: 'SHB', name: 'Ngân hàng Sài Gòn - Hà Nội' },
  { bin: '970431', shortName: 'Eximbank', name: 'Ngân hàng Xuất Nhập khẩu VN' },
  { bin: '970440', shortName: 'SeABank', name: 'Ngân hàng Đông Nam Á' },
  { bin: '970454', shortName: 'BVBank', name: 'Ngân hàng Bản Việt' },
];

export function findBankByBin(bin: string): VietnamBank | undefined {
  return VIETNAM_BANKS.find((bank) => bank.bin === bin);
}

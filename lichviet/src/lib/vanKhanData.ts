import { LUNAR_MONTH_NAMES, type DayDetailInfo } from './vietnameseLunar';

export interface VanKhanTemplate {
  id: string;
  title: string;
  occasion: string;
  summary: string;
  offerings: string;
  buildBody: (dateClause: string, homeowner: string) => string;
}

export function formatVietnameseLunarDateClause(detail: DayDetailInfo): string {
  const monthText = `${LUNAR_MONTH_NAMES[detail.lunar.month]}${detail.lunar.leap ? ' (Nhuận)' : ''}`;
  return `ngày ${detail.lunar.day} ${monthText}, năm ${detail.yearCanChi} (${detail.lunar.year})`;
}

export const VAN_KHAN_TEMPLATES: VanKhanTemplate[] = [
  {
    id: 'mung-1-ram',
    title: 'Văn khấn Mùng 1 & Ngày Rằm',
    occasion: 'Cúng Thổ Công, Thần Linh và Gia Tiên hàng tháng',
    summary: 'Dùng vào ngày Sóc (Mùng 1) và ngày Vọng (Rằm 15) Âm lịch tại bàn thờ gia đình.',
    offerings: 'Hương, hoa tươi, trầu cau, ngũ quả, nước sạch hoặc trà, bánh kẹo (hoặc mâm cơm mặn/chay).',
    buildBody: (dateClause, homeowner) => `Nam mô A Di Đà Phật! (3 lần)

Con lạy chín phương Trời, mười phương Chư Phật, Chư Phật mười phương.
Con kính lạy Hoàng Thiên Hậu Thổ chư vị Tôn thần.
Con kính lạy ngài Đông Trù Tư Mệnh Táo Phủ Thần Quân.
Con kính lạy ngài Bản gia Thổ Địa Long Mạch Tôn thần.
Con kính lạy các ngài Ngũ Phương, Ngũ Thổ, Phúc Đức Chính Thần.
Con kính lạy Tổ Tiên nội ngoại họ nhà chúng con.

Tín chủ con là: ${homeowner}
Hôm nay là ${dateClause}.

Tín chủ con thành tâm sắm sửa hương hoa lễ vật, trà quả thắp nén tâm hương dâng lên trước án. Chúng con kính mời chư vị Tôn thần, Gia tiên nội ngoại cúi xin thương xót tín chủ, giáng lâm trước án chứng giám lòng thành, thụ hưởng lễ vật.

Cúi xin các Ngài phù hộ độ trì cho toàn gia chúng con luôn mạnh khỏe, bình an, gia đạo thuận hòa, công việc hanh thông, vạn sự tốt lành.

Chúng con lễ bạc tâm thành, trước án kính lễ, cúi xin được phù hộ độ trì.
Nam mô A Di Đà Phật! (3 lần)`,
  },
  {
    id: 'ong-cong-ong-tao',
    title: 'Văn khấn Ông Công Ông Táo (23 Tháng Chạp)',
    occasion: 'Tiễn Táo Quân chầu Trời cuối năm',
    summary: 'Cúng trước 12 giờ trưa ngày 23 tháng Chạp Âm lịch để tiễn chư vị Táo Quân.',
    offerings: 'Hương hoa, trầu cau, mâm cỗ mặn/chay, 3 bộ mũ áo Táo Quân, cá chép sống để phóng sinh.',
    buildBody: (dateClause, homeowner) => `Nam mô A Di Đà Phật! (3 lần)

Con lạy chín phương Trời, mười phương Chư Phật, Chư Phật mười phương.
Con kính lạy ngài Đông Trù Tư Mệnh Táo Phủ Thần Quân.

Tín chủ con là: ${homeowner}
Hôm nay là ${dateClause}, nhân tiết cuối năm tiễn ngài Táo Quân về chầu Thượng Đế.

Tín chủ con thành tâm sắp sửa hương hoa phẩm vật, xiêm hài áo mũ kính dâng Tôn thần. Thắp nén tâm hương tín chủ con thành tâm kính bái.

Chúng con kính mời ngài Đông Trù Tư Mệnh Táo Phủ Thần Quân hiển linh trước án hưởng thụ lễ vật. Cúi xin Tôn thần gia ân xá tội cho mọi lỗi lầm trong năm qua gia chủ chúng con sai phạm; xin Tôn thần ban phước lộc, phù hộ toàn gia chúng con trai gái, già trẻ sức khỏe dồi dào, an khang thịnh vượng, vạn sự tốt lành.

Giãi tấm lòng thành, cúi xin chứng giám.
Nam mô A Di Đà Phật! (3 lần)`,
  },
  {
    id: 'giao-thua',
    title: 'Văn khấn Đêm Giao Thừa (Ngoài trời)',
    occasion: 'Tiễn Cựu Niên, đón Tân Niên lúc 00:00 Mùng 1 Tết',
    summary: 'Nghi lễ Trừ Tịch thiêng liêng đón vị Hành Khiển mới và tiễn vị Hành Khiển năm cũ.',
    offerings: 'Hương, đèn nến, hoa tươi, trầu cau, rượu trà, bánh chưng, xôi gấc, gà luộc hoặc mâm chay.',
    buildBody: (dateClause, homeowner) => `Nam mô A Di Đà Phật! (3 lần)

Con kính lạy chín phương Trời, mười phương Chư Phật, Chư Phật mười phương.
Con kính lạy Đức Đương Lai Hạ Sinh Di Lặc Tôn Phật.
Con kính lạy Hoàng Thiên, Hậu Thổ, chư vị Tôn thần.
Con kính lạy ngài Cựu niên Đương cai Hành Khiển và ngài Tân niên Đương cai Hành Khiển, Thái Tuế Chí Đức Tôn thần.
Con kính lạy ngài Bản cảnh Thành Hoàng chư vị Đại Vương, ngài Bản xứ Thần linh Thổ Địa, Phúc Đức Chính Thần.

Nay là phút giao thừa thiêng liêng, ${dateClause}.
Tín chủ con là: ${homeowner}

Nhân phút giao thừa năm cũ vừa qua, năm mới vừa đến, tam dương khai thái, vạn tượng canh tân. Tín chủ con thành tâm sắm sửa hương hoa lễ vật, dâng lên trước án, kính cẩn tiễn đưa vị Thần năm cũ và nghênh đón vị Thần năm mới giáng lâm chứng giám.

Cúi xin chư vị Tôn thần phù hộ độ trì cho gia đình chúng con một năm mới bình an vô sự, sức khỏe dồi dào, gia đạo êm ấm, tài lộc hanh thông, sở cầu như ý, sở nguyện tòng tâm.

Tín chủ con lễ bạc tâm thành, cúi đầu kính lễ.
Nam mô A Di Đà Phật! (3 lần)`,
  },
  {
    id: 'gio-gia-tien',
    title: 'Văn khấn Ngày Giỗ (Cúng Gia Tiên)',
    occasion: 'Tưởng nhớ công ơn ông bà, tổ tiên ngày kỵ nhật',
    summary: 'Dùng trong lễ cúng chính kỵ hoặc tiên thường để tưởng niệm người thân đã khuất.',
    offerings: 'Mâm cơm cúng truyền thống, hương hoa, trầu cau, rượu nước, trái cây tươi.',
    buildBody: (dateClause, homeowner) => `Nam mô A Di Đà Phật! (3 lần)

Con lạy chín phương Trời, mười phương Chư Phật, Chư Phật mười phương.
Con kính lạy Đức Hoàng Thiên Hậu Thổ chư vị Tôn thần.
Con kính lạy ngài Bản gia Thổ Công, Táo Quân, Long Mạch Tôn thần.
Con kính lạy Tổ Tiên nội ngoại họ nhà chúng con.

Hôm nay là ${dateClause}, nhân ngày chính kỵ tưởng niệm hương linh gia tiên.
Tín chủ con là: ${homeowner} cùng toàn thể con cháu trong gia đình.

Nhớ công ơn sinh thành dưỡng dục, đạo lý uống nước nhớ nguồn, chúng con thành tâm sắm sửa lễ vật, cơm canh hương hoa, thắp nén tâm hương dâng lên trước án.

Kính mời hương linh người quá cố cùng chư vị Cao Tằng Tổ Khảo, Cao Tằng Tổ Tỷ, Bá Thúc Huynh Đệ, Cô Di Tỷ Muội nội ngoại đồng lai chứng giám lòng thành, thụ hưởng lễ vật.

Cúi xin tiên tổ phù hộ độ trì cho con cháu đời đời hiếu thuận, gia đạo bình an, học hành tấn tới, sự nghiệp vững bền.

Chúng con lễ bạc tâm thành, cúi xin chứng giám.
Nam mô A Di Đà Phật! (3 lần)`,
  },
  {
    id: 'khai-truong',
    title: 'Văn khấn Khai trương (Cửa hàng / Công ty)',
    occasion: 'Mở hàng đầu năm hoặc khai trương cơ sở kinh doanh mới',
    summary: 'Cầu mong buôn may bán đắt, đối tác thuận hòa, công việc hanh thông phát đạt.',
    offerings: 'Hương, đèn nến, hoa đồng tiền/cúc, mâm ngũ quả, trầu cau, xôi, gà luộc (hoặc lễ chay), trà rượu.',
    buildBody: (dateClause, homeowner) => `Nam mô A Di Đà Phật! (3 lần)

Con lạy chín phương Trời, mười phương Chư Phật, Chư Phật mười phương.
Con kính lạy quan Đương Niên Hành Khiển Thái Tuế Đức Tôn thần.
Con kính lạy các ngài Bản cảnh Thành Hoàng chư vị Đại Vương.
Con kính lạy ngài Bản xứ Thần Linh Thổ Địa, Thần Tài vị tiền, các ngài Ngũ Phương, Ngũ Thổ, Long Mạch Tài Thần.

Tín chủ con là: ${homeowner}
Hôm nay là ngày lành tháng tốt, ${dateClause}.

Tín chủ con thành tâm sắm sửa lễ vật, hương hoa trà quả, thắp nén tâm hương dâng lên trước án, kính cáo chư vị Tôn thần cho phép chúng con làm lễ khai trương khởi đầu công việc kinh doanh.

Kính mời chư vị Tôn thần, Thần Tài, Thổ Địa giáng lâm trước án chứng giám lòng thành, thụ hưởng lễ vật. Cúi xin các Ngài phù hộ độ trì cho cơ sở làm ăn buôn bán thuận buồm xuôi gió, khách hàng gần xa tin yêu tìm đến, đối tác hòa hợp, tài lộc dồi dào, mọi việc hanh thông viên mãn.

Chúng con lễ bạc tâm thành, trước án kính lễ, cúi xin được phù hộ độ trì.
Nam mô A Di Đà Phật! (3 lần)`,
  },
];

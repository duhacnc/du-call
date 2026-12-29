const V = require('../app/src/main/assets/engine.js');
let bad = 0, n = 0;
function eq(got, want, label) { n++; if (got !== want) { bad++; console.log('SAI', label, '->', JSON.stringify(got), 'mong đợi', JSON.stringify(want)); } }
const telex = {
  'tieengs Vieetj':'tiếng Việt', 'ddinhr chops':'đỉnh chóp', 'nhaapj lieeuj bawngf giongj nois':'nhập liệu bằng giọng nói',
  'dduwowngf':'đường', 'dduowngf':'đường', 'truowngf':'trường', 'nguowif':'người', 'muwa':'mưa', 'muaw':'mưa', 'thuowr':'thuở',
  'hoaf':'hòa', 'khoer':'khỏe', 'thuys':'thúy', 'quas':'quá', 'quyeenr':'quyển', 'gif':'gì', 'gias':'giá', 'ginf':'gìn',
  'khuyeens':'khuyến', 'ngoafi':'ngoài', 'toans':'toán', 'hoawcj':'hoặc', 'awn':'ăn', 'vieetj':'việt', 'vietej':'việt',
  'DDAAYF':'ĐẦY', 'Haf Nooij':'Hà Nội', 'chuyeenj':'chuyện', 'nghieeng':'nghiêng', 'yeeu':'yêu', 'ruowuj':'rượu',
  'tuw':'tư', 'w':'ư', 'ww':'w', 'ass':'as', 'ddd':'dd', 'aaa':'aa', 'hello':'hello', 'data':'dât', 'dataa':'data', 'windows':'ưindows',
  'xoas':'xóa', 'muaf':'mùa', 'cuar':'của', 'nghiax':'nghĩa', 'hocj':'học', 'toiz':'toiz', 'toisz':'toi'
};
for (const [k, v] of Object.entries(telex)) eq(V.typeString(k), v, k);
const vni = { 'tie61ng Vie65t':'tiếng Việt', 'd9u7o7ng2':'đường', 'a8n':'ăn', 'ngu7o7i2':'người', '2026':'2026' };
for (const [k, v] of Object.entries(vni)) eq(V.typeString(k, { method:'vni' }), v, k);
eq(V.typeString('hoaf thuys', { modern:true }), 'hoà thuý', 'kiểu mới');
eq(V.typeString('tieengs', { method:'off' }), 'tieengs', 'tắt');
eq(V.spoken('chào bạn dấu phẩy khỏe không dấu chấm hỏi xuống dòng mai gặp dấu chấm'), 'chào bạn, khỏe không?\nMai gặp.', 'lệnh giọng nói');
eq(V.join('', 'xin chào'), 'Xin chào', 'viết hoa đầu');
eq(V.join('Xin chào', ', bạn'), 'Xin chào, bạn', 'dấu câu');
eq(V.join('Xong.', 'tiếp'), 'Xong. Tiếp', 'sau dấu chấm');
eq(V.typeString('Ddawks Lawks'), 'Đắk Lắk', 'âm cuối k');
eq(V.typeInside('toa', 'n', 's'), 'toán', 'dấu giữa từ');
eq(V.typeInside('to', 'an', 'n'), null, 'chữ thường giữa từ');
eq(V.keep('test'), true, 'tiếng Anh');
eq(V.keep('as'), false, 'á vẫn gõ được');
eq(V.isAddress('www.'), true, 'địa chỉ web');
eq(V.isAddress('Việt.'), false, 'câu thường');

// Nhận biết âm tiết và đoán từ khi gõ sai
eq(V.isSyllable('bạn') && V.isSyllable('chào') && V.isSyllable('người'), true, 'isSyllable đúng');
eq(V.isSyllable('bqn') || V.isSyllable('zalo'), false, 'isSyllable sai');
{
  const known = t => ({ ban: 5, 'bạn': 9, 'chào': 9 })[t] || 0, o = { method: 'telex' };
  eq(V.fixes('bqn', o, known)[0].text, 'ban', 'fixes phím lân cận');
  eq(V.fixes('bnaj', o, known)[0].text, 'bạn', 'fixes đảo phím');
  eq(V.fixes('x', o, known).length, 0, 'fixes từ quá ngắn');
}
console.log(`${n - bad}/${n} đạt`);
process.exit(bad ? 1 : 0);

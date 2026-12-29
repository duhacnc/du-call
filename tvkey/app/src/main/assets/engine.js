// Bộ gõ Telex / VNI. Dùng chung cho app và kiểm thử.
(function (root) {
  const BASE = 'aăâeêioôơuưy';
  const TONED = ['aáàảãạ','ăắằẳẵặ','âấầẩẫậ','eéèẻẽẹ','êếềểễệ','iíìỉĩị','oóòỏõọ','ôốồổỗộ','ơớờởỡợ','uúùủũụ','ưứừửữự','yýỳỷỹỵ'];
  const ONSET = ['','b','c','ch','d','đ','g','gh','gi','h','k','kh','l','m','n','ng','ngh','nh','p','ph','qu','r','s','t','th','tr','v','x'];
  const CODA = ['','c','ch','k','m','n','ng','nh','p','t'];
  const NUCLEI = ('a ă â e ê i o ô ơ u ư y ai ao au ay âu ây eo êu ia iê iu oa oă oe oi ôi ơi oo ua uâ uê ui uô uơ uy ưa ưi ưu ươ ' +
    'iêu yê yêu oai oay oao oeo uây uôi uya uyê uyu ươi ươu').split(' ');
  // Dạng chưa đủ dấu, chấp nhận trong lúc đang gõ dở
  const PARTIAL = ['ie','ye','uo','ưo','uye','ieu','yeu','uoi','uou','ưoi','ưou','uay'];

  const isUpper = c => c !== c.toLowerCase();
  const like = (c, model) => isUpper(model) ? c.toUpperCase() : c;

  function split(word) {
    let tone = 0, plain = '';
    for (const ch of word) {
      const low = ch.toLowerCase();
      let out = ch;
      for (let i = 0; i < TONED.length; i++) {
        const t = TONED[i].indexOf(low);
        if (t >= 0) { if (t) tone = t; out = like(BASE[i], ch); break; }
      }
      plain += out;
    }
    return { plain, tone };
  }

  function parts(plain) {
    const s = plain.toLowerCase();
    const isV = c => BASE.includes(c);
    let i = 0;
    while (i < s.length && !isV(s[i])) i++;
    if (s.startsWith('qu')) i = 2;
    else if (s.startsWith('gi') && s.length > 2 && isV(s[2])) i = 2;
    let j = i;
    while (j < s.length && isV(s[j])) j++;
    return { onset: s.slice(0, i), nucleus: s.slice(i, j), coda: s.slice(j), start: i };
  }

  function valid(plain) {
    const p = parts(plain);
    if (!ONSET.includes(p.onset)) return false;
    if (!p.nucleus) return p.coda === '';
    if (!CODA.includes(p.coda)) return false;
    return NUCLEI.includes(p.nucleus) || PARTIAL.includes(p.nucleus);
  }

  function place(plain, tone, modern) {
    if (!tone) return plain;
    const p = parts(plain), n = p.nucleus;
    if (!n) return plain;
    let k = -1;
    for (let i = 0; i < n.length; i++) if ('ăâêôơư'.includes(n[i])) k = i;
    if (k < 0) {
      if (n.length === 1) k = 0;
      else if (p.coda) k = n.length - 1;
      else if (n.length === 3) k = 1;
      else k = modern && ['oa','oe','uy'].includes(n) ? 1 : 0;
    }
    const at = p.start + k, ch = plain[at];
    const row = BASE.indexOf(ch.toLowerCase());
    return plain.slice(0, at) + like(TONED[row][tone], ch) + plain.slice(at + 1);
  }

  const setAt = (s, i, c) => s.slice(0, i) + like(c, s[i]) + s.slice(i + 1);

  // Đổi dấu mũ/móc trên nguyên âm. map: {a:'â'}. Trả về {plain, undo} hoặc null.
  function mark(plain, map) {
    const low = plain.toLowerCase();
    for (let i = low.length - 1; i >= 0; i--) {
      if (map[low[i]]) {
        const next = setAt(plain, i, map[low[i]]);
        if (valid(next)) return { plain: next, undo: false };
      }
    }
    for (let i = low.length - 1; i >= 0; i--) {
      const from = Object.keys(map).find(k => map[k] === low[i]);
      if (from) return { plain: setAt(plain, i, from), undo: true };
    }
    return null;
  }

  function horn(plain) {
    const p = parts(plain), low = plain.toLowerCase(), n = p.nucleus, a = p.start;
    if (n.startsWith('uo') || n.startsWith('ưo') || n.startsWith('uơ')) {
      // "thuở", "huơ": không có âm cuối thì chỉ móc chữ o
      let next = setAt(plain, a + 1, 'ơ');
      if (p.coda || n.length > 2) next = setAt(next, a, 'ư');
      if (valid(next)) return { plain: next, undo: false };
    }
    if (n === 'ua' && !p.coda) return { plain: setAt(plain, a, 'ư'), undo: false };
    if (n.includes('ư') || n.includes('ơ') || n.includes('ă')) {
      let next = plain;
      for (let i = 0; i < low.length; i++) {
        const back = { 'ư': 'u', 'ơ': 'o', 'ă': 'a' }[low[i]];
        if (back) next = setAt(next, i, back);
      }
      return { plain: next, undo: true };
    }
    if (n === 'oa') return mark(plain, { a: 'ă' });
    return mark(plain, { o: 'ơ', u: 'ư', a: 'ă' });
  }

  // Gõ thêm một phím vào từ đang soạn, trả về từ mới.
  function type(word, key, opts) {
    const method = (opts && opts.method) || 'telex';
    const modern = !!(opts && opts.modern);
    const literal = word + key;
    if (method === 'off') return literal;
    const { plain, tone } = split(word);
    if (!valid(plain)) return literal;
    const k = key.toLowerCase();
    const telex = method === 'telex';
    const done = (pl, t) => place(pl, t, modern);
    const undo = (pl, t) => place(pl, t, modern) + key;
    const hasVowel = !!parts(plain).nucleus;

    const t = telex ? 'zsfrxj'.indexOf(k) : '012345'.indexOf(k);
    if (t >= 0 && hasVowel) {
      if (t === 0) return tone ? done(plain, 0) : literal;
      const coda = parts(plain).coda;
      if (['c','ch','k','p','t'].includes(coda) && t !== 1 && t !== 5) return literal;
      return tone === t ? undo(plain, 0) : done(plain, t);
    }

    const isD = telex ? k === 'd' : k === '9';
    if (isD && plain) {
      const c = plain[0].toLowerCase();
      if (c === 'd') return done(setAt(plain, 0, 'đ'), tone);
      if (c === 'đ') return undo(setAt(plain, 0, 'd'), tone);
    }

    let r = null;
    if (telex && 'aeo'.includes(k)) r = mark(plain, { [k]: { a: 'â', e: 'ê', o: 'ô' }[k] });
    else if (!telex && k === '6') r = mark(plain, { a: 'â', e: 'ê', o: 'ô' });
    else if (telex && k === 'w') {
      if (hasVowel) r = horn(plain);
      else if (valid(plain + 'ư')) return plain + like('ư', key);
    }
    else if (!telex && k === '7') r = horn(plain);
    else if (!telex && k === '8') r = mark(plain, { a: 'ă' });

    if (telex && k === 'w' && plain.toLowerCase().endsWith('ư') && !parts(plain).coda && word.length === plain.length && parts(plain).nucleus === 'ư')
      return plain.slice(0, -1) + key;
    if (r) return r.undo ? undo(r.plain, tone) : done(r.plain, tone);

    let next = plain + key;
    // "uơ" thành "ươ" khi từ còn đi tiếp: đường, người, rượu
    const q = parts(next);
    if ((q.nucleus + q.coda).startsWith('uơ') && (q.nucleus + q.coda).length > 2) next = setAt(next, q.start, 'ư');
    return valid(next) ? done(next, tone) : literal;
  }

  function typeString(s, opts) {
    let out = '', word = '';
    for (const ch of s) {
      if (/[\p{L}\d]/u.test(ch)) word = type(word, ch, opts);
      else { out += word + ch; word = ''; }
    }
    return out + word;
  }

  // Từ tiếng Anh hay bị Telex bỏ dấu nhầm: gõ xong thì trả về như đã gõ
  const ENGLISH = new Set(('www test tests list post cost fast last best rest window windows password wifi web news ' +
    'google software website browser user server power new view review follow show download answer').split(' '));
  const keep = raw => ENGLISH.has(raw.toLowerCase());
  // Đang gõ địa chỉ web hoặc email thì không bỏ dấu
  const isAddress = token => /@|:\/\/|^www\.|\.(com|vn|net|org)\b/i.test(token);

  // Gõ phím dấu khi con trỏ nằm giữa từ. Trả về từ đã sửa, hoặc null nếu phím là chữ thường.
  function typeInside(left, right, key, opts) {
    if (!parts(split(left).plain).nucleus) return null;
    const word = left + right, next = type(word, key, opts);
    return next !== word + key && next.length <= word.length ? next : null;
  }

  // Lệnh đọc bằng giọng nói -> ký hiệu
  function spoken(text) {
    const cmds = [['xuống dòng', '\n'], ['dấu chấm hỏi', '?'], ['dấu chấm than', '!'], ['dấu hai chấm', ':'],
      ['dấu chấm phẩy', ';'], ['dấu chấm', '.'], ['dấu phẩy', ',']];
    let s = text.normalize('NFC');
    for (const [say, sym] of cmds)
      s = s.replace(new RegExp('(^|\\s)' + say + '(?=\\s|$)', 'giu'), () => sym === '\n' ? '\n' : sym);
    return s.replace(/ *\n */g, '\n')
      .replace(/([.?!]\s+|\n)(\p{Ll})/gu, (m, a, b) => a + b.toUpperCase());
  }

  // Ghép đoạn vừa đọc vào trước/sau con trỏ
  function join(before, piece) {
    if (!piece) return before;
    if (!before || /[.?!]\s*$|\n$/.test(before)) piece = piece.replace(/\p{Ll}/u, c => c.toUpperCase());
    const space = before && !/\s$/.test(before) && !/^[.,?!:;\n]/.test(piece) ? ' ' : '';
    return before + space + piece;
  }

  // Âm tiết tiếng Việt hoàn chỉnh (đủ dấu mũ/móc, dấu thanh hợp với âm cuối)
  function isSyllable(word) {
    const { plain, tone } = split(word);
    if (!plain || !valid(plain)) return false;
    const p = parts(plain);
    if (!p.nucleus || !NUCLEI.includes(p.nucleus)) return false;
    if (['c', 'ch', 'k', 'p', 't'].includes(p.coda) && tone && tone !== 1 && tone !== 5) return false;
    return true;
  }

  // Bàn phím QWERTY: các phím lân cận, dùng để đoán gõ nhầm phím
  const ROWS = ['qwertyuiop', 'asdfghjkl', 'zxcvbnm'];
  const NEAR = {};
  ROWS.forEach((row, r) => [...row].forEach((c, i) => {
    NEAR[c] = [row[i - 1], row[i + 1], ROWS[r - 1]?.[i], ROWS[r - 1]?.[i + 1], ROWS[r + 1]?.[i - 1], ROWS[r + 1]?.[i]].filter(Boolean);
  }));

  // Đoán từ đúng khi gõ sai: thử đảo/xóa/thêm/thay phím trên chuỗi phím đã bấm, giữ lại kết quả
  // là âm tiết hợp lệ. known(text) trả về điểm >0 nếu từ có trong từ điển. Trả về mảng {text, cost} tăng dần.
  function fixes(raw, opts, known) {
    const r = raw.toLowerCase();
    if (r.length < 2 || r.length > 9 || !/^[a-z0-9]+$/.test(r)) return [];
    const alphabet = 'abcdefghijklmnopqrstuvwxyz' + ((opts && opts.method) === 'vni' ? '0123456789' : '');
    const out = new Map();
    const add = (cand, cost) => {
      const text = typeString(cand, opts);
      if (!isSyllable(text)) return;
      const w = known(text);
      const total = cost - (w > 0 ? 2.2 + Math.min(1.5, Math.log10(1 + w) / 2) : 0);
      if (!out.has(text) || out.get(text) > total) out.set(text, total);
    };
    for (let i = 0; i < r.length; i++) {
      add(r.slice(0, i) + r.slice(i + 1), r[i] === r[i - 1] || r[i] === r[i + 1] ? 0.5 : 1.3);
      if (i + 1 < r.length && r[i] !== r[i + 1]) add(r.slice(0, i) + r[i + 1] + r[i] + r.slice(i + 2), 1);
      for (const c of alphabet) {
        if (c === r[i]) continue;
        add(r.slice(0, i) + c + r.slice(i + 1), (NEAR[r[i]] || []).includes(c) ? 1 : 2.6);
      }
    }
    for (let i = 0; i <= r.length; i++) for (const c of alphabet) add(r.slice(0, i) + c + r.slice(i), 1.6);
    return [...out].map(([text, cost]) => ({ text, cost })).sort((a, b) => a.cost - b.cost);
  }

  const api = { type, typeString, typeInside, keep, isAddress, spoken, join, isSyllable, fixes };
  if (typeof module !== 'undefined') module.exports = api; else root.Viet = api;
})(this);

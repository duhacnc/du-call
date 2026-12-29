// Gợi ý từ, tự sửa, vuốt để gõ, ảnh nền, dịch nhanh. Nạp sau look.js; cần HOST.before/replace/textToTranslate...
for (const [k, v] of Object.entries({ suggest: true, autocorrect: true, swipe: true })) look[k] ??= v;
const bare = w => w.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase();

// ---- Từ điển ----
const freq = new Map(), pairs = new Map(), byBare = new Map();
function addWord(word, prev, n = 1) {
  const w = word.toLowerCase();
  if (!freq.has(w)) { const b = bare(w); byBare.set(b, [...(byBare.get(b) || []), w]); }
  freq.set(w, (freq.get(w) || 0) + n);
  if (prev) { const p = pairs.get(prev) || new Map(); p.set(w, (p.get(w) || 0) + n); pairs.set(prev, p); }
}
for (const phrase of SEED.split(/[|\n]/)) phrase.trim().split(/\s+/).filter(Boolean).forEach((w, i, all) => addWord(w, all[i - 1]?.toLowerCase()));
let learned = load('learned', []);
for (const [w, prev] of learned) addWord(w, prev, 3);
function learn(head) {
  const m = head.match(/(?:(\p{L}+) +)?(\p{L}+)$/u);
  if (!m || m[2].length > 7 || HOST.secret()) return;
  const item = [m[2].toLowerCase(), m[1]?.toLowerCase()];
  addWord(item[0], item[1], 3);
  learned.push(item); learned = learned.slice(-1500); save('learned', learned);
}

const lastWords = () => {
  const m = HOST.before().match(/(?:(\p{L}+) +)?(\p{L}*)$/u);
  return { prev: m?.[1]?.toLowerCase(), word: m?.[2] || '' };
};
const score = (w, prev) => (pairs.get(prev)?.get(w) || 0) * 50 + (freq.get(w) || 0);
const rank = (list, prev) => [...new Set(list)].sort((a, b) => score(b, prev) - score(a, prev));
const oneEdit = (a, b) => {
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0; while (i < a.length && a[i] === b[i]) i++;
  return a.slice(i + 1) === b.slice(i + 1) || a.slice(i) === b.slice(i + 1) || a.slice(i + 1) === b.slice(i);
};
let appending = false; // gợi ý là từ tiếp theo, không thay từ đang gõ
function suggestions() {
  appending = false;
  const { prev, word } = lastWords();
  if (!word) return prev ? rank(pairs.get(prev)?.keys() || [], prev).slice(0, 3) : [];
  const w = word.toLowerCase(), b = bare(w);
  // gõ không dấu vẫn ra từ có dấu; đã có dấu thì chỉ gợi ý từ cùng dấu
  let found = [...freq.keys()].filter(x => x !== w && (w === b ? bare(x).startsWith(b) : x.startsWith(w)));
  if (!found.length && !freq.has(w) && b.length > 2) found = [...freq.keys()].filter(x => oneEdit(bare(x), b));
  const exact = w === b ? found.filter(x => bare(x) === b) : [];
  if (!found.length && freq.has(w)) { appending = true; return rank(pairs.get(w)?.keys() || [], w).slice(0, 3); }
  const fixes = look.autocorrect && !HOST.english() ? candidates(word).slice(0, 2).map(f => f.text) : []; // đáp án sửa lỗi lên đầu
  return [...new Set([...fixes, ...rank(exact, prev), ...rank(found, prev).filter(x => !exact.includes(x))])].slice(0, 3);
}
const matchCase = (w, like) => like && like[0] !== like[0].toLowerCase() ? w[0].toUpperCase() + w.slice(1) : w;
function choose(w) {
  const { word } = lastWords();
  if (appending) HOST.replace(0, ' ' + w + ' ');
  else HOST.replace(word.length, matchCase(w, word || (shift ? 'A' : 'a')) + ' ');
  learn(HOST.before().trimEnd());
  autoShift(); draw();
}
// ---- Tự sửa lỗi gõ ----
// Tiếng Việt: từ đang gõ không phải âm tiết hợp lệ (vd "bqn", "chaoo") thì thử đảo, xóa, thêm, thay phím
// lân cận trên chuỗi phím đã bấm; chỉ tự sửa khi có đúng một đáp án rõ ràng hơn hẳn.
const known = t => freq.get(t) || 0;
function candidates(word) {
  const w = word.toLowerCase();
  if (w.length < 2 || w.length > 9 || /\d/.test(w) || HOST.secret() || Viet.keep(w)) return [];
  if (freq.has(w) || Viet.isSyllable(w)) return [];
  if (word === word.toUpperCase() && word.length > 1) return []; // viết tắt: COD, CCCD...
  const typed = word === composed && raw ? raw : bare(w);
  return Viet.fixes(typed, cfg, known).slice(0, 8);
}
// Tiếng Anh: một số lỗi gõ phổ biến
const EN_FIX = Object.fromEntries(('teh the|adn and|taht that|waht what|wiht with|recieve receive|definately definitely|seperate separate|occured occurred|thier their|becuase because|beleive believe|freind friend|wich which|alot a lot|tommorow tomorrow|untill until|wierd weird|acheive achieve|adress address|begining beginning|calender calendar|commited committed|enviroment environment|existance existence|gaurd guard|goverment government|happend happened|knowlege knowledge|neccessary necessary|noticable noticeable|persistant persistent|posible possible|prefered preferred|publically publicly|realy really|succesful successful|suprise surprise|tomorow tomorrow|truely truly|usualy usually|wether whether|writting writing|dont don\'t|doesnt doesn\'t|cant can\'t|wont won\'t|didnt didn\'t|im I\'m|ive I\'ve|youre you\'re|thats that\'s|whats what\'s|isnt isn\'t|arent aren\'t|wasnt wasn\'t|couldnt couldn\'t|shouldnt shouldn\'t|wouldnt wouldn\'t').split('|').map(x => x.split(' ').length > 2 ? [x.split(' ')[0], x.split(' ').slice(1).join(' ')] : x.split(' ')));
function bestFix(word) {
  if (HOST.english()) { const f = EN_FIX[word.toLowerCase()]; return f ? matchCase(f, word) : null; }
  const list = candidates(word);
  if (!list.length) return null;
  const [first, second] = list;
  // chắc chắn khi: từ có trong từ điển và hơn hẳn đáp án kế tiếp, hoặc là đáp án duy nhất và chỉ lệch một phím
  if (freq.has(first.text) && (!second || second.cost - first.cost >= 0.5)) return matchCase(first.text, word);
  return list.length === 1 && first.cost <= 1 ? matchCase(first.text, word) : null;
}
let lastFix = null;
const baseInsert = insert;
insert = ch => {
  lastFix = null;
  if (/^[\s.,?!;:]$/.test(ch) && !HOST.secret()) {
    const { word } = lastWords();
    const fixed = look.autocorrect && word && bestFix(word);
    if (fixed && fixed !== word) { HOST.replace(word.length, fixed); lastFix = { orig: word, fixed: fixed + ch }; }
    if (word && !HOST.english()) learn(HOST.before());
  }
  baseInsert(ch);
};
// Bấm xóa ngay sau khi vừa tự sửa thì trả lại chữ đã gõ và nhớ để không sửa từ đó nữa
const baseErase = erase;
erase = () => {
  if (lastFix && HOST.before().endsWith(lastFix.fixed)) {
    const { orig, fixed } = lastFix; lastFix = null;
    HOST.replace(fixed.length, orig + fixed.slice(-1));
    addWord(orig.toLowerCase(), null, 6); learned.push([orig.toLowerCase(), undefined]); save('learned', learned.slice(-1500));
    return;
  }
  lastFix = null; baseErase();
};

// ---- Vuốt để gõ ----
const sample = (points, n = 32) => {
  const d = [0];
  for (let i = 1; i < points.length; i++) d.push(d[i - 1] + Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]));
  const total = d.at(-1) || 1, out = [];
  for (let i = 0, j = 0; i < n; i++) {
    const at = total * i / (n - 1);
    while (j < points.length - 2 && d[j + 1] < at) j++;
    const t = (at - d[j]) / ((d[j + 1] - d[j]) || 1), a = points[j], b = points[j + 1] || a;
    out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
  }
  return out;
};
function decode(path) {
  const centers = {};
  for (const k of kb.querySelectorAll('.k')) {
    const c = k.firstChild.textContent.toLowerCase();
    if (/^[a-z]$/.test(c)) { const r = k.getBoundingClientRect(); centers[c] = [r.x + r.width / 2, r.y + r.height / 2]; }
  }
  if (!centers.q || !centers.p) return [];
  const width = (centers.p[0] - centers.q[0]) / 9, user = sample(path), { prev } = lastWords(), found = [];
  const near = (p, c) => Math.hypot(p[0] - c[0], p[1] - c[1]) < width * 1.3;
  for (const [b, words] of byBare) {
    if (b.length < 2 || !near(path[0], centers[b[0]] || [-999, 0]) || !near(path.at(-1), centers[b.at(-1)] || [-999, 0])) continue;
    const ideal = [...b].filter((c, i) => c !== b[i - 1]).map(c => centers[c]);
    if (ideal.some(x => !x) || ideal.length < 2) continue;
    const shape = sample(ideal);
    const distance = shape.reduce((s, p, i) => s + Math.hypot(p[0] - user[i][0], p[1] - user[i][1]), 0) / shape.length / width;
    const best = rank(words, prev);
    found.push({ words: best, cost: distance - .08 * Math.log(1 + score(best[0], prev)) });
  }
  found.sort((a, b) => a.cost - b.cost);
  if (!found.length || found[0].cost > 1.2) return [];
  return [...found[0].words, ...found.slice(1, 3).map(f => f.words[0])];
}
let path = null, swiping = false, swiped = [];
kb.addEventListener('pointerdown', e => {
  const k = e.target.closest('.k');
  swiped = [];
  path = look.swipe && !HOST.secret() && !HOST.english() && k && /^[a-z]$/i.test(k.firstChild.textContent) ? [[e.clientX, e.clientY]] : null;
});
kb.addEventListener('pointermove', e => {
  if (!path) return;
  path.push([e.clientX, e.clientY]);
  if (!swiping && Math.hypot(e.clientX - path[0][0], e.clientY - path[0][1]) > 28) { swiping = true; stopPress(); }
});
kb.addEventListener('pointerup', () => {
  if (swiping) {
    const words = decode(path);
    if (words.length) {
      const head = HOST.before(), upper = shift ? 'A' : 'a';
      HOST.replace(0, (/[\p{L}\d.,?!]$/u.test(head) ? ' ' : '') + matchCase(words[0], upper));
      swiped = words.slice(1).map(w => matchCase(w, upper));
    }
    autoShift(); draw();
  }
  path = null; swiping = false;
});
kb.addEventListener('pointercancel', () => { path = null; swiping = false; });

// ---- Dịch nhanh ----
let translating = false;
async function translate(from, to) {
  if (translating || HOST.secret()) return;
  const target = HOST.textToTranslate();
  if (!target.text.trim()) return flash('Chưa có chữ để dịch');
  if (new TextEncoder().encode(target.text).length > 500) return flash('Đoạn dài quá, hãy chọn đoạn ngắn hơn');
  translating = true; flash('Đang dịch…');
  try { target.apply(await HOST.translate(target.text, from, to)); flash(''); }
  catch { flash('Không dịch được, thử lại sau'); }
  translating = false; draw();
}
const flash = text => { const live = document.querySelector('#live'); live.textContent = text; if (text) setTimeout(() => { if (live.textContent === text) live.textContent = ''; }, 3000); };

// ---- Cài đặt và ảnh nền ----
function applyBackground() {
  const image = load('bg', '');
  kb.style.background = image ? `linear-gradient(#0003,#0003), url(${image}) center/cover` : '';
}
function pickBackground(file) {
  if (!file) return;
  const img = new Image();
  img.onload = () => {
    const c = document.createElement('canvas'), scale = Math.min(1, 900 / img.width);
    c.width = img.width * scale; c.height = img.height * scale;
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    save('bg', c.toDataURL('image/jpeg', .75)); URL.revokeObjectURL(img.src); applyBackground();
  };
  img.src = URL.createObjectURL(file);
}
const baseSettingsPanel = PANELS.settings;
PANELS.settings = () => {
  const pane = baseSettingsPanel();
  const toggle = (label, key) => el('div', { className: 'opt' }, el('span', { textContent: label }), el('div', {},
    ...[[true, 'Bật'], [false, 'Tắt']].map(([v, t]) => el('button', { textContent: t, className: look[key] === v ? 'on' : '', onclick: () => set(key, v) }))));
  pane.append(toggle('Gợi ý từ', 'suggest'), toggle('Tự sửa lỗi gõ', 'autocorrect'), toggle('Vuốt để gõ', 'swipe'),
    el('div', { className: 'opt' }, el('span', { textContent: 'Ảnh nền' }), el('div', {},
      el('button', { textContent: 'Chọn ảnh', onclick: () => HOST.pickImage(pickBackground) }),
      el('button', { textContent: 'Bỏ', onclick: () => { save('bg', ''); applyBackground(); } }))),
    el('div', { className: 'opt' }, el('span', { textContent: 'Từ đã học' }), el('div', {},
      el('button', { textContent: 'Xóa', onclick: () => { learned = []; save('learned', learned); flash('Đã xóa. Có hiệu lực khi mở lại bàn phím.'); } }))));
  return pane;
};
const baseEditPanel = PANELS.edit;
PANELS.edit = () => {
  const pane = baseEditPanel();
  pane.append(el('button', { textContent: 'Dịch Việt → Anh', onclick: () => translate('vi', 'en') }),
    el('button', { textContent: 'Dịch Anh → Việt', onclick: () => translate('en', 'vi') }));
  return pane;
};

let showTools = false; // người dùng bấm ‹ để lấy lại thanh công cụ
const smartDraw = draw;
draw = () => {
  smartDraw();
  applyBackground();
  if (!look.suggest || showTools || openPanel || clipsOpen || listening || HOST.secret()) return;
  // chỉ thay công cụ khi đang gõ dở một từ hoặc vừa vuốt
  if (!swiped.length && (HOST.english() || !lastWords().word)) return;
  const list = swiped.length ? swiped : suggestions();
  if (!list.length) return;
  const tools = kb.querySelector('#tools');
  const button = (text, cls, fn) => el('button', { textContent: text, className: cls, onpointerdown: e => e.preventDefault(), onclick: fn });
  tools.replaceChildren(tools.firstChild,
    ...list.slice(0, 3).map(w => button(w, 'sg', () => { swiped = []; choose(w); })),
    button('‹', 'back', () => { showTools = true; draw(); }));
};
kb.addEventListener('pointerdown', e => { if (e.target.closest('.k')) showTools = false; }, true);
applyLook(); draw();

// Bàn phím Gõ Việt. Cầu nối Android đọc/ghi vào ô đang nhập.
const ICONS = {
  mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>',
  globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18"/>',
  clip: '<rect x="5" y="5" width="14" height="16" rx="2"/><path d="M9 5V3h6v2M9 11h6M9 15h4"/>',
  undo: '<path d="M9 7 4 12l5 5M4 12h11a5 5 0 0 1 0 10"/>',
  copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V4H4v12h4"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  pin: '<path d="M9 3h6l-1 6 3 4H7l3-4zM12 13v8"/>',
  grip: '<path d="M5 9h14M5 15h14"/>',
  x: '<path d="M6 6l12 12M18 6 6 18"/>'
};
const svg = n => `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${ICONS[n]}</svg>`;

const $ = s => document.querySelector(s);
const kb = $('#kb');
const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };
const el = (tag, props = {}, ...kids) => { const x = Object.assign(document.createElement(tag), props); x.append(...kids); return x; };
const WORD = /[\p{L}\d]*$/u, REST = /^[\p{L}\d]*/u, LETTER = /[\p{L}\d]/u;

let cfg = Object.assign({ method: 'telex', en: false }, load('ime_cfg', {}));
let clips = load('ime_clips', []);
let secret = false, listening = false, clipsOpen = false, sym = 0; // sym: 0 chữ, 1..3 trang ký hiệu
let shift = 0, lastShift = 0, lastSpace = 0, raw = '', composed = '';

// ---- Gõ chữ ----
const before = () => Android.before(), after = () => Android.after();
const plainMode = () => secret || cfg.en;

function insert(ch) {
  const head = before(), word = head.match(WORD)[0];
  if (plainMode()) return Android.replace(0, 0, ch);
  if (LETTER.test(ch)) {
    raw = word && word === composed ? raw + ch : word + ch;
    composed = word + ch;
    if (Viet.isAddress(head.match(/\S*$/)[0])) return Android.replace(0, 0, ch);
    const rest = after().match(REST)[0];
    if (rest) {
      const fixed = Viet.typeInside(word, rest, ch, cfg);
      if (fixed === null) return Android.replace(0, 0, ch);
      composed = '';
      // thay cả từ rồi đưa con trỏ về chỗ cũ
      Android.replace(word.length, rest.length, fixed);
      return Android.move(word.length - fixed.length);
    }
    composed = Viet.type(word, ch, cfg);
    return composed === word + ch ? Android.replace(0, 0, ch) : Android.replace(word.length, 0, composed);
  }
  const macros = load('macros', {});
  if (word && Object.hasOwn(macros, word.toLowerCase())) {
    const full = macros[word.toLowerCase()];
    raw = composed = '';
    return Android.replace(word.length, 0, (word[0] !== word[0].toLowerCase() ? full[0].toUpperCase() + full.slice(1) : full) + ch);
  }
  const typed = word && word === composed && raw !== word && (ch === '@' || Viet.keep(raw)) ? raw : null;
  raw = composed = '';
  return typed ? Android.replace(word.length, 0, typed + ch) : Android.replace(0, 0, ch);
}
function autoShift() {
  if (shift === 2) return;
  const head = before();
  shift = !secret && (!head || /([.?!]\s+|\n)$/.test(head)) ? 1 : 0;
}
function space() {
  const now = Date.now();
  if (!secret && now - lastSpace < 500 && /[\p{L}\d] $/u.test(before())) { Android.replace(1, 0, '. '); lastSpace = 0; return; }
  insert(' '); lastSpace = now;
}

// ---- Giọng nói: giữ mic để nói, thả ra là xong (như Sổ Nổi) ----
const lang = () => cfg.en ? 'en-US' : 'vi-VN';
function setListening(on) { listening = on; $('#live').textContent = on ? 'Đang nghe…' : ''; draw(); }
window.onSpeechPartial = t => { $('#live').textContent = t; };
window.onSpeechFinal = t => {
  const head = before(), spoken = Viet.spoken(t);
  if (/^(xóa|xoá) câu( vừa rồi| cuối)?[.]?$/i.test(t.trim().normalize('NFC'))) {
    const keep = head.replace(/[^.?!\n]*[.?!\n]?\s*$/, '');
    Android.replace(head.length - keep.length, 0, '');
  } else Android.replace(0, 0, Viet.join(head, spoken).slice(head.length));
  raw = composed = ''; autoShift();
};
window.onSpeechEnd = message => {
  setListening(false);
  if (message) { $('#live').textContent = message; setTimeout(() => { if (!listening) $('#live').textContent = ''; }, 3500); }
};
let heldSince = 0;
function micDown() {
  if (listening) { heldSince = 0; Android.stopListening(); setListening(false); return; }
  heldSince = Date.now(); setListening(true); Android.startListening(lang());
}
addEventListener('pointerup', () => {
  // giữ lâu rồi thả: dừng; chạm nhanh: nghe tiếp tới khi chạm lại
  if (heldSince && listening && Date.now() - heldSince > 350) { Android.stopListening(); setListening(false); }
  heldSince = 0;
});

// ---- Bộ nhớ tạm ----
function saveClips() { clips = [...clips.filter(c => c.pin), ...clips.filter(c => !c.pin).slice(0, 30)]; save('ime_clips', clips); }
window.remember = text => {
  if (!text || !text.trim()) return;
  const old = clips.find(c => c.text === text);
  clips = clips.filter(c => c !== old); clips.unshift(old || { text, pin: false });
  saveClips(); if (clipsOpen) draw();
};
function clipPanel() {
  const list = el('div', { id: 'clips' });
  const btn = (icon, fn, cls = '') => el('button', { innerHTML: svg(icon), className: cls, onclick: fn });
  for (const c of clips) {
    const grip = btn('grip', null, 'grip');
    const row = el('div', { className: 'clip' + (c.pin ? ' pinned' : '') }, grip,
      el('button', { className: 'txt', textContent: c.text.replace(/\s+/g, ' '), onclick: () => { Android.replace(0, 0, c.text); raw = composed = ''; clipsOpen = false; draw(); } }),
      btn('pin', () => { c.pin = !c.pin; clips = [c, ...clips.filter(x => x !== c)]; saveClips(); draw(); }, c.pin ? 'sel' : ''),
      btn('x', () => { clips = clips.filter(x => x !== c); saveClips(); draw(); }));
    row.clip = c;
    grip.onpointerdown = e => {
      e.preventDefault(); grip.setPointerCapture(e.pointerId); row.classList.add('drag');
      grip.onpointermove = m => {
        const other = document.elementFromPoint(m.clientX, m.clientY)?.closest('.clip');
        if (!other || other === row || other.clip.pin !== c.pin) return;
        other[row.compareDocumentPosition(other) & Node.DOCUMENT_POSITION_FOLLOWING ? 'after' : 'before'](row);
        grip.setPointerCapture(m.pointerId);
      };
      grip.onpointerup = grip.onpointercancel = () => { clips = [...list.querySelectorAll('.clip')].map(r => r.clip); saveClips(); draw(); };
    };
    list.append(row);
  }
  if (!clips.length) list.append(el('p', { textContent: 'Chưa có gì. Những đoạn bạn sao chép sẽ hiện ở đây.' }));
  return list;
}

// ---- Vẽ bàn phím ----
function draw() {
  const tool = (icon, fn, cls = '', text = '') => el('button', { innerHTML: svg(icon) + text, className: cls, onclick: fn });
  const mic = tool('mic', null, listening ? 'mic on' : 'mic');
  mic.onpointerdown = micDown;
  const tools = el('div', { id: 'tools' }, mic,
    tool('globe', () => { cfg.en = !cfg.en; save('ime_cfg', cfg); draw(); }, '', cfg.en ? 'EN' : 'VI'),
    tool('clip', () => { clipsOpen = !clipsOpen; draw(); }, clipsOpen ? 'sel' : ''),
    tool('undo', () => { Android.undo(); raw = composed = ''; }),
    tool('copy', () => { const t = Android.selected() || before() + after(); if (t) { remember(t); Android.copy(t); } }),
    el('button', { textContent: cfg.method === 'vni' ? 'VNI' : 'Telex', onclick: () => { cfg.method = cfg.method === 'vni' ? 'telex' : 'vni'; save('ime_cfg', cfg); draw(); } }),
    el('button', { textContent: '⌨', onclick: () => Android.picker() }));
  if (clipsOpen) return kb.replaceChildren(tools, clipPanel());
  const SYM = [['1234567890', '@#₫%&-+()/', '*"\':;!?'], ['~`|•√π÷×¶∆', '£€¥¢^°={}\\', '©®™[]<>'], ['«»‰±≠≈∞§†‡', '¡¿…·′″µ∑∏∫', '♥★☆→←↑_']];
  const rows = sym ? SYM[sym - 1] : ['qwertyuiop', 'asdfghjkl', 'zxcvbnm'];
  const key = (label, act, cls = '', hint) => {
    const b = el('button', { className: 'k ' + cls, textContent: label });
    if (hint) b.append(el('sup', { textContent: hint }));
    b.act = act; b.hint = hint; return b;
  };
  const chars = i => [...rows[i]].map((c, n) => {
    const ch = !sym && shift ? c.toUpperCase() : c;
    return key(ch, () => insert(ch), '', !sym && i === 0 ? String((n + 1) % 10) : null);
  });
  const half = () => sym ? [] : [el('span', { className: 'half' })];
  kb.replaceChildren(tools,
    el('div', { className: 'kr' }, ...chars(0)),
    el('div', { className: 'kr' }, ...half(), ...chars(1), ...half()),
    el('div', { className: 'kr' },
      sym ? key(sym + '/3', () => { sym = sym % 3 + 1; }, 'f') : key(shift === 2 ? '⇪' : '⇧', 'shift', shift ? 'f go' : 'f'),
      ...chars(2), key('⌫', 'erase', 'f')),
    el('div', { className: 'kr' },
      key(sym ? 'ABC' : '?123', () => { sym = sym ? 0 : 1; }, 'f'), key(',', () => insert(',')),
      key(cfg.en ? 'English' : 'Tiếng Việt', 'space', 'sp'), key('.', () => insert('.')),
      key('↵', () => { raw = composed = ''; Android.enter(); }, 'f go')));
}

let press = null;
const stopPress = () => { if (!press) return; clearTimeout(press.hold); clearInterval(press.rep); press.key.classList.remove('down'); press = null; };
let erase = () => { Android.backspace(); raw = composed = ''; };
kb.addEventListener('pointerdown', e => {
  const k = e.target.closest('.k'); if (!k) return;
  e.preventDefault(); stopPress(); k.classList.add('down'); k.setPointerCapture(e.pointerId);
  press = { key: k, x: e.clientX, moved: false, done: false };
  if (k.act === 'erase') { erase(); press.done = true; press.hold = setTimeout(() => press.rep = setInterval(erase, 60), 400); }
  else if (k.hint) press.hold = setTimeout(() => { insert(k.hint); press.done = true; }, 380);
});
kb.addEventListener('pointermove', e => {
  if (press?.key.act !== 'space') return;
  const step = Math.trunc((e.clientX - press.x) / 14);
  if (step) { Android.move(step); press.x += step * 14; press.moved = true; raw = composed = ''; }
});
kb.addEventListener('pointerup', () => {
  if (!press) return;
  const { key: k, done, moved } = press; stopPress();
  if (k.act === 'shift') { const now = Date.now(); shift = now - lastShift < 350 ? 2 : shift ? 0 : 1; lastShift = now; }
  else { if (!done && !moved) k.act === 'space' ? space() : k.act(); autoShift(); }
  draw();
});
kb.addEventListener('pointercancel', stopPress);

const HOST = {
  tools: [6], haptic: () => Android.haptic(), height: px => Android.height(px),
  method: m => { cfg.method = m; save('ime_cfg', cfg); },
  before: () => before(), secret: () => secret, english: () => cfg.en,
  replace: (n, text) => { Android.replace(n, 0, text); raw = composed = ''; },
  textToTranslate: () => {
    const picked = Android.selected(), line = before().match(/[^\n]*$/)[0], text = picked || line;
    // chỉ thay nếu chữ ở ô nhập chưa đổi trong lúc chờ dịch
    return { text, apply: out => { if (picked ? Android.selected() === picked : before().endsWith(line)) Android.replace(picked ? 0 : line.length, 0, out); } };
  },
  translate: (text, from, to) => new Promise((ok, fail) => { window.onTranslated = out => out ? ok(out) : fail(); Android.translate(text, from, to); }),
  pickImage: () => Android.openApp(),
  action: name => { Android.action(name); raw = composed = ''; }
};

// Android gọi mỗi khi bàn phím mở ra trên một ô nhập
window.onStart = isSecret => { Object.assign(look, load('look', {})); applyLook(); secret = isSecret; clipsOpen = false; sym = 0; openPanel = null; shift = 0; raw = composed = ''; autoShift(); draw(); };
draw();

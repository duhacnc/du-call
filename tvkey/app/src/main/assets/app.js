const $ = s => document.querySelector(s);
const ed = $('#ed'), bub = $('#bub'), sheet = $('#sheet'), panel = $('#panel');
const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };

let cfg = Object.assign({ method: 'telex', modern: false, english: true, lang: 'vi-VN' }, load('cfg', {}));
let macros = load('macros', { ko: 'không', dc: 'được', vs: 'với' });
let notes = load('notes', []);
if (!notes.length) notes = [{ id: Date.now(), text: '' }];
let cur = notes.find(n => n.id === load('cur', 0)) || notes[0];
let history = [];

const toast = m => { const t = $('#toast'); t.textContent = m; t.classList.add('on'); clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove('on'), 2200); };
function persist() {
  cur.text = ed.value; save('notes', notes); save('cur', cur.id);
  const w = ed.value.trim().split(/\s+/).filter(Boolean).length;
  $('#count').textContent = w + ' từ';
}
function show(n) { if (listening) toggleMic(); cur = n; ed.value = n.text; history = []; lastKind = null; raw = composed = ''; persist(); }

// ---- Gõ phím: chặn ký tự của bàn phím rồi tự ghép dấu ----
const WORD = /[\p{L}\d]*$/u, REST = /^[\p{L}\d]*/u, LETTER = /[\p{L}\d]/u;
let prev = '', lastKind = null;
let raw = '', composed = ''; // phím đã gõ và chữ hiện ra của từ đang soạn
const snapshot = v => { if (history.at(-1) !== v) { history.push(v); if (history.length > 200) history.shift(); } };

const macroFor = word => {
  if (!Object.hasOwn(macros, word.toLowerCase())) return null;
  const full = macros[word.toLowerCase()];
  return word[0] !== word[0].toLowerCase() ? full[0].toUpperCase() + full.slice(1) : full;
};
// Bung từ viết tắt còn nằm cuối trang trước khi sao chép / chia sẻ / sang trang
function expandLast() {
  const word = ed.value.match(WORD)[0], full = word && macroFor(word);
  if (full) { snapshot(ed.value); ed.value = ed.value.slice(0, -word.length) + full; persist(); }
}

ed.addEventListener('beforeinput', () => { prev = ed.value; });
ed.addEventListener('input', e => {
  const pos = ed.selectionStart, ch = e.data;
  const single = e.inputType === 'insertText' && ch && ch.length === 1 && !e.isComposing;
  const kind = e.inputType.startsWith('delete') ? 'del' : single && LETTER.test(ch) ? 'type' : 'other';
  // Gom cả một từ / một loạt xóa thành một bước hoàn tác
  if (kind !== lastKind || kind === 'other') snapshot(prev);
  lastKind = kind === 'other' ? null : kind;

  if (single) {
    const head = ed.value.slice(0, pos - 1), tail = ed.value.slice(pos);
    const word = head.match(WORD)[0], rest = tail.match(REST)[0];
    const address = Viet.isAddress(head.match(/\S*$/)[0]);
    let text = null, caret = null;
    if (LETTER.test(ch)) {
      raw = word && word === composed ? raw + ch : word + ch;
      composed = word + ch;
      if (!address && cfg.method !== 'off') {
        if (rest) {
          const fixed = Viet.typeInside(word, rest, ch, cfg);
          if (fixed !== null) {
            text = head.slice(0, head.length - word.length) + fixed + tail.slice(rest.length);
            caret = pos - 1; composed = '';
          }
        } else {
          composed = Viet.type(word, ch, cfg);
          if (composed !== word + ch) text = head.slice(0, head.length - word.length) + composed + tail;
        }
      }
    } else if (word) {
      let out = macroFor(word);
      if (out === null && word === composed && raw !== word && cfg.english && (ch === '@' || Viet.keep(raw))) out = raw;
      if (out !== null) text = head.slice(0, head.length - word.length) + out + ch + tail;
      if (text !== null) caret = text.length - tail.length;
      raw = composed = '';
    }
    if (text !== null) {
      const at = caret ?? text.length - tail.length;
      ed.value = text; ed.setSelectionRange(at, at);
    }
  }
  persist();
});

// ---- Giọng nói ----
let listening = false, web = null;
function setListening(on) {
  listening = on; bub.classList.toggle('on', on);
  $('#live').textContent = on ? 'Đang nghe… chạm bong bóng để dừng' : '';
}
window.onSpeechPartial = t => { if (listening) $('#live').textContent = t; };
window.onSpeechFinal = t => {
  if (micNote !== null && micNote !== cur.id) return;
  snapshot(ed.value); lastKind = null; raw = composed = '';
  const a = ed.selectionStart, b = ed.selectionEnd;
  if (/^(xóa|xoá) câu( vừa rồi| cuối)?[.]?$/i.test(t.trim().normalize("NFC"))) {
    const head = ed.value.slice(0, a).replace(/[^.?!\n]*[.?!\n]?\s*$/, '');
    ed.value = head + ed.value.slice(b); ed.setSelectionRange(head.length, head.length);
  } else {
    const head = Viet.join(ed.value.slice(0, a), Viet.spoken(t));
    ed.value = head + ed.value.slice(b); ed.setSelectionRange(head.length, head.length);
  }
  persist();
};
window.onSpeechEnd = msg => { setListening(false); if (msg) toast(msg); };

let micNote = null;
function toggleMic() {
  if (!listening) micNote = cur.id;
  const native = window.Android;
  if (listening) { setListening(false); native ? native.stopListening() : web?.stop(); return; }
  if (native) { setListening(true); native.startListening(cfg.lang); return; }
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) return toast('Trình duyệt này không có nhận giọng nói');
  web = new SR(); web.lang = cfg.lang; web.continuous = true; web.interimResults = true;
  web.onresult = e => { for (let i = e.resultIndex; i < e.results.length; i++) {
    const r = e.results[i]; r.isFinal ? onSpeechFinal(r[0].transcript) : onSpeechPartial(r[0].transcript); } };
  web.onerror = e => toast('Lỗi giọng nói: ' + e.error);
  web.onend = () => setListening(false);
  setListening(true); web.start();
}

// ---- Bong bóng kéo thả, hút vào cạnh ----
let drag = null;
function moveBub(x, y) {
  bub.style.left = Math.max(8, Math.min(innerWidth - 74, x)) + 'px';
  bub.style.top = Math.max(8, Math.min(innerHeight - 74, y)) + 'px';
  bub.style.right = bub.style.bottom = 'auto';
}
bub.addEventListener('pointerdown', e => {
  e.preventDefault(); // giữ con trỏ và bàn phím trong ô gõ
  const r = bub.getBoundingClientRect();
  drag = { x: e.clientX, y: e.clientY, l: r.left, t: r.top, moved: false };
  bub.setPointerCapture(e.pointerId);
});
bub.addEventListener('pointermove', e => {
  if (!drag) return;
  const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
  if (Math.hypot(dx, dy) > 8) { drag.moved = true; bub.classList.add('drag'); }
  if (drag.moved) moveBub(drag.l + dx, drag.t + dy);
});
bub.addEventListener('pointerup', () => {
  if (!drag) return;
  bub.classList.remove('drag');
  if (drag.moved) { const r = bub.getBoundingClientRect(); moveBub(r.left + 33 < innerWidth / 2 ? 8 : innerWidth, r.top); }
  else toggleMic();
  drag = null;
});
bub.addEventListener('pointercancel', () => { drag = null; bub.classList.remove('drag'); });
addEventListener('resize', () => { if (bub.style.left) moveBub(parseFloat(bub.style.left), parseFloat(bub.style.top)); });

// ---- Nút chức năng ----
document.querySelectorAll('[data-m]').forEach(b => b.onclick = () => { cfg.method = b.dataset.m; save('cfg', cfg); paint(); });
const paint = () => document.querySelectorAll('[data-m]').forEach(b => b.classList.toggle('on', b.dataset.m === cfg.method));
$('#bUndo').onclick = () => { if (!history.length) return toast('Không còn gì để hoàn tác'); ed.value = history.pop(); lastKind = null; raw = composed = ''; persist(); };
$('#bCopy').onclick = async () => {
  expandLast();
  if (window.Android) Android.copy(ed.value);
  else try { await navigator.clipboard.writeText(ed.value); } catch { ed.select(); document.execCommand('copy'); }
  toast('Đã sao chép');
};
$('#bShare').onclick = () => {
  expandLast();
  if (!ed.value) return toast('Chưa có nội dung');
  if (window.Android) Android.share(ed.value);
  else if (navigator.share) navigator.share({ text: ed.value }).catch(() => {});
  else toast('Hãy dùng nút Sao chép');
};
$('#bNew').onclick = () => { expandLast(); persist(); if (cur.text) { const n = { id: Date.now(), text: '' }; notes.unshift(n); show(n); } ed.focus(); };

const el = (tag, props = {}, ...kids) => { const x = Object.assign(document.createElement(tag), props); x.append(...kids); return x; };
const close = () => sheet.classList.remove('open');
sheet.onclick = e => { if (e.target === sheet) close(); };

function openNotes(q = '') {
  const list = el('div', { style: 'display:flex;flex-direction:column;gap:8px' });
  const fill = f => list.replaceChildren(...notes.filter(n => n.text.toLowerCase().includes(f.toLowerCase())).map(n =>
    el('div', { className: 'row' },
      el('button', { className: 'g item', textContent: n.text.trim() || '(trang trống)', onclick: () => { show(n); close(); } }),
      el('button', { textContent: 'Xóa', onclick: e => {
        // chạm hai lần để xóa
        if (e.target.textContent === 'Xóa') { e.target.textContent = 'Chắc chắn?'; return; }
        notes = notes.filter(x => x !== n);
        if (!notes.length) notes = [{ id: Date.now(), text: '' }];
        if (cur === n) show(notes[0]); else persist();
        fill(f);
      } }))));
  persist();
  const find = el('input', { type: 'text', placeholder: 'Tìm ghi chú', oninput: e => fill(e.target.value) });
  panel.replaceChildren(el('b', { textContent: 'Ghi chú' }), find, list);
  fill(q); sheet.classList.add('open');
}
$('#bNotes').onclick = () => openNotes();

function openSettings() {
  const modern = el('input', { type: 'checkbox', checked: cfg.modern, onchange: e => { cfg.modern = e.target.checked; save('cfg', cfg); } });
  const english = el('input', { type: 'checkbox', checked: cfg.english, onchange: e => { cfg.english = e.target.checked; save('cfg', cfg); } });
  const lang = el('select', { onchange: e => { cfg.lang = e.target.value; save('cfg', cfg); } },
    el('option', { value: 'vi-VN', textContent: 'Tiếng Việt' }), el('option', { value: 'en-US', textContent: 'English' }));
  lang.value = cfg.lang;
  const k = el('input', { type: 'text', placeholder: 'viết tắt' }), v = el('input', { type: 'text', placeholder: 'thay bằng' });
  const list = Object.entries(macros).map(([a, b]) => el('div', { className: 'row' },
    el('span', { className: 'g', textContent: `${a} → ${b}` }),
    el('button', { textContent: 'Xóa', onclick: () => { delete macros[a]; save('macros', macros); openSettings(); } })));
  panel.replaceChildren(
    el('b', { textContent: 'Cài đặt' }),
    el('label', { className: 'row' }, el('input', { type: 'checkbox', checked: !!load('look', {}).numRow, onchange: e => {
      if (typeof look === 'undefined') save('look', Object.assign(load('look', {}), { numRow: e.target.checked }));
      else set('numRow', e.target.checked);
    } }), 'Hàng phím số luôn hiện'),
    el('label', { className: 'row' }, modern, 'Đặt dấu kiểu mới (hoà, thuý)'),
    el('label', { className: 'row' }, english, 'Giữ nguyên từ tiếng Anh thông dụng'),
    el('label', { className: 'row' }, 'Ngôn ngữ giọng nói', lang),
    el('small', { textContent: 'Khi nói, đọc: dấu phẩy, dấu chấm, dấu chấm hỏi, dấu chấm than, xuống dòng, xóa câu vừa rồi.' }),
    el('b', { textContent: 'Gõ tắt' }), ...list,
    el('div', { className: 'row' }, k, v, el('button', { textContent: 'Thêm', onclick: () => {
      const a = k.value.trim().toLowerCase(), b = v.value.trim();
      if (!/^[\p{L}\d]+$/u.test(a) || !b) return toast('Viết tắt phải liền, không dấu cách');
      macros[a] = b; save('macros', macros); openSettings();
    } })));
  sheet.classList.add('open');
}
$('#bSet').onclick = openSettings;

paint(); show(cur);

// Bàn phím điện thoại đang "ghép từ": đợi ghép xong rồi mới bỏ dấu
ed.addEventListener('compositionend', e => {
  const word = e.data || '', pos = ed.selectionStart, head = ed.value.slice(0, pos);
  if (cfg.method === 'off' || !/^[A-Za-z0-9]+$/.test(word) || !head.endsWith(word)) return;
  if (Viet.isAddress(head.match(/\S*$/)[0]) || (cfg.english && Viet.keep(word))) return;
  const next = Viet.typeString(word, cfg);
  if (next === word) return;
  const out = head.slice(0, -word.length) + next;
  snapshot(ed.value); ed.value = out + ed.value.slice(pos); ed.setSelectionRange(out.length, out.length); persist();
});

// Trong app Android: bàn phím Du TvKey lo việc bỏ dấu và giọng nói
if (window.Android) {
  cfg.method = 'off';
  $('.seg').querySelectorAll('button').forEach(b => b.hidden = true);
  bub.style.display = 'none';
  ed.placeholder = 'Bấm ⚙ để bật bàn phím Du TvKey, rồi gõ thử ở đây…';
  const base = openSettings;
  $('#bSet').onclick = () => {
    base();
    panel.children[0].after(...[['1. Bật bàn phím Du TvKey', 'enableKeyboard'], ['2. Chọn làm bàn phím đang dùng', 'chooseKeyboard'], ['3. Cho phép micro', 'allowMic']]
      .map(([label, fn]) => el('button', { textContent: label, onclick: () => Android[fn]() })));
  };
}

// Chọn ảnh nền cho bàn phím (bàn phím và app dùng chung bộ lưu trữ)
if (window.Android) {
  const open = $('#bSet').onclick;
  $('#bSet').onclick = () => {
    open();
    const input = el('input', { type: 'file', accept: 'image/*', onchange: e => {
      const img = new Image();
      img.onload = () => {
        const c = document.createElement('canvas'), k = Math.min(1, 900 / img.width);
        c.width = img.width * k; c.height = img.height * k;
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        save('bg', c.toDataURL('image/jpeg', .75)); toast('Đã đặt ảnh nền bàn phím');
      };
      img.src = URL.createObjectURL(e.target.files[0]);
    } });
    panel.append(el('label', {}, 'Ảnh nền bàn phím ', input));
  };
}

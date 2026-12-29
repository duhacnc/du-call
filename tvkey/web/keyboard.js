// Bàn phím ảo trong trang xem thử
ed.setAttribute('inputmode', 'none');
ed.placeholder = 'Gõ bằng bàn phím bên dưới…';
const kb = el('div', { id: 'kb' });
$('#toast').before(kb);
let clipsOpen = false, heldSince = 0;
addEventListener('pointerup', () => { if (heldSince && listening && Date.now() - heldSince > 350) toggleMic(); heldSince = 0; });
let shift = 1, sym = false; // shift: 0 thường, 1 hoa một chữ, 2 khóa hoa

function emit(inputType, data, value, caret) {
  ed.dispatchEvent(new InputEvent('beforeinput', { inputType, data }));
  ed.value = value; ed.setSelectionRange(caret, caret);
  ed.dispatchEvent(new InputEvent('input', { inputType, data }));
}
function insert(ch) {
  const a = ed.selectionStart, b = ed.selectionEnd;
  emit('insertText', ch, ed.value.slice(0, a) + ch + ed.value.slice(b), a + ch.length);
}
function erase() {
  const b = ed.selectionEnd; let a = ed.selectionStart;
  if (a === b) { if (!a) return; a--; }
  emit('deleteContentBackward', null, ed.value.slice(0, a) + ed.value.slice(b), a);
}
function autoShift() {
  if (shift === 2) return;
  const before = ed.value.slice(0, ed.selectionStart);
  shift = !before || /([.?!]\s+|\n)$/.test(before) ? 1 : 0;
}
let lastSpace = 0;
function space() {
  const a = ed.selectionStart, now = Date.now();
  // chạm hai lần dấu cách ra dấu chấm
  if (now - lastSpace < 500 && /[\p{L}\d] $/u.test(ed.value.slice(0, a))) { erase(); insert('.'); }
  insert(' '); lastSpace = now;
}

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

// Ngôn ngữ: đổi cả kiểu gõ lẫn ngôn ngữ giọng nói
if (cfg.method === 'off') { cfg.english_mode = true; cfg.viMethod ||= 'telex'; }
function switchLang() {
  if (listening) toggleMic();
  cfg.english_mode = !cfg.english_mode;
  if (cfg.english_mode) { cfg.viMethod = cfg.method === 'off' ? 'telex' : cfg.method; cfg.method = 'off'; cfg.lang = 'en-US'; }
  else { cfg.method = cfg.viMethod || 'telex'; cfg.lang = 'vi-VN'; }
  save('cfg', cfg); toast(cfg.english_mode ? 'English' : 'Tiếng Việt'); draw();
}

// ---- Bộ nhớ tạm ----
let clips = load('clips', []); // mục ghim luôn đứng đầu
const saveClips = () => {
  clips = [...clips.filter(c => c.pin), ...clips.filter(c => !c.pin).slice(0, 30)];
  save('clips', clips);
};
function remember(text) {
  if (!text || !text.trim()) return;
  const old = clips.find(c => c.text === text);
  clips = clips.filter(c => c !== old);
  clips.unshift(old || { text, pin: false });
  saveClips(); if (clipsOpen) draw();
}
const picked = () => ed.value.slice(ed.selectionStart, ed.selectionEnd);
async function copyNow() {
  const text = picked() || ed.value;
  if (!text) return toast('Chưa có nội dung');
  remember(text);
  try { await navigator.clipboard.writeText(text); toast('Đã sao chép'); }
  catch { toast('Đã lưu vào bộ nhớ tạm'); }
}
document.addEventListener('copy', () => remember(picked() || String(getSelection())));
document.addEventListener('cut', () => remember(picked()));
ed.addEventListener('paste', e => remember(e.clipboardData.getData('text')));

function paste(text) {
  const a = ed.selectionStart, b = ed.selectionEnd;
  emit('insertFromPaste', null, ed.value.slice(0, a) + text + ed.value.slice(b), a + text.length);
  clipsOpen = false; autoShift(); draw(); ed.focus();
}
function clipPanel() {
  const list = el('div', { id: 'clips' });
  const btn = (icon, label, fn, cls = '') => el('button', { innerHTML: svg(icon), className: cls, ariaLabel: label, title: label, onclick: fn });
  for (const c of clips) {
    const grip = btn('grip', 'Kéo để đổi vị trí', null, 'grip');
    const row = el('div', { className: 'clip' + (c.pin ? ' pinned' : '') },
      grip,
      el('button', { className: 'txt', textContent: c.text.replace(/\s+/g, ' '), onclick: () => paste(c.text) }),
      btn('pin', c.pin ? 'Bỏ ghim' : 'Ghim', () => { c.pin = !c.pin; clips = [c, ...clips.filter(x => x !== c)]; saveClips(); draw(); }, c.pin ? 'sel' : ''),
      btn('x', 'Xóa', () => { clips = clips.filter(x => x !== c); saveClips(); draw(); }));
    row.clip = c;
    grip.onpointerdown = e => {
      e.preventDefault(); e.stopPropagation(); grip.setPointerCapture(e.pointerId); row.classList.add('drag');
      grip.onpointermove = m => {
        // chỉ đổi chỗ trong cùng nhóm (ghim / mới sao chép)
        const other = document.elementFromPoint(m.clientX, m.clientY)?.closest('.clip');
        if (!other || other === row || other.clip.pin !== c.pin) return;
        const down = row.compareDocumentPosition(other) & Node.DOCUMENT_POSITION_FOLLOWING;
        other[down ? 'after' : 'before'](row);
        grip.setPointerCapture(m.pointerId);
      };
      grip.onpointerup = grip.onpointercancel = () => { clips = [...list.querySelectorAll('.clip')].map(r => r.clip); saveClips(); draw(); };
    };
    list.append(row);
  }
  if (!clips.length) list.append(el('p', { textContent: 'Chưa có gì. Những đoạn bạn sao chép sẽ hiện ở đây.' }));
  return list;
}

function draw() {
  const letters = ['qwertyuiop', 'asdfghjkl', 'zxcvbnm'], symbols = ['1234567890', '@#₫_&-+()', '*"\':;!?'];
  const rows = sym ? symbols : letters;
  const key = (label, act, cls = '', hint) => {
    const b = el('button', { className: 'k ' + cls, textContent: label });
    if (hint) b.append(el('sup', { textContent: hint }));
    b.act = act; b.hint = hint; return b;
  };
  const chars = (s, i) => [...s].map((c, n) => {
    const ch = !sym && shift ? c.toUpperCase() : c;
    return key(ch, () => insert(ch), '', !sym && i === 0 ? String((n + 1) % 10) : null);
  });
  const tool = (icon, label, fn, cls = '', text = '') => el('button', { innerHTML: svg(icon) + text, className: cls, title: label, ariaLabel: label, onpointerdown: e => e.preventDefault(), onclick: fn });
  // mic nằm ngoài cùng bên trái; giữ để nói, thả ra là xong
  const micTool = () => {
    const b = tool('mic', listening ? 'Dừng nghe' : 'Giữ để nói', e => { if (!e.detail) toggleMic(); }, listening ? 'mic on' : 'mic');
    b.onpointerdown = e => { e.preventDefault(); const was = listening; toggleMic(); heldSince = was ? 0 : Date.now(); };
    return b;
  };
  const tools = el('div', { id: 'tools' },
    micTool(),
    tool('globe', 'Đổi ngôn ngữ', switchLang, '', cfg.english_mode ? 'EN' : 'VI'),
    tool('clip', 'Bộ nhớ tạm', () => { clipsOpen = !clipsOpen; draw(); }, clipsOpen ? 'sel' : ''),
    tool('undo', 'Hoàn tác', () => { $('#bUndo').click(); autoShift(); draw(); }),
    tool('copy', 'Sao chép', copyNow),
    tool('plus', 'Trang mới', () => { $('#bNew').click(); autoShift(); draw(); }));
  if (clipsOpen) return kb.replaceChildren(tools, clipPanel());
  kb.replaceChildren(
    tools,
    el('div', { className: 'kr' }, ...chars(rows[0], 0)),
    el('div', { className: 'kr' }, ...(sym ? [] : [el('span', { className: 'half' })]), ...chars(rows[1], 1), ...(sym ? [] : [el('span', { className: 'half' })])),
    el('div', { className: 'kr' },
      sym ? key('=', () => insert('='), 'f') : key(shift === 2 ? '⇪' : '⇧', 'shift', shift ? 'f go' : 'f'),
      ...chars(rows[2], 2), key('⌫', 'erase', 'f')),
    el('div', { className: 'kr' },
      key(sym ? 'ABC' : '?123', () => { sym = !sym; }, 'f'),
      key(',', () => insert(',')), key(cfg.english_mode ? 'English' : 'Tiếng Việt · ' + (cfg.method === 'vni' ? 'VNI' : 'Telex'), 'space', 'sp'), key('.', () => insert('.')),
      key('↵', () => insert('\n'), 'f go')));
}

let press = null, lastShift = 0;
const stopPress = () => { if (!press) return; clearTimeout(press.hold); clearInterval(press.rep); press.key.classList.remove('down'); press = null; };
kb.addEventListener('pointerdown', e => {
  e.preventDefault();
  const k = e.target.closest('.k'); if (!k) return;
  stopPress(); k.classList.add('down'); k.setPointerCapture(e.pointerId);
  press = { key: k, x: e.clientX, moved: false, done: false };
  if (k.act === 'erase') { erase(); press.done = true; press.hold = setTimeout(() => press.rep = setInterval(erase, 60), 400); }
  else if (k.hint) press.hold = setTimeout(() => { insert(k.hint); press.done = true; autoShift(); }, 380); // giữ phím ra số
});
kb.addEventListener('pointermove', e => {
  if (press?.key.act !== 'space') return;
  const step = Math.trunc((e.clientX - press.x) / 14); // vuốt dấu cách để di chuyển con trỏ
  if (step) { const at = Math.max(0, Math.min(ed.value.length, ed.selectionStart + step)); ed.setSelectionRange(at, at); press.x += step * 14; press.moved = true; }
});
kb.addEventListener('pointerup', () => {
  if (!press) return;
  const { key: k, done, moved } = press; stopPress();
  if (k.act === 'shift') { const now = Date.now(); shift = now - lastShift < 350 ? 2 : shift ? 0 : 1; lastShift = now; }
  else {
    if (!done && !moved) k.act === 'space' ? space() : k.act();
    autoShift();
  }
  ed.focus(); draw();
});
kb.addEventListener('pointercancel', stopPress);
ed.addEventListener('click', () => { autoShift(); clipsOpen = false; draw(); });
const baseListening = setListening;
setListening = on => { baseListening(on); if (on) $('#live').textContent = 'Đang nghe… chạm mic để dừng'; draw(); };
const baseSettings = openSettings;
openSettings = () => {
  baseSettings();
  const sel = el('select', { onchange: e => { cfg.viMethod = e.target.value; if (!cfg.english_mode) cfg.method = e.target.value; save('cfg', cfg); draw(); } },
    el('option', { value: 'telex', textContent: 'Telex' }), el('option', { value: 'vni', textContent: 'VNI' }));
  sel.value = cfg.english_mode ? cfg.viMethod || 'telex' : cfg.method;
  panel.children[0].after(el('label', { className: 'row' }, 'Kiểu gõ', sel));
};
$('#bSet').onclick = () => openSettings();
autoShift(); draw(); ed.focus();

const moveTo = n => { n = Math.max(0, Math.min(ed.value.length, n)); ed.setSelectionRange(n, n); };
const HOST = {
  tools: [5], haptic: () => navigator.vibrate?.(12), height: () => {},
  method: m => { cfg.viMethod = m; if (!cfg.english_mode) cfg.method = m; save('cfg', cfg); paint(); },
  action: name => {
    const at = ed.selectionStart, lineStart = ed.value.lastIndexOf('\n', at - 1) + 1, found = ed.value.indexOf('\n', at), lineEnd = found < 0 ? ed.value.length : found;
    ed.focus();
    if (name === 'selectAll') ed.select();
    else if (name === 'left') moveTo(at - 1); else if (name === 'right') moveTo(ed.selectionEnd + 1);
    else if (name === 'home' || name === 'up') moveTo(name === 'up' ? lineStart - 1 : lineStart);
    else if (name === 'end' || name === 'down') moveTo(name === 'down' ? lineEnd + 1 : lineEnd);
    else if (name === 'undo') $('#bUndo').click();
    else if (name === 'copy') copyNow();
    else if (name === 'cut') { if (!picked()) return toast('Chưa chọn đoạn nào'); copyNow(); erase(); }
    else if (name === 'paste') clips.length ? paste(clips[0].text) : toast('Bộ nhớ tạm đang trống');
  },
  before: () => ed.value.slice(0, ed.selectionStart), secret: () => false, english: () => !!cfg.english_mode,
  replace: (n, text) => {
    const a = ed.selectionStart, b = ed.selectionEnd;
    emit('insertFromPaste', null, ed.value.slice(0, a - n) + text + ed.value.slice(b), a - n + text.length);
  },
  textToTranslate: () => {
    let a = ed.selectionStart, b = ed.selectionEnd;
    if (a === b) a = ed.value.lastIndexOf('\n', a - 1) + 1;
    const text = ed.value.slice(a, b), whole = ed.value;
    return { text, apply: out => { if (ed.value === whole) emit('insertFromPaste', null, whole.slice(0, a) + out + whole.slice(b), a + out.length); } };
  },
  translate: async (text, from, to) => {
    const ask = await window.claude?.use?.('sample');
    if (!ask) throw new Error('unavailable');
    const names = { vi: 'Vietnamese', en: 'English' };
    return (await ask(`Translate from ${names[from]} to ${names[to]}. Reply with the translation only.\n\n${text}`)).text.trim();
  },
  pickImage: done => el('input', { type: 'file', accept: 'image/*', onchange: e => done(e.target.files[0]) }).click()
};

// Giao diện và tiện ích thêm, dùng chung cho bàn phím Android và bản xem thử web.
// Cần: cfg, save, load, el, svg, ICONS, kb, insert, erase, draw, clipsOpen và đối tượng HOST.
const look = Object.assign({ theme: 'auto', height: 46, font: 21, border: true, numRow: false, popup: true,
  sound: false, haptic: true, hand: 'both' }, load('look', {}));
const THEMES = {
  auto: ['Tự động'], light: ['Sáng', '#ffffff', '#e3e5ee', '#161a2b', '#e5383b'], dark: ['Tối', '#2a2e40', '#151723', '#eef0f8', '#ff5a5f'],
  black: ['Đen', '#1c1c1e', '#000000', '#f2f2f7', '#0a84ff'], ocean: ['Biển', '#ffffff', '#cfe3f5', '#0b2a47', '#0a6ed1'],
  pink: ['Hồng', '#fff5f8', '#f9cddc', '#4a1226', '#d6336c'], forest: ['Rừng', '#f3f8ef', '#cbdcc0', '#1c3316', '#2f7d32'],
  violet: ['Tím', '#322a52', '#1d1735', '#f1ecff', '#9d7bff']
};
const EMOJI = [...'😀😁😂🤣😊😇🙂😉😍🥰😘😋😜🤪🤗🤭🤔😐😏😒🙄😬😌😴🤒🥵🥶😵🤯🥳😎🤓😕😟😮😲😳🥺😢😭😱😓😤😡🤬👍👎👌✌🤞🤟👏🙌🙏💪👋🤝❤🧡💛💚💙💜🖤💔💯💥✨🔥🎉🎁🌹🌸🍀☀🌧⭐🍚🍜🍲🍺☕🚗🛵📦💰📞📍⏰✅❌❓❗'];
Object.assign(ICONS, {
  smile: '<circle cx="12" cy="12" r="9"/><path d="M8 14s1.5 2 4 2 4-2 4-2M9 9v.01M15 9v.01"/>',
  cursor: '<path d="M9 4h6M9 20h6M12 4v16"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2"/>'
});
let openPanel = null;
const KEY_ICONS = {
  '⇧': '<path d="M12 3 3 12h5v8h8v-8h5z"/>',
  '⇪': '<path d="M12 2 3 11h5v6h8v-6h5z" fill="currentColor"/><path d="M8 21h8"/>',
  '⌫': '<path d="M8 5h13v14H8l-6-7z"/><path d="m11 9 6 6M17 9l-6 6"/>',
  '↵': '<path d="M20 5v6a3 3 0 0 1-3 3H5M10 9l-5 5 5 5"/>'
};
function bigKeys() {
  for (const k of kb.querySelectorAll('.k.f')) {
    const name = k.textContent;
    if (!KEY_ICONS[name]) continue;
    k.ariaLabel = name === '↵' ? 'Xuống dòng' : name === '⌫' ? 'Xóa' : 'Chữ hoa';
    k.innerHTML = `<svg class="key-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round">${KEY_ICONS[name]}</svg>`;
  }
}

function applyLook() {
  const s = document.documentElement.style, t = THEMES[look.theme] || THEMES.auto;
  ['--card', '--line', '--ink', '--acc'].forEach((v, i) => t[i + 1] ? s.setProperty(v, t[i + 1]) : s.removeProperty(v));
  if (t[1]) { s.setProperty('--bg', t[2]); s.setProperty('--mute', t[3] + 'aa'); } else { s.removeProperty('--bg'); s.removeProperty('--mute'); }
  s.setProperty('--kh', look.height + 'px'); s.setProperty('--kf', look.font + 'px');
  kb.classList.toggle('noborder', !look.border);
  kb.dataset.hand = look.hand;
  HOST.height((look.height + 8) * (look.numRow ? 5 : 4) + 66);
}
const set = (key, value) => { look[key] = value; save('look', look); applyLook(); draw(); };

function settingsPanel() {
  const choice = (label, key, options) => el('div', { className: 'opt' }, el('span', { textContent: label }),
    el('div', {}, ...options.map(([v, text]) => el('button', { textContent: text, className: look[key] === v ? 'on' : '', onclick: () => set(key, v) }))));
  const toggle = (label, key) => choice(label, key, [[true, 'Bật'], [false, 'Tắt']]);
  const method = cfg.en ?? cfg.english_mode ? cfg.viMethod || cfg.method : cfg.method;
  return el('div', { id: 'pane' },
    toggle('Hàng phím số luôn hiện', 'numRow'),
    el('div', { className: 'themes' }, ...Object.entries(THEMES).map(([id, t]) => {
      const b = el('button', { textContent: t[0], className: look.theme === id ? 'on' : '', onclick: () => set('theme', id) });
      if (t[1]) b.style.cssText = `background:${t[2]};color:${t[3]};border-bottom:5px solid ${t[4]}`;
      return b;
    })),
    el('div', { className: 'opt' }, el('span', { textContent: 'Kiểu gõ' }), el('div', {}, ...['telex', 'vni'].map(m =>
      el('button', { textContent: m === 'vni' ? 'VNI' : 'Telex', className: method === m ? 'on' : '', onclick: () => { HOST.method(m); draw(); } })))),
    choice('Cao phím', 'height', [[40, 'Thấp'], [46, 'Vừa'], [54, 'Cao']]),
    choice('Cỡ chữ', 'font', [[18, 'Nhỏ'], [21, 'Vừa'], [25, 'To']]),
    choice('Một tay', 'hand', [['left', 'Trái'], ['both', 'Tắt'], ['right', 'Phải']]),
    toggle('Viền phím', 'border'), toggle('Phóng to phím khi bấm', 'popup'),
    toggle('Rung', 'haptic'), toggle('Âm bấm phím', 'sound'));
}

function emojiPanel() {
  const recent = load('emoji_recent', []);
  const pick = e => { insert(e); save('emoji_recent', [e, ...load('emoji_recent', []).filter(x => x !== e)].slice(0, 16)); };
  const grid = list => el('div', { className: 'emoji' }, ...list.map(e => el('button', { textContent: e, onclick: () => pick(e) })));
  return el('div', { id: 'pane' }, ...(recent.length ? [el('small', { textContent: 'Gần đây' }), grid(recent)] : []), el('small', { textContent: 'Tất cả' }), grid(EMOJI));
}

function editPanel() {
  const b = (text, fn) => el('button', { textContent: text, onclick: fn });
  return el('div', { id: 'pane', className: 'edit' },
    b('Chọn hết', () => HOST.action('selectAll')), b('▲', () => HOST.action('up')), b('Cắt', () => HOST.action('cut')),
    b('◀', () => HOST.action('left')), b('Sao chép', () => HOST.action('copy')), b('▶', () => HOST.action('right')),
    b('Hoàn tác', () => HOST.action('undo')), b('▼', () => HOST.action('down')), b('Dán', () => HOST.action('paste')),
    b('⌫ Xóa', () => erase()), b('Đầu dòng', () => HOST.action('home')), b('Cuối dòng', () => HOST.action('end')));
}
const PANELS = { emoji: emojiPanel, edit: editPanel, settings: settingsPanel };

const numberRow = () => el('div', { className: 'kr' }, ...[...'1234567890'].map(n =>
  Object.assign(el('button', { className: 'k', textContent: n }), { act: () => insert(n) })));
const baseDraw = draw;
draw = () => {
  baseDraw();
  bigKeys();
  const tools = kb.querySelector('#tools');
  const [mic, globe, clip] = tools.children;
  const extra = HOST.tools.map(i => tools.children[i]);
  const button = (name, icon, label) => el('button', { innerHTML: svg(icon), title: label, ariaLabel: label, className: openPanel === name ? 'sel' : '',
    onpointerdown: e => e.preventDefault(), onclick: () => { openPanel = openPanel === name ? null : name; clipsOpen = false; draw(); } });
  clip.classList.add('wide'); // to bằng nút mic cho dễ bấm
  clip.addEventListener('click', () => openPanel = null, true);
  tools.replaceChildren(mic, globe, clip, button('emoji', 'smile', 'Biểu tượng cảm xúc'), button('edit', 'cursor', 'Sửa văn bản'),
    button('settings', 'gear', 'Giao diện'), ...extra);
  if (openPanel) {
    const old = kb.querySelector('#pane'), top = old?.scrollTop;
    [...kb.children].filter(c => c !== tools).forEach(c => c.remove());
    if (look.numRow) kb.append(numberRow());
    kb.append(PANELS[openPanel]());
    return;
  }
  if (look.numRow && clipsOpen) tools.after(numberRow());
  else if (look.numRow && kb.querySelector('.kr') && !/[0-9]/.test(kb.querySelector('.kr .k').firstChild.textContent))
    kb.querySelector('.kr').before(numberRow());
};

// Rung, âm bấm, phóng to phím
let audio;
const bubble = el('div', { id: 'pop', hidden: true });
document.body.append(bubble);
kb.addEventListener('pointerdown', e => {
  const k = e.target.closest('.k');
  if (!k) return;
  if (look.haptic) HOST.haptic();
  if (look.sound) try {
    audio ||= new AudioContext();
    const o = audio.createOscillator(), g = audio.createGain();
    o.frequency.value = 1400; g.gain.setValueAtTime(.08, audio.currentTime); g.gain.exponentialRampToValueAtTime(.001, audio.currentTime + .03);
    o.connect(g).connect(audio.destination); o.start(); o.stop(audio.currentTime + .03);
  } catch {}
  const label = k.firstChild.textContent;
  if (look.popup && label.length === 1 && !'⌫⇧⇪↵'.includes(label)) {
    const r = k.getBoundingClientRect();
    bubble.textContent = label; bubble.hidden = false;
    bubble.style.left = r.left + r.width / 2 + 'px'; bubble.style.top = Math.max(0, r.top - 52) + 'px';
  }
}, true);
for (const type of ['pointerup', 'pointercancel']) addEventListener(type, () => bubble.hidden = true, true);
applyLook(); draw();

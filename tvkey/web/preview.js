// Phần riêng cho bản xem thử trên web
$('#bShare').hidden = true;
let dictation = null;
window.claude?.use?.('dictation').then(d => {
  if (!d) return;
  dictation = d;
  d.onPartial(({ text }) => onSpeechPartial(text));
  d.onFinal(({ text }) => onSpeechFinal(text.trim()));
  d.onState(({ state, reason }) => {
    setListening(state === 'starting' || state === 'listening');
    if (state === 'idle' && reason && !['stopped', 'viewer_stopped', 'hidden'].includes(reason))
      toast(reason === 'not_granted' ? 'Bạn chưa cho phép dùng micro' : 'Giọng nói tạm thời không dùng được');
  });
});
toggleMic = () => {
  if (!dictation) return toast('Chỗ xem này không hỗ trợ giọng nói. Thử bằng Chrome trên máy tính.');
  if (listening) { setListening(false); dictation.stop().catch(() => {}); return; }
  micNote = cur.id;
  dictation.start({ language: cfg.lang.slice(0, 2) }).catch(() => {});
};

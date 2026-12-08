// فويس شات مباشر بين اللاعبين (WebRTC)، والسيرفر يمرر إشارات الاتصال فقط
let mic, pc, queue = Promise.resolve();
const ready = () => S?.opp && !S.opp.off;
function hangUp() { pc?.close(); pc = null; }
function peer() {
  if (pc) return pc;
  const p = pc = new RTCPeerConnection({ iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] });
  p.onicecandidate = e => e.candidate && send('rtc', { candidate: e.candidate });
  p.ontrack = e => { $('voice').srcObject = e.streams[0]; $('voice').play().catch(() => {}); };
  p.onconnectionstatechange = () => p.connectionState === 'failed' && toast('تعذر الاتصال الصوتي على هذه الشبكة');
  p.onnegotiationneeded = async () => {
    try { p.making = true; await p.setLocalDescription(); send('rtc', { sdp: p.localDescription }); }
    finally { p.making = false; }
  };
  mic?.getTracks().forEach(t => p.addTrack(t, mic));
  return p;
}
io_.on('rtc', d => queue = queue.then(async () => {
  const p = peer();
  if (!d.sdp) return p.addIceCandidate(d.candidate);
  const offer = d.sdp.type === 'offer';
  // عند تصادم عرضين، صاحب الغرفة يتجاهل عرض الآخر
  if (offer && (p.making || p.signalingState !== 'stable') && S.me === 0) return;
  await p.setRemoteDescription(d.sdp);
  if (offer) { await p.setLocalDescription(); send('rtc', { sdp: p.localDescription }); }
}).catch(console.warn));
io_.on('state', s => {
  if (!s.opp || s.opp.off) hangUp();
  else if (mic && !pc) peer();
});
io_.on('disconnect', hangUp);
$('mic').onclick = async () => {
  if (!mic) {
    try { mic = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } }); }
    catch { return toast('اسمح باستخدام المايك (يحتاج https أو localhost)'); }
    if (pc) mic.getTracks().forEach(t => pc.addTrack(t, mic));
    else if (ready()) peer();
  } else mic.getTracks().forEach(t => t.enabled = !t.enabled);
  $('mic').textContent = mic.getTracks()[0].enabled ? 'المايك يعمل' : 'المايك مكتوم';
};

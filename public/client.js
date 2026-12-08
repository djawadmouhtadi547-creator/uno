const $ = id => document.getElementById(id), io_ = io();
let S, session, old = new Set(), lastTop, wild, myTurn = false, audio;
const send = (e, d) => io_.emit(e, d);
function beep(f = 440, t = .1) {
  if (!audio) return;
  const o = audio.createOscillator(), v = audio.createGain();
  o.frequency.value = f; v.gain.value = .08;
  o.connect(v).connect(audio.destination); o.start(); o.stop(audio.currentTime + t);
}
addEventListener('pointerdown', () => { audio ||= new AudioContext(); audio.resume(); });
function toast(t) { $('toast').textContent = t; $('toast').hidden = false; setTimeout(() => $('toast').hidden = true, 2500); }

const invite = new URLSearchParams(location.search).get('room');
$('code').value = invite || '';
$('name').value = localStorage.name || '';
function join(create) {
  localStorage.name = $('name').value;
  const code = $('code').value.toUpperCase();
  send('join', { create, code, name: $('name').value, token: localStorage['t' + code] });
}
$('create').onclick = () => join(true);
$('join').onclick = () => join(false);
io_.on('joined', d => { session = d; localStorage['t' + d.code] = d.token; history.replaceState(0, '', '?room=' + d.code); });
// رجوع تلقائي بعد انقطاع أو تحديث الصفحة
io_.on('connect', () => {
  const code = session?.code || invite?.toUpperCase();
  const token = code && localStorage['t' + code];
  if (token) send('join', { code, token, name: localStorage.name });
});
io_.on('err', toast);
io_.on('disconnect', () => toast('انقطع الاتصال، نحاول الرجوع...'));
$('copy').onclick = () => navigator.clipboard?.writeText(location.href).then(() => toast('تم النسخ'), () => toast(location.href)) ?? toast(location.href);
$('start').onclick = $('again').onclick = () => send('start');

function cardEl(c) {
  const b = document.createElement('button');
  b.className = 'card';
  b.style.backgroundImage = `url(img/cards/${c.c || 'w'}_${c.v.replace('+', 'p')}.png)`;
  b.setAttribute('aria-label', `${c.c || ''} ${c.v}`);
  return b;
}
function buddy(el, face) { el.querySelector('.face').src = `img/f${face}.png`; }

const RULES = { free: 'أي ورقة مسموحة', nocolor: 'المطابقة بالرقم أو الرمز فقط', double: '+2 و+4 مضاعفة', stay: 'الدور يبقى عندك', swap: 'تبديل الأيدي', draw: 'الكل يسحب ورقة', color: 'اللون تغيّر', big: 'أي رقم من 5 وفوق مسموح', blind: 'أوراقك مخفية!', upside: 'أوراقك مقلوبة', turn: 'الدور انقلب', bomb: 'قنبلة! صاحب الدور يسحب 3', trash: 'كل واحد يرمي ورقة', redeal: 'أوراق جديدة للكل' };
for (const [id, text] of Object.entries(RULES)) {
  const l = document.createElement('label');
  l.innerHTML = `<input type="checkbox" value="${id}"> ${text}`;
  $('rules').append(l);
}
const boxes = () => [...$('rules').querySelectorAll('input')];
$('mode').onchange = $('rules').onchange = $('seven').onchange = $('stack').onchange = () => send('setup', { seven: $('seven').checked, stack: $('stack').checked, mode: $('mode').value, rules: boxes().filter(b => b.checked).map(b => b.value) });
io_.on('state', s => {
  S = s; const g = s.game, o = s.opp;
  $('home').hidden = true;
  $('lobby').hidden = !!g; $('table').hidden = !g;
  $('mode').value = s.mode; $('mode').disabled = s.me !== 0;
  for (const k of ['seven', 'stack']) { $(k).checked = s.opts[k]; $(k).disabled = s.me !== 0; }
  $('rules').hidden = s.mode !== 'random';
  boxes().forEach(b => { b.checked = s.rules.includes(b.value); b.disabled = s.me !== 0; });
  $('rule').hidden = !g?.rule; $('rule').textContent = g?.rule ? RULES[g.rule] : '';
  if (!g) {
    $('win').hidden = true;
    $('roomCode').textContent = s.code;
    $('wait').textContent = o ? `${o.name} دخل الغرفة` : 'في انتظار صاحبك...';
    $('start').hidden = s.me !== 0; $('start').disabled = !o || o.off;
    return;
  }
  const mine = g.turn === s.me && g.winner === null;
  if (o) {
    buddy($('oppB'), o.face);
    $('oppName').textContent = `${o.name} (${o.count})${o.off ? ' غير متصل' : ''}`;
    $('oppCards').innerHTML = '<i></i>'.repeat(Math.min(o.count, 20));
  }
  buddy($('meB'), s.face);
  if (g.top.id !== lastTop) { lastTop = g.top.id; $('pile').replaceChildren(cardEl(g.top)); beep(520); }
  $('pile').style.setProperty('--now', { r: '#e5383b', y: '#e9a800', g: '#2a9d4b', b: '#2877d8' }[g.color]);
  if (g.hand.some(c => !old.has(c.id))) beep(300);
  $('hand').replaceChildren(...g.hand.map(c => {
    const el = cardEl(c);
    el.disabled = !c.ok;
    if (c.ok) el.classList.add('ok');
    if (!old.has(c.id)) el.classList.add('new');
    el.onclick = () => {
      if (c.v === '7' && g.opts.seven && g.hand.length > 1) { wild = c.id; return $('swap').hidden = false; }
      if (c.c) return send('play', { id: c.id });
      wild = c.id; $('colors').hidden = false;
    };
    return el;
  }));
  old = new Set(g.hand.map(c => c.id));
  if (!mine) $('colors').hidden = $('swap').hidden = true;
  $('hand').className = g.rule || '';
  if (mine && !myTurn) beep(760, .2);
  myTurn = mine;
  $('status').textContent = mine ? (g.drawn !== null ? 'العب الورقة المسحوبة أو مرّر' : 'دورك') : 'دور صاحبك';
  if (g.stack) $('status').textContent = mine ? `عليك +${g.stack}: رد بـ +2 أو +4، أو اسحب من الكومة` : `صاحبك عليه +${g.stack}`;
  $('deck').disabled = !mine || g.drawn !== null;
  $('pass').hidden = !mine || g.drawn === null;
  $('uno').disabled = !g.canUno; $('catch').hidden = !g.canCatch;
  const bar = $('timer').firstChild;
  bar.getAnimations().forEach(a => a.cancel());
  if (!o?.off && g.winner === null) bar.animate([{ width: g.left / 300 + '%' }, { width: 0 }], { duration: g.left, fill: 'forwards' });
  $('win').hidden = g.winner === null;
  $('win').querySelector('h1').textContent = g.winner === s.me ? 'فزت!' : 'فاز صاحبك';
});
io_.on('start', () => {
  old = new Set(); lastTop = null;
  const p = $('splash');
  p.src = 'img/ready.png'; p.hidden = false; beep(400, .3);
  setTimeout(() => { p.src = 'img/go.png'; beep(800, .4); }, 1100);
  setTimeout(() => p.hidden = true, 2000);
});
for (const e of ['draw', 'pass', 'uno', 'catch']) $(e === 'draw' ? 'deck' : e).onclick = () => send(e);
for (const b of $('colors').children) b.onclick = () => { send('play', { id: wild, color: b.className }); $('colors').hidden = true; };

for (let n = 0; n < 20; n++) {
  const b = document.createElement('button');
  b.innerHTML = `<img src="img/f${n}.png" alt="تعبير ${n + 1}">`;
  b.onclick = () => { send('face', { n }); $('faces').hidden = true; };
  $('faces').append(b);
}
$('facesBtn').onclick = () => { $('chat').hidden = true; $('faces').hidden = !$('faces').hidden; };
$('chatBtn').onclick = () => { $('faces').hidden = true; $('chat').hidden = !$('chat').hidden; $('chatBtn').textContent = 'الشات'; };
// الضغط على الطاولة يغلق النوافذ
$('center').addEventListener('click', () => $('chat').hidden = $('faces').hidden = true);
$('say').onsubmit = e => { e.preventDefault(); send('chat', { text: $('msg').value }); $('msg').value = ''; };
const bubbles = {};
io_.on('chat', m => {
  const line = document.createElement('p');
  line.textContent = `${m.name}: ${m.text}`;
  $('log').append(line); $('log').scrollTop = 1e6;
  const id = m.from === S.me ? 'meB' : 'oppB', q = $(id).querySelector('q');
  q.textContent = m.text; clearTimeout(bubbles[id]); bubbles[id] = setTimeout(() => q.textContent = '', 4000);
  if (m.from !== S.me) { beep(660); if ($('chat').hidden) $('chatBtn').textContent = 'الشات (جديد)'; }
});
for (const [id, swap] of [['yes', true], ['no', false]]) $(id).onclick = () => { send('play', { id: wild, swap }); $('swap').hidden = true; };

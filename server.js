const express = require('express');
const http = require('http');
const { randomUUID, randomInt } = require('crypto');
const G = require('./game');
const app = express(), server = http.createServer(app);
const io = require('socket.io')(server);
app.use(express.static(__dirname + '/public'));
const rooms = new Map(), TURN = 30000, GRACE = 60000;

function send(room) {
  const g = room.g;
  room.players.forEach((p, i) => {
    const o = room.players[1 - i];
    io.to(p.sid).emit('state', {
      code: room.code, mode: room.mode, rules: room.rules, opts: room.opts, me: i, name: p.name, face: p.face,
      opp: o && { name: o.name, face: o.face, off: o.off, count: g ? g.hands[1 - i].length : 0 },
      game: g && {
        hand: g.hands[i].map(c => ({ ...c, ok: G.canPlay(g, i, c) })),
        top: G.top(g), rule: g.rule, stack: g.stack, opts: g.opts, color: g.color, turn: g.turn, drawn: g.drawn, deck: g.deck.length,
        winner: g.winner, canUno: g.uno === i || (g.turn === i && g.hands[i].length === 2 && g.said !== i),
        canCatch: g.uno === 1 - i, left: Math.max(0, room.end - Date.now())
      }
    });
  });
}
function clock(room) {
  clearTimeout(room.timer);
  if (!room.g || room.g.winner !== null || room.players.some(p => p.off)) return;
  room.end = Date.now() + TURN;
  room.timer = setTimeout(() => { G.timeout(room.g); clock(room); send(room); }, TURN);
}
function start(room) {
  room.g = G.newGame(randomInt(2), { ...room.opts });
  clock(room); io.to(room.code).emit('start'); send(room);
  clearInterval(room.ruler);
  if (room.mode !== 'random') return;
  room.ruler = setInterval(() => {
    const g = room.g;
    if (!g || g.winner !== null) return clearInterval(room.ruler);
    if (room.players.some(p => p.off)) return;
    const pool = room.rules.filter(r => r !== g.rule);
    const turn = g.turn;
    G.setRule(g, pool.length ? pool[randomInt(pool.length)] : room.rules[0]);
    if (g.turn !== turn) clock(room);
    send(room);
  }, 5000);
}
function newCode() {
  const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  let c;
  do c = Array.from({ length: 4 }, () => A[randomInt(A.length)]).join(''); while (rooms.has(c));
  return c;
}
io.on('connection', s => {
  let room, me, last = 0;
  const idx = () => room.players.indexOf(me);
  const enter = (r, p) => {
    room = r; me = p; p.sid = s.id; p.off = false; clearTimeout(p.drop);
    s.join(r.code); s.emit('joined', { code: r.code, token: p.token });
    clock(r); send(r);
  };
  const on = (ev, fn) => s.on(ev, d => fn(d || {}));
  on('join', ({ name, code, token, create }) => {
    if (room) return;
    name = String(name || '').trim().slice(0, 12);
    code = String(code || '').toUpperCase();
    const r = create ? { code: newCode(), players: [], g: null, mode: 'normal', rules: [...G.RULES], opts: { seven: true, stack: true } } : rooms.get(code);
    if (!r) return s.emit('err', 'الغرفة غير موجودة');
    const back = r.players.find(p => p.token === token && p.off);
    if (back) return enter(r, back);
    if (!name) return s.emit('err', 'اكتب اسمك أولاً');
    if (r.players.length >= 2) return s.emit('err', 'الغرفة ممتلئة');
    const p = { name, token: randomUUID(), face: 2 };
    r.players.push(p); rooms.set(r.code, r); enter(r, p);
  });
  const act = (ev, fn) => on(ev, d => {
    if (!room?.g) return;
    const turn = room.g.turn, drawn = room.g.drawn, size = room.g.pile.length;
    if (!fn(room.g, idx(), d)) return;
    const g = room.g;
    if (g.turn !== turn || g.drawn !== drawn || g.pile.length !== size) clock(room);
    send(room);
  });
  act('play', (g, i, d) => G.play(g, i, d.id, d.color, d.swap === true));
  act('draw', G.draw);
  act('pass', G.pass);
  act('uno', G.callUno);
  act('catch', G.catchUno);
  on('setup', ({ mode, rules, seven, stack }) => {
    if (!room || idx() !== 0 || (room.g && room.g.winner === null)) return;
    const list = G.RULES.filter(r => Array.isArray(rules) && rules.includes(r));
    room.mode = mode === 'random' ? 'random' : 'normal';
    if (list.length) room.rules = list;
    room.opts = { seven: !!seven, stack: !!stack };
    send(room);
  });
  on('rtc', ({ sdp, candidate }) => {
    const o = room?.players[1 - idx()];
    if (o && !o.off) io.to(o.sid).emit('rtc', { sdp, candidate });
  });
  on('start', () => {
    if (!room || room.players.length < 2 || room.players.some(p => p.off)) return;
    if (!room.g ? idx() === 0 : room.g.winner !== null) start(room);
  });
  on('face', ({ n }) => {
    if (room && Number.isInteger(n) && n >= 0 && n < 20) { me.face = n; send(room); }
  });
  on('chat', ({ text }) => {
    text = String(text || '').trim().slice(0, 150);
    if (!room || !text || Date.now() - last < 500) return;
    last = Date.now(); io.to(room.code).emit('chat', { from: idx(), name: me.name, text });
  });
  s.on('disconnect', () => {
    if (!room) return;
    const r = room, p = me;
    p.off = true; clearTimeout(r.timer); send(r);
    p.drop = setTimeout(() => {
      const i = r.players.indexOf(p);
      if (r.g && r.g.winner === null) { r.g.winner = 1 - i; send(r); }
      r.players.splice(i, 1); r.g = null;
      if (r.players.every(x => x.off)) { r.players.forEach(x => clearTimeout(x.drop)); rooms.delete(r.code); }
      else setTimeout(() => send(r), 5000);
    }, GRACE);
  });
});
server.listen(process.env.PORT || 3000, () => console.log('http://localhost:' + (process.env.PORT || 3000)));

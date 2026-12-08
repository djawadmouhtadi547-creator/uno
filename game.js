// قوانين اللعبة فقط (بدون شبكة)
const COLORS = ['r', 'y', 'g', 'b'];
const RULES = ['free', 'nocolor', 'double', 'stay', 'swap', 'draw', 'color',
  'big', 'blind', 'upside', 'turn', 'bomb', 'trash', 'redeal'];
function setRule(g, rule) {
  if (g.winner !== null) return;
  g.rule = rule;
  if (rule === 'turn') { g.turn = 1 - g.turn; g.drawn = g.said = g.uno = null; }
  if (rule === 'bomb') { take(g, g.turn, 3); g.uno = null; }
  if (rule === 'trash' || rule === 'redeal') {
    g.drawn = g.said = g.uno = null;
    g.hands.forEach((h, p) => {
      if (rule === 'trash') { if (h.length > 1) g.pile.unshift(...h.splice(Math.floor(Math.random() * h.length), 1)); return; }
      const n = h.length; g.deck.push(...h.splice(0)); shuffle(g.deck); take(g, p, n);
    });
  }
  if (rule === 'swap') { g.hands.reverse(); g.drawn = g.uno = g.said = null; }
  if (rule === 'draw') { take(g, 0, 1); take(g, 1, 1); g.uno = null; }
  if (rule === 'color') g.color = shuffle(COLORS.filter(c => c !== g.color))[0];
}
function makeDeck() {
  const d = [], add = (c, v, n) => { while (n--) d.push({ id: d.length, c, v }); };
  for (const c of COLORS) {
    add(c, '0', 1);
    for (const v of ['1','2','3','4','5','6','7','8','9','skip','rev','+2']) add(c, v, 2);
  }
  add(null, 'wild', 4); add(null, '+4', 4);
  return d;
}
function shuffle(a) {
  for (let i = a.length - 1; i > 0; i--) {
    const j = require('crypto').randomInt(i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
function newGame(first = 0, opts = {}) {
  const deck = shuffle(makeDeck());
  const hands = [deck.splice(0, 7), deck.splice(0, 7)];
  const top = deck.splice(deck.findIndex(c => /^\d$/.test(c.v)), 1)[0];
  return { opts, stack: 0, deck, hands, pile: [top], color: top.c, turn: first, drawn: null, uno: null, said: null, winner: null };
}
const top = g => g.pile[g.pile.length - 1];
function canPlay(g, p, card) {
  if (g.winner !== null || g.turn !== p) return false;
  if (g.drawn !== null && g.drawn !== card.id) return false;
  if (g.stack) return card.v === '+2' || card.v === '+4';
  if (g.rule === 'big' && +card.v >= 5) return true;
  if (g.rule === 'free') return true;
  if (g.rule === 'nocolor') return !card.c || card.v === top(g).v;
  if (card.v === '+4') return !g.hands[p].some(c => c.c === g.color);
  return card.v === 'wild' || card.c === g.color || card.v === top(g).v;
}
function take(g, p, n) {
  while (n--) {
    if (!g.deck.length) g.deck = shuffle(g.pile.splice(0, g.pile.length - 1));
    if (!g.deck.length) return;
    g.hands[p].push(g.deck.pop());
  }
}
function play(g, p, id, color, swap) {
  const card = g.hands[p]?.find(c => c.id === id);
  if (!card || !canPlay(g, p, card) || (!card.c && !COLORS.includes(color))) return false;
  g.hands[p].splice(g.hands[p].indexOf(card), 1);
  g.pile.push(card);
  g.color = card.c || color;
  g.drawn = null;
  const swapped = swap && g.opts.seven && card.v === '7' && g.hands[p].length > 0;
  if (swapped) g.hands.reverse();
  g.uno = g.hands[p].length === 1 && g.said !== p ? p : swapped && g.hands[1 - p].length === 1 ? 1 - p : null;
  g.said = null;
  const other = 1 - p;
  const plus = (card.v === '+2' ? 2 : card.v === '+4' ? 4 : 0) * (g.rule === 'double' ? 2 : 1);
  if (g.opts.stack) g.stack += plus; else if (plus) take(g, other, plus);
  if (!g.hands[p].length) g.winner = p;
  // لاعبان: المنع والعكس و+2 و+4 تبقي الدور عندك
  else if (g.opts.stack && plus) g.turn = other;
  else if (g.rule !== 'stay' && !['skip', 'rev', '+2', '+4'].includes(card.v)) g.turn = other;
  return true;
}
function endTurn(g) { g.drawn = null; g.said = null; g.turn = 1 - g.turn; }
function draw(g, p) {
  if (g.winner !== null || g.turn !== p || g.drawn !== null) return false;
  g.uno = null;
  if (g.stack) { take(g, p, g.stack); g.stack = 0; endTurn(g); return true; }
  const before = g.hands[p].length;
  take(g, p, 1);
  const card = g.hands[p][before];
  if (card && canPlay(g, p, card)) g.drawn = card.id; else endTurn(g);
  return true;
}
function pass(g, p) {
  if (g.winner !== null || g.turn !== p || g.drawn === null) return false;
  g.uno = null; endTurn(g); return true;
}
function timeout(g) {
  const p = g.turn;
  if (g.drawn === null) draw(g, p);
  if (g.turn === p) pass(g, p);
}
function callUno(g, p) {
  if (g.uno === p) g.uno = null;
  else if (g.turn === p && g.hands[p].length === 2) g.said = p;
  else return false;
  return true;
}
function catchUno(g, p) {
  if (g.winner !== null || g.uno !== 1 - p) return false;
  take(g, g.uno, 2); g.uno = null; return true;
}
module.exports = { makeDeck, newGame, top, canPlay, play, draw, pass, timeout, callUno, catchUno, setRule, RULES };

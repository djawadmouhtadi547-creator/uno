const test = require('node:test'), assert = require('assert'), G = require('./game');
const C = (id, c, v) => ({ id, c, v });
const setup = (a, b) => Object.assign(G.newGame(0), { hands: [a, b], pile: [C(200, 'r', '5')], color: 'r' });

test('108 ورقة و7 لكل لاعب', () => {
  assert.equal(G.makeDeck().length, 108);
  assert.deepEqual(G.newGame().hands.map(h => h.length), [7, 7]);
});
test('المطابقة والدور', () => {
  const g = setup([C(1,'b','9'), C(2,'b','5'), C(3,'g','1')], [C(4,'r','1')]);
  assert(!G.play(g, 1, 4)); assert(!G.play(g, 0, 1));
  assert(G.play(g, 0, 2)); assert.equal(g.turn, 1);
});
test('+4 ممنوعة مع وجود اللون', () => {
  const g = setup([C(1,null,'+4'), C(2,'r','1'), C(3,'g','2')], []);
  assert(!G.play(g, 0, 1, 'b'));
  g.hands[0].splice(1, 1);
  assert(G.play(g, 0, 1, 'b')); assert.equal(g.hands[1].length, 4); assert.equal(g.turn, 0);
});
test('العكس مثل المنع', () => {
  const g = setup([C(1,'r','rev'), C(2,'r','1'), C(3,'r','2')], []);
  G.play(g, 0, 1); assert.equal(g.turn, 0);
});
test('نسيان أونو والمسك', () => {
  const g = setup([C(1,'r','1'), C(2,'r','2')], [C(3,'g','7')]);
  G.play(g, 0, 1); assert(G.catchUno(g, 1)); assert.equal(g.hands[0].length, 3);
});
test('قول أونو يحمي، والمسك ينتهي بعد السحب', () => {
  let g = setup([C(1,'r','1'), C(2,'r','2')], []);
  G.callUno(g, 0); G.play(g, 0, 1); assert(!G.catchUno(g, 1));
  g = setup([C(1,'r','1'), C(2,'r','2')], []);
  G.play(g, 0, 1); G.draw(g, 1); assert(!G.catchUno(g, 1));
});
test('إعادة خلط الكومة', () => {
  const g = setup([], []); g.deck = []; g.pile.unshift(C(9,'g','3'));
  G.draw(g, 0); assert.equal(g.hands[0][0].id, 9); assert.equal(g.pile.length, 1);
});
test('1000 لعبة عشوائية تحافظ على 108 ورقة', () => {
  for (let n = 0; n < 1000; n++) {
    const g = G.newGame();
    for (let k = 0; k < 500 && g.winner === null; k++) {
      const c = g.hands[g.turn].find(x => G.canPlay(g, g.turn, x));
      c ? G.play(g, g.turn, c.id, 'r') : G.timeout(g);
      assert.equal(g.deck.length + g.pile.length + g.hands[0].length + g.hands[1].length, 108);
    }
  }
});
test('القوانين العشوائية', () => {
  let g = setup([C(1,'b','9'), C(2,'r','+2'), C(3,'g','1')], [C(4,'y','7')]);
  G.setRule(g, 'free'); assert(G.canPlay(g, 0, g.hands[0][0]));
  G.setRule(g, 'nocolor'); assert(!G.canPlay(g, 0, g.hands[0][1]));
  G.setRule(g, 'double'); G.play(g, 0, 2); assert.equal(g.hands[1].length, 5);
  G.setRule(g, 'swap'); assert.equal(g.hands[0].length, 5);
});
test('التكديس يتراكم ثم يسحبه العاجز', () => {
  const g = setup([C(1,null,'+4'), C(2,'g','+2'), C(3,'g','1')], [C(4,'y','+2'), C(5,'y','1')]);
  g.opts = { stack: true };
  assert(G.play(g, 0, 1, 'b')); assert(!G.play(g, 1, 5));
  assert(G.play(g, 1, 4)); assert.equal(g.stack, 6);
  assert(G.play(g, 0, 2)); assert.equal(g.stack, 8);
  G.draw(g, 1); assert.equal(g.hands[1].length, 9); assert.equal(g.stack, 0); assert.equal(g.turn, 0);
});
test('ورقة 7 تبدّل الأيدي', () => {
  const g = setup([C(1,'r','7'), C(2,'g','1'), C(3,'g','2')], [C(4,'y','9')]);
  g.opts = { seven: true };
  G.play(g, 0, 1, null, true);
  assert.deepEqual(g.hands.map(h => h.length), [1, 2]); assert.equal(g.uno, 0);
});
test('كل القوانين تحافظ على 108 ورقة', () => {
  for (let n = 0; n < 500; n++) {
    const g = G.newGame(0, { seven: true, stack: true });
    for (let k = 0; k < 300 && g.winner === null; k++) {
      if (k % 3 === 0) G.setRule(g, G.RULES[(n + k / 3) % G.RULES.length]);
      const c = g.hands[g.turn].find(x => G.canPlay(g, g.turn, x));
      c ? G.play(g, g.turn, c.id, 'r', true) : G.timeout(g);
      assert.equal(g.deck.length + g.pile.length + g.hands[0].length + g.hands[1].length, 108);
    }
  }
});

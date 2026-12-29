const test = require('node:test');
const assert = require('node:assert/strict');
const O = require('../js/calculs-outils.js');

test('galva : on prend la ligne au-dessus, rien au-delà du tableau', () => {
  const d = (...a) => O.galva(...a)?.[3];
  assert.deepEqual(d('carre', 80), [20, 16, 12]);
  assert.deepEqual(d('rond', 81), [25, 20, 12]);
  assert.deepEqual(d('rect', 60, 100), [20, 16, 12]);   // sens indifférent
  assert.deepEqual(d('rect', 100, 80), [25, 20, 12]);   // trop haut pour 100 × 60
  assert.deepEqual(d('rond', 400), [100, 60, 50]);
  assert.deepEqual([d('rond', 401), d('rect', 300, 100), d('rect', 100, 0), d('carre', NaN)], [undefined, undefined, undefined, undefined]);
  assert.ok(O.GALVA.every(t => t[3].every(x => !x || x >= 8)));   // un trou de moins de 8 mm se bouche
});

test('soudure : résistance de 10 mm de cordon, arrondie vers le bas', () => {
  // 360 / (√3 × 0,8 × 1,25) = 207,8 N/mm² ; × 5 × 10 = 10,39 kN
  assert.equal(O.cordon('S235', 5), 10.3);
  assert.equal(O.cordon('S275', 5), 11.6);
  assert.equal(O.cordon('S355', 5), 12.5);
  assert.deepEqual([O.gorges(3), O.gorges(4), O.gorges(8), O.gorges(20), O.gorges(0)], [null, [3, 3], [4, 6], [10, 14], null]);
});

test('perçage : le foret laisse la place du filet, le passage est plus grand que la vis', () => {
  for (const v of [...O.METRIQUE, ...O.FIN]) {
    assert.ok(Math.abs(v.d - v.pas - v.f) <= 0.3, v.nom);
    assert.ok(v.p > v.d && (!v.c || v.c > v.d), v.nom);
  }
  assert.equal(O.FIN.find(v => v.nom === 'M10×1,25').cle, 16);
  assert.deepEqual([O.tours(25, 8.5), O.tours(60, 2.5), O.tours(10, 30)], [900, 3000, 100]);
});

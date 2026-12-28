const test = require('node:test');
const assert = require('node:assert');
const A = require('../js/calculs-ajout.js');
const { standard } = require('../data/sections.json');
const barre = (section_type, designation, x = {}) => ({ categorie: 'profil', section_type, designation, statut: 'valide', poids_ml: 5, ...x });

test('longueur en mètres ou en millimètres', () => {
  [['6', 6], ['6,25', 6.25], ['6.25 m', 6.25], ['6250', 6.25], ['12 000 mm', 12], ['80mm', 0.08], ['', 0], ['0', 0], ['45', 0], ['-6', 0], ['6x', 0], ['99999', 0]]
    .forEach(([texte, m]) => assert.strictEqual(A.lireLongueur(texte), m, texte));
});

test('catalogue : sections uniques, stock compté, sections du stock absentes de la bibliothèque gardées', () => {
  const c = A.catalogue(standard, [barre('IPE', '200'), barre('IPE', '200', { statut: 'archivee' }), barre('RHS', '100x50x4'), barre('HEB', 'inconnu')]);
  assert.strictEqual(new Set(c.map(x => x.nom)).size, c.length);
  assert.deepStrictEqual(c.filter(x => x.stock).map(x => [x.type, x.stock]).sort(), [['HEB', 1], ['IPE', 1], ['RHS', 1]]);
  const ipe = A.exacte(c, 'ipe200');
  assert.deepStrictEqual([ipe.type, ipe.designation, ipe.pml], ['IPE', '200', 22.4]);
});

test('propositions : nom exact, puis sections en stock', () => {
  const c = A.catalogue(standard, [barre('HEA', '200'), barre('HEA', '140'), barre('HEA', '140')]);
  assert.deepStrictEqual(A.proposer(c, '').map(x => x.nom), ['HEA 140', 'HEA 200']);
  assert.strictEqual(A.proposer(c, 'ipe 200')[0].nom, 'IPE 200');
  assert.strictEqual(A.proposer(c, 'hea')[0].stock > 0, true);
  assert.strictEqual(A.proposer(c, '100x50')[0].type, 'RHS');
  assert.deepStrictEqual(A.proposer(c, 'zzz'), []);
});

test('fautes et total', () => {
  const section = { nom: 'IPE 200', pml: 22.4 };
  assert.strictEqual(A.faute({ section: null, longueur: '6', nb: 1 }).champ, 'section');
  assert.strictEqual(A.faute({ section, longueur: 'abc', nb: 1 }).champ, 'longueur');
  assert.strictEqual(A.faute({ section, longueur: '6', nb: NaN }).champ, 'nb');
  assert.strictEqual(A.faute({ section, longueur: '6', nb: 2 }), null);
  assert.deepStrictEqual(A.total([{ section, longueur: '6000', nb: 2 }, { section: null, longueur: '6', nb: 1 }]), { nb: 2, mesure: 12, kg: 12 * 22.4 });
});

test('tôles : épaisseur, format, fautes et poids', () => {
  const t = { epaisseur: '10', type: 'noir', format: '1500x3000', nb: 2 };
  assert.deepStrictEqual(['10', '1,5 mm', '0', 'abc', '900'].map(A.lireEpaisseur), [10, 1.5, 0, 0, 0]);
  assert.strictEqual(A.faute(t, 'tole'), null);
  assert.deepStrictEqual([{ epaisseur: '' }, { type: '' }, { format: '1500' }, { nb: 0 }].map(x => A.faute({ ...t, ...x }, 'tole').champ), ['epaisseur', 'type', 'format', 'nb']);
  assert.strictEqual(A.poidsTole(10, [1500, 3000]), 353.3);
  assert.deepStrictEqual(A.total([t, { ...t, type: '' }], 'tole'), { nb: 2, mesure: 9, kg: 706.6 });
});

test('consommables : recherche, à racheter d\'abord, fautes', () => {
  const c = [{ nom: 'Électrode 3,2', reference: 'E-32', categorie: 'Soudure', qte: 40, seuil: 5 }, { nom: 'Buse', reference: 'R', categorie: 'Plasma', qte: 0, seuil: 2 }, { nom: 'Aimant', categorie: 'Finitions', qte: 3, seuil: 0 }];
  assert.deepStrictEqual(A.proposerConso(c, '').map(x => x.nom), ['Buse', 'Aimant', 'Électrode 3,2']);
  assert.deepStrictEqual(['electrode 3.2', 'e-32', 'soud', 'plasma bus', 'zz'].map(q => A.proposerConso(c, q).length), [1, 1, 1, 1, 0]);
  assert.strictEqual(A.faute({ section: null, nb: 1 }, 'conso').champ, 'section');
  assert.strictEqual(A.faute({ section: { nom: 'X', nouveau: true }, nb: 1 }, 'conso').champ, 'categorie');
  assert.strictEqual(A.faute({ section: c[0], nb: 500 }, 'conso'), null);
  assert.strictEqual(A.total([{ section: c[0], nb: 5 }, { section: c[1], nb: 2 }], 'conso').nb, 7);
});

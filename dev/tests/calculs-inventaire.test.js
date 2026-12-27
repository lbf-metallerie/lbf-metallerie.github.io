const test = require('node:test');
const assert = require('node:assert/strict');
const I = require('../js/calculs-inventaire.js');
const plat = s => s.replace(/[\u00a0\u202f]/g, ' ');
const b = (id, lieu_stockage, x = {}) => ({ id, categorie: 'profil', longueur_m: 6, statut: 'valide', lieu_stockage, ...x });
const rack = { id: 'r', nom: 'Rack 1', nb_allees: 3, nb_etages: 4 };

test('étiquette : seulement les liens de zone', () => {
  assert.deepEqual(I.lireEtiquette('https://x.fr/views/stock.html?zone=abc&allee=C'), { zone: 'abc', allee: 'C' });
  assert.equal(I.lireEtiquette('https://x.fr/?a=1'), null);
  assert.equal(I.lireEtiquette('3017620422003'), null);
});

test('lignes : la zone, les articles trouvés ici, rangés par emplacement', () => {
  const l = [b('P2', 'Rack 1 - B1'), b('P1', 'Rack 1 - A2'), b('P3', 'Rack 10 - A1'), b('P4', 'Cour'), b('P5', 'Rack 1 - A1', { statut: 'archivee' }), b('P6', 'Cour', { statut: 'archivee' })];
  const p = { P1: { s: 'dep', lieu: 'Rack 1 - C1', de: 'Rack 1 - A2' }, P4: { s: 'dep', lieu: 'Rack 1 - A1', de: 'Cour' }, P6: { s: 'dep', lieu: 'Rack 1 - A1', de: 'Cour' }, P2: { s: 'ok' } };
  const r = I.lignes(rack, l, p);
  assert.deepEqual(r.map(x => [x.b.id, x.lieu]), [['P4', 'Rack 1 - A1'], ['P2', 'Rack 1 - B1'], ['P1', 'Rack 1 - C1']]);
  assert.deepEqual(I.ecarts(r).map(x => x.b.id), ['P4', 'P1']);
});

test('libellés et saisie', () => {
  assert.equal(plat(I.libelle({ b: b('P1'), p: { s: 'cor', q: 5.5, avant: 6 } })), '5,50 m au lieu de 6,00 m');
  assert.equal(I.libelle({ b: b('P1'), p: { s: 'ok' } }), '');
  assert.deepEqual([I.lireQuantite('4,1'), I.lireQuantite('0'), I.lireQuantite('45'), I.lireQuantite('2,5', true), I.lireQuantite('3', true), I.lireQuantite('')], [4.1, null, null, null, 3, null]);
});

test('zones : jamais contrôlées, puis les plus anciennes', () => {
  const d = new Map([['a', '2026-12-20'], ['b', '2026-10-01']]);
  assert.deepEqual(I.trierZones([{ id: 'a', nom: 'A' }, { id: 'b', nom: 'B' }, { id: 'c', nom: 'C' }], d).map(z => z.id), ['c', 'b', 'a']);
});

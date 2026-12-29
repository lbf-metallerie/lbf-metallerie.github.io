const test = require('node:test');
const assert = require('node:assert/strict');
const A = require('../js/calculs-admin.js');
const b = (lieu_stockage, x = {}) => ({ lieu_stockage, statut: 'valide', ...x });

test('zones : contenu, sans confondre Rack 1 et Rack 10', () => {
  const l = [b('Rack 1 - A1'), b('Rack 10 - A1'), b('Rack 1'), b('Rack 1 - A2', { statut: 'archivee' }), b(null)];
  assert.equal(A.dansRack({ nom: 'Rack 1' }, l).length, 2);
});

test('zones : réduire une zone signale les emplacements occupés qui disparaissent', () => {
  const r = { nom: 'Rack 1', nb_allees: 3, nb_etages: 4 };
  const l = [b('Rack 1 - A1'), b('Rack 1 - C1'), b('Rack 1 - A4'), b('Rack 1 - B4', { statut: 'archivee' })];
  assert.deepEqual(A.lieuxPerdus(r, { nom: 'X', nb_allees: 2, nb_etages: 3 }, l), ['Rack 1 - C1', 'Rack 1 - A4']);
  assert.deepEqual(A.lieuxPerdus(r, { nom: 'X', nb_allees: 5, nb_etages: 4 }, l), []);
  assert.deepEqual(A.lieuxPerdus({ nom: 'Cour', nb_allees: 0, nb_etages: 0 }, { nom: 'Cour', nb_allees: 1, nb_etages: 1 }, [b('Cour')]), ['Cour']);
});

test('zones : le renommage garde l\'allée et l\'étage, même si la taille change', () => {
  const l = [b('Rack 1 - B2'), b('Rack 1 - B2'), b('Rack 10 - B2'), b('Rack 1 - C4', { statut: 'archivee' })];
  assert.deepEqual(A.lieuxRenommes({ nom: 'Rack 1' }, 'Nord', l), [['Rack 1 - B2', 'Nord - B2'], ['Rack 1 - C4', 'Nord - C4']]);
});

test('chantiers : ce qui est en stock et ce qui le cite', () => {
  const d = { barres: [b('', { chantier_affectation: 'Yutz' }), b('', { chantier_affectation: 'Yutz', statut: 'archivee' }), b('', { chantier_origine: 'Yutz' }), b('')],
    debits: [{ chantier: 'Yutz' }], demandes: [], mouvements: [{ chantier: 'Yutz' }, { chantier: null }] };
  assert.deepEqual(A.liensChantier('Yutz', d), { stock: 1, total: 5 });
  assert.deepEqual(A.liensChantier('Laxou', d), { stock: 0, total: 0 });
});

test('doublon : majuscules et espaces ignorés, la fiche elle-même exclue', () => {
  const l = [{ id: 1, nom: 'Halle Nord' }];
  assert.equal(A.doublon(l, ' halle nord ', 2).id, 1);
  assert.equal(A.doublon(l, 'Halle Nord', 1), undefined);
});

test('journal : jours de Paris', () => {
  const t = new Date('2026-12-27T10:00:00Z');
  const g = A.parJour([{ date: '2026-12-26T23:30:00Z' }, { date: '2026-12-26T10:00:00Z' }, { date: '2026-12-20T10:00:00Z' }], t);
  assert.deepEqual(g.map(x => x.titre), ["Aujourd'hui", 'Hier', 'dimanche 20 décembre 2026']);
  assert.deepEqual([A.anciennete('2026-12-26T23:30:00Z', t), A.anciennete('2026-12-15T10:00:00Z', t), A.anciennete(null, t)], ["aujourd'hui", 'il y a 12 jours', '']);
});

test('sauvegarde : prochain dimanche 20h17 UTC, alerte quand elle est trop vieille', () => {
  const p = (d, m) => A.prochaineSauvegarde(d, new Date(m)).toISOString();
  assert.equal(p(null, '2026-12-29T10:00:00Z'), '2027-01-03T20:17:00.000Z');
  assert.equal(p(null, '2027-01-03T10:00:00Z'), '2027-01-03T20:17:00.000Z');
  assert.equal(p('2027-01-03T20:17:00.100Z', '2027-01-03T20:18:00Z'), '2027-01-10T20:17:00.000Z');
  const t = new Date('2026-12-29T10:00:00Z');
  assert.deepEqual([A.perime(null, 8, t), A.perime('2026-12-20T20:17:00Z', 8, t), A.perime('2026-12-27T20:17:00Z', 8, t)], [true, true, false]);
});

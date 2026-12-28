const test = require('node:test');
const assert = require('node:assert/strict');
const F = require('../js/calculs-fiche.js');
const P = require('../js/calculs-profils.js');
const plat = s => s.replace(/[\u00a0\u202f]/g, ' ');
const barre = (id, longueur_m, x = {}) => ({ id, categorie: 'profil', longueur_m, statut: 'archivee', ...x });
const tole = (id, quantite, x = {}) => ({ id, categorie: 'tole', quantite, statut: 'archivee', ...x });

test('barre : morceaux sortis puis reste, sans confondre P0001 et P00010', () => {
  const l = [barre('P0001', 6, { statut: 'valide' }), barre('P0001-2', 1.2, { chantier_affectation: 'B' }), barre('P0001-1', 2.4, { chantier_affectation: 'A' }), barre('P00010-1', 9)];
  assert.deepEqual(F.morceaux(l[0], l), [{ q: 2.4, chantier: 'A', reste: false, ids: ['P0001-1'] }, { q: 1.2, chantier: 'B', reste: false, ids: ['P0001-2'] }, { q: 6, chantier: '', reste: true, ids: ['P0001'] }]);
  assert.deepEqual(F.morceaux(l[1], l), []);
  assert.equal(F.origine(l[1], l).id, 'P0001');
  assert.equal(F.origine(l[0], l), null);
});

test('barre finie : son dernier morceau garde son chantier', () => {
  const l = [barre('P1', 3, { chantier_affectation: 'C' }), barre('P1-1', 7, { chantier_affectation: 'A' })];
  assert.deepEqual(F.morceaux(l[0], l).at(-1), { q: 3, chantier: 'C', reste: false, ids: ['P1'] });
});

test('tôles : sorties réunies par chantier, chutes à part', () => {
  const l = [tole('T1', 0), tole('T1-1', 1, { chantier_affectation: 'A' }), tole('T1-2', 1, { chantier_affectation: 'A' }), tole('T1-3', 1, { chantier_affectation: 'B' }), tole('T1-2-1', 1, { is_chute: true, statut: 'valide' })];
  assert.deepEqual(F.morceaux(l[0], l).map(m => [m.q, m.chantier]), [[2, 'A'], [1, 'B']]);
  assert.deepEqual(F.chutes(l[0], l).map(x => x.id), ['T1-2-1']);
  assert.equal(F.origine(l[4], l).id, 'T1');
});

test('archives : récentes d\'abord, tôles sorties ensemble réunies, fiche vidée ignorée', () => {
  const t = (id, q, c, d) => tole(id, q, { chantier_affectation: c, date_ajout: '2026-01-01', date_validation: d });
  const l = [barre('P1-1', 2, { date_modif: '2026-12-02T08:00:00Z', date_ajout: '2026-11-01' }), t('T1', 0, 'A', '2026-12-05T10:00:00Z'), t('T1-1', 1, 'A', '2026-12-05T10:00:00Z'), t('T1-2', 1, 'A', '2026-12-05T10:00:00Z'), t('T1-3', 1, 'B', '2026-12-05T10:00:00Z')];
  assert.deepEqual(F.archives(l).map(x => [x.id, x.q, x.chantier]), [['T1-3', 1, 'B'], ['T1-1', 2, 'A'], ['P1-1', 2, '']]);
});

test('mouvements en clair', () => {
  const m = (x, t) => { const r = F.mouvement(x, t); return [r.type, r.titre, ...r.lignes].map(plat); };
  assert.deepEqual(m({ type_operation: 'SORTIE', longueur_avant_m: 7.2, longueur_apres_m: 6, chantier: 'Yutz', commentaire: 'Utilisé 1.20 m → portion archivée sous P0001-2' }), ['sortie', 'Sortie de 1,20 m', 'Yutz', 'Reste 6,00 m']);
  assert.deepEqual(m({ type_operation: 'SORTIE', longueur_avant_m: 4, longueur_apres_m: 3, chantier: 'Yutz' }, true), ['sortie', 'Sortie de 1 tôle', 'Yutz', 'Reste 3 tôles']);
  assert.deepEqual(m({ type_operation: 'MODIFICATION', longueur_avant_m: 10, longueur_apres_m: 10, details: 'Lieu : EXT 2 → EXT 1' }), ['autre', 'Déplacée', 'De EXT 2 vers EXT 1']);
  assert.deepEqual(m({ type_operation: 'MODIFICATION', longueur_avant_m: 10, longueur_apres_m: 10, commentaire: 'Lieu → EXT 2' }), ['autre', 'Déplacée', 'Vers EXT 2']);
  assert.deepEqual(m({ type_operation: 'MODIFICATION', details: 'Lieu : A → B · Classe : — → S235' }), ['autre', 'Fiche modifiée', 'Lieu : A vers B', 'Classe : — vers S235']);
  assert.deepEqual(m({ type_operation: 'AFFECTATION', chantier: 'Ecole', details: 'Lieu : A → B · Chantier affect. : — → Ecole · Disponibilité : Disponible → Affecté' }), ['autre', 'Affectée à un chantier', 'Ecole', 'Lieu : A vers B']);
  assert.deepEqual(m({ type_operation: 'RETOUR', longueur_avant_m: 6, longueur_apres_m: 5 }), ['autre', 'Longueur corrigée', 'De 6,00 m à 5,00 m']);
});

test('mouvements : récents d\'abord, archivage de tôle non répété, morceau sans historique', () => {
  const d = (j, x) => ({ date_operation: `2026-12-${j}T10:00:00Z`, ...x });
  const l = [d('01', { type_operation: 'ENTREE', longueur_apres_m: 1 }), d('02', { type_operation: 'SORTIE', longueur_avant_m: 1, longueur_apres_m: 0, chantier: 'A' }), d('02', { type_operation: 'ARCHIVAGE', longueur_avant_m: 1, longueur_apres_m: 0, chantier: 'A' })];
  assert.deepEqual(F.mouvements(l, tole('T1', 0)).map(x => x.type), ['sortie', 'entree']);
  assert.deepEqual(F.mouvements([], tole('T1-1', 1, { chantier_affectation: 'A' })).map(x => x.lignes[0]), ['A']);
});

test('coupe : toutes les séries de la bibliothèque donnent un tracé valide', () => {
  require('../data/sections.json').standard.flatMap(f => f.sections).forEach(s => {
    const c = P.coupe(s, 150, 180);
    assert.ok(c.trace.startsWith('M') && !/NaN|undefined/.test(c.trace), s.desig);
    assert.ok(c.l <= 150.01 && c.h <= 180.01, s.desig);
  });
});

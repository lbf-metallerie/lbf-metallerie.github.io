const test = require('node:test');
const assert = require('node:assert');
const C = require('../js/calculs-chantiers.js');

const p = (id, x) => ({ id, categorie: 'profil', section_type: 'IPE', designation: '200', longueur_m: 6, statut: 'valide', disponibilite: 'disponible', chantier_affectation: null, ...x });
const sorti = { statut: 'archivee', chantier_affectation: 'Yutz', date_modif: '2026-12-22T10:00:00Z' }, reserve = { disponibilite: 'affecte', chantier_affectation: 'Yutz' };
const d = {
  barres: [p('P1', sorti), p('P2', { ...sorti, longueur_m: 4.2 }), p('P3', { ...sorti, date_modif: '2026-12-15T23:30:00Z' }), p('P4', reserve), p('P5', reserve), p('P6'), p('P7', { ...sorti, chantier_affectation: 'Laxou' }),
    { id: 'T1', categorie: 'tole', epaisseur_mm: 10, largeur_mm: 1500, longueur_mm: 3000, quantite: 0, ...sorti },
    { id: 'T1-1', categorie: 'tole', epaisseur_mm: 10, largeur_mm: 1500, longueur_mm: 3000, quantite: 1, ...sorti, date_modif: '2026-01-01T10:00:00Z', date_validation: '2026-12-22T10:00:00Z' }],
  debits: [{ id: 'd1', nom: 'Poteaux', chantier: 'Yutz', etat: 'reserve', reservations: [{ id: 'P5' }] }, { id: 'd2', nom: 'X', chantier: 'Laxou', etat: 'coupe' }],
  demandes: [{ id_barre: 'P6', chantier_demande: 'Yutz', statut: 'en_attente' }, { id_barre: 'P1', chantier_demande: 'Yutz', statut: 'valide' }],
  consommables: [{ id: 'c1', description: 'Buse', reference: 'B' }],
  mouvements: [{ consommable_id: 'c1', type: 'consommation', quantite: 2, chantier: 'Yutz', date_mouvement: '2026-12-22' }, { consommable_id: 'c1', type: 'consommation', quantite: 1, chantier: null, date_mouvement: '2026-12-22' }],
  commandes: [{ etat: 'demandee', lignes: [{ cle: 'debit:d1|HEA' }, { cle: 'debit:d2|HEA' }, { cle: 'seuil:6' }] }, { etat: 'brouillon', lignes: [{ cle: 'debit:d1|HEA' }] }],
};
const outils = { nom: b => b.categorie === 'profil' ? 'IPE 200' : '10 mm', kg: () => 100 };

test('bilan : affecté sans les barres de débit, sorties, demandes et commandes du chantier', () => {
  const b = C.bilan('Yutz', d, outils);
  assert.deepEqual(b.affectes.map(x => x.id), ['P4']);
  assert.deepEqual(b.sorties.map(x => x.id || x.nom), ['P1', 'P2', 'P3', 'T1-1', 'Buse']);
  assert.deepEqual([b.reserves.length, b.demandes.length, b.commandes.length, b.commandes[0].debit, b.kg, b.dernier], [1, 1, 1, 'Poteaux', 400, '2026-12-22']);
  assert.equal(b.sorties[2].jour, '2026-12-16');   // jour de Paris
});

test('regrouper : par date puis par article', () => {
  const { sorties } = C.bilan('Yutz', d, outils);
  const parDate = C.regrouper(sorties, 'date');
  assert.deepEqual(parDate.map(g => g.titre), ['2026-12-22', '2026-12-16']);
  assert.deepEqual(parDate[0].lignes.map(l => [l.nom, l.nb, Math.round(l.qte * 10) / 10]), [['IPE 200', 2, 10.2], ['10 mm', 1, 1], ['Buse', 1, 2]]);
  assert.deepEqual(C.regrouper(sorties, 'article').map(g => [g.titre, g.kg]), [['profil', 300], ['tole', 100], ['conso', 0]]);
});

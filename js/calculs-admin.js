/**
 * calculs-admin.js — Règles du panneau Administration (sans DOM)
 */
(function (racine) {
  'use strict';
  const { lieuxDuRack } = typeof module !== 'undefined' && module.exports ? require('./calculs-stock.js') : racine.CalculsStock;

  const enStock = b => b.statut === 'valide' || b.statut === 'en_attente';
  const _cle = v => String(v || '').trim().toLowerCase();

  /** Nom déjà pris par une autre fiche, sans tenir compte des majuscules. */
  const doublon = (liste, nom, id) => liste.find(x => x.id !== id && _cle(x.nom) === _cle(nom));

  /** Ce qui cite un chantier : `stock` est encore là, `total` compte aussi ce qui est sorti ou demandé. */
  function liensChantier(nom, { barres, debits, demandes, mouvements }) {
    const siennes = barres.filter(b => b.chantier_affectation === nom || b.chantier_origine === nom);
    return {
      stock: siennes.filter(b => b.chantier_affectation === nom && enStock(b)).length,
      total: siennes.length + debits.filter(d => d.chantier === nom).length + demandes.filter(d => d.chantier_demande === nom).length + mouvements.filter(m => m.chantier === nom).length,
    };
  }

  /** Suite de l'emplacement après le nom de la zone (« - B4 », ou rien), null s'il est dans une autre zone. */
  function _suite(lieu, rack) {
    if (lieu === rack.nom) return '';
    if (!lieu || !lieu.startsWith(rack.nom + ' - ')) return null;
    const s = lieu.slice(rack.nom.length);
    return /^ - [A-Z]+\d+$/.test(s) ? s : null;
  }

  const dansRack = (rack, barres) => barres.filter(b => enStock(b) && _suite(b.lieu_stockage, rack) !== null);

  /** Emplacements occupés qui n'existeraient plus après la modification de la zone. */
  function lieuxPerdus(rack, nouveau, barres) {
    const connus = new Set(lieuxDuRack(rack)), restants = new Set(lieuxDuRack({ ...nouveau, nom: rack.nom }));
    return [...new Set(dansRack(rack, barres).map(b => b.lieu_stockage))].filter(l => connus.has(l) && !restants.has(l));
  }

  /** Emplacements à renommer avec la zone : [ancien, nouveau]. */
  const lieuxRenommes = (rack, nom, barres) => [...new Set(barres.map(b => b.lieu_stockage))]
    .filter(l => _suite(l, rack) !== null).map(l => [l, nom + _suite(l, rack)]);

  const _jourDe = d => d.toLocaleDateString('fr-CA', { timeZone: 'Europe/Paris' });

  /** Lignes déjà triées (récentes d'abord), réunies par jour : [{ titre, lignes }]. */
  function parJour(lignes, maintenant = new Date()) {
    const auj = _jourDe(maintenant), hier = _jourDe(new Date(Date.parse(auj + 'T12:00:00Z') - 86400000)), groupes = new Map();
    lignes.forEach(l => {
      const j = _jourDe(new Date(l.date));
      if (!groupes.has(j)) groupes.set(j, []);
      groupes.get(j).push(l);
    });
    return [...groupes].map(([j, g]) => ({ titre: j === auj ? "Aujourd'hui" : j === hier ? 'Hier'
      : new Date(j + 'T12:00:00Z').toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }), lignes: g }));
  }

  /** « aujourd'hui », « hier », « il y a 12 jours ». */
  function anciennete(iso, maintenant = new Date()) {
    if (!iso || isNaN(Date.parse(iso))) return '';
    const n = Math.round((Date.parse(_jourDe(maintenant)) - Date.parse(_jourDe(new Date(iso)))) / 86400000);
    return n <= 0 ? "aujourd'hui" : n === 1 ? 'hier' : `il y a ${n} jours`;
  }

  /** Prochaine sauvegarde automatique (dimanche 20h17 UTC), d'après la date de la dernière. */
  function prochaineSauvegarde(derniere, maintenant = new Date()) {
    const d = new Date(maintenant);
    d.setUTCHours(20, 17, 0, 0);
    d.setUTCDate(d.getUTCDate() + (7 - d.getUTCDay()) % 7);
    if (d <= maintenant || (derniere && new Date(derniere) >= d)) d.setUTCDate(d.getUTCDate() + 7);
    return d;
  }

  /** Plus vieux que n jours, ou jamais fait. */
  const perime = (iso, jours, maintenant = new Date()) => !iso || maintenant - new Date(iso) > jours * 86400000;

  const api = { prochaineSauvegarde, perime, doublon, liensChantier, dansRack, lieuxPerdus, lieuxRenommes, parJour, anciennete };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else racine.CalculsAdmin = api;
})(typeof window !== 'undefined' ? window : globalThis);

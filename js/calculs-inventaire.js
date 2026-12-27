/**
 * calculs-inventaire.js — Règles de l'inventaire par zone (sans DOM)
 * Pointage d'un article : { s:'ok' } | { s:'cor', q, avant } | { s:'abs', avant } | { s:'dep', lieu, de }
 */
(function (racine) {
  'use strict';
  const module_ = typeof module !== 'undefined' && module.exports;
  const Admin = module_ ? require('./calculs-admin.js') : racine.CalculsAdmin;
  const Stock = module_ ? require('./calculs-stock.js') : racine.CalculsStock;
  const Fiche = module_ ? require('./calculs-fiche.js') : racine.CalculsFiche;

  const quantite = b => Number(b.categorie === 'tole' ? b.quantite : b.longueur_m) || 0;
  const enClair = (b, q = quantite(b)) => b.categorie === 'tole' ? Fiche.tolees(q) : Fiche.metres(q);

  /** Zone et allée d'une étiquette QR de l'application, null pour tout autre code. */
  function lireEtiquette(texte) {
    try {
      const p = new URL(texte).searchParams, zone = p.get('zone');
      return zone ? { zone, allee: p.get('allee') || '' } : null;
    } catch { return null; }
  }

  /** Articles à pointer dans la zone, plus ceux qu'on y a trouvés : [{ b, p, lieu }], rangés par emplacement. */
  function lignes(rack, barres, pointages) {
    const ici = new Set(Admin.dansRack(rack, barres).map(b => b.id)), dedans = l => Admin.dansRack(rack, [{ statut: 'valide', lieu_stockage: l }]).length;
    return barres.filter(b => ici.has(b.id) || (pointages[b.id]?.s === 'dep' && b.statut === 'valide' && dedans(pointages[b.id].lieu)))
      .map(b => ({ b, p: pointages[b.id] || null, lieu: pointages[b.id]?.s === 'dep' ? pointages[b.id].lieu : b.lieu_stockage }))
      .sort((x, y) => Stock.comparerEmplacements(x.lieu, y.lieu) || x.b.categorie.localeCompare(y.b.categorie) || x.b.id.localeCompare(y.b.id, undefined, { numeric: true }));
  }

  const ecarts = l => l.filter(x => x.p && x.p.s !== 'ok');

  function libelle({ b, p }) {
    if (!p || p.s === 'ok') return '';
    if (p.s === 'cor') return `${enClair(b, p.q)} au lieu de ${enClair(b, p.avant)}`;
    return p.s === 'abs' ? 'Absent' : `Déplacé, était en ${p.de || 'emplacement inconnu'}`;
  }

  /** Valeur saisie : longueur en mètres ou nombre de tôles ; null si elle est incorrecte. */
  function lireQuantite(texte, tole) {
    const v = Number(String(texte).trim().replace(',', '.'));
    if (!(v > 0) || (tole ? !Number.isInteger(v) || v > 9999 : v > 30)) return null;
    return Math.round(v * 1000) / 1000;
  }

  /** Zones à contrôler : jamais contrôlées d'abord, puis les plus anciennes. */
  function trierZones(racks, derniers) {
    return [...racks].sort((a, b) => (Date.parse(derniers.get(a.id)) || 0) - (Date.parse(derniers.get(b.id)) || 0) || a.nom.localeCompare(b.nom, 'fr', { numeric: true }));
  }

  const api = { quantite, enClair, lireEtiquette, lignes, ecarts, libelle, lireQuantite, trierZones };
  if (module_) module.exports = api;
  else racine.CalculsInventaire = api;
})(typeof window !== 'undefined' ? window : globalThis);

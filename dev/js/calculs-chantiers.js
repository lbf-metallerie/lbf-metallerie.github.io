/**
 * calculs-chantiers.js — Ce que l'application sait d'un chantier (sans DOM)
 * d : { barres, debits, demandes, mouvements, consommables, commandes } ; outils : { nom(b), kg(b) }.
 */
(function (racine) {
  'use strict';

  const _jour = v => { const t = Date.parse(v); return isNaN(t) ? '' : new Date(t).toLocaleDateString('fr-CA', { timeZone: 'Europe/Paris' }); };
  const _dernier = (...v) => v.filter(Boolean).sort((a, b) => (Date.parse(a) || 0) - (Date.parse(b) || 0)).pop() || '';

  function bilan(chantier, d, { nom, kg }) {
    const debits = d.debits.filter(x => x.chantier === chantier), reserves = debits.filter(x => x.etat === 'reserve');
    const bloquees = new Set(d.debits.filter(x => x.etat === 'reserve').flatMap(x => (x.reservations || []).map(r => r.id)));
    const siennes = d.barres.filter(b => b.chantier_affectation === chantier);
    const affectes = siennes.filter(b => b.statut === 'valide' && b.disponibilite === 'affecte' && !bloquees.has(b.id));
    const sorties = siennes.filter(b => b.statut === 'archivee' && (b.categorie === 'profil' ? b.longueur_m > 0 : b.quantite > 0)).map(b => b.categorie === 'profil'
      ? { famille: 'profil', id: b.id, jour: _jour(_dernier(b.date_modif, b.date_validation, b.date_ajout)), nom: nom(b), detail: b.id, qte: b.longueur_m, kg: kg(b) }
      : { famille: 'tole', id: b.id, jour: _jour(_dernier(b.date_modif, b.date_validation, b.date_ajout)), nom: nom(b), detail: `${b.largeur_mm}×${b.longueur_mm}`, qte: b.quantite, kg: kg(b) });
    const parId = new Map(d.consommables.map(c => [c.id, c]));
    d.mouvements.filter(m => m.type === 'consommation' && m.chantier === chantier).forEach(m => {
      const c = parId.get(m.consommable_id);
      if (c) sorties.push({ famille: 'conso', id: '', jour: _jour(m.date_mouvement), nom: c.description, detail: c.reference || '', qte: m.quantite, kg: 0 });
    });
    const siens = new Set(debits.map(x => x.id)), noms = new Map(debits.map(x => [x.id, x.nom]));
    const commandes = d.commandes.filter(c => c.etat !== 'brouillon').flatMap(c => c.lignes
      .map(ligne => ({ ligne, etat: c.etat, debit: /^debit:([^|]+)\|/.exec(ligne.cle || '')?.[1] })).filter(x => siens.has(x.debit)).map(x => ({ ...x, debit: noms.get(x.debit) })));
    return { affectes, sorties, reserves, commandes, demandes: d.demandes.filter(x => x.chantier_demande === chantier && x.statut === 'en_attente'),
      kg: sorties.reduce((s, x) => s + x.kg, 0), dernier: sorties.reduce((m, x) => x.jour > m ? x.jour : m, '') };
  }

  /** Réunit les lignes de même article, par jour (récent d'abord) ou au total par famille. */
  function regrouper(sorties, par) {
    const cle = par === 'date' ? 'jour' : 'famille', groupes = new Map();
    sorties.forEach(x => {
      if (!groupes.has(x[cle])) groupes.set(x[cle], new Map());
      const g = groupes.get(x[cle]), k = [x.famille, x.nom, x.famille === 'profil' ? '' : x.detail].join('|');
      if (!g.has(k)) g.set(k, { ...x, qte: 0, kg: 0, nb: 0, ids: [] });
      const l = g.get(k);
      l.qte += x.qte; l.kg += x.kg; l.nb++;
      if (x.id) l.ids.push(x.id);
    });
    const ordre = { profil: 0, tole: 1, conso: 2 };
    return [...groupes].sort(([a], [b]) => par === 'date' ? (a < b ? 1 : -1) : ordre[a] - ordre[b]).map(([titre, g]) => {
      const lignes = [...g.values()].sort((a, b) => ordre[a.famille] - ordre[b.famille] || a.nom.localeCompare(b.nom, 'fr', { numeric: true }));
      return { titre, lignes, kg: lignes.reduce((s, l) => s + l.kg, 0) };
    });
  }

  const api = { bilan, regrouper };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else racine.CalculsChantiers = api;
})(typeof window !== 'undefined' ? window : globalThis);

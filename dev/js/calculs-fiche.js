/**
 * calculs-fiche.js — Fiche d'une barre ou d'une tôle : ce qui en a été sorti, et ses mouvements en clair (sans DOM)
 */
(function (racine) {
  'use strict';

  const _nb = v => Number(v).toLocaleString('fr-FR', { maximumFractionDigits: 3 });
  const metres = v => `${Number(v).toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 3 })} m`;
  const tolees = v => `${_nb(v)} tôle${v > 1 ? 's' : ''}`;
  const _quantite = b => Number(b.categorie === 'tole' ? b.quantite : b.longueur_m) || 0;
  const _descend = (id, parent) => id.startsWith(parent + '-') && /^\d+(-\d+)*$/.test(id.slice(parent.length + 1));

  /** Barre ou tôle entière d'où vient ce morceau, si elle est encore connue. */
  function origine(b, barres) {
    const parents = barres.filter(x => x.id !== b.id && _descend(b.id, x.id));
    return parents.sort((x, y) => x.id.length - y.id.length)[0] || null;
  }

  /** Ce qui a été sorti, puis ce qui reste : [{ q, chantier, reste, ids }] ; vide si rien n'a été sorti. */
  function morceaux(b, barres) {
    const tole = b.categorie === 'tole', sorties = [];
    barres.filter(x => _descend(x.id, b.id) && !x.is_chute && !/-/.test(x.id.slice(b.id.length + 1)))
      .sort((x, y) => x.id.localeCompare(y.id, undefined, { numeric: true }))
      .forEach(x => {
        const chantier = x.chantier_affectation || '', q = _quantite(x), avant = sorties.at(-1);
        if (tole && avant && avant.chantier === chantier) { avant.q += q; avant.ids.push(x.id); } else if (q) sorties.push({ q, chantier, reste: false, ids: [x.id] });
      });
    if (!sorties.length) return [];
    const fin = _quantite(b);
    if (fin) sorties.push(b.statut === 'archivee' ? { q: fin, chantier: b.chantier_affectation || b.motif_archive || '', reste: false, ids: [b.id] } : { q: fin, chantier: '', reste: true, ids: [b.id] });
    return sorties;
  }

  const chutes = (b, barres) => barres.filter(x => x.is_chute && x.statut !== 'archivee' && _descend(x.id, b.id));

  /** Détails enregistrés « Lieu : A → B · Classe : … » en liste de [champ, avant, après]. */
  function _details(texte) {
    return String(texte || '').split(' · ').map(x => /^(.+?) : (.*?) → (.*)$/.exec(x)).filter(Boolean).map(x => x.slice(1));
  }

  /** Un mouvement en clair : { type: entree|sortie|autre, titre, lignes, date, par }. */
  function mouvement(l, tole) {
    const q = tole ? tolees : metres, av = l.longueur_avant_m == null ? null : Number(l.longueur_avant_m), ap = l.longueur_apres_m == null ? null : Number(l.longueur_apres_m);
    const details = _details(l.details), auto = /^(Utilisé (entièrement )?[\d.]+ m|Issu de |Lieu → )/.test(l.commentaire || '');
    const lieu = details.find(d => d[0] === 'Lieu'), note = auto ? '' : l.commentaire || '';
    const change = av != null && ap != null && av !== ap;
    const enClair = l => l.map(([c, a, b]) => `${c} : ${a} vers ${b}`);
    let type = 'autre', titre, lignes = [];
    if (l.type_operation === 'ENTREE') { type = 'entree'; titre = 'Entrée en stock'; lignes = [ap ? `${tole ? 'Quantité' : 'Longueur'} : ${q(ap)}` : '', l.lieu]; }
    else if (l.type_operation === 'SORTIE' || (l.type_operation === 'ARCHIVAGE' && av && l.chantier)) {
      type = 'sortie'; titre = change ? `Sortie de ${q(av - ap)}` : 'Sortie'; lignes = [l.chantier, ap ? `Reste ${q(ap)}` : 'Il ne reste rien'];
    } else if (l.type_operation === 'ARCHIVAGE') titre = 'Retirée du stock';
    else if (l.type_operation === 'AFFECTATION') { titre = 'Affectée à un chantier'; lignes = [l.chantier, ...enClair(details.filter(d => !/^(Chantier|Disponibilité)/.test(d[0])))]; }
    else if (l.type_operation === 'VALIDATION') titre = 'Ajout validé';
    else if (l.type_operation === 'RETOUR' && !change) { titre = 'Remise disponible'; lignes = [l.chantier ? `N'est plus affectée à ${l.chantier}` : '', ...enClair(details.filter(d => !/^(Chantier|Disponibilité)/.test(d[0])))]; }
    else {
      const seulLieu = !change && (details.length ? details.length === 1 && lieu : /^Lieu → /.test(l.commentaire || ''));
      titre = seulLieu ? 'Déplacée' : change ? `${tole ? 'Quantité' : 'Longueur'} corrigée` : 'Fiche modifiée';
      lignes = seulLieu ? [lieu ? `De ${lieu[1]} vers ${lieu[2]}` : `Vers ${l.commentaire.slice(7)}`] : [change ? `De ${q(av)} à ${q(ap)}` : '', ...enClair(details)];
    }
    return { type, titre, lignes: [...lignes, note].filter(Boolean), date: l.date_operation, par: String(l.operateur || l.valide_par || '').split('@')[0] };
  }

  /** Mouvements d'un élément, du plus récent au plus ancien. */
  function mouvements(lignes, b) {
    const tole = b.categorie === 'tole';
    // La dernière sortie d'une tôle est enregistrée deux fois : sortie, puis archivage
    const utiles = lignes.filter(l => !(l.type_operation === 'ARCHIVAGE' && lignes.some(x => x.type_operation === 'SORTIE' && Number(x.longueur_apres_m) === 0)));
    if (!utiles.length && b.statut === 'archivee' && b.chantier_affectation)
      return [{ type: 'sortie', titre: `Sortie de ${tole ? tolees(b.quantite) : metres(b.longueur_m)}`, lignes: [b.chantier_affectation], date: b.date_validation || b.date_modif, par: String(b.valide_par || '').split('@')[0] }];
    return [...utiles].sort((x, y) => Date.parse(y.date_operation) - Date.parse(x.date_operation) || (y.id || 0) - (x.id || 0)).map(l => mouvement(l, tole));
  }

  const _instant = v => Date.parse(v) || 0;
  /** Date de sortie d'un élément archivé : la plus récente de ses dates. */
  const dateSortie = b => [b.date_modif, b.date_validation, b.date_ajout].reduce((m, v) => _instant(v) > _instant(m) ? v : m, '');

  /**
   * Archives, les plus récentes d'abord. Les tôles sorties ensemble pour un même chantier font une seule ligne.
   * → [{ id, q, chantier, date, b }]
   */
  function archives(liste) {
    const lignes = new Map();
    liste.forEach(b => {
      const date = dateSortie(b), tole = b.categorie === 'tole', q = _quantite(b);
      if (tole && !q) return;   // fiche d'origine vidée : ses tôles sont déjà listées
      const cle = tole ? [b.id.replace(/-\d+$/, ''), b.chantier_affectation, date.slice(0, 16)].join('|') : b.id;
      if (lignes.has(cle)) lignes.get(cle).q += q; else lignes.set(cle, { id: b.id, q, chantier: b.chantier_affectation || '', date, b });
    });
    return [...lignes.values()].sort((x, y) => _instant(y.date) - _instant(x.date) || y.id.localeCompare(x.id, undefined, { numeric: true }));
  }

  const api = { dateSortie, archives, metres, tolees, origine, morceaux, chutes, mouvement, mouvements };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else racine.CalculsFiche = api;
})(typeof window !== 'undefined' ? window : globalThis);

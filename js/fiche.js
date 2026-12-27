/**
 * fiche.js — Fiche d'une barre ou d'une tôle, en trois onglets : l'article, sa section ou son format, son historique.
 * Affichage seulement : les données et les boutons d'action viennent de stock.js. Règles : calculs-fiche.js.
 */
const Fiche = (() => {
  'use strict';
  const { metres, tolees } = CalculsFiche;
  const _e = v => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const _nb = (v, max = 1) => Number(v).toLocaleString('fr-FR', { maximumFractionDigits: max });
  const _date = v => v && !isNaN(Date.parse(v)) ? new Date(v).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }) : '';
  const _heure = v => /T/.test(v || '') ? `, ${new Date(v).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}` : '';
  const _chiffre = (valeur, nom) => valeur ? `<p><b>${valeur}</b>${nom}</p>` : '';
  const REPERE = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21c5-6 7-9 7-12a7 7 0 1 0-14 0c0 3 2 6 7 12zM12 6.5a2.5 2.5 0 1 1 0 5 2.5 2.5 0 0 1 0-5"/></svg>';

  /* ── Onglet 1 : l'article ─────────────────────────────────────── */

  function _article({ b, plan, poids, chantier, origine }) {
    const tole = b.categorie === 'tole', lieu = b.statut === 'archivee' ? '' : b.lieu_stockage;
    const lignes = [
      ['Chantier d\'origine', chantier(b.chantier_origine)], ['Fournisseur', b.fournisseur], ['Commande', b.ref_commande],
      ['Ajoutée le', [_date(b.date_ajout), b.ajoute_par && `par ${String(b.ajoute_par).split('@')[0]}`].filter(Boolean).join(' ')], ['Remarque', b.commentaire],
    ].filter(x => x[1]);
    return `<div class="fv-chiffres">${tole ? _chiffre(b.quantite ? tolees(b.quantite) : '', 'quantité') : _chiffre(metres(b.longueur_m || 0), 'longueur')}
        ${lieu ? `<p>${plan ? `<button type="button" class="fv-lieu" data-fv="plan">${_e(lieu)}${REPERE}</button>emplacement, voir le plan` : `<b>${_e(lieu)}</b>emplacement`}</p>` : ''}
        ${tole ? _chiffre(`${_nb(b.largeur_mm)} × ${_nb(b.longueur_mm)}`, 'format en mm') : ''}${_chiffre(poids ? `${_nb(poids, 0)} kg` : '', 'poids')}${_chiffre(_e(b.classe_acier), 'nuance')}</div>
      ${origine ? `<button type="button" class="fv-suite" data-fv="ouvrir" data-id="${_e(origine.id)}">${b.is_chute ? 'Chute de' : 'Morceau de'} ${_e(origine.id)}</button>` : ''}
      ${lignes.length ? `<h3>Provenance</h3><dl>${lignes.map(([n, v]) => `<div><dt>${n}</dt><dd>${_e(v)}</dd></div>`).join('')}</dl>` : ''}`;
  }

  /* ── Onglet 2 : section d'un profilé, format d'une tôle ───────── */

  /** Cote : trait rouge entre deux points. */
  const _trait = (x1, y1, x2, y2) => `<path class="cote" d="M${x1} ${y1}L${x2} ${y2}"/><circle cx="${x1}" cy="${y1}" r="3"/><circle cx="${x2}" cy="${y2}" r="3"/>`;
  const _texte = (x, y, t, ancre = 'middle') => `<text x="${x}" y="${y}" text-anchor="${ancre}">${t}</text>`;
  const _svg = (h, nom, corps) => `<svg class="fv-dessin" viewBox="0 0 360 ${Math.ceil(h)}" role="img" aria-label="${_e(nom)}">${corps}</svg>`;

  function _section({ b, nom, section: s }) {
    if (!s) return `<p class="fv-vide">Ce profil n'est pas dans la bibliothèque.${b.poids_ml ? ` Poids enregistré : ${_nb(b.poids_ml, 2)} kg par mètre.` : ''}</p>`;
    const c = CalculsProfils.coupe(s, 140, 180), { x, l, h, a, t, forme } = c, y = c.y + 14, d = x + l, m = y + h / 2;
    const rappel = (depuis, yy, texte) => `<path class="cote" d="M${depuis} ${yy}H${d + 18}"/>${_texte(d + 24, yy + 5, texte, 'start')}`;
    const ep = s.tw ?? s.t ?? s.e, rond = forme === 'C', carre = c.mmL === c.mmH && !rond;
    const dessin = `<g transform="translate(0 14)"><path class="matiere" d="${c.trace}"/></g>
      ${_trait(x, y - 14, d, y - 14)}${_texte(x + l / 2, y - 22, `${rond ? 'ø ' : ''}${_nb(c.mmL)}`)}
      ${rond || carre && forme === 'Q' ? '' : `${_trait(x - 18, y, x - 18, y + h)}${_texte(x - 27, m + 5, _nb(c.mmH), 'end')}`}
      ${'IU'.includes(forme) ? rappel(d - 6, y + t / 2, `aile ${_nb(s.tf)}`) + rappel(forme === 'I' ? x + l / 2 : x + a / 2, m, `âme ${_nb(ep)}`)
        : forme === 'L' ? rappel(d - 6, y + h - a / 2, `ép. ${_nb(ep)}`) : ep && 'TC'.includes(forme) ? rappel(d - a / 2, m, `ép. ${_nb(ep)}`) : ''}`;
    const surface = CalculsProfils.surface(s) * (b.longueur_m || 0);
    return `${_svg(y + h + 12, `Section de ${nom} à l'échelle`, dessin)}<p class="fv-note">Cotes en millimètres${s.r ? `, congé ${_nb(s.r)}` : ''}</p>
      <div class="fv-trois">${_chiffre(_nb(s.pml, 2), 'kg par mètre')}${_chiffre(s.A ? _nb(s.A, 2) : '', 'cm² de section')}${_chiffre(surface ? _nb(surface, 2) : '', 'm² à peindre pour cette barre')}</div>
      <a class="ch-bouton ad-large" href="bibliotheque.html?profil=${encodeURIComponent(CalculsDebit.nomProfil(s))}">Ouvrir dans la bibliothèque</a>`;
  }

  function _format({ b, nom }) {
    const L = Math.max(b.longueur_mm, b.largeur_mm) || 0, H = Math.min(b.longueur_mm, b.largeur_mm) || 0;
    if (!H) return '<p class="fv-vide">Le format de cette tôle n\'est pas renseigné.</p>';
    const e = Math.min(250 / L, 180 / H), l = L * e, h = Math.max(H * e, 4), x = (360 - l) / 2 + 22, y = 34, m2 = L * H / 1e6, n = b.quantite || 0;
    return `${_svg(y + h + 12, `Format de ${nom} à l'échelle`, `<rect class="matiere" x="${x}" y="${y}" width="${l}" height="${h}"/>${_trait(x, 20, x + l, 20)}${_texte(x + l / 2, 12, _nb(L))}${_trait(x - 16, y, x - 16, y + h)}${_texte(x - 25, y + h / 2 + 5, _nb(H), 'end')}`)}
      <p class="fv-note">Cotes en millimètres, épaisseur ${_nb(b.epaisseur_mm, 2)}</p>
      <div class="fv-trois">${_chiffre(b.poids_unitaire_kg ? _nb(b.poids_unitaire_kg) : '', 'kg par tôle')}${_chiffre(_nb(m2, 2), 'm² par tôle')}${_chiffre(n ? _nb(m2 * 2 * n, 2) : '', `m² à peindre, deux faces${n > 1 ? `, ${n} tôles` : ''}`)}</div>`;
  }

  /* ── Onglet 3 : historique ────────────────────────────────────── */

  function _htmlMouvements(l) {
    if (!l.length) return '<p class="fv-vide">Aucun mouvement enregistré.</p>';
    return `<ol class="fv-mouvements">${l.map(m => `<li class="${m.type}"><strong>${_e(m.titre)}</strong>${m.lignes.map(x => `<span>${_e(x)}</span>`).join('')}<small>${_e([_date(m.date) + _heure(m.date), m.par].filter(Boolean).join(', '))}</small></li>`).join('')}</ol>`;
  }

  function _historique({ b, source, morceaux, chutes, mouvements, erreur }) {
    const tole = b.categorie === 'tole', q = tole ? tolees : metres, total = morceaux.reduce((s, m) => s + m.q, 0);
    const large = m => m.q / total > (tole ? .2 : .17);   // place pour écrire dans le morceau
    const lien = `<button type="button" class="fv-suite" data-fv="ouvrir" data-id="${_e(source.id)}">Ouvrir ${_e(source.id)}</button>`;
    return `${morceaux.length ? `<h3>${tole ? `Ce que sont devenues les ${tolees(total)}` : `Ce qu'est devenue la barre de ${metres(total)}`}</h3>
        <div class="fv-decoupe" aria-hidden="true">${morceaux.map(m => `<span style="flex:${m.q}"${m.reste ? ' class="reste"' : ''}>${large(m) ? (tole ? m.q : metres(m.q)) : ''}</span>`).join('')}</div>
        <ul class="fv-legende">${morceaux.map(m => `<li${m.reste ? ' class="reste"' : ''}><b>${q(m.q)}</b>${m.reste ? 'en stock' : _e(m.chantier || 'sorti')}${source !== b && m.ids.includes(b.id) ? ` <em>${tole ? 'dont cette tôle' : 'ce morceau'}</em>` : ''}</li>`).join('')}</ul>` : ''}
      ${chutes.length ? `<h3>Chutes gardées</h3>${chutes.map(c => `<button type="button" class="fv-suite" data-fv="ouvrir" data-id="${_e(c.id)}">${_e(`${_nb(c.largeur_mm)} × ${_nb(c.longueur_mm)}, ${c.lieu_stockage || 'sans emplacement'}`)}</button>`).join('')}` : ''}
      ${source !== b ? lien : ''}<h3>Mouvements${source !== b ? ` de ${_e(source.id)}` : ''}</h3>${erreur ? '<p class="ad-erreur" role="alert">Historique illisible : vérifiez la connexion.</p>' : mouvements ? _htmlMouvements(mouvements) : '<p class="fv-vide">Chargement…</p>'}`;
  }

  /* ── Affichage ────────────────────────────────────────────────── */

  /** z : zone de la fiche ; d : données (voir _ouvrirFiche dans stock.js), avec les actions fermer, plan, ouvrir. */
  function afficher(z, d) {
    const tole = d.b.categorie === 'tole';
    const onglets = [['article', tole ? 'La tôle' : 'La barre', _article], ['section', tole ? 'Le format' : 'La section', tole ? _format : _section], ['historique', 'Historique', _historique]];
    const [, , rendu] = onglets.find(o => o[0] === d.onglet) || onglets[0], foyer = z.contains(document.activeElement) && document.activeElement.dataset.onglet;
    z.innerHTML = `<header><div><h2>${_e(d.nom)}</h2><p>${_e([d.b.id, d.b.is_chute ? 'chute' : ''].filter(Boolean).join(', '))}<span class="fv-etat ${d.etat.type}">${_e(d.etat.texte)}</span></p></div><button type="button" class="fiche-fermer" data-fv="fermer" aria-label="Fermer">✕</button></header>
      <div class="fv-onglets" role="tablist">${onglets.map(([k, nom]) => `<button type="button" role="tab" data-onglet="${k}" aria-selected="${k === d.onglet}">${nom}</button>`).join('')}</div>
      <div class="fv-corps" role="tabpanel">${rendu(d)}</div>`;
    if (foyer) z.querySelector(`[data-onglet=${d.onglet}]`).focus();
    z.onclick = e => {
      const onglet = e.target.closest('[data-onglet]')?.dataset.onglet, b = e.target.closest('[data-fv]');
      if (onglet) { d.onglet = onglet; return afficher(z, d); }
      if (b) d[b.dataset.fv](b.dataset.id);
    };
  }

  return { afficher, htmlMouvements: _htmlMouvements };
})();

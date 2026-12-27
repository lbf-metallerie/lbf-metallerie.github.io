/**
 * chantiers.js — Suivi → Chantiers : la liste, puis une page par chantier (gestion et administration).
 * ctx : accès aux données et aux fonctions de stock.js. Contenu : calculs-chantiers.js.
 */
const Chantiers = (() => {
  'use strict';
  const E = { ouvert: '', par: 'date', requete: '', choix: null, commandes: null, lecture: null };
  const FAMILLES = { profil: 'Profilés', tole: 'Tôles', conso: 'Consommables' };
  let ctx = null, zone = null;

  const _e = v => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const _nb = v => v.toLocaleString('fr-FR', { maximumFractionDigits: 2 });
  const _pl = (n, m) => `${n} ${m}${n > 1 ? 's' : ''}`;
  const _jour = j => j ? j.split('-').reverse().join('/') : 'Sans date';
  const _kg = v => v ? CalculsStock.formatPoids(v) : '';
  const _bilan = nom => CalculsChantiers.bilan(nom, { ...ctx.donnees(), commandes: E.commandes || [] }, { nom: ctx.nom, kg: ctx.kg });
  const _aFaire = b => b.reserves.length + b.demandes.length;
  const _kgAffecte = b => b.affectes.reduce((s, x) => s + ctx.kg(x), 0);
  const _taille = b => b.categorie === 'profil' ? `${_nb(b.longueur_m || 0)} m` : _pl(b.quantite, 'tôle');

  /** Chantiers actifs, plus ceux qui ont encore quelque chose d'enregistré. */
  function _liste() {
    const fiches = new Map(ctx.chantiers().map(c => [c.nom, c])), termines = new Map(ctx.termines().map(c => [c.nom, { ...c, ferme: true, termine: true }]));
    ctx.donnees().barres.forEach(b => { const n = b.chantier_affectation; if (n && !fiches.has(n) && ['valide', 'archivee'].includes(b.statut)) fiches.set(n, termines.get(n) || { nom: n, ferme: true }); });
    termines.forEach((c, n) => { if (!fiches.has(n)) fiches.set(n, c); });
    return [...fiches.values()].map(c => ({ c, b: _bilan(c.nom) })).sort((x, y) => !!x.c.ferme - !!y.c.ferme || !!_aFaire(y.b) - !!_aFaire(x.b) || y.b.dernier.localeCompare(x.b.dernier) || x.c.nom.localeCompare(y.c.nom, 'fr'));
  }

  function _htmlListe() {
    const tous = _liste().map(x => ({ ...x, texte: [x.c.nom, x.c.numero_affaire, x.c.ville].join(' ') }));
    const l = E.requete.trim() ? CalculsStock.chercher(tous, E.requete) : tous;
    return l.map(({ c, b }) => `<button type="button" class="ch-carte${_aFaire(b) ? ' faire' : ''}" data-ch="${E.choix ? 'cocher' : 'ouvrir'}" data-v="${_e(c.nom)}"${E.choix ? ` aria-pressed="${E.choix.has(c.nom)}"` : ''}>${E.choix ? `<i class="ch-coche">${E.choix.has(c.nom) ? '✓' : ''}</i>` : ''}<span><strong>${_e(c.nom)}</strong><small>${_e([c.numero_affaire, c.ville, c.termine ? 'terminé' : c.ferme ? 'retiré de la liste des chantiers' : ''].filter(Boolean).join(' · '))}</small>
      <small>${[b.affectes.length && `${_pl(b.affectes.length, 'article')} en attente`, b.kg && `${_kg(b.kg)} sortis`].filter(Boolean).join(' · ') || 'Rien pour le moment'}</small></span>${_aFaire(b) ? `<em>${_aFaire(b)} à faire</em>` : ''}</button>`).join('') || '<p class="ch-vide">Aucun chantier trouvé.</p>';
  }

  /** Total de tous les chantiers, et choix de ceux à imprimer ensemble. */
  function _htmlBilan() {
    if (E.choix) return `<div class="ch-bilan"><p>Touchez les chantiers à imprimer.</p><button type="button" class="ch-bouton" data-ch="tous">Tous</button><button type="button" class="ch-bouton" data-ch="annuler">Annuler</button><button type="button" class="ch-bouton rouge" data-ch="imprimer-choix"${E.choix.size ? '' : ' disabled'}>Imprimer (${E.choix.size})</button></div>`;
    const l = _liste(), sorti = l.reduce((s, x) => s + x.b.kg, 0), attente = l.reduce((s, x) => s + _kgAffecte(x.b), 0);
    return `<div class="ch-bilan"><p><b>${_kg(sorti) || '0 kg'}</b> sortis, <b>${_kg(attente) || '0 kg'}</b> en attente</p><button type="button" class="ch-bouton" data-ch="choisir">Imprimer le bilan</button></div>`;
  }

  function _htmlFaire(b) {
    const jours = d => Math.max(0, Math.floor((Date.now() - new Date(d.reserve_le)) / 86400000));
    const parId = new Map(ctx.donnees().barres.map(x => [x.id, x]));
    return b.reserves.map(d => `<div class="ch-carte faire"><span><strong>Débit « ${_e(d.nom)} »</strong><small>${(d.reservations || []).length ? `${_pl(d.reservations.length, 'barre')} réservée${d.reservations.length > 1 ? 's' : ''}` : 'Plan figé'} depuis ${_pl(jours(d), 'jour')}, coupe non validée</small></span><a class="ch-bouton" href="bibliotheque.html?debit=${encodeURIComponent(d.id)}">Voir</a></div>`).join('')
      + b.demandes.map(d => { const x = parId.get(d.id_barre); return `<div class="ch-carte faire"><span><strong>Demande de ${_e(d.demandeur || '—')}</strong><small>${_e([x && ctx.nom(x), x && _taille(x), d.id_barre].filter(Boolean).join(' · '))}</small></span>${x ? `<button type="button" class="ch-bouton" data-ch="fiche" data-v="${_e(x.id)}">Voir</button>` : ''}</div>`; }).join('');
  }

  function _htmlSorties(b) {
    if (!b.sorties.length) return '<p class="ch-vide">Rien n\'est encore sorti pour ce chantier.</p>';
    const qte = l => l.famille === 'profil' ? `${_nb(l.qte)} m` : l.famille === 'tole' ? _pl(l.qte, 'tôle') : _nb(l.qte);
    const detail = l => [l.famille === 'profil' ? _pl(l.nb, 'barre') : l.detail, E.par === 'date' && l.ids.length ? l.ids.slice(0, 4).join(', ') + (l.ids.length > 4 ? '…' : '') : '', _kg(l.kg)].filter(Boolean).join(' · ');
    return `<div class="ch-choix" role="group" aria-label="Présentation">${[['date', 'Par date'], ['article', 'Par article']].map(([v, n]) => `<button type="button" data-ch="par" data-v="${v}" aria-pressed="${E.par === v}">${n}</button>`).join('')}</div>
      <div class="ch-table">${CalculsChantiers.regrouper(b.sorties, E.par).map(g => `<h4>${E.par === 'date' ? _jour(g.titre) : FAMILLES[g.titre]}<small>${_kg(g.kg)}</small></h4>${g.lignes.map(l => `<div><strong>${_e(l.nom)}</strong><b>${qte(l)}</b><small>${_e(detail(l))}</small></div>`).join('')}`).join('')}</div>`;
  }

  function _htmlPage(nom) {
    const c = ctx.chantiers().find(x => x.nom === nom), t = ctx.termines().find(x => x.nom === nom), b = _bilan(nom), demandees = b.commandes.filter(x => x.etat === 'demandee').length;
    const actif = c ? '' : ' disabled';
    return `<button type="button" class="ch-retour" data-ch="retour">← Chantiers</button>
      <header class="ch-titre"><div><h2>${_e(nom)}</h2><p>${_e(c || t ? [(c || t).numero_affaire, (c || t).ville, !c && 'Terminé'].filter(Boolean).join(' · ') : 'Retiré de la liste des chantiers')}</p></div><button type="button" class="ch-bouton" data-ch="imprimer">Imprimer</button></header>
      <div class="ch-actions"><button type="button" class="ch-bouton rouge" data-ch="sortir"${actif}>Sortir</button><button type="button" class="ch-bouton" data-ch="debiter"${actif}>Débiter</button><button type="button" class="ch-bouton" data-ch="affecter"${actif}>Affecter</button></div>
      <div class="ch-chiffres"><p><b>${_kg(b.kg) || '0 kg'}</b>sortis</p><p><b>${b.affectes.length}</b>en attente${b.affectes.length ? `<br>${_kg(_kgAffecte(b))}` : ''}</p><p><b>${E.commandes ? demandees : '…'}</b>en commande</p></div>
      <div class="ch-colonnes"><div>${_aFaire(b) ? `<h3>À faire</h3>${_htmlFaire(b)}` : ''}
      <h3>Affecté, pas encore sorti</h3>${b.affectes.length ? `<div class="ch-table">${b.affectes.map(x => `<button type="button" data-ch="fiche" data-v="${_e(x.id)}"><strong>${_e(ctx.nom(x))}</strong><b>${_taille(x)}</b><small>${_e([x.lieu_stockage, x.id, x.categorie === 'tole' ? `${x.largeur_mm}×${x.longueur_mm}` : ''].filter(Boolean).join(' · '))}</small></button>`).join('')}</div>
        ${c ? '<button type="button" class="ch-bouton ch-large" data-ch="tout">Tout sortir</button>' : ''}` : '<p class="ch-vide">Rien d\'affecté à ce chantier.</p>'}
      ${b.commandes.length ? `<h3>Commandes de ses débits</h3><div class="ch-table">${b.commandes.map(({ ligne, etat, debit }) => `<div><strong>${_e(`${ligne.section_type} ${ligne.designation}`)}</strong><em class="${etat}">${etat === 'recue' ? 'Reçue' : 'Demandée'}</em><small>${_e(`${ligne.nb} × ${_nb(ligne.longueur)} mm, débit « ${debit} »`)}</small></div>`).join('')}</div>` : ''}
      </div><div><h3>Déjà sorti</h3>${_htmlSorties(b)}</div></div>`;
  }

  /** Appelée à chaque affichage de l'onglet, et quand le stock change. */
  function rendre(z) {
    zone = z;
    const champ = document.getElementById('ch-recherche'), actif = champ && document.activeElement === champ;
    zone.innerHTML = `<div class="ch-page">${E.ouvert ? _htmlPage(E.ouvert) : `<input type="search" id="ch-recherche" value="${_e(E.requete)}" placeholder="Nom, ville ou numéro" aria-label="Chercher un chantier" autocomplete="off">${_htmlBilan()}<div id="ch-liste">${_htmlListe()}</div>`}</div>`;
    if (actif && !E.ouvert) { const c = document.getElementById('ch-recherche'); c.focus(); c.setSelectionRange(c.value.length, c.value.length); }
    if (!zone.dataset.chantiers) { zone.dataset.chantiers = '1'; _attacher(); }
    if (!E.commandes && !E.lecture) E.lecture = window.SB.lire('commandes', { colonnes: 'etat,lignes', order: 'modifie_le.desc', limit: 200 })
      .then(l => { E.commandes = l; if (E.ouvert && document.querySelector('.ch-page')) rendre(zone); }, e => console.warn('[Chantiers] Commandes illisibles :', e)).finally(() => { E.lecture = null; });
  }

  function ouvrir(nom) { E.ouvert = nom; }

  function _attacher() {
    zone.addEventListener('input', e => {
      if (e.target.id !== 'ch-recherche') return;
      E.requete = e.target.value;
      document.getElementById('ch-liste').innerHTML = _htmlListe();
    });
    zone.addEventListener('click', e => {
      const b = e.target.closest('[data-ch]');
      if (!b || b.disabled) return;
      const v = b.dataset.v;
      switch (b.dataset.ch) {
        case 'ouvrir':   E.ouvert = v; break;
        case 'retour':   E.ouvert = ''; break;
        case 'par':      E.par = v; return rendre(zone);
        case 'fiche':    return ctx.fiche(v);
        case 'imprimer': return ctx.imprimer([E.ouvert]);
        case 'choisir':  E.choix = new Set(); break;
        case 'annuler':  E.choix = null; break;
        case 'tous':     { const l = _liste().filter(x => x.b.kg || x.b.sorties.length || x.b.affectes.length).map(x => x.c.nom); E.choix = new Set(E.choix.size === l.length ? [] : l); return rendre(zone); }
        case 'cocher':   if (!E.choix.delete(v)) E.choix.add(v); return rendre(zone);
        case 'imprimer-choix': { const l = _liste().map(x => x.c.nom).filter(n => E.choix.has(n)); E.choix = null; ctx.imprimer(l); break; }
        case 'debiter':  window.location.href = `bibliotheque.html?outil=debit&chantier=${encodeURIComponent(E.ouvert)}`; return;
        case 'sortir':   return ctx.sortir(E.ouvert, []);
        case 'affecter': return ctx.affecter(E.ouvert);
        case 'tout':     return ctx.sortir(E.ouvert, _bilan(E.ouvert).affectes.map(x => x.id));
      }
      rendre(zone);
      document.querySelector('.zone-tableau').scrollTop = 0;
    });
  }

  return { monter: contexte => { ctx = contexte; }, rendre, ouvrir };
})();

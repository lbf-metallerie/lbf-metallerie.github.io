/**
 * admin.js — Panneau Administration : un sommaire, puis une page par rubrique (compte administration).
 * ctx : données et enregistrements de stock.js. Règles : calculs-admin.js.
 */
const Admin = (() => {
  'use strict';
  const C = CalculsAdmin;
  const E = { page: '', requete: '', termines: false, type: 'Tout', journal: null, comptes: null, sauvegarde: undefined, copies: null, copie: null, mail: undefined, fiche: null };
  let ctx = null;

  const PAGES = {
    valider:      ['À valider', 'M4 12l5 5L20 6'],
    messages:     ['Messages', 'M4 5h16v11H9l-5 4z'],
    journal:      ['Journal', 'M12 7v5l3 2M12 3a9 9 0 1 1 0 18 9 9 0 0 1 0-18'],
    chantiers:    ['Chantiers', 'M3 21h18M6 21V8l6-4 6 4v13M10 21v-5h4v5'],
    zones:        ['Zones de stockage', 'M4 3v18M20 3v18M4 9h16M4 16h16'],
    fournisseurs: ['Fournisseurs et achats', 'M2 6h12v11H2zM14 10h4l4 4v3h-8M6 20h.01M18 20h.01'],
    comptes:      ['Comptes', 'M12 4a4 4 0 1 1 0 8 4 4 0 0 1 0-8M4 21c1-6 15-6 16 0'],
    sauvegarde:   ['Sauvegarde', 'M12 3v12M7 10l5 5 5-5M4 20h16'],
  };
  const GROUPES = [['Au quotidien', ['valider', 'messages', 'journal']], ['Mes listes', ['chantiers', 'zones', 'fournisseurs']], ['Équipe et données', ['comptes', 'sauvegarde']]];
  const PROFILS = {
    consultation:   ['Consultation', 'Voit le stock et fait des demandes'],
    gestion:        ['Gestion', 'Ajoute et sort du stock, ses ajouts sont à valider'],
    administration: ['Administration', 'Accès à tout, y compris ces réglages'],
  };
  const OPERATIONS = { ENTREE: 'Ajout', RETOUR: 'Retour en stock', VALIDATION: 'Validation', SORTIE: 'Sortie', ARCHIVAGE: 'Archivage', AFFECTATION: 'Affectation', MODIFICATION: 'Modification' };
  const TYPES = { Tout: null, Ajout: ['ENTREE', 'RETOUR', 'VALIDATION'], Sortie: ['SORTIE', 'ARCHIVAGE'], Affectation: ['AFFECTATION'], Modification: ['MODIFICATION'] };
  // case à cocher, libellé, clés dans le fichier de sauvegarde
  const DONNEES = [['stock-profils', 'Profilés et leur historique', ['stock_profils', 'historique_profils']], ['stock-toles', 'Tôles et leur historique', ['stock_toles', 'historique_toles']],
    ['consommables', 'Consommables et mouvements', ['consommables', 'consommables_mouvements']], ['demandes', 'Demandes', ['demandes']], ['debits', 'Débits de barres', ['debits']],
    ['repartitions', 'Calculs de tôles', ['repartitions_toles']], ['commandes', 'Commandes', ['commandes']], ['racks', 'Zones de stockage et inventaires', ['racks', 'inventaires']],
    ['chantiers', 'Chantiers', ['chantiers']], ['fournisseurs', 'Fournisseurs', ['fournisseurs']], ['messages', 'Messages (sans les photos ni les fichiers)', ['messages']], ['config', 'Réglages', ['config']]];
  const LOT = 100;

  const $ = id => document.getElementById(id);
  const _e = v => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const _pl = (n, m) => `${n} ${m}${n > 1 ? 's' : ''}`;
  const _nb = v => Number(v).toLocaleString('fr-FR', { maximumFractionDigits: 2 });
  const _court = v => String(v || '').split('@')[0];
  const _tri = l => [...l].sort((a, b) => (a.nom || '').localeCompare(b.nom || '', 'fr', { numeric: true, sensitivity: 'base' }));
  const _svg = d => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
  const CHEVRON = _svg('M9 5l7 7-7 7');
  const _taille = b => b.categorie === 'profil' ? `${_nb(b.longueur_m || 0)} m` : `${b.largeur_mm} × ${b.longueur_mm}, ${_pl(b.quantite, 'tôle')}`;

  const _attente = () => ({ ajouts: ctx.barres().filter(b => b.statut === 'en_attente'), demandes: ctx.demandes() });
  const _nbAttente = () => { const a = _attente(); return a.ajouts.length + a.demandes.length + Inventaire.aValider().length; };
  const _tousChantiers = () => [...ctx.chantiers(), ...ctx.termines()];

  /* ── Sommaire ─────────────────────────────────────────────────── */

  const RESUMES = {
    valider:      () => { const n = _nbAttente(); return n ? _pl(n, 'élément') : 'Rien en attente'; },
    messages:     () => { const n = Messages.aTraiter().length; return n ? `${n} à traiter` : 'Aucun à traiter'; },
    journal:      () => 'Qui a fait quoi, et quand',
    chantiers:    () => `${ctx.chantiers().length} en cours`,
    zones:        () => `${_pl(ctx.racks().length, 'zone')}, plan, étiquettes QR`,
    fournisseurs: () => `${_pl(ctx.fournisseurs().length, 'fournisseur')}, service achat`,
    comptes:      () => E.comptes ? `${_pl(E.comptes.filter(u => u.actif).length, 'actif')}` : 'Qui a accès à l\'application',
    sauvegarde:   () => 'Automatique, chaque dimanche',
  };

  function _htmlSommaire() {
    const nb = { valider: _nbAttente(), messages: Messages.aTraiter().length }, courante = E.page || 'valider';
    return `<h2>Administration</h2>${GROUPES.map(([titre, pages]) => `<h3>${titre}</h3><div class="ad-bloc">${pages.map(p => `<button type="button" class="ad-ligne" data-ad="page" data-v="${p}"${p === courante ? ' aria-current="page"' : ''}>${_svg(PAGES[p][1])}<span><strong>${PAGES[p][0]}</strong><small>${_e(RESUMES[p]())}</small></span>${nb[p] ? `<b class="ad-nb">${nb[p]}</b>` : ''}${CHEVRON}</button>`).join('')}</div>`).join('')}`;
  }

  /* ── Pages ────────────────────────────────────────────────────── */

  const _titre = (p, ajouter) => `<header class="ad-titre"><button type="button" class="ad-retour" data-ad="page" data-v="" aria-label="Retour au sommaire">${_svg('M15 5l-7 7 7 7')}</button><h2 tabindex="-1">${PAGES[p][0]}</h2>${ajouter ? `<button type="button" class="ch-bouton rouge" data-ad="fiche" data-v="${ajouter}">Ajouter</button>` : ''}</header>`;
  const _ligne = (type, id, titre, detail, droite = '') => `<button type="button" class="ad-ligne" data-ad="fiche" data-v="${type}" data-id="${_e(id)}"><span><strong>${_e(titre)}</strong>${detail ? `<small>${_e(detail)}</small>` : ''}</span>${droite}${CHEVRON}</button>`;
  const _bloc = (lignes, vide) => lignes.length ? `<div class="ad-bloc">${lignes.join('')}</div>` : `<p class="ch-vide">${vide}</p>`;

  function _htmlValider() {
    const { ajouts, demandes } = _attente();
    const carte = (id, b, titre, details) => `<div class="ad-attente"><${b ? `button type="button" data-ad="stock" data-v="${_e(b.id)}"` : 'div'}><strong>${_e(titre)}</strong>${details.filter(Boolean).map(d => `<small>${_e(d)}</small>`).join('')}</${b ? 'button' : 'div'}>
      <p><button type="button" class="ch-bouton vert" data-ad="valider" data-v="${_e(id)}">Valider</button><button type="button" class="ch-bouton" data-ad="refuser" data-v="${_e(id)}">Refuser</button></p></div>`;
    const parId = new Map(ctx.barres().map(b => [b.id, b]));
    return _titre('valider')
      + (ajouts.length ? `<h3>Ajouts au stock (${ajouts.length})</h3>${_bloc(ajouts.map(b => carte(b.id, b, `${ctx.nom(b)}, ${_taille(b)}`, [`${b.id}, ${b.lieu_stockage || 'sans emplacement'}`, `Ajouté par ${_court(b.ajoute_par) || '—'}`, b.commentaire])))}` : '')
      + (demandes.length ? `<h3>Demandes (${demandes.length})</h3>${_bloc(demandes.map(d => {
        const b = parId.get(d.id_barre);
        const prise = b && b.disponibilite === 'affecte' && b.chantier_affectation !== d.chantier_demande ? `Attention : déjà affecté à ${b.chantier_affectation || 'un autre chantier'}` : '';
        return carte(d.id, b, b ? `${ctx.nom(b)}, ${_taille(b)}` : `${d.id_barre} (introuvable dans le stock)`, [`Pour ${d.chantier_demande || '—'}, demandé par ${d.demandeur || '—'}`, d.commentaire, prise]);
      }))}` : '')
      + (Inventaire.aValider().length ? `<h3>Inventaires (${Inventaire.aValider().length})</h3>${_bloc(Inventaire.aValider().map(i => `<button type="button" class="ad-ligne" data-ad="inventaire" data-v="${_e(i.id)}"><span><strong>${_e(i.zone)}</strong><small>${_pl(i.ecarts, 'écart')}, pointé par ${_e(i.par || '—')}</small></span>${CHEVRON}</button>`))}` : '')
      + (_nbAttente() ? '' : '<p class="ch-vide">Rien en attente.</p>');
  }

  /* Journal : profilés et tôles lus par lots, consommables déjà en mémoire. */

  async function _chargerJournal(suite) {
    if (!suite) E.journal = { lignes: [], fini: false };
    const j = E.journal, type = TYPES[E.type];
    j.charge = true; j.erreur = '';
    try {
      const lues = await window.SB.lireJournal(type, j.lignes.length, LOT);
      if (E.journal !== j) return;
      const vues = new Set(j.lignes.map(l => l.id));   // un mouvement ajouté entre-temps décale les pages
      j.lignes.push(...lues.filter(l => l.id == null || !vues.has(l.id)));
      j.fini = lues.length < LOT;
    } catch (err) { console.error('[Admin]', err); j.erreur = 'Journal illisible : vérifiez la connexion.'; }
    j.charge = false;
    if (E.journal === j && E.page === 'journal') _rendreJournal();
  }

  function _lignesJournal() {
    const j = E.journal, parId = new Map(ctx.barres().map(b => [b.id, b])), consos = new Map(ctx.consommables().map(c => [c.id, c]));
    const limite = j.fini ? '' : j.lignes.at(-1)?.date_operation || '9999';
    const stock = j.lignes.map(l => {
      const b = parId.get(l.barre_id), u = b?.categorie === 'tole' || /^T/.test(l.barre_id) ? 'tôle' : 'm';
      const av = l.longueur_avant_m, ap = l.longueur_apres_m;
      const change = av != null && ap != null && Number(av) !== Number(ap) ? `${_nb(av)} → ${u === 'm' ? `${_nb(ap)} m` : _pl(Number(ap), 'tôle')}` : '';
      return { date: l.date_operation, id: l.barre_id, titre: b ? ctx.nom(b) : l.barre_id, detail: [OPERATIONS[l.type_operation] || l.type_operation, l.chantier, change, b && l.barre_id].filter(Boolean).join(', '), note: [l.details, l.commentaire].filter(Boolean).join(' · '), par: _court(l.operateur || l.valide_par) };
    });
    const mouvements = E.type === 'Affectation' || E.type === 'Modification' ? [] : ctx.mouvements().filter(m => {
      const sortie = m.type === 'consommation';
      return consos.has(m.consommable_id) && (E.type === 'Tout' || (E.type === 'Sortie') === sortie) && (!limite || Date.parse(m.created_at) >= Date.parse(limite));
    }).map(m => ({ date: m.created_at || m.date_mouvement, titre: consos.get(m.consommable_id).description, detail: [m.type === 'consommation' ? 'Sortie' : 'Ajout', _pl(m.quantite, 'pièce'), m.chantier].filter(Boolean).join(', '), note: m.commentaire, par: '' }));
    const l = [...stock, ...mouvements].sort((a, b) => Date.parse(b.date) - Date.parse(a.date));
    return E.requete.trim() ? CalculsStock.chercher(l.map(x => ({ ...x, texte: [x.titre, x.id, x.detail, x.note, x.par].join(' ') })), E.requete) : l;
  }

  function _htmlJournal() {
    return `${_titre('journal')}<input type="search" id="ad-recherche" class="ad-champ" value="${_e(E.requete)}" placeholder="Article, chantier ou personne" aria-label="Chercher dans le journal" autocomplete="off">
      <div class="ch-choix ad-choix" role="group" aria-label="Type de mouvement">${Object.keys(TYPES).map(t => `<button type="button" data-ad="type" data-v="${t}" aria-pressed="${E.type === t}">${t}</button>`).join('')}</div><div id="ad-journal"></div>`;
  }

  function _rendreJournal() {
    const z = $('ad-journal'), j = E.journal;
    if (!z) return;
    const l = _lignesJournal();
    z.innerHTML = C.parJour(l).map(g => `<h3>${g.titre}</h3><div class="ad-bloc">${g.lignes.map(x => `<${x.id ? `button type="button" data-ad="historique" data-v="${_e(x.id)}"` : 'div'} class="ad-ligne"><span><strong>${_e(x.titre)}</strong><small>${_e(x.detail)}</small>${x.note ? `<small>${_e(x.note)}</small>` : ''}</span><em>${new Date(x.date).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}<small>${_e(x.par)}</small></em></${x.id ? 'button' : 'div'}>`).join('')}</div>`).join('')
      + (j.erreur ? `<p class="ad-erreur" role="alert">${j.erreur}</p>` : '')
      + (j.charge ? '<p class="ch-vide">Chargement…</p>' : !l.length && j.fini ? '<p class="ch-vide">Aucun mouvement trouvé.</p>' : '')
      + (!j.charge && !j.fini ? `<button type="button" class="ch-bouton ad-large" data-ad="precedents">${j.erreur ? 'Réessayer' : 'Voir les jours précédents'}</button>` : '');
  }

  function _htmlListeChantiers() {
    const source = _tri(E.termines ? ctx.termines() : ctx.chantiers());
    const l = E.requete.trim() ? CalculsStock.chercher(source.map(c => ({ ...c, texte: [c.nom, c.numero_affaire, c.ville].join(' ') })), E.requete) : source;
    return _bloc(l.map(c => { const n = C.liensChantier(c.nom, ctx.liens()).stock; return _ligne('chantier', c.id, c.nom, [c.numero_affaire, c.ville].filter(Boolean).join(', '), n ? `<em>${n} en stock</em>` : ''); }), 'Aucun chantier ici.');
  }

  const _htmlChantiers = () => `${_titre('chantiers', 'chantier')}<input type="search" id="ad-recherche" class="ad-champ" value="${_e(E.requete)}" placeholder="Nom, affaire ou ville" aria-label="Chercher un chantier" autocomplete="off">
    <div class="ch-choix ad-choix" role="group" aria-label="État">${[[false, 'En cours'], [true, 'Terminés']].map(([v, n]) => `<button type="button" data-ad="termines" data-v="${v ? 1 : ''}" aria-pressed="${E.termines === v}">${n}</button>`).join('')}</div><div id="ad-liste">${_htmlListeChantiers()}</div>`;

  const _tailleZone = z => z.nb_allees && z.nb_etages ? `${_pl(z.nb_allees, 'allée')}, ${_pl(z.nb_etages, 'étage')}` : 'Zone au sol';
  const _htmlZones = () => `${_titre('zones', 'zone')}${_bloc(_tri(ctx.racks()).map(z => { const n = C.dansRack(z, ctx.barres()).length; return _ligne('zone', z.id, z.nom, _tailleZone(z), `<em>${n ? `${n} réf.` : 'vide'}</em>`); }), 'Aucune zone.')}
    ${ctx.racks().length ? '<button type="button" class="ch-bouton ad-large" data-ad="etiquettes">Imprimer toutes les étiquettes QR</button>' : ''}`;

  const _htmlFournisseurs = () => `${_titre('fournisseurs', 'fournisseur')}<form class="ad-carte" id="ad-achat"><label class="ad-label">Adresse du service achat, pour les mails de commande<input type="email" multiple id="admin-mail-achats" class="ad-champ" value="${_e(E.mail || '')}" placeholder="achats@entreprise.fr"${E.mail === undefined ? ' disabled' : ''}></label><button class="ch-bouton"${E.mail === undefined ? ' disabled' : ''}>Enregistrer</button></form>
    <h3>Fournisseurs</h3>${_bloc(_tri(ctx.fournisseurs()).map(f => _ligne('fournisseur', f.id, f.nom)), 'Aucun fournisseur.')}`;

  function _htmlComptes() {
    if (!E.comptes) return `${_titre('comptes')}${E.erreurComptes ? `<p class="ad-erreur" role="alert">${_e(E.erreurComptes)}</p><button type="button" class="ch-bouton" data-ad="page" data-v="comptes">Réessayer</button>` : '<p class="ch-vide">Chargement…</p>'}`;
    const moi = Auth.getSession()?.id, ordre = Object.keys(PROFILS).reverse();
    const liste = actif => [...E.comptes].filter(u => u.actif === actif).sort((a, b) => ordre.indexOf(a.profil) - ordre.indexOf(b.profil) || a.nomComplet.localeCompare(b.nomComplet, 'fr'))
      .map(u => _ligne('compte', u.id, u.nomComplet + (u.id === moi ? ' (vous)' : ''), u.nomComplet === u.email ? '' : u.email, `<b class="ad-profil ${_e(u.profil)}">${_e(PROFILS[u.profil]?.[0] || u.profil)}</b>`));
    const inactifs = liste(false);
    return `${_titre('comptes', 'compte')}<h3>Actifs</h3>${_bloc(liste(true), 'Aucun compte actif.')}${inactifs.length ? `<h3>Désactivés</h3>${_bloc(inactifs)}` : ''}`;
  }

  const _cases = (prefixe, coche) => DONNEES.map(([id, nom]) => `<label class="ad-case"><input type="checkbox" id="chk-${prefixe}-${id}"${coche ? ' checked' : ''}>${nom}</label>`).join('');
  const _jour = iso => { const t = new Date(iso).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' }); return (t[0].toUpperCase() + t.slice(1)).replace(" 1 ", " 1er "); };
  function _htmlSauvegarde() {
    const autos = (E.copies || []).filter(c => c.motif === 'auto'), derniere = autos[0]?.cree_le, retard = E.copies && C.perime(derniere, 8);
    const etat = E.erreurCopies || (!E.copies ? 'Chargement…' : retard
      ? `La sauvegarde automatique n'a pas tourné${derniere ? ` depuis le ${_jour(derniere).toLowerCase()}` : ''}. Téléchargez-en une ci-dessous.`
      : `Chaque dimanche soir, les 8 dernières sont gardées. Prochaine : ${_jour(C.prochaineSauvegarde(derniere)).toLowerCase()}.`);
    const ligne = c => `<div class="ad-copie"><span><strong>${c.motif === 'auto' ? _jour(c.cree_le) : `Avant restauration, ${_jour(c.cree_le).toLowerCase()}`}</strong><small>${new Date(c.cree_le).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}, ${_pl(c.resume.en_stock, 'fiche')} en stock, ${_pl(c.resume.nb.consommables, 'consommable')}</small></span>
      <button type="button" class="ch-bouton" data-ad="copie-telecharger" data-v="${c.id}">Télécharger</button><button type="button" class="ch-bouton" data-ad="copie-restaurer" data-v="${c.id}">Restaurer</button></div>`;
    return `${_titre('sauvegarde')}<section class="ad-carte ad-etat${retard || E.erreurCopies ? ' alerte' : ''}"><strong>Sauvegarde automatique</strong><p>${etat}</p></section>
    ${E.copies?.length ? `<h3>Sauvegardes gardées</h3><div class="ad-bloc">${E.copies.map(ligne).join('')}</div>` : ''}
    <h3>Copie sur votre ordinateur</h3>
    <section class="ad-carte"><strong>Télécharger l'état actuel</strong><p>Les sauvegardes automatiques restent en ligne avec l'application. Gardez aussi une copie chez vous, une fois par mois.${E.sauvegarde ? ` Dernière : ${C.anciennete(E.sauvegarde)}.` : ''}</p>
      <button type="button" id="btn-backup-export" class="ch-bouton vert ad-large" data-ad="sauvegarder">Télécharger la sauvegarde</button><details><summary>Choisir ce qu'elle contient</summary>${_cases('bkp', true)}</details></section>
    <section class="ad-carte"><strong>Restaurer depuis un fichier</strong><p>Vous voyez le contenu du fichier avant de confirmer.</p><label class="ch-bouton ad-large" tabindex="0">Choisir un fichier<input type="file" id="input-backup-file" accept=".json" hidden></label></section>
    <button type="button" class="ad-danger" data-ad="fiche" data-v="raz">Remettre à zéro des données</button>`;
  }

  const HTML = { messages: () => `${_titre('messages')}<div id="ad-messages"></div>`, valider: _htmlValider, journal: _htmlJournal, chantiers: _htmlChantiers, zones: _htmlZones, fournisseurs: _htmlFournisseurs, comptes: _htmlComptes, sauvegarde: _htmlSauvegarde };

  /* ── Affichage ────────────────────────────────────────────────── */

  const _rendreSommaire = () => { $('ad-sommaire').innerHTML = _htmlSommaire(); };

  function _rendrePage() {
    const p = E.page || 'valider';
    $('section-admin').classList.toggle('ouverte', !!E.page);
    $('ad-page').innerHTML = HTML[p]();
    $('admin-plan').hidden = p !== 'zones';
    if (p === 'zones') ctx.rendrePlan();
    if (p === 'journal') _rendreJournal();
  }

  function _rendre() { _rendreSommaire(); _rendrePage(); }

  /** Affiche le sommaire (page vide) ou une rubrique. */
  function ouvrir(page = '') {
    E.page = PAGES[page] ? page : '';
    E.requete = '';
    if (page === 'journal') { E.type = 'Tout'; E.journal = { lignes: [] }; ctx.vuJournal(); _chargerJournal(); }
    if (page === 'comptes') { E.erreurComptes = ''; _chargerComptes(); }
    if (page === 'fournisseurs') _chargerMail();
    if (page === 'sauvegarde') _chargerCopies();
    if (E.sauvegarde === undefined) window.SB.lireConfig('derniere_sauvegarde').then(v => { E.sauvegarde = v; if (E.page === 'sauvegarde') _rendrePage(); }, err => console.warn('[Admin]', err));
    _rendre();
    if (page === 'messages') Messages.afficher();
    window.scrollTo(0, 0);
    if (page) document.querySelector('#ad-page h2').focus({ preventScroll: true });
  }

  /** Le stock ou les demandes ont changé. */
  function rafraichir() {
    if (!ctx || $('section-admin').style.display === 'none') return;
    _rendreSommaire();
    if (['', 'valider'].includes(E.page)) _rendrePage();
  }

  async function _chargerComptes() {
    try { E.comptes = (await window.SB.appelerFonction('manage-users', { action: 'list' })).users || []; }
    catch (err) { console.error('[Admin]', err); E.comptes = null; E.erreurComptes = 'Comptes illisibles : vérifiez la connexion.'; }
    if (E.page === 'comptes') _rendre();
  }

  async function _chargerCopies() {
    E.copies = null; E.erreurCopies = '';
    try { E.copies = await window.SB.lire('sauvegardes', { colonnes: 'id,cree_le,motif,resume', order: 'cree_le.desc' }); }
    catch (err) { console.error('[Admin]', err); E.erreurCopies = 'Sauvegardes illisibles : vérifiez la connexion.'; }
    if (E.page === 'sauvegarde') _rendrePage();
  }

  async function _telechargerCopie(copie, bouton) {
    bouton.disabled = true;
    try {
      const contenu = await window.SB.lireCopie(copie.id);
      const url = URL.createObjectURL(new Blob([JSON.stringify(contenu, null, 2)], { type: 'application/json' }));
      Object.assign(document.createElement('a'), { href: url, download: `lbf-backup-${CalculsStock.dateLocale(new Date(copie.cree_le))}.json` }).click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      ctx.notif('Sauvegarde téléchargée', 'succes');
    } catch (err) { console.error('[Admin]', err); ctx.notif('Sauvegarde non téléchargée : réessayez', 'erreur'); }
    bouton.disabled = false;
  }

  async function _lireFichier(e) {
    const fichier = e.target.files?.[0];
    e.target.value = '';
    if (!fichier) return;
    let contenu;
    try { contenu = JSON.parse(await fichier.text()); } catch { /* signalé ci-dessous */ }
    if (!contenu?.version || typeof contenu.tables !== 'object' || !contenu.tables) return ctx.notif('Ce fichier n\'est pas une sauvegarde de l\'application', 'erreur');
    _ouvrirRestauration({ contenu, date: contenu.date, nb: Object.fromEntries(Object.entries(contenu.tables).filter(([, l]) => Array.isArray(l)).map(([k, l]) => [k, l.length])) });
  }

  async function _chargerMail() {
    E.mail = undefined;
    try { E.mail = await window.SB.lireConfig('mail_achats') || ''; }
    catch (err) { console.error('[Admin]', err); ctx.notif('Adresse du service achat illisible', 'alerte'); }
    if (E.page === 'fournisseurs') _rendrePage();
  }

  /* ── Fiches (ajout, modification, suppression) ────────────────── */

  const _champ = (nom, libelle, valeur = '', plus = '') => `<label class="ad-label">${libelle}<input class="ad-champ" name="${nom}" value="${_e(valeur)}" autocomplete="off" ${plus}></label>`;
  const FICHES = {
    chantier: {
      nouveau: 'Nouveau chantier', trouver: id => _tousChantiers().find(c => c.id === id),
      champs: c => _champ('nom', 'Nom', c.nom, 'required') + _champ('numero_affaire', 'Numéro d\'affaire', c.numero_affaire) + _champ('ville', 'Ville', c.ville),
      actions: c => `<button type="button" class="ch-bouton" data-ad="etat">${c.actif === false ? 'Rouvrir' : 'Passer en terminé'}</button>`,
      enregistrer: (v, c) => {
        const d = C.doublon(_tousChantiers(), v.nom, c?.id);
        if (d) throw new Error(`Le chantier ${d.nom} existe déjà${d.actif === false ? ', il est dans les terminés' : ''}.`);
        return ctx.enregistrerChantier(c, { nom: v.nom, numero_affaire: v.numero_affaire || null, ville: v.ville || null });
      },
      async blocage(c) {
        const l = C.liensChantier(c.nom, ctx.liens());
        const n = l.stock || l.total || (await window.SB.compterHistorique(c.nom));
        return n ? `${l.stock ? `${_pl(l.stock, 'élément')} du stock ${l.stock > 1 ? 'y sont' : 'y est'} encore affecté${l.stock > 1 ? 's' : ''}.` : 'Des mouvements de stock le citent.'} ${c.actif === false ? 'Son bilan reste consultable dans Suivi.' : 'Passez-le plutôt en terminé : il disparaît des listes et son bilan reste consultable dans Suivi.'}` : '';
      },
      supprimer: c => ctx.supprimerChantier(c),
    },
    zone: {
      nouveau: 'Nouvelle zone', trouver: id => ctx.racks().find(r => r.id === id),
      champs: z => `${_champ('nom', 'Nom', z.nom, 'required')}<div class="ad-deux">${_champ('nb_allees', 'Allées (0 = au sol)', z.nb_allees ?? 0, 'type="number" inputmode="numeric" min="0" max="200" required')}${_champ('nb_etages', 'Étages', z.nb_etages ?? 0, 'type="number" inputmode="numeric" min="0" max="50" required')}</div><p class="ad-apercu"></p>`,
      actions: () => '<button type="button" class="ch-bouton" data-ad="etiquettes-zone">Étiquettes QR</button>',
      enregistrer: (v, z) => {
        const d = C.doublon(ctx.racks(), v.nom, z?.id), a = Number(v.nb_allees);
        if (d) throw new Error(`La zone ${d.nom} existe déjà.`);
        if (a && Number(v.nb_etages) < 1) throw new Error('Indiquez au moins un étage.');
        const nouveau = { nom: v.nom, nb_allees: a, nb_etages: a ? Number(v.nb_etages) : 0 };
        const perdus = z ? C.lieuxPerdus(z, nouveau, ctx.barres()) : [];
        if (perdus.length) throw new Error(`Du stock est rangé à un emplacement qui disparaîtrait : ${perdus.slice(0, 4).join(', ')}${perdus.length > 4 ? '…' : ''}. Déplacez-le d'abord.`);
        return ctx.enregistrerZone(z, nouveau);
      },
      blocage: z => { const n = C.dansRack(z, ctx.barres()).length; return n > 1 ? `${n} références y sont rangées. Déplacez-les d'abord vers une autre zone.` : n ? 'Une référence y est rangée. Déplacez-la d\'abord vers une autre zone.' : ''; },
      supprimer: z => ctx.supprimerZone(z),
    },
    fournisseur: {
      nouveau: 'Nouveau fournisseur', trouver: id => ctx.fournisseurs().find(f => f.id === id),
      champs: f => _champ('nom', 'Nom', f.nom, 'required'), actions: () => '',
      enregistrer: (v, f) => {
        const d = C.doublon(ctx.fournisseurs(), v.nom, f?.id);
        if (d) throw new Error(`Le fournisseur ${d.nom} existe déjà.`);
        return ctx.enregistrerFournisseur(f, { nom: v.nom });
      },
      blocage: () => '', supprimer: f => ctx.supprimerFournisseur(f),
    },
    compte: {
      nouveau: 'Nouveau compte', trouver: id => E.comptes?.find(u => u.id === id), nom: u => u.nomComplet,
      champs: u => {
        const moi = u.id && u.id === Auth.getSession()?.id;
        return `${u.id ? `<p>${_e(u.email)}</p>` : `<p>La personne recevra un mail pour choisir son mot de passe.</p>${_champ('email', 'Adresse mail', '', 'type="email" required')}`}${_champ('nom', 'Prénom et nom', u.nomComplet, 'required')}
          <fieldset class="ad-profils"${moi ? ' disabled' : ''}><legend>Ce que la personne peut faire</legend>${Object.entries(PROFILS).map(([p, [nom, aide]]) => `<label><input type="radio" name="profil" value="${p}"${(u.profil || 'consultation') === p ? ' checked' : ''}><span><strong>${nom}</strong><small>${aide}</small></span></label>`).join('')}</fieldset>${moi ? '<p>Votre propre profil se modifie depuis un autre compte administration.</p>' : ''}`;
      },
      actions: u => `<button type="button" class="ch-bouton" data-ad="mdp">Nouveau mot de passe</button>${u.id === Auth.getSession()?.id ? '' : `<button type="button" class="ch-bouton" data-ad="etat">${u.actif ? 'Désactiver' : 'Réactiver'}</button>`}`,
      sansSupprimer: u => u.id === Auth.getSession()?.id,
      async enregistrer(v, u) {
        if (u) { await _compte('update', { id: u.id, nomComplet: v.nom, profil: v.profil || u.profil, actif: u.actif }); return 'Compte modifié'; }
        if (E.comptes.some(x => x.email?.toLowerCase() === v.email.toLowerCase())) throw new Error('Cette adresse a déjà un compte.');
        await _compte('create', { email: v.email, nomComplet: v.nom, profil: v.profil, redirectTo: _login() });
        return 'Compte créé, mail d\'invitation envoyé';
      },
      blocage: () => '', async supprimer(u) { await _compte('delete', { id: u.id }); return 'Compte supprimé'; },
    },
  };

  const _login = () => window.location.origin + window.location.pathname.replace(/views\/.*$/, 'login.html');
  async function _compte(action, params) { await window.SB.appelerFonction('manage-users', { action, ...params }); await _chargerComptes(); }

  function _ouvrirFiche(type, id) {
    if (type === 'raz') return _ouvrirRaz();
    const F = FICHES[type], o = id ? F.trouver(id) : null;
    if (id && !o) return;
    E.fiche = { type, o };
    _dialogue(`<form method="dialog"><h2>${o ? _e(F.nom ? F.nom(o) : o.nom) : F.nouveau}</h2>${F.champs(o || {})}<p class="ad-erreur" role="alert" hidden></p>
      <div class="ad-actions"><button type="button" class="ch-bouton" data-ad="fermer">Annuler</button><button class="ch-bouton rouge">${o ? 'Enregistrer' : 'Ajouter'}</button></div>
      ${o ? `<div class="ad-actions">${F.actions(o)}${F.sansSupprimer?.(o) ? '' : '<button type="button" class="ch-bouton ad-suppr" data-ad="supprimer">Supprimer</button>'}</div>` : ''}</form>`);
    if (type === 'zone') _apercuZone();
  }

  function _dialogue(html) {
    const d = $('ad-dialogue');
    d.innerHTML = html;
    if (!d.open) d.showModal();
    d.scrollTop = 0;
  }

  function _erreur(texte) {
    const z = $('ad-dialogue').querySelector('.ad-erreur');
    if (!z) return ctx.notif(texte, 'erreur');
    z.hidden = !texte; z.textContent = texte;
  }

  /** Lance un enregistrement depuis la fiche : boutons bloqués, erreur dans la fiche, sinon fermeture. */
  async function _executer(action) {
    const d = $('ad-dialogue'), boutons = [...d.querySelectorAll('button:not(:disabled)')];
    _erreur('');
    boutons.forEach(b => { b.disabled = true; });
    try {
      const message = await action();
      d.close();
      _rendre();
      if (message) ctx.notif(message, 'succes');
    } catch (err) {
      console.error('[Admin]', err);
      boutons.forEach(b => { b.disabled = false; });
      _erreur(/failed to fetch/i.test(err.message) ? 'Pas de connexion : réessayez.' : err.message);
    }
  }

  async function _demanderSuppression() {
    const { type, o } = E.fiche, F = FICHES[type], nom = _e(F.nom ? F.nom(o) : o.nom);
    let raison;
    try { raison = await F.blocage(o); } catch (err) { return _erreur('Vérification impossible : réessayez.'); }
    if (!$('ad-dialogue').open || E.fiche?.o !== o) return;
    _dialogue(raison ? `<h2>${nom} ne peut pas être supprimé${type === 'zone' ? 'e' : ''}</h2><p>${_e(raison)}</p><p class="ad-erreur" role="alert" hidden></p><div class="ad-actions"><button type="button" class="ch-bouton" data-ad="fermer">Fermer</button>${type === 'chantier' && o.actif !== false ? '<button type="button" class="ch-bouton vert" data-ad="etat">Passer en terminé</button>' : ''}</div>`
      : `<h2>Supprimer ${nom} ?</h2><p>C'est définitif.</p><p class="ad-erreur" role="alert" hidden></p><div class="ad-actions"><button type="button" class="ch-bouton" data-ad="fermer">Annuler</button><button type="button" class="ch-bouton rouge" data-ad="supprimer-oui">Supprimer</button></div>`);
  }

  function _changerEtat() {
    const { type, o } = E.fiche;
    return _executer(async () => {
      if (type === 'chantier') return ctx.etatChantier(o, o.actif === false);
      await _compte('update', { id: o.id, nomComplet: o.nomComplet, profil: o.profil, actif: !o.actif });
      return o.actif ? 'Compte désactivé' : 'Compte réactivé';
    });
  }

  function _apercuZone() {
    const f = $('ad-dialogue').querySelector('form'), a = Number(f.nb_allees.value), n = a * Number(f.nb_etages.value), nom = f.nom.value.trim();
    f.querySelector('.ad-apercu').textContent = !nom ? '' : !n ? `${nom} : un seul emplacement` : `${_pl(n, 'emplacement')} : ${CalculsStock.lieuxDuRack({ nom, nb_allees: Math.min(a, 3), nb_etages: Math.min(n / a, 3) }).slice(0, 3).join(', ')}${n > 3 ? '…' : ''}`;
  }

  /** source : { id } d'une sauvegarde gardée, ou { contenu } d'un fichier. */
  function _ouvrirRestauration(source) {
    const choix = DONNEES.filter(([, , cles]) => cles[0] in source.nb);
    if (!choix.length) return ctx.notif('Cette sauvegarde est vide', 'erreur');
    E.fiche = { type: 'restaurer', source };
    _dialogue(`<h2>Restaurer : ${_e(_jour(source.date).toLowerCase())}</h2><p>Ce que vous cochez redevient comme à cette date. Ce qui a été ajouté ou modifié depuis est perdu.</p>
      ${choix.map(([id, nom, cles]) => `<label class="ad-case"><input type="checkbox" id="chk-rst-${id}" checked>${nom}<small class="ad-qte">${source.nb[cles[0]]}</small></label>`).join('')}
      <p>L'état actuel est sauvegardé juste avant : vous pourrez revenir en arrière.</p><p class="ad-erreur" role="alert" hidden></p>
      <div class="ad-actions"><button type="button" class="ch-bouton" data-ad="fermer">Annuler</button><button type="button" class="ch-bouton rouge" id="btn-restaurer" data-ad="restaurer">Restaurer</button></div>`);
  }

  const _majRestaurer = () => { $('btn-restaurer').disabled = !$('ad-dialogue').querySelector('[type=checkbox]:checked'); };

  function _restaurer() {
    const { source } = E.fiche;
    const tables = DONNEES.filter(([id]) => $(`chk-rst-${id}`)?.checked).flatMap(([, , cles]) => cles).filter(c => c in source.nb);
    return _executer(async () => {
      await window.SB.rpc('restaurer_sauvegarde', { p_tables: tables, p_id: source.id ?? null, p_contenu: source.contenu ?? null });
      setTimeout(() => window.location.reload(), 1500);
      return 'Restauration terminée, l\'application se recharge';
    });
  }

  function _ouvrirRaz() {
    E.fiche = { type: 'raz' };
    _dialogue(`<h2>Remettre à zéro</h2><p>Efface définitivement ce que vous cochez. Téléchargez d'abord une sauvegarde.</p>${_cases('raz', false)}
      <label class="ad-label">Tapez EFFACER pour confirmer<input id="ad-mot" class="ad-champ" autocomplete="off" autocapitalize="characters"></label><div id="reset-resultat" role="status"></div>
      <div class="ad-actions"><button type="button" class="ch-bouton" data-ad="fermer">Annuler</button><button type="button" class="ch-bouton rouge" id="btn-reset-stock" data-ad="raz" disabled>Effacer</button></div>`);
  }

  const _majRaz = () => { $('btn-reset-stock').disabled = $('ad-mot').value.trim().toUpperCase() !== 'EFFACER' || !$('ad-dialogue').querySelector('[type=checkbox]:checked'); };

  /* ── Événements ───────────────────────────────────────────────── */

  async function _clic(e) {
    if (e.target === $('ad-dialogue')) return $('ad-dialogue').close();   // fond grisé
    const b = e.target.closest('[data-ad]');
    if (!b || b.disabled) return;
    const v = b.dataset.v, o = E.fiche?.o;
    switch (b.dataset.ad) {
      case 'page':        return ouvrir(v);
      case 'fiche':       return _ouvrirFiche(v, b.dataset.id);
      case 'fermer':      return $('ad-dialogue').close();
      case 'supprimer':   return _demanderSuppression();
      case 'supprimer-oui': return _executer(() => FICHES[E.fiche.type].supprimer(o));
      case 'etat':        return _changerEtat();
      case 'mdp':         return _executer(async () => {
        const { error } = await window.SB.client.auth.resetPasswordForEmail(o.email, { redirectTo: _login() });
        if (error) throw error;
        return `Mail envoyé à ${o.email}`;
      });
      case 'stock':       return ctx.fiche(v);
      case 'inventaire':  return ctx.inventaire(v);
      case 'historique':  return ctx.historique(v);
      case 'refuser':     return ctx.refuser(v);
      case 'valider':
        b.disabled = true;
        try { await ctx.valider(v); } catch (err) { console.error('[Admin]', err); }
        return _rendre();
      case 'type':        E.type = v; _rendrePage(); return _chargerJournal();
      case 'precedents':  { const suite = _chargerJournal(true); _rendreJournal(); return suite; }
      case 'termines':    E.termines = !!v; return _rendrePage();
      case 'etiquettes':  return ctx.etiquettes(_tri(ctx.racks()));
      case 'etiquettes-zone': return ctx.etiquettes([o], true);
      case 'sauvegarder': if (await ctx.sauvegarder()) { E.sauvegarde = new Date().toISOString(); _rendrePage(); } return;
      case 'copie-telecharger': return _telechargerCopie(E.copies.find(c => String(c.id) === v), b);
      case 'copie-restaurer': { const c = E.copies.find(x => String(x.id) === v); return _ouvrirRestauration({ id: c.id, date: c.cree_le, nb: c.resume.nb }); }
      case 'restaurer':   return _restaurer();
      case 'raz':         b.disabled = true; return ctx.remettreAZero();
    }
  }

  function monter(contexte) {
    ctx = contexte;
    const s = $('section-admin');
    s.addEventListener('click', _clic);
    s.addEventListener('change', e => { if (e.target.id === 'input-backup-file') return _lireFichier(e); if (E.fiche?.type === 'restaurer') _majRestaurer(); });
    s.addEventListener('keydown', e => { if (['Enter', ' '].includes(e.key) && e.target.matches('label.ch-bouton')) { e.preventDefault(); e.target.click(); } });
    s.addEventListener('input', e => {
      if (e.target.id === 'ad-recherche') { E.requete = e.target.value; if (E.page === 'journal') _rendreJournal(); else $('ad-liste').innerHTML = _htmlListeChantiers(); }
      if (E.fiche?.type === 'raz' && e.target.closest('dialog')) _majRaz();
      if (E.fiche?.type === 'zone' && e.target.closest('dialog')) _apercuZone();
    });
    s.addEventListener('submit', async e => {
      e.preventDefault();
      if (e.target.id === 'ad-achat') {
        const adresse = $('admin-mail-achats').value.trim(), b = e.target.querySelector('button');
        b.disabled = true;
        try { await window.SB.sauvegarderConfig('mail_achats', adresse || null); E.mail = adresse; ctx.notif('Adresse du service achat enregistrée', 'succes'); }
        catch (err) { console.error('[Admin]', err); ctx.notif('Adresse non enregistrée : réessayez', 'erreur'); }
        b.disabled = false;
        return;
      }
      const v = Object.fromEntries([...new FormData(e.target)].map(([k, x]) => [k, x.trim()])), { type, o } = E.fiche;
      if (!v.nom) return _erreur('Indiquez un nom.');
      _executer(async () => FICHES[type].enregistrer(v, o));
    });
    $('ad-dialogue').addEventListener('close', () => { E.fiche = null; });
  }

  return { monter, ouvrir, rafraichir };
})();

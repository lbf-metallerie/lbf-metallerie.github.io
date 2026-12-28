/**
 * inventaire.js — Inventaire par zone : choisir un rack, pointer, relire les écarts, les appliquer.
 * ctx : données et actions de stock.js. Règles : calculs-inventaire.js. Base : data/sql/20261227_3_inventaires.sql.
 */
const Inventaire = (() => {
  'use strict';
  const C = CalculsInventaire;
  const E = { page: 'zones', inv: null, ouverts: [], derniers: new Map(), charge: false, info: '', ignores: [], erreur: '', feuille: null, occupe: false };
  let ctx = null, enAttente = 0, file = Promise.resolve();

  const $ = id => document.getElementById(id);
  const _e = v => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const _pl = (n, m) => `${n} ${m}${n > 1 ? 's' : ''}`;
  const _svg = d => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
  const CHEVRON = _svg('M9 5l7 7-7 7');
  const _rack = () => ctx.racks().find(r => r.id === E.inv?.rack_id);
  const _lignes = () => C.lignes(_rack(), ctx.barres(), E.inv.pointages);
  const _visible = () => $('section-inventaire').style.display !== 'none';
  const _suite = (lieu, rack) => lieu === rack.nom ? '' : lieu.slice(rack.nom.length + 3);
  const _erreurClaire = err => /failed to fetch/i.test(err.message) ? 'Pas de connexion : réessayez.' : err.message.replace(/^Erreur \w+ : /, '');

  const aValider = () => Auth.hasRight('can_validate') ? E.ouverts.filter(i => i.etat === 'a_valider').map(i => ({ id: i.id, zone: i.zone, par: String(i.termine_par || '').split('@')[0], ecarts: Object.values(i.pointages).filter(p => p.s !== 'ok').length })) : [];

  async function charger() {
    const t = () => window.SB.client.from('inventaires');
    const [ouverts, faits] = await Promise.all([t().select('*').in('etat', ['en_cours', 'a_valider']), t().select('rack_id,applique_le').eq('etat', 'applique').order('applique_le', { ascending: false }).limit(1000)]);
    if (ouverts.error || faits.error) throw ouverts.error || faits.error;
    E.ouverts = ouverts.data;
    E.derniers = new Map();
    faits.data.forEach(i => { if (!E.derniers.has(i.rack_id)) E.derniers.set(i.rack_id, i.applique_le); });
    E.charge = true;
    if (E.inv && !enAttente) {
      const i = E.ouverts.find(x => x.id === E.inv.id);
      if (i) E.inv = i; else { E.inv = null; E.page = 'zones'; E.info = 'Cet inventaire a été terminé ou abandonné sur un autre appareil.'; }
    }
  }

  /* ── Affichage ────────────────────────────────────────────────── */

  const _titre = (texte, retour) => `<header class="ad-titre">${retour ? `<button type="button" class="ad-retour inv-retour" data-inv="${retour}" aria-label="Retour">${_svg('M15 5l-7 7 7 7')}</button>` : ''}<h2>${_e(texte)}</h2></header>
    ${E.info ? `<p class="msg-info" role="status">${_e(E.info)}</p>` : ''}${E.ignores.length ? `<div class="ad-erreur" role="alert"><strong>${_pl(E.ignores.length, 'écart')} non appliqué${E.ignores.length > 1 ? 's' : ''}</strong>${E.ignores.map(i => `<br>${_e(`${i.id} : ${i.raison}`)}`).join('')}</div>` : ''}${E.erreur ? `<p class="ad-erreur" role="alert">${_e(E.erreur)}</p>` : ''}`;

  function _htmlZones() {
    const racks = ctx.racks();
    if (!racks.length) return `${_titre('Inventaire')}<p class="ch-vide">Aucune zone de stockage. Ajoutez-les dans Administration → Zones de stockage.</p>`;
    return `${_titre('Inventaire')}<button type="button" class="inv-scan" data-inv="scanner">${_svg('M4 8V4h4M16 4h4v4M20 16v4h-4M8 20H4v-4M8 8h3v3H8zM14 14h2v2h-2zM14 8h2v2M8 14h2v2')}Scanner l'étiquette d'une zone</button><h3>Ou choisir une zone</h3>
      ${E.charge ? `<div class="ad-bloc">${C.trierZones(racks, E.derniers).map(r => {
        const i = E.ouverts.find(x => x.rack_id === r.id), l = i ? C.lignes(r, ctx.barres(), i.pointages) : null, date = E.derniers.get(r.id);
        const droite = !i ? _pl(CalculsAdmin.dansRack(r, ctx.barres()).length, 'réf').replace(/réfs?$/, 'réf.') : i.etat === 'a_valider' ? 'à valider' : `${l.filter(x => x.p).length} sur ${l.length}<small>en cours</small>`;
        return `<button type="button" class="ad-ligne" data-inv="ouvrir" data-v="${_e(r.id)}"><span><strong>${_e(r.nom)}</strong><small${date ? '' : ' class="inv-jamais"'}>${date ? `Contrôlée ${CalculsAdmin.anciennete(date)}` : 'Jamais contrôlée'}</small></span><em>${droite}</em>${CHEVRON}</button>`;
      }).join('')}</div>` : `<p class="ch-vide">Chargement…</p>`}`;
  }

  function _htmlListe() {
    const rack = _rack(), l = _lignes(), n = l.filter(x => x.p).length, lieux = [...new Set(l.map(x => x.lieu))];
    return `${_titre(rack.nom, 'zones')}
      ${l.length ? `<div class="inv-avance" role="progressbar" aria-valuemin="0" aria-valuemax="${l.length}" aria-valuenow="${n}"><i style="width:${n / l.length * 100}%"></i></div><p class="msg-aide">${n} pointé${n > 1 ? 's' : ''} sur ${l.length}. Vous pouvez arrêter et reprendre plus tard.</p>` : '<p class="ch-vide">L\'application ne note rien dans cette zone.</p>'}
      <div class="inv-colonnes">${lieux.map(lieu => {
        const x = l.filter(y => y.lieu === lieu), reste = x.filter(y => !y.p).length, court = _suite(lieu, rack);
        return `<section><div class="inv-lieu" data-lieu="${_e(court)}"><h3>${court ? `Emplacement ${_e(court)}` : 'Sans emplacement précis'}</h3>${reste > 1 ? `<button type="button" data-inv="tout" data-v="${_e(lieu)}">Tout est là</button>` : ''}</div>
          <div class="ad-bloc">${x.map(({ b, p }) => {
            const texte = C.libelle({ b, p }), attente = b.statut === 'en_attente';
            return `<div class="inv-article${texte ? ' ecart' : ''}${p?.s === 'abs' ? ' absent' : ''}"><div><strong>${_e(ctx.nom(b))}, ${C.enClair(b, p?.s === 'cor' ? p.q : undefined)}</strong><small>${_e([b.id, b.categorie === 'tole' ? `${b.largeur_mm} × ${b.longueur_mm}` : '', b.is_chute ? 'chute' : '', attente ? 'ajout à valider' : ''].filter(Boolean).join(', '))}</small>${b.disponibilite === 'affecte' ? `<small>Affecté à ${_e(b.chantier_affectation || 'un chantier')}</small>` : ''}${texte ? `<em>${_e(texte)}</em>` : ''}</div>
              ${p?.s === 'dep' ? '<span></span>' : `<button type="button" data-inv="present" data-v="${_e(b.id)}" aria-pressed="${p?.s === 'ok'}">${p?.s === 'ok' ? '✓ ' : ''}Présent</button>`}${attente ? '<span></span>' : `<button type="button" class="inv-plus" data-inv="article" data-v="${_e(b.id)}" aria-label="Signaler un écart sur ${_e(b.id)}">⋯</button>`}</div>`;
          }).join('')}</div></section>`;
      }).join('')}</div>
      <button type="button" class="ch-bouton ad-large" data-inv="autre">Il y a autre chose ici</button><button type="button" class="ad-danger" data-inv="abandonner">Abandonner cet inventaire</button>
      <footer class="inv-pied"><button type="button" class="ch-bouton rouge" data-inv="bilan"${n < l.length ? ' disabled' : ''}>${n < l.length ? `Encore ${l.length - n} à pointer` : 'Voir le résultat'}</button></footer>`;
  }

  function _htmlBilan() {
    const l = _lignes(), ec = C.ecarts(l), admin = Auth.hasRight('can_validate'), n = l.filter(x => !x.p).length, envoye = E.inv.etat === 'a_valider' && !admin;
    const alerte = ({ b, p }) => { const d = ctx.reserve(b.id); return d && p.s !== 'dep' ? `Réservé par le débit « ${d} » : cet écart ne sera pas appliqué tant que la barre n'est pas libérée.` : p.s === 'abs' && b.disponibilite === 'affecte' ? `Affecté à ${b.chantier_affectation || 'un chantier'} : à prévenir.` : ''; };
    return `${_titre(`Résultat, ${E.inv.zone}`, 'liste')}<div class="inv-total"><p><b>${l.filter(x => x.p?.s === 'ok').length}</b>conformes</p><p><b>${ec.length}</b>écart${ec.length > 1 ? 's' : ''}</p><p><b>${ec.filter(x => x.p.s === 'abs').length}</b>absent${ec.filter(x => x.p.s === 'abs').length > 1 ? 's' : ''}</p></div>
      ${n ? `<p class="ad-erreur" role="alert">${_pl(n, 'article')} pas encore pointé${n > 1 ? 's' : ''}, arrivé${n > 1 ? 's' : ''} dans la zone depuis.</p>` : ''}
      ${ec.length ? `<h3>Ce qui va changer dans le stock</h3><div class="ad-bloc">${ec.map(x => `<div class="ad-ligne"><span><strong>${_e(ctx.nom(x.b))}</strong><small>${_e(`${x.b.id}, ${C.libelle(x)}${x.p.s === 'dep' ? `, maintenant en ${x.p.lieu}` : ''}`)}</small>${alerte(x) ? `<small class="inv-jamais">${_e(alerte(x))}</small>` : ''}</span><button type="button" class="ch-bouton" data-inv="revoir" data-v="${_e(x.b.id)}">Revoir</button></div>`).join('')}</div>
        ${ec.some(x => x.p.s === 'abs') ? '<p class="msg-aide">Les absents sont archivés avec la mention « Absent à l\'inventaire ». Un administrateur peut les remettre en stock depuis leur fiche.</p>' : ''}` : '<p class="ch-vide">Tout correspond, rien à changer.</p>'}
      ${envoye ? '<p class="msg-info">Envoyé à l\'administrateur, en attente de sa validation.</p>' : `<footer class="inv-pied"><button type="button" class="ch-bouton vert" data-inv="terminer"${n || E.occupe ? ' disabled' : ''}>${!ec.length ? 'Terminer' : admin ? 'Appliquer au stock' : 'Envoyer à l\'administrateur'}</button></footer>`}`;
  }

  function rendre(haut) {
    if (E.page !== 'zones' && (!E.inv || !_rack())) E.page = 'zones';
    $('section-inventaire').firstElementChild.classList.toggle('inv-large', E.page === 'liste');
    $('section-inventaire').firstElementChild.innerHTML = { zones: _htmlZones, liste: _htmlListe, bilan: _htmlBilan }[E.page]();
    if (haut) window.scrollTo(0, 0);
  }

  /** Affiche l'accueil de l'inventaire, ou directement une zone ({ rack, allee }) ou un résultat ({ inventaire }). */
  async function afficher({ rack, allee, inventaire } = {}) {
    Object.assign(E, { page: 'zones', inv: null, info: '', ignores: [], erreur: '' });
    rendre(true);
    try {
      await charger();
      if (inventaire) { E.inv = E.ouverts.find(i => i.id === inventaire) || null; if (E.inv) E.page = 'bilan'; }
      else if (rack) return await _ouvrir(rack, allee);
    } catch (err) { console.error('[Inventaire]', err); E.erreur = 'Inventaires illisibles : vérifiez la connexion.'; }
    rendre(true);
  }

  async function _ouvrir(rackId, allee) {
    Object.assign(E, { info: '', ignores: [], erreur: '' });
    try {
      E.inv = await window.SB.rpc('ouvrir_inventaire', { p_rack: rackId });
      E.page = E.inv.etat === 'a_valider' ? 'bilan' : 'liste';
      E.ouverts = [...E.ouverts.filter(i => i.id !== E.inv.id), E.inv];
    } catch (err) { console.error('[Inventaire]', err); E.erreur = _erreurClaire(err); }
    rendre(true);
    if (allee) [...document.querySelectorAll('.inv-lieu')].find(x => x.dataset.lieu.replace(/\d+$/, '') === allee)?.scrollIntoView({ block: 'center' });
  }

  /* ── Pointage ─────────────────────────────────────────────────── */

  /** Affiché tout de suite, enregistré dans l'ordre ; en cas d'échec, on revient à ce que la base connaît. */
  function _pointer(pointages) {
    const inv = E.inv;
    Object.entries(pointages).forEach(([id, p]) => { if (p) inv.pointages[id] = p; else delete inv.pointages[id]; });
    inv.etat = 'en_cours';
    E.erreur = '';
    enAttente++;
    rendre();
    file = file.then(async () => {
      try {
        const recu = await window.SB.rpc('pointer_inventaire', { p_id: inv.id, p_pointages: pointages });
        enAttente--;
        if (!enAttente && E.inv?.id === inv.id) { E.ouverts = E.ouverts.map(i => i.id === inv.id ? recu : i); E.inv = recu; }
      } catch (err) {
        console.error('[Inventaire]', err);
        enAttente--;
        if (!enAttente) await charger().catch(() => {});
        E.erreur = `Pointage non enregistré. ${_erreurClaire(err)}`;
        if (_visible()) { rendre(); $('section-inventaire').querySelector('.ad-erreur')?.scrollIntoView({ block: 'center' }); }
      }
      if (!enAttente && _visible() && !E.erreur) rendre();
    });
    return file;
  }

  /* ── Panneau d'un article ─────────────────────────────────────── */

  function _feuille(html) {
    const d = $('inv-dialogue');
    d.innerHTML = html;
    if (!d.open) d.showModal();
  }
  const _fermer = () => $('inv-dialogue').close();
  const _choixLieu = choisi => `<label class="ad-label">Emplacement<select id="inv-lieu" class="ad-champ">${CalculsStock.lieuxDuRack(_rack()).map(l => `<option value="${_e(l)}"${l === choisi ? ' selected' : ''}>${_e(l)}</option>`).join('')}</select></label>`;
  const _pied = (bouton = '') => `<p class="ad-erreur" role="alert" hidden></p><div class="ad-actions"><button type="button" class="ch-bouton" data-inv="fermer">Fermer</button>${bouton}</div>`;

  function _feuilleArticle(id, vue = '') {
    const b = ctx.barres().find(x => x.id === id), p = E.inv.pointages[id], tole = b.categorie === 'tole';
    E.feuille = { id };
    const tete = `<h2>${_e(ctx.nom(b))}, ${C.enClair(b)}</h2><p>${_e([b.id, b.lieu_stockage].filter(Boolean).join(', '))}</p>`;
    if (vue === 'corriger') { _feuille(`${tete}<label class="ad-label">${tole ? 'Nombre de tôles comptées' : 'Longueur mesurée, en mètres'}<input id="inv-valeur" class="ad-champ" inputmode="${tole ? 'numeric' : 'decimal'}" autocomplete="off" value="${String(p?.s === 'cor' ? p.q : C.quantite(b)).replace('.', ',')}"></label>${_pied('<button type="button" class="ch-bouton rouge" data-inv="corriger-oui">Enregistrer</button>')}`); $('inv-valeur').select(); return; }
    if (vue === 'deplacer') return _feuille(`${tete}${_choixLieu(p?.lieu || b.lieu_stockage)}${_pied('<button type="button" class="ch-bouton rouge" data-inv="deplacer-oui">Enregistrer</button>')}`);
    const lieux = CalculsStock.lieuxDuRack(_rack());
    _feuille(`${tete}<div class="inv-choix"><button type="button" data-inv="corriger">${tole ? 'Le nombre est différent' : 'La longueur est différente'}</button>${lieux.length > 1 ? '<button type="button" data-inv="deplacer">Elle est à un autre emplacement de la zone</button>' : ''}<button type="button" class="ad-suppr" data-inv="absent">Elle n'est pas là</button>${p ? '<button type="button" data-inv="effacer">Effacer mon pointage</button>' : ''}</div>${_pied()}`);
  }

  function _feuilleAutre(vue = '', requete = '') {
    E.feuille = { autre: true };
    if (!vue) return _feuille(`<h2>Il y a autre chose ici</h2><p>Une barre ou une tôle qui n'est pas dans la liste de cette zone.</p>${_choixLieu(E.dernierLieu)}<div class="inv-choix"><button type="button" data-inv="ailleurs">Elle est notée dans une autre zone</button><button type="button" data-inv="nouveau" data-v="profil">Ajouter une barre inconnue</button><button type="button" data-inv="nouveau" data-v="tole">Ajouter une tôle inconnue</button></div>${_pied()}`);
    _feuille(`<h2>Notée dans une autre zone</h2><p>Cherchez l'article que vous avez devant vous : il sera déplacé en ${_e(E.dernierLieu)}.</p><input type="search" id="inv-recherche" class="ad-champ" placeholder="IPE 200, P0042, 10 mm…" aria-label="Chercher l'article" autocomplete="off"><div id="inv-trouves"></div>${_pied()}`);
    _rendreTrouves(requete);
    $('inv-recherche').focus();
  }

  function _rendreTrouves(requete) {
    const pris = new Set(_lignes().map(x => x.b.id));
    const libres = ctx.barres().filter(b => b.statut === 'valide' && !pris.has(b.id)).map(b => ({ b, texte: [b.id, ctx.nom(b), `${b.section_type || ''}${b.designation || ''}`, b.categorie === 'tole' ? `${b.largeur_mm}x${b.longueur_mm}` : '', b.lieu_stockage].join(' ') }));
    const l = requete.trim() ? CalculsStock.chercher(libres, requete) : [];
    $('inv-trouves').innerHTML = !requete.trim() ? '' : l.length ? `<div class="ad-bloc">${l.slice(0, 20).map(({ b }) => `<button type="button" class="ad-ligne" data-inv="ici" data-v="${_e(b.id)}"><span><strong>${_e(ctx.nom(b))}, ${C.enClair(b)}</strong><small>${_e([b.id, b.categorie === 'tole' ? `${b.largeur_mm} × ${b.longueur_mm}` : '', b.lieu_stockage || 'sans emplacement'].filter(Boolean).join(', '))}</small></span></button>`).join('')}</div>${l.length > 20 ? '<p class="msg-aide">Précisez la recherche pour voir les autres.</p>' : ''}` : '<p class="ch-vide">Aucun article trouvé.</p>';
  }

  /* ── Actions ──────────────────────────────────────────────────── */

  async function _terminer() {
    E.occupe = true;
    rendre();
    try {
      await file;
      if (E.erreur) return;
      const zone = E.inv.zone, r = await window.SB.rpc('terminer_inventaire', { p_id: E.inv.id });
      E.inv = null; E.page = 'zones'; E.ignores = r.ignores || [];
      E.info = r.etat === 'a_valider' ? `${zone} : ${_pl(r.ecarts, 'écart')} envoyé${r.ecarts > 1 ? 's' : ''} à l'administrateur.` : `${zone} contrôlé, ${r.appliques ? `${_pl(r.appliques, 'écart')} corrigé${r.appliques > 1 ? 's' : ''} dans le stock` : r.ecarts ? 'aucun écart appliqué' : 'tout correspond'}.`;
      await Promise.all([charger(), r.appliques ? ctx.recharger() : null]);
    } catch (err) { console.error('[Inventaire]', err); E.erreur = _erreurClaire(err); }
    finally { E.occupe = false; rendre(true); ctx.change(); }
  }

  async function _clic(e) {
    if (e.target === $('inv-dialogue')) return _fermer();
    const x = e.target.closest('[data-inv]');
    if (!x || x.disabled) return;
    const v = x.dataset.v, id = E.feuille?.id, b = id && ctx.barres().find(y => y.id === id);
    switch (x.dataset.inv) {
      case 'scanner': {
        const r = await Scanner.lire(texte => { const l = C.lireEtiquette(texte); return l && ctx.racks().some(z => z.id === l.zone) ? l : null; });
        return r && _ouvrir(r.zone, r.allee);
      }
      case 'ouvrir':   x.disabled = true; return _ouvrir(v);
      case 'zones':    Object.assign(E, { page: 'zones', info: '', erreur: '' }); return rendre(true);
      case 'liste':    Object.assign(E, { page: 'liste', info: '', erreur: '' }); return rendre(true);
      case 'bilan':    E.page = 'bilan'; return rendre(true);
      case 'present':  return _pointer({ [v]: E.inv.pointages[v]?.s === 'ok' ? null : { s: 'ok' } });
      case 'tout':     return _pointer(Object.fromEntries(_lignes().filter(y => y.lieu === v && !y.p).map(y => [y.b.id, { s: 'ok' }])));
      case 'article':  return _feuilleArticle(v);
      case 'revoir':   E.page = 'liste'; rendre(); return _feuilleArticle(v);
      case 'fermer':   return _fermer();
      case 'corriger': return _feuilleArticle(id, 'corriger');
      case 'deplacer': return _feuilleArticle(id, 'deplacer');
      case 'corriger-oui': {
        const q = C.lireQuantite($('inv-valeur').value, b.categorie === 'tole');
        if (q === null) { const z = $('inv-dialogue').querySelector('.ad-erreur'); z.hidden = false; z.textContent = b.categorie === 'tole' ? 'Indiquez un nombre entier de tôles.' : 'Indiquez une longueur en mètres, par exemple 4,20.'; return; }
        _fermer();
        return _pointer({ [id]: q === Math.round(C.quantite(b) * 1000) / 1000 ? { s: 'ok' } : { s: 'cor', q, avant: C.quantite(b) } });
      }
      case 'deplacer-oui': { const lieu = $('inv-lieu').value; _fermer(); return _pointer({ [id]: lieu === b.lieu_stockage ? { s: 'ok' } : { s: 'dep', lieu, de: b.lieu_stockage || '' } }); }
      case 'absent':   _fermer(); return _pointer({ [id]: { s: 'abs', avant: C.quantite(b) } });
      case 'effacer':  _fermer(); return _pointer({ [id]: null });
      case 'autre':    return _feuilleAutre();
      case 'ailleurs': E.dernierLieu = $('inv-lieu').value; return _feuilleAutre('chercher');
      case 'ici':      { const a = ctx.barres().find(y => y.id === v); _fermer(); return _pointer({ [v]: { s: 'dep', lieu: E.dernierLieu, de: a.lieu_stockage || '' } }); }
      case 'nouveau':  E.dernierLieu = $('inv-lieu').value; _fermer(); return ctx.ajouter(v, E.dernierLieu);
      case 'abandonner':
        if (!confirm('Abandonner cet inventaire ? Les pointages seront effacés, le stock ne change pas.')) return;
        try { await file; await window.SB.supprimer('inventaires', E.inv.id); E.inv = null; E.page = 'zones'; E.info = 'Inventaire abandonné.'; await charger(); }
        catch (err) { console.error('[Inventaire]', err); E.erreur = _erreurClaire(err); }
        ctx.change();
        return rendre(true);
      case 'terminer': return _terminer();
    }
  }

  /** Le stock a changé, ou quelqu'un d'autre pointe la même zone. */
  function rafraichir() { if (ctx && _visible() && !enAttente && !E.occupe) rendre(); }

  function monter(contexte) {
    ctx = contexte;
    const s = $('section-inventaire');
    s.addEventListener('click', _clic);
    s.addEventListener('input', e => { if (e.target.id === 'inv-recherche') _rendreTrouves(e.target.value); });
    s.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.id === 'inv-valeur') s.querySelector('[data-inv=corriger-oui]').click(); });
    charger().then(ctx.change, err => console.warn('[Inventaire]', err));
    setInterval(() => {
      if (document.hidden || enAttente || E.occupe || $('inv-dialogue').open || !(_visible() || Auth.hasRight('can_validate'))) return;
      const avant = JSON.stringify(E.ouverts);
      charger().then(() => { if (JSON.stringify(E.ouverts) !== avant) { rafraichir(); ctx.change(); } }, () => {});
    }, 20000);
  }

  return { monter, afficher, rafraichir, aValider };
})();

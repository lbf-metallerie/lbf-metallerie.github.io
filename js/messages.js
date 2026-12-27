/**
 * messages.js — Contacter l'administrateur (message, photos, fichiers) et Administration → Messages.
 * Table `messages` et espace privé `messages` : data/sql/20261227_2_messages.sql.
 */
const Messages = (() => {
  'use strict';
  const SUJETS = ['Erreur dans le stock', 'Problème dans l\'application', 'Demande d\'accès', 'Autre'];
  const MAX = 5, TAILLE = 10 * 1024 * 1024, COTE = 1600;
  const E = { liste: null, erreurLecture: false, sujet: SUJETS[0], texte: '', fichiers: [], ouvert: '', reponse: '', traites: false, erreur: '', info: '', envoi: false, liens: new Map() };
  let ctx = null;

  const $ = id => document.getElementById(id);
  const _e = v => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const _date = v => new Date(v).toLocaleString('fr-FR', { day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit' });
  const _moi = () => Auth.getSession()?.id;
  const _admin = () => Auth.hasRight('can_validate');
  const _image = f => /^image\/(jpeg|png|gif|webp)$/.test(f.type || '');
  const _espace = () => window.SB.client.storage.from('messages');
  const _svg = d => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
  const CHEVRON = _svg('M9 5l7 7-7 7');
  const _trouver = id => E.liste?.find(m => m.id === id);

  const aTraiter = () => _admin() ? (E.liste || []).filter(m => !m.traite) : [];
  const reponsesNonLues = () => (E.liste || []).filter(m => m.auteur_id === _moi() && !m.reponse_lue);

  /** Relit les messages ; vrai si quelque chose a changé. */
  async function charger() {
    const avant = JSON.stringify(E.liste);
    try { E.liste = await window.SB.lire('messages', { order: 'created_at.desc' }); E.erreurLecture = false; }
    catch (err) { console.warn('[Messages]', err); E.erreurLecture = true; }
    return JSON.stringify(E.liste) !== avant;
  }

  /* ── Affichage commun ─────────────────────────────────────────── */

  function _htmlListe(l, admin) {
    if (!E.liste) return `<p class="ch-vide">${E.erreurLecture ? 'Messages illisibles : vérifiez la connexion.' : 'Chargement…'}</p>`;
    if (!l.length) return '<p class="ch-vide">Aucun message.</p>';
    return `<div class="ad-bloc">${l.map(m => {
      const neuf = admin ? !m.lu : !m.reponse_lue;
      const etat = m.traite && !admin ? 'Traité' : !admin && m.reponses.length ? 'Réponse reçue' : m.fichiers.length ? `${m.fichiers.length} fichier${m.fichiers.length > 1 ? 's' : ''}` : '';
      return `<button type="button" class="ad-ligne" data-msg="ouvrir" data-v="${_e(m.id)}"><span><strong>${neuf ? '<i class="msg-neuf" title="Nouveau"></i>' : ''}${_e(admin ? m.auteur : m.sujet)}</strong><small>${_e([admin && m.sujet, m.texte.slice(0, 70) + (m.texte.length > 70 ? '…' : '')].filter(Boolean).join(' : '))}</small></span><em><small>${_date(m.created_at)}</small><small>${etat}</small></em>${CHEVRON}</button>`;
    }).join('')}</div>`;
  }

  function _htmlFil(m) {
    const fichier = f => {
      const lien = E.liens.get(f.chemin);
      if (lien === undefined) return '<p class="ch-vide">Chargement du fichier…</p>';
      if (!lien) return `<p class="ch-vide">${_e(f.nom)} : fichier introuvable</p>`;
      return _image(f) ? `<a href="${_e(lien)}" target="_blank" rel="noopener"><img src="${_e(lien)}" alt="${_e(f.nom)}"></a>` : `<a class="ch-bouton" href="${_e(`${lien}&download=${encodeURIComponent(f.nom)}`)}">Télécharger ${_e(f.nom)}</a>`;
    };
    return `<article class="ad-carte msg-bulle"><small>${_e(m.auteur)}, ${_date(m.created_at)}</small><div>${_e(m.texte)}</div>${m.fichiers.map(fichier).join('')}</article>
      ${m.reponses.map(r => `<article class="ad-carte msg-bulle msg-reponse"><small>Administrateur, ${_date(r.date)}</small><div>${_e(r.texte)}</div></article>`).join('')}`;
  }

  /** Liens temporaires vers les fichiers privés du message ouvert. */
  async function _chargerLiens(m) {
    const chemins = m.fichiers.map(f => f.chemin).filter(c => !E.liens.get(c));
    if (!chemins.length) return;
    try {
      const { data, error } = await _espace().createSignedUrls(chemins, 3600);
      if (error) throw error;
      data.forEach((d, i) => E.liens.set(chemins[i], d.error ? '' : d.signedUrl));
    } catch (err) { console.error('[Messages]', err); chemins.forEach(c => E.liens.set(c, '')); }
    if (E.ouvert === m.id) _rendre();
  }

  const _retour = texte => `<button type="button" class="ch-retour" data-msg="retour">← ${texte}</button>`;
  const _erreur = () => E.erreur ? `<p class="ad-erreur" role="alert">${_e(E.erreur)}</p>` : '';
  const _info = () => E.info ? `<p class="msg-info" role="status">${_e(E.info)}</p>` : '';

  /* ── Page « Contacter l'administrateur » ──────────────────────── */

  function _htmlContact() {
    const m = _trouver(E.ouvert);
    if (m) return `${_retour('Mes messages')}<h2>${_e(m.sujet)}</h2>${_htmlFil(m)}${m.reponses.length ? '' : `<p class="msg-aide">${m.traite ? 'Votre message a été traité.' : 'Pas encore de réponse.'}</p>`}`;
    const bloque = E.envoi ? ' disabled' : '';
    return `<h2>Contacter l'administrateur</h2>${_info()}
      <div class="ch-choix ad-choix" role="group" aria-label="Sujet">${SUJETS.map(s => `<button type="button" data-msg="sujet" data-v="${_e(s)}" aria-pressed="${s === E.sujet}"${bloque}>${_e(s)}</button>`).join('')}</div>
      <label class="ad-label">Votre message<textarea id="msg-texte" class="ad-champ" maxlength="4000" placeholder="Décrivez ce qui se passe"${bloque}>${_e(E.texte)}</textarea></label>
      <div class="msg-joindre"><label class="ch-bouton">${_svg('M4 8h3l2-3h6l2 3h3v11H4zM12 10a3.5 3.5 0 1 1 0 7 3.5 3.5 0 0 1 0-7')}Prendre une photo<input type="file" id="msg-photo" accept="image/*" capture="environment"${bloque}></label>
        <label class="ch-bouton">${_svg('M8 12l6-6a3 3 0 0 1 4 4l-8 8a5 5 0 0 1-7-7l7-7')}Joindre un fichier<input type="file" id="msg-fichier" multiple${bloque}></label></div>
      ${E.fichiers.length ? `<div class="msg-vignettes">${E.fichiers.map((f, i) => `<figure>${f.apercu ? `<img src="${_e(f.apercu)}" alt="">` : `<b>${_e((f.nom.split('.').pop() || '').slice(0, 4).toUpperCase())}</b>`}<figcaption>${_e(f.nom)}</figcaption><button type="button" data-msg="oter" data-v="${i}" aria-label="Retirer ${_e(f.nom)}"${bloque}>✕</button></figure>`).join('')}</div>` : ''}
      ${_erreur()}<button type="button" class="ch-bouton rouge ad-large" data-msg="envoyer"${bloque}>${E.envoi ? 'Envoi en cours…' : 'Envoyer'}</button>
      <h3>Mes messages</h3>${_htmlListe((E.liste || []).filter(x => x.auteur_id === _moi()), false)}`;
  }

  /* ── Administration → Messages ────────────────────────────────── */

  function _htmlAdmin() {
    const m = _trouver(E.ouvert);
    if (m) return `${_retour('Tous les messages')}<h3>${_e(m.sujet)}</h3>${_info()}${_htmlFil(m)}<label class="ad-label">Votre réponse<textarea id="msg-reponse" class="ad-champ" maxlength="4000">${_e(E.reponse)}</textarea></label>${_erreur()}
      <div class="ad-actions"><button type="button" class="ch-bouton" data-msg="traiter">${m.traite ? 'Remettre à traiter' : 'Marquer traité'}</button><button type="button" class="ch-bouton rouge" data-msg="repondre">Répondre</button></div>
      ${m.traite ? '<button type="button" class="ad-danger" data-msg="supprimer">Supprimer ce message et ses fichiers</button>' : ''}`;
    return `${_info()}<div class="ch-choix ad-choix" role="group" aria-label="État">${[[false, 'À traiter'], [true, 'Traités']].map(([v, n]) => `<button type="button" data-msg="filtre" data-v="${v ? 1 : ''}" aria-pressed="${E.traites === v}">${n}</button>`).join('')}</div>${_htmlListe((E.liste || []).filter(x => x.traite === E.traites), true)}`;
  }

  function _zone() { return [$('section-contact'), $('ad-messages')].find(z => z && z.offsetParent !== null); }

  function _rendre() {
    const z = _zone();
    if (!z) return;
    if ($('msg-texte')) E.texte = $('msg-texte').value;
    if ($('msg-reponse')) E.reponse = $('msg-reponse').value;
    const actif = document.activeElement?.id, fin = document.activeElement?.selectionEnd;
    z.innerHTML = z.id === 'ad-messages' ? _htmlAdmin() : `<div class="ad-cadre msg-page">${_htmlContact()}</div>`;
    if (/^msg-(texte|reponse)$/.test(actif) && $(actif)) { $(actif).focus(); $(actif).setSelectionRange(fin, fin); }
  }

  /** Affiche la liste dans la zone visible (page de contact, ou rubrique d'Administration). */
  function afficher() {
    if ($('msg-texte')) E.texte = $('msg-texte').value;
    [$('section-contact'), $('ad-messages')].forEach(z => { if (z && z !== _zone()) z.innerHTML = ''; });
    E.ouvert = E.erreur = E.info = '';
    _rendre();
    charger().then(() => { _rendre(); ctx.change(); });
  }

  /* ── Actions ──────────────────────────────────────────────────── */

  /** Photo réduite avant l'envoi. Une image illisible par le navigateur part telle quelle. */
  async function _reduire(fichier) {
    if (!/^image\/(jpeg|png|webp|hei[cf])$/.test(fichier.type) || fichier.size < 300 * 1024) return fichier;
    const url = URL.createObjectURL(fichier);
    try {
      const img = new Image();
      img.src = url;
      await img.decode();
      const r = Math.min(1, COTE / Math.max(img.naturalWidth, img.naturalHeight)), c = document.createElement('canvas');
      c.width = Math.round(img.naturalWidth * r); c.height = Math.round(img.naturalHeight * r);
      const g = c.getContext('2d');
      g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
      g.drawImage(img, 0, 0, c.width, c.height);
      const blob = await new Promise(ok => c.toBlob(ok, 'image/jpeg', 0.8));
      return blob && blob.size < fichier.size ? new File([blob], fichier.name.replace(/\.\w+$/, '') + '.jpg', { type: 'image/jpeg' }) : fichier;
    } catch { return fichier; } finally { URL.revokeObjectURL(url); }
  }

  async function _joindre(liste) {
    E.erreur = E.info = '';
    for (const f of liste) {
      if (E.fichiers.length >= MAX) { E.erreur = `${MAX} fichiers au maximum par message.`; break; }
      const r = await _reduire(f);
      if (r.size > TAILLE) { E.erreur = `${f.name} dépasse 10 Mo.`; continue; }
      E.fichiers.push({ nom: r.name, type: r.type, fichier: r, apercu: _image(r) ? URL.createObjectURL(r) : '' });
    }
    _rendre();
  }

  function _oter(i) { const [f] = E.fichiers.splice(i, 1); if (f.apercu) URL.revokeObjectURL(f.apercu); }

  async function _envoyer() {
    E.texte = $('msg-texte').value; E.erreur = E.info = '';
    if (!E.texte.trim() && !E.fichiers.length) { E.erreur = 'Écrivez un message ou ajoutez une photo.'; return _rendre(); }
    E.envoi = true;
    _rendre();
    const id = crypto.randomUUID(), envoyes = [];
    try {
      for (const [i, f] of E.fichiers.entries()) {
        const ext = /\.([a-z0-9]{1,8})$/i.exec(f.nom)?.[1].toLowerCase() || 'bin', chemin = `${_moi()}/${id}/${i + 1}.${ext}`;
        const { error } = await _espace().upload(chemin, f.fichier, { contentType: f.type || 'application/octet-stream' });
        if (error) throw error;
        envoyes.push({ nom: f.nom, type: f.type, chemin });
      }
      await window.SB.inserer('messages', { id, sujet: E.sujet, texte: E.texte.trim(), fichiers: envoyes });
      while (E.fichiers.length) _oter(0);
      E.texte = ''; $('msg-texte').value = '';
      E.info = 'Message envoyé à l\'administrateur.';
      await charger();
    } catch (err) {
      console.error('[Messages]', err);
      if (envoyes.length) _espace().remove(envoyes.map(f => f.chemin)).catch(() => {});
      E.erreur = 'Message non envoyé : vérifiez la connexion et réessayez. Votre texte et vos fichiers sont conservés.';
    }
    E.envoi = false;
    _rendre();
    ctx.change();
    window.scrollTo(0, 0);
  }

  async function _ouvrir(id) {
    const m = _trouver(id), admin = _zone()?.id === 'ad-messages';
    E.ouvert = id; E.reponse = E.erreur = E.info = '';
    if ($('msg-reponse')) $('msg-reponse').value = '';
    _rendre();
    window.scrollTo(0, 0);
    _chargerLiens(m);
    try {
      if (admin && !m.lu) { await window.SB.mettreAJour('messages', id, { lu: true }); m.lu = true; }
      if (!admin && !m.reponse_lue) { await window.SB.rpc('lire_reponse', { p_id: id }); m.reponse_lue = true; }
      ctx.change();
    } catch (err) { console.warn('[Messages]', err); }
  }

  /** Action de l'administrateur sur le message ouvert. */
  async function _agir(action) {
    E.erreur = E.info = '';
    try { await action(); await charger(); }
    catch (err) { console.error('[Messages]', err); E.erreur = 'Non enregistré : vérifiez la connexion et réessayez.'; }
    _rendre();
    ctx.change();
  }

  function _clic(e) {
    const b = e.target.closest('[data-msg]');
    if (!b || b.disabled) return;
    const v = b.dataset.v, m = _trouver(E.ouvert);
    switch (b.dataset.msg) {
      case 'ouvrir':   return _ouvrir(v);
      case 'retour':   E.ouvert = E.erreur = E.info = ''; return _rendre();
      case 'sujet':    E.sujet = v; return _rendre();
      case 'filtre':   E.traites = !!v; E.info = ''; return _rendre();
      case 'oter':     _oter(Number(v)); E.erreur = ''; return _rendre();
      case 'envoyer':  return _envoyer();
      case 'traiter':  b.disabled = true; return _agir(async () => { await window.SB.mettreAJour('messages', m.id, { traite: !m.traite }); E.ouvert = ''; E.info = m.traite ? 'Message remis à traiter.' : 'Message traité.'; });
      case 'repondre': {
        const texte = $('msg-reponse').value.trim();
        if (!texte) { E.erreur = 'Écrivez votre réponse.'; return _rendre(); }
        b.disabled = true;
        return _agir(async () => { await window.SB.rpc('repondre_message', { p_id: m.id, p_texte: texte }); $('msg-reponse').value = ''; E.info = 'Réponse envoyée.'; });
      }
      case 'supprimer':
        if (!confirm('Supprimer définitivement ce message et ses fichiers ?')) return;
        b.disabled = true;
        return _agir(async () => {
          if (m.fichiers.length) { const { error } = await _espace().remove(m.fichiers.map(f => f.chemin)); if (error) throw error; }
          await window.SB.supprimer('messages', m.id);
          E.ouvert = ''; E.info = 'Message supprimé.';
        });
    }
  }

  function monter(contexte) {
    ctx = contexte;
    document.addEventListener('click', _clic);
    $('section-contact').addEventListener('change', e => {
      if (e.target.type !== 'file') return;
      const l = [...e.target.files];
      e.target.value = '';
      _joindre(l);
    });
    charger().then(ctx.change);
  }

  return { monter, afficher, charger, aTraiter, reponsesNonLues, rendre: _rendre };
})();

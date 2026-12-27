/**
 * scanner.js — Lecture d'une étiquette QR avec l'appareil photo, dans l'application.
 * Lecture par js/vendor/jsqr-1.4.0.js (licence Apache 2.0) : fonctionne sur iPhone et Android.
 */
const Scanner = (() => {
  'use strict';
  let lib = null;

  function _charger() {
    lib ||= new Promise((ok, ko) => {
      const s = document.createElement('script');
      s.src = '../js/vendor/jsqr-1.4.0.js';
      s.onload = ok;
      s.onerror = () => { lib = null; ko(new Error('lecteur introuvable')); };
      document.head.append(s);
    });
    return lib;
  }

  const _raison = err => err.name === 'NotAllowedError' ? 'L\'appareil photo est bloqué pour ce site. Autorisez-le dans les réglages du navigateur, puis réessayez.'
    : ['NotFoundError', 'OverconstrainedError'].includes(err.name) ? 'Aucun appareil photo trouvé.' : 'L\'appareil photo n\'a pas pu s\'ouvrir. Fermez les autres applications qui l\'utilisent, puis réessayez.';

  /**
   * Ouvre l'appareil photo. `accepter(texte)` rend la valeur attendue, ou null si ce n'est pas la bonne étiquette.
   * Rend cette valeur, ou null si la personne ferme.
   */
  function lire(accepter) {
    const d = document.createElement('dialog');
    d.className = 'scanner';
    d.innerHTML = '<header><h2>Scanner une étiquette</h2><button type="button" class="fiche-fermer" aria-label="Fermer">✕</button></header><div><video playsinline muted></video><i></i></div><p role="status">Ouverture de l\'appareil photo…</p>';
    document.body.append(d);
    d.showModal();
    const video = d.querySelector('video'), message = d.querySelector('p'), toile = document.createElement('canvas'), g = toile.getContext('2d', { willReadFrequently: true });
    let flux = null, fini = false;

    return new Promise(resoudre => {
      const finir = valeur => { if (fini) return; fini = true; flux?.getTracks().forEach(t => t.stop()); d.remove(); resoudre(valeur); };
      d.addEventListener('close', () => finir(null));
      d.querySelector('button').addEventListener('click', () => finir(null));

      const analyser = () => {
        if (fini) return;
        if (video.readyState >= 2 && video.videoWidth) {
          const e = Math.min(1, 640 / Math.max(video.videoWidth, video.videoHeight));
          toile.width = Math.round(video.videoWidth * e); toile.height = Math.round(video.videoHeight * e);
          g.drawImage(video, 0, 0, toile.width, toile.height);
          const code = window.jsQR(g.getImageData(0, 0, toile.width, toile.height).data, toile.width, toile.height, { inversionAttempts: 'dontInvert' });
          if (code?.data) {
            const valeur = accepter(code.data);
            if (valeur) { navigator.vibrate?.(60); return finir(valeur); }
            message.textContent = 'Ce code n\'est pas une étiquette de zone.';
          }
        }
        setTimeout(analyser, 120);
      };

      (async () => {
        try {
          if (!navigator.mediaDevices?.getUserMedia) throw new Error('non disponible');
          [flux] = await Promise.all([navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1280 } } }), _charger()]);
          if (fini) return flux.getTracks().forEach(t => t.stop());
          video.srcObject = flux;
          await video.play();
          message.textContent = 'Placez le QR code dans le cadre.';
          analyser();
        } catch (err) { console.error('[Scanner]', err); if (!fini) message.textContent = _raison(err); }
      })();
    });
  }

  return { lire };
})();

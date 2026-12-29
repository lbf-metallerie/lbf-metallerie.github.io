/**
 * soudure.js — Préparer → Soudure : résistance de 10 mm de cordon d'angle selon la gorge. Formule : calculs-outils.js.
 */
const Soudure = (() => {
  'use strict';
  let pret = false;

  /** Construit l'outil dans son panneau, à la première ouverture. */
  function ouvrir(racine) {
    if (pret) return;
    pret = true;
    racine.innerHTML = `<h2 class="titre">Résistance d'un cordon d'angle</h2>
<section class="carte haut"><div><span class="lab">Acier</span><div class="seg" id="so-acier" role="group" aria-label="Acier"></div></div>
<label><span class="lab">Tôle la plus fine (mm)</span><input id="so-ep" type="number" inputmode="decimal" min="1" value="8"></label></section>
<div class="deux"><section class="carte" style="padding:0;overflow:hidden"><table><thead><tr><th>Gorge</th><th>Côté du cordon</th><th>Pour 10 mm de cordon</th></tr></thead><tbody id="so-t" aria-live="polite"></tbody></table></section>
<section class="carte" id="so-coupe"></section></div>
<p class="aide">Multiplier par la longueur utile : 10 cm de cordon valent 10 fois la valeur. Ne pas compter les deux bouts du cordon (une fois la gorge de chaque côté). Deux cordons identiques : doubler.</p>
<p class="aide">Formule simplifiée de l'Eurocode 3, sécurité comprise, effort constant. Levage, choc, vibrations ou structure de bâtiment : passer par le bureau d'études.</p>`;
const $=i=>document.getElementById('so-'+i),nb=(x,d=1)=>x.toLocaleString('fr-FR',{minimumFractionDigits:d,maximumFractionDigits:d});
const AC=CalculsOutils.ACIERS;let ac='S235';
function rendre(){const e=parseFloat($('ep').value)||0,g=CalculsOutils.gorges(e);
$('acier').innerHTML=Object.keys(AC).map(k=>`<button data-ac="${k}" aria-pressed="${k===ac}">${k}</button>`).join('');
$('t').innerHTML=[3,4,5,6,7,8,10,12].map(a=>{const kn=CalculsOutils.cordon(ac,a),oui=g&&a>=g[0]&&a<=g[1];return `<tr class="${oui?'oui':''}"><td>a ${a}${oui?`<small>adapté à ${String(e).replace('.',',')} mm</small>`:''}</td><td>${nb(a*Math.SQRT2)} mm</td><td class="r">${nb(kn)} kN<div class="aide" style="font-weight:normal">environ ${Math.floor(kn*101.97/10)*10} kg</div></td></tr>`}).join('');
$('coupe').innerHTML=`<svg viewBox="0 0 260 200" role="img" aria-label="Coupe d'un cordon d'angle"><rect x="10" y="130" width="240" height="44" fill="#cfd5dc" stroke="#3a4350" stroke-width="3"/><rect x="40" y="10" width="44" height="120" fill="#cfd5dc" stroke="#3a4350" stroke-width="3"/><path d="M84,130h84L84,46Z" fill="#d22323"/><path d="M84,130l42,-42" stroke="#fff" stroke-width="4"/><path d="M126,88l26,-26" stroke="#222" stroke-width="2"/><text x="156" y="60" fill="#222">gorge a</text><path d="M84,186h84M84,180v12M168,180v12" stroke="#222" stroke-width="2"/><text x="176" y="192" fill="#222">côté</text></svg><p class="aide" style="margin-top:8px">${e>0&&e<4?'Tôle de moins de 4 mm : ces valeurs ne s\'appliquent pas.':'En vert : les gorges adaptées à la tôle la plus fine.'}</p>`}
racine.addEventListener('click',e=>{const b=e.target.closest('[data-ac]');if(b){ac=b.dataset.ac;rendre();racine.querySelector(`[data-ac=${ac}]`).focus()}});$('ep').addEventListener('input',rendre);rendre();
  }

  return { ouvrir };
})();

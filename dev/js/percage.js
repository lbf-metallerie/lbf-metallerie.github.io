/**
 * percage.js — Préparer → Perçage : forets, trous de passage, clés et vitesses. Tableaux : calculs-outils.js.
 */
const Percage = (() => {
  'use strict';
  let pret = false;

  /** Construit l'outil dans son panneau, à la première ouverture. */
  function ouvrir(racine) {
    if (pret) return;
    pret = true;
    racine.innerHTML = `<section class="carte"><div class="seg" id="pt-types" role="group" aria-label="Filetage"></div><div id="pt-tailles" role="group" aria-label="Diamètre"></div></section>
<div id="pt-res" aria-live="polite"></div>
<section class="carte"><h2>Vitesse de rotation, forets et tarauds HSS</h2><div class="seg" id="pt-mat" role="group" aria-label="Matière" style="margin-top:8px"></div><div class="vit" id="pt-vit"></div><p class="aide" style="margin-top:8px">Repères avec lubrification. Baisser si ça chauffe ou si ça broute.</p></section>
<details class="carte"><summary>Voir tout le tableau</summary><div class="scroll" id="pt-tab"></div></details>
<section class="carte"><h2>À retenir</h2><p>Dans l'acier, tarauder au moins sur une longueur égale au diamètre de la vis. Dans l'alu, compter le double.</p><p style="margin-top:6px">Trou borgne : percer plus profond que le filet utile, d'environ cinq fois le pas.</p><p style="margin-top:6px">Pièce à galvaniser : tarauder après la galva, le zinc bouche les filets.</p></section>`;
const $=i=>document.getElementById('pt-'+i),n=x=>String(x).replace('.',',');
const {METRIQUE:M,FIN:F,GAZ:G,VITESSES:V,tours}=CalculsOutils;
const T={m:['Pas normal',M,5],f:['Pas fin',F,2],g:['Gaz',G,3]};let t='m',i=5,m='acier';
function coupe(tar,o){const w=tar?56:70,x=100-w/2,D=tar?68:w;return `<svg viewBox="0 0 200 170" role="img" aria-label="${tar?'Trou à tarauder':'Trou de passage'} en coupe"><path d="M10,30H190V130H10Z" fill="#cfd5dc" stroke="#3a4350" stroke-width="3"/><path d="M${100-D/2},28H${100+D/2}V132H${100-D/2}Z" fill="#fff"/>${tar?`<path d="M${x-6},30${Array.from({length:10},(_,k)=>`l6,5l-6,5`).join('')}L10,130V30ZM${x+w+6},30${Array.from({length:10},()=>`l-6,5l6,5`).join('')}L190,130V30Z" fill="#cfd5dc" stroke="#3a4350" stroke-width="2"/>`:`<path d="M${x},30V130M${x+w},30V130" stroke="#3a4350" stroke-width="3"/><path d="M75,6H125V150H75Z" fill="#8f99a6" stroke="#3a4350" stroke-width="2"/>`}<path d="M${x},148V162M${x+w},148V162M${x},155H${x+w}" stroke="#d22323" stroke-width="3"/></svg>`}
function rendre(){const L=T[t][1],o=L[i];
$('types').innerHTML=Object.entries(T).map(([k,x])=>`<button data-t="${k}" aria-pressed="${k===t}">${x[0]}</button>`).join('');
$('tailles').style.gridTemplateColumns=t==='f'?'repeat(auto-fill,minmax(94px,1fr))':'';$('tailles').innerHTML=L.map((x,k)=>`<button data-i="${k}" aria-pressed="${k===i}">${x.nom}</button>`).join('');
$('res').innerHTML=`<div class="deux"><section class="carte"><div><h2>Pour tarauder ${o.nom}</h2><p>Foret de</p><p class="gros rouge">${n(o.f)}</p><p class="aide">Pas de ${n(o.pas)} mm</p></div>${coupe(1,o)}</section>
<section class="carte"><div><h2>Pour laisser passer ${o.nom}</h2><p>${o.p?'Foret de':'Diamètre extérieur'}</p><p class="gros rouge">${n(o.p||o.d)}</p><p class="aide">${!o.p?'Percer un peu plus grand selon le montage.':o.c&&o.c!==o.p?`En charpente : ${n(o.c)} mm`:o.c?'Même diamètre en charpente':'Jeu moyen'}</p></div>${coupe(0,o)}</section></div>
${o.cle?`<div class="trois"><section class="carte"><h2>Clé, tête hexagonale</h2><p class="val">${n(o.cle)}</p></section><section class="carte"><h2>Clé Allen (vis CHC)</h2><p class="val">${n(o.six)}</p></section><section class="carte"><h2>Clé, boulon HR</h2><p class="val">${o.hr||'—'}</p></section></div>`:'<div style="height:12px"></div>'}`;
$('mat').innerHTML=Object.entries(V).map(([k,x])=>`<button data-m="${k}" aria-pressed="${k===m}">${x[0]}</button>`).join('');
const v=V[m],b=(l,x)=>`<div><p class="aide">${l}</p><p class="val">${x} <span style="font-size:14px;font-weight:normal">tr/min</span></p></div>`;$('vit').innerHTML=b(`Foret ${n(o.f)}`,tours(v[1],o.f))+(o.p?b(`Foret ${n(o.p)}`,tours(v[1],o.p)):'')+b('Taraud machine',tours(v[2],o.d));
$('tab').innerHTML=`<table><thead><tr><th>Filetage</th><th>Pas</th><th>Avant taraudage</th>${t==='g'?'<th>Diamètre extérieur</th>':'<th>Passage</th><th>Clé</th>'}</tr></thead><tbody>${L.map((x,k)=>`<tr class="${k===i?'oui':''}"><td>${x.nom}</td><td>${n(x.pas)}</td><td>${n(x.f)}</td>${x.p?`<td>${n(x.p)}</td><td>${n(x.cle)}</td>`:`<td>${n(x.d)}</td>`}</tr>`).join('')}</tbody></table>`}
racine.addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;const [k,x]=Object.entries(b.dataset)[0];if(k==='t'){t=x;i=T[t][2]}else if(k==='i')i=+x;else m=x;rendre();racine.querySelector(`[data-${k}="${x}"]`).focus({preventScroll:true})});rendre();
  }

  return { ouvrir };
})();

/**
 * calculs-outils.js — Tableaux et formules des outils Galva, Soudure et Perçage (sans affichage).
 */
(function (racine) {
  'use strict';

  /* ── Galva : [rond ou carré jusqu'à, rectangle jusqu'à (grand côté, petit côté), diamètre pour [1, 2, 4] trous] ──
     Guide ZINQ « Tout sur la galvanisation à chaud », 19/09/2024, page 27 ; mêmes valeurs chez France Galva jusqu'à 200. */
  const GALVA = [[15,20,10,[8,0,0]],[20,30,15,[10,0,0]],[30,40,20,[12,10,0]],[40,50,30,[14,12,0]],[50,60,40,[16,12,10]],[60,80,40,[20,12,10]],[80,100,60,[20,16,12]],[100,120,80,[25,20,12]],[120,160,80,[30,25,20]],[160,200,120,[40,25,20]],[200,260,140,[50,30,25]],[250,0,0,[60,38,30]],[300,0,0,[75,45,35]],[350,0,0,[85,50,40]],[400,0,0,[100,60,50]]];

  /** Ligne du tableau pour un profil, undefined s'il est trop grand ou sans dimension. */
  function galva(forme, a, b) {
    if (forme !== 'rect') return a > 0 ? GALVA.find(t => a <= t[0]) : undefined;
    const grand = Math.max(a, b), petit = Math.min(a, b);
    return petit > 0 ? GALVA.find(t => grand <= t[1] && petit <= t[2]) : undefined;
  }

  /* ── Soudure (Eurocode 3, partie 1-8, méthode simplifiée) : [fu en N/mm², βw] ── */
  const ACIERS = { S235: [360, 0.8], S275: [430, 0.85], S355: [490, 0.9] };

  /** Résistance de 10 mm de cordon d'angle de gorge a (mm), en kN, arrondie vers le bas au dixième. */
  function cordon(acier, a) {
    const [fu, b] = ACIERS[acier];
    return Math.floor(a * 10 * fu / (Math.sqrt(3) * b * 1.25) / 100) / 10;
  }

  /** Gorges [mini, maxi] adaptées à la tôle la plus fine ; null sous 4 mm, hors du domaine de la formule. */
  function gorges(ep) {
    if (!(ep >= 4)) return null;
    const mini = Math.max(3, Math.ceil(0.5 * ep));
    return [mini, Math.max(mini, Math.ceil(0.7 * ep))];
  }

  /* ── Perçage et taraudage ── */
  // nom, d, pas, foret, passage (ISO 273 moyen), passage charpente (EN 1090-2), clé hexagonale ISO, clé vis à six pans creux, clé boulon HR
  const METRIQUE = [[3,.5,2.5,3.4,0,5.5,2.5,0],[4,.7,3.3,4.5,0,7,3,0],[5,.8,4.2,5.5,0,8,4,0],[6,1,5,6.6,0,10,5,0],[8,1.25,6.8,9,0,13,6,0],[10,1.5,8.5,11,0,16,8,0],[12,1.75,10.2,13.5,13,18,10,22],[14,2,12,15.5,15,21,12,0],[16,2,14,17.5,18,24,14,27],[18,2.5,15.5,20,20,27,14,0],[20,2.5,17.5,22,22,30,17,32],[22,2.5,19.5,24,24,34,17,36],[24,3,21,26,26,36,19,41],[27,3,24,30,30,41,19,46],[30,3.5,26.5,33,33,46,22,50]].map(a=>({nom:'M'+a[0],d:a[0],pas:a[1],f:a[2],p:a[3],c:a[4],cle:a[5],six:a[6],hr:a[7]}));
  const FIN = [[8,1,7],[10,1,9],[10,1.25,8.8],[12,1.25,10.8],[12,1.5,10.5],[14,1.5,12.5],[16,1.5,14.5],[18,1.5,16.5],[20,1.5,18.5],[22,1.5,20.5],[24,2,22],[27,2,25],[30,2,28]].map(([d,pas,f])=>({...METRIQUE.find(m=>m.d===d),nom:`M${d}×${String(pas).replace('.', ',')}`,pas,f}));
  const GAZ = [['1/8',9.73,.907,8.8],['1/4',13.16,1.337,11.8],['3/8',16.66,1.337,15.25],['1/2',20.96,1.814,19],['3/4',26.44,1.814,24.5],['1',33.25,2.309,30.75]].map(([t,d,pas,f])=>({nom:'G '+t,d,pas,f}));
  // matière : nom, vitesse de coupe du foret HSS puis du taraud (m/min)
  const VITESSES = {acier:['Acier S235',25,8],s355:['Acier S355',20,6],inox:['Inox',10,3],alu:['Alu',60,15]};

  /** Vitesse de rotation (tr/min), arrondie vers le bas, 3000 au plus. */
  function tours(vitesse, d) {
    const x = 1000 * vitesse / (Math.PI * d), pas = x >= 1000 ? 100 : x >= 200 ? 50 : 10;
    return Math.min(3000, Math.floor(x / pas) * pas);
  }

  const api = { GALVA, galva, ACIERS, cordon, gorges, METRIQUE, FIN, GAZ, VITESSES, tours };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else racine.CalculsOutils = api;
})(typeof window !== 'undefined' ? window : globalThis);

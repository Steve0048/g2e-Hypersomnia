// Game2Earn : jouer à Hypersomnia au doigt (téléphone, tablette) et à la manette.
//
// Tactile, sur le modèle des tirs vus de dessus mobiles (Tacticool, Counter-Strike 2D) : deux joysticks.
//   - À gauche, se déplacer. Le joystick naît sous le pouce ; poussé à peine, on marche en silence ; à fond, on sprinte.
//   - À droite, viser. La direction du joystick est celle de l'arme, et plus on le pousse, plus on voit loin. Le tir part
//     tout seul dès qu'un ennemi visible est dans la ligne de tir (réglable : au bord du joystick, ou au bouton).
//   - Le bouton de tir et les grenades se visent aussi : on appuie, on glisse pour viser, on relâche.
//   - Autour : esquive, recharger, changer d'arme. Les autres boutons n'apparaissent que quand ils servent (acheter,
//     bombe, grenades, interagir, sorts).
//   - « Commandes » (en haut) : tir, aide à la visée, vibrations, taille et place des boutons, gardés sur l'appareil.
// Manette (disposition standard) : stick gauche déplacement (clic : sprint), stick droit visée, gâchettes tir et tir
// secondaire, A esquive, X recharger, B interagir, Y arme, RB acheter, LB bombe, Start pause, Select scores.
//
// Le moteur (correctifs 0008 et 0009) : _g2e_touche(numero, appuyee), _g2e_viser_vers(x, y, active, aide),
// _g2e_commandes() (ce qui est utile maintenant), _g2e_en_jeu() (en pleine partie, ou dans un menu).

var G2E_TOUCHES = { haut: 0, gauche: 1, bas: 2, droite: 3, tir: 4, tir2: 5, recharger: 6, esquive: 7, interagir: 8, arme: 9, acheter: 10, bombe: 11, pause: 12, sprint: 13, scores: 14,
  arme1: 15, arme2: 16, grenade: 18, ped: 19, flash: 20, interf: 21, couteau: 22, couteaux: 23, sort1: 24, sort2: 25, sort3: 26,
  lacher: 27, ranger: 28, laser: 29, silence: 30 };

var g2e_tactile = {
  module: null,
  enJeu: false,
  // Une touche n'est envoyée qu'à son changement ; chaque source (doigt, bouton, manette) tient ses propres touches.
  tenues: {},
  ecranTactile: false,
};

function g2e_dit(fr, en) {
  return typeof g2e_etat !== "undefined" && g2e_etat.langue === "en" ? en : fr;
}

function g2e_touche(nom, source, appuyee) {
  var m = g2e_tactile.module;
  if (!m || typeof m._g2e_touche !== "function") return;
  var sources = g2e_tactile.tenues[nom] || (g2e_tactile.tenues[nom] = {});
  var avant = Object.keys(sources).length > 0;
  if (appuyee) sources[source] = true;
  else delete sources[source];
  var apres = Object.keys(sources).length > 0;
  if (avant !== apres) m._g2e_touche(G2E_TOUCHES[nom], apres ? 1 : 0);
}

function g2e_tout_relacher(prefixe) {
  Object.keys(g2e_tactile.tenues).forEach(function (nom) {
    Object.keys(g2e_tactile.tenues[nom]).forEach(function (source) {
      if (!prefixe || source.indexOf(prefixe) === 0) g2e_touche(nom, source, false);
    });
  });
}

// Le tutoriel demande aussi des gestes rares (deux armes, laser, lâcher, ranger) : le bouton « + » de la barre les ouvre.
function g2e_tutoriel() {
  return typeof g2e_etat !== "undefined" && g2e_etat.contexte === "entrainement" && !g2e_etat.bots;
}

function g2e_viser_vers(x, y, active, aide) {
  var m = g2e_tactile.module;
  if (m && typeof m._g2e_viser_vers === "function") m._g2e_viser_vers(x, y, active ? 1 : 0, aide);
}

// Une vibration courte, si l'appareil et le joueur le veulent (pas de vibration sur iPhone).
function g2e_vibrer(ms) {
  if (g2e_tactile.reglages && !g2e_tactile.reglages.vibrer) return;
  try { if (navigator.vibrate) navigator.vibrate(ms); } catch (_) {}
}

// --- Les réglages du joueur, gardés sur cet appareil --------------------------------------------------------------------

var G2E_REGLAGES_CLE = "g2e-hypersomnia-commandes-2";
var G2E_REGLAGES_DEFAUT = { boutons: {}, joystick: 1, opacite: 1, aide: 0.6, tir: "auto", vibrer: true, musique: true, vu: 0 };

function g2e_lire_reglages() {
  var r = Object.assign({}, G2E_REGLAGES_DEFAUT, { boutons: {} });
  try {
    var garde = JSON.parse(localStorage.getItem(G2E_REGLAGES_CLE) || "null");
    if (garde && typeof garde === "object") {
      var borne = function (v, min, max, defaut) { return typeof v === "number" && isFinite(v) ? Math.min(max, Math.max(min, v)) : defaut; };
      r.boutons = garde.boutons && typeof garde.boutons === "object" ? garde.boutons : {};
      r.joystick = borne(garde.joystick, 0.7, 1.5, 1);
      r.opacite = borne(garde.opacite, 0.3, 1, 1);
      r.aide = borne(garde.aide, 0, 1, 0.6);
      r.tir = ["auto", "bord", "bouton"].indexOf(garde.tir) >= 0 ? garde.tir : "auto";
      r.vibrer = garde.vibrer !== false;
      r.musique = garde.musique !== false;
      r.vu = borne(garde.vu, 0, 99, 0);
    }
  } catch (_) {}
  return r;
}

function g2e_garder_reglages(r) {
  try { localStorage.setItem(G2E_REGLAGES_CLE, JSON.stringify(r)); } catch (_) {}
}

// --- L'interface tactile --------------------------------------------------------------------------------------------------

var G2E_ICONES = {
  tir: '<path d="M12 3v4M12 17v4M3 12h4M17 12h4"/><circle cx="12" cy="12" r="5.5"/><circle cx="12" cy="12" r="1.2" fill="currentColor"/>',
  lame: '<path d="M14.5 9.5 20 4M4 20l3.2-1 9.3-9.3a2 2 0 0 0-2.8-2.8L4.6 16.6 4 20Z"/>',
  lancer: '<circle cx="16.5" cy="8" r="3.5"/><path d="M4 20c1.6-5.6 4.6-9 8.8-10.2M4 20l4-.6M4 20l.2-4"/>',
  poser: '<rect x="5" y="9" width="14" height="10" rx="2"/><path d="M9 9V6.5a3 3 0 0 1 6 0V9M9 14h2M13 14h2"/>',
  suivant: '<path d="M3 12s3.2-5.5 8.5-5.5c2.2 0 4 .9 5.4 2M3 12s3.2 5.5 8.5 5.5c2.2 0 4-.9 5.4-2"/><circle cx="11" cy="12" r="2.2"/><path d="m17.5 8.8 3.2 3.2-3.2 3.2"/>',
  tir2: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="3"/><path d="M12 3.5v3M12 17.5v3"/>',
  recharger: '<path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3"/><path d="M19.8 3.6v4h-4"/>',
  esquive: '<path d="m5 6 6 6-6 6M12.5 6l6 6-6 6"/>',
  interagir: '<path d="M8 12.5V5.8a1.5 1.5 0 0 1 3 0V11m0-1.2a1.5 1.5 0 0 1 3 0V11m0-.3a1.5 1.5 0 0 1 3 0v4.1a6 6 0 0 1-6 6h-.6a6 6 0 0 1-5-2.7l-1.9-2.9a1.5 1.5 0 0 1 2.4-1.7L8 15"/>',
  arme: '<path d="M7 7h11l-2.6-2.6M17 17H6l2.6 2.6"/>',
  acheter: '<path d="M6 8h12l-1 12H7L6 8Z"/><path d="M9 8V7a3 3 0 0 1 6 0v1"/>',
  bombe: '<circle cx="10.5" cy="14" r="6"/><path d="m14.8 9.6 2-2M16 6.8l1.4-1.4M19.6 4.4l-.9.9M20.4 7.6h-1.2M16.4 3.6v1.2"/>',
  gren: '<circle cx="12" cy="14.5" r="5.8"/><path d="M10 8.8V6h4v2.8M14 6.6h3l1.6 3"/>',
  flash: '<path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M5.6 18.4l2.1-2.1M16.3 7.7l2.1-2.1"/><circle cx="12" cy="12" r="3.2" fill="currentColor"/>',
  ped: '<path d="M13 3 6 13h5l-1 8 7-10h-5l1-8Z"/>',
  interf: '<path d="M4 12c1.5-5 3-5 4 0s2.5 5 4 0 2.5-5 4 0 2.5 5 4 0"/>',
  couteau: '<path d="M5 19 16.5 7.5c1.2-1.2 2.4-2 3.5-2.5-.5 1.1-1.3 2.3-2.5 3.5L6 20M5 16l3 3"/>',
  sort: '<path d="m12 3 1.9 5.6L19.5 10l-5.6 1.9L12 17.5l-1.9-5.6L4.5 10l5.6-1.4L12 3ZM18.5 16v4M16.5 18h4"/>',
};

function g2e_icone(nom) {
  return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + G2E_ICONES[nom] + "</svg>";
}

// Les boutons : [identifiant, touche du moteur, icône, français, anglais, genre].
//   genre « vise » : on vise en glissant le doigt sur le bouton ; « serie » : rangés sans trou, seulement s'ils servent.
var G2E_BOUTONS = [
  ["tir", "tir", "tir", "Tirer", "Fire", "vise"],
  ["tir2", "tir2", "tir2", "Tir secondaire", "Alt fire", ""],
  ["recharger", "recharger", "recharger", "Recharger", "Reload", ""],
  ["arme", "arme", "arme", "Changer d'arme", "Switch weapon", ""],
  ["esquive", "esquive", "esquive", "Esquive", "Dash", ""],
  ["interagir", "interagir", "interagir", "Utiliser", "Use", ""],
  ["acheter", "acheter", "acheter", "Acheter", "Buy", ""],
  ["bombe", "bombe", "bombe", "Bombe", "Bomb", ""],
  ["gren", "grenade", "gren", "Grenade", "Grenade", "vise serie"],
  ["flash", "flash", "flash", "Grenade aveuglante", "Flashbang", "vise serie"],
  ["ped", "ped", "ped", "Grenade électrique", "PED grenade", "vise serie"],
  ["interf", "interf", "interf", "Grenade d'interférence", "Interference grenade", "vise serie"],
  ["couteau", "couteau", "couteau", "Lancer un couteau", "Throw a knife", "vise serie"],
  ["sort1", "sort1", "sort", "Sort 1", "Spell 1", "serie"],
  ["sort2", "sort2", "sort", "Sort 2", "Spell 2", "serie"],
  ["sort3", "sort3", "sort", "Sort 3", "Spell 3", "serie"],
];

function g2e_style() {
  var s = document.createElement("style");
  // Pas de flou ni d'ombre animée : sur un téléphone, ils coûteraient des images par seconde au jeu.
  s.textContent = [
    "#g2e-tactile{position:fixed;inset:0;z-index:5;touch-action:none;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none;display:none;--op:1;font-family:system-ui,sans-serif}",
    "#g2e-tactile.actif,#g2e-tactile.edition{display:block}",
    "#g2e-tactile.regarde .g2e-joy{visibility:hidden}",
    // Le tableau des scores est ouvert (doigt posé sur le score) : les boutons s'effacent devant lui.
    "body.g2e-tableau #g2e-tactile{opacity:.12}",
    "body.g2e-bilan #g2e-tactile{visibility:hidden}",
    "#g2e-tactile.regarde .g2e-b.tir{background:rgba(24,34,60,.82);border-color:rgba(170,195,255,.5)}",
    ".g2e-joy{position:absolute;border-radius:50%;pointer-events:none;opacity:calc(var(--op)*.55);transition:opacity .15s;will-change:transform;",
    "background:radial-gradient(circle,rgba(150,190,255,.05) 0,rgba(150,190,255,.12) 68%,rgba(150,190,255,.02) 71%);border:2px solid rgba(200,220,255,.3)}",
    ".g2e-joy.vu{opacity:var(--op)}",
    ".g2e-joy i{position:absolute;left:50%;top:50%;width:44%;height:44%;margin:-22% 0 0 -22%;border-radius:50%;will-change:transform;",
    "background:radial-gradient(circle at 50% 35%,rgba(255,255,255,.75),rgba(170,195,235,.5));border:1px solid rgba(255,255,255,.8);box-shadow:0 3px 10px rgba(0,0,0,.45)}",
    ".g2e-joy.sprint{border-color:rgba(255,196,92,.95)}",
    ".g2e-joy.silence{border-style:dashed}",
    ".g2e-joy.visee{border-color:rgba(255,130,120,.45);background:radial-gradient(circle,rgba(255,90,80,.04) 0,rgba(255,90,80,.13) 68%,rgba(255,90,80,.02) 71%)}",
    ".g2e-joy.visee.cible{border-color:#ff4d43;background:radial-gradient(circle,rgba(255,60,50,.1) 0,rgba(255,60,50,.34) 68%,rgba(255,60,50,.04) 71%)}",
    ".g2e-joy.visee.cible i{background:radial-gradient(circle at 50% 35%,#ffd0cb,#ff5a50)}",
    ".g2e-joy b{position:absolute;left:50%;top:-26px;transform:translateX(-50%);white-space:nowrap;font-size:12px;font-weight:600;color:#fff;text-shadow:0 1px 3px #000;opacity:0;transition:opacity .3s}",
    "#g2e-tactile.debut .g2e-joy b{opacity:1}",
    "#g2e-tactile button{position:absolute;display:flex;align-items:center;justify-content:center;padding:0;margin:0;border-radius:50%;color:#f4f8ff;opacity:var(--op);",
    "background:linear-gradient(180deg,rgba(44,58,84,.72),rgba(14,20,34,.78));border:1.5px solid rgba(190,212,255,.38);box-shadow:inset 0 1px 0 rgba(255,255,255,.18),0 2px 6px rgba(0,0,0,.4);",
    "touch-action:none;outline:none;-webkit-tap-highlight-color:transparent;transition:transform .07s}",
    "#g2e-tactile button svg{width:52%;height:52%;pointer-events:none}",
    "#g2e-tactile button.appui{transform:scale(.9);background:linear-gradient(180deg,rgba(120,150,210,.85),rgba(60,84,136,.85))}",
    "#g2e-tactile .b-tir{color:#fff;border-color:rgba(255,150,140,.8);background:linear-gradient(180deg,rgba(214,62,52,.82),rgba(120,20,22,.86))}",
    "#g2e-tactile .b-tir.appui{background:linear-gradient(180deg,#ff7a6d,#c22f2a)}",
    "#g2e-tactile .b-interagir{border-color:#7cf5a0;background:linear-gradient(180deg,rgba(38,150,84,.88),rgba(12,78,44,.9))}",
    "#g2e-tactile .b-acheter{border-color:rgba(255,214,120,.8);background:linear-gradient(180deg,rgba(190,134,30,.88),rgba(104,66,8,.9))}",
    "#g2e-tactile .b-bombe{border-color:rgba(255,170,90,.8)}",
    "#g2e-tactile button.absent{display:none}",
    "#g2e-tactile:not(.edition) button.surgit{animation:g2e-surgit .2s ease-out}",
    "@keyframes g2e-surgit{from{transform:scale(.5);opacity:0}to{transform:scale(1);opacity:var(--op)}}",
    // La disposition : tous les boutons, à déplacer, et le panneau des réglages.
    "#g2e-tactile.edition{background:rgba(4,7,14,.55)}",
    "#g2e-tactile.edition~#g2e-barre,body:has(#g2e-tactile.edition) #g2e-barre{visibility:hidden}",
    "#g2e-tactile.edition button{opacity:1;border-style:dashed;display:flex}",
    "#g2e-tactile.edition button.choisi{border-color:#8fd0ff;border-style:solid;box-shadow:0 0 0 3px rgba(143,208,255,.4)}",
    "#g2e-edition{display:none;position:absolute;left:max(14px,env(safe-area-inset-left));top:50%;transform:translateY(-50%);width:min(44vw,372px);max-height:calc(100vh - 20px);overflow:auto;box-sizing:border-box;",
    "padding:14px 16px;border-radius:18px;background:linear-gradient(180deg,#1a2336,#0d1322);border:1px solid rgba(160,190,240,.22);color:#e9f0ff;font-size:13px;line-height:1.35;box-shadow:0 14px 40px rgba(0,0,0,.6);touch-action:pan-y}",
    "#g2e-tactile.edition #g2e-edition{display:block}",
    "#g2e-edition.droite{left:auto;right:max(14px,env(safe-area-inset-right))}",
    "#g2e-edition h2{margin:0 0 10px;font-size:16px;font-weight:700}",
    "#g2e-edition h3{margin:12px 0 6px;font-size:12px;font-weight:600;color:#9fb3d6}",
    "#g2e-edition p{margin:4px 0 0;color:#9fb3d6;font-size:12px}",
    "#g2e-edition .choix{display:flex;gap:4px;padding:4px;border-radius:12px;background:rgba(0,0,0,.35)}",
    "#g2e-edition .choix a{flex:1;padding:8px 4px;border-radius:9px;text-align:center;font-weight:600;font-size:12px;color:#b9c8e6}",
    "#g2e-edition .choix a.pris{background:linear-gradient(180deg,#4d8dff,#2a5fd6);color:#fff;box-shadow:inset 0 1px 0 rgba(255,255,255,.3)}",
    "#g2e-edition label{display:flex;align-items:center;gap:10px;min-height:34px}",
    "#g2e-edition label span{flex:0 0 46%}",
    "#g2e-edition input[type=range]{flex:1;min-width:0;accent-color:#5b9bff;height:26px}",
    "#g2e-edition input[type=checkbox]{width:20px;height:20px;accent-color:#5b9bff;margin-left:auto}",
    "#g2e-edition .actions{display:flex;gap:8px;margin-top:12px}",
    "#g2e-edition .actions a{flex:1;padding:10px 8px;border-radius:12px;text-align:center;font-weight:700;background:rgba(255,255,255,.1);border:1px solid rgba(255,255,255,.12)}",
    "#g2e-edition .actions .ok{background:linear-gradient(180deg,#4d8dff,#2a5fd6);border-color:rgba(255,255,255,.25)}",
  ].join("");
  document.head.appendChild(s);
}

// L'espace pris par l'encoche et la barre de geste du téléphone.
function g2e_marges() {
  var e = g2e_tactile.sonde;
  if (!e) {
    e = g2e_tactile.sonde = document.createElement("div");
    e.style.cssText = "position:fixed;visibility:hidden;pointer-events:none;padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left)";
    document.body.appendChild(e);
  }
  var c = getComputedStyle(e);
  return { h: parseFloat(c.paddingTop) || 0, d: parseFloat(c.paddingRight) || 0, b: parseFloat(c.paddingBottom) || 0, g: parseFloat(c.paddingLeft) || 0 };
}

// Les places par défaut : le joystick de visée sous le pouce droit, et tout le reste à portée de ce pouce, en arc. Les
// boutons qui n'apparaissent que rarement (acheter, bombe, utiliser) sont du côté du centre, les grenades au-dessus.
function g2e_places_defaut(presents) {
  var L = window.innerWidth;
  var H = window.innerHeight;
  var m = g2e_marges();
  var u = Math.min(1.3, Math.max(0.78, H / 390));
  var p = {};
  var bas = H - m.b;
  var droite = L - Math.max(m.d, 6);
  p.joyVisee = { x: droite - 106 * u, y: bas - 100 * u, r: 52 * u };
  p.joyMarche = { x: Math.max(m.g, 6) + 106 * u, y: bas - 100 * u, r: 52 * u };
  var c = p.joyVisee;
  var autour = function (angle, distance, taille) {
    var a = (angle * Math.PI) / 180;
    return { x: c.x + Math.cos(a) * distance * u, y: c.y - Math.sin(a) * distance * u, t: taille * u };
  };
  p.tir = autour(152, 122, 68);
  p.esquive = autour(108, 114, 54);
  p.arme = autour(67, 112, 50);
  p.recharger = autour(193, 124, 50);
  p.tir2 = autour(130, 172, 46);
  p.interagir = autour(178, 188, 58);
  p.acheter = autour(156, 200, 54);
  p.bombe = autour(141, 226, 48);
  // Grenades, couteau et sorts : ceux que le joueur a, sans trou, sous la barre du haut.
  var serie = G2E_BOUTONS.filter(function (b) { return b[5].indexOf("serie") >= 0 && (!presents || presents[b[0]]); });
  serie.forEach(function (b, i) {
    p[b[0]] = { x: droite - 30 * u - i * 52 * u, y: m.h + 84 * u, t: 46 * u };
  });
  return p;
}

function g2e_creer_interface() {
  g2e_style();
  var reglages = (g2e_tactile.reglages = g2e_lire_reglages());
  var racine = document.createElement("div");
  racine.id = "g2e-tactile";
  racine.innerHTML =
    '<div class="g2e-joy marche"><i></i><b>' + g2e_dit("Se déplacer", "Move") + "</b></div>" +
    '<div class="g2e-joy visee"><i></i><b>' + g2e_dit("Viser", "Aim") + "</b></div>" +
    G2E_BOUTONS.map(function (b) {
      return '<button type="button" data-id="' + b[0] + '" class="b-' + b[0] + '" aria-label="' + g2e_dit(b[3], b[4]) + '">' + g2e_icone(b[2]) + "</button>";
    }).join("") +
    '<div id="g2e-edition"><h2>' + g2e_dit("Commandes", "Controls") + "</h2>" +
    "<h3>" + g2e_dit("Tir", "Fire") + '</h3><div class="choix">' +
    '<a data-tir="auto">' + g2e_dit("Automatique", "Automatic") + '</a><a data-tir="bord">' + g2e_dit("Joystick à fond", "Full stick") + '</a><a data-tir="bouton">' + g2e_dit("Au bouton", "Button") + "</a></div>" +
    '<p data-explique></p>' +
    '<label><span>' + g2e_dit("Aide à la visée", "Aim assist") + '</span><input type="range" data-reglage="aide" min="0" max="1" step="0.05"></label>' +
    '<label><span>' + g2e_dit("Taille des joysticks", "Stick size") + '</span><input type="range" data-reglage="joystick" min="0.7" max="1.5" step="0.05"></label>' +
    '<label><span>' + g2e_dit("Opacité", "Opacity") + '</span><input type="range" data-reglage="opacite" min="0.3" max="1" step="0.05"></label>' +
    '<label><span>' + g2e_dit("Vibrations", "Vibration") + '</span><input type="checkbox" data-reglage="vibrer"></label>' +
    '<label><span>' + g2e_dit("Musique", "Music") + '</span><input type="checkbox" data-reglage="musique"></label>' +
    "<h3>" + g2e_dit("Boutons", "Buttons") + "</h3><p>" + g2e_dit("Glisse un bouton pour le déplacer. Touche-le pour régler sa taille.", "Drag a button to move it. Tap it to change its size.") + "</p>" +
    '<label><span>' + g2e_dit("Taille du bouton", "Button size") + '</span><input type="range" data-reglage="taille" min="0.6" max="1.8" step="0.05"></label>' +
    '<p data-fluide></p><div class="actions"><a data-action="defaut">' + g2e_dit("Par défaut", "Reset") + '</a><a data-action="fini" class="ok">' + g2e_dit("Terminé", "Done") + "</a></div></div>";
  document.body.appendChild(racine);

  var q = function (s) { return racine.querySelector(s); };
  var els = {};
  G2E_BOUTONS.forEach(function (b) { els[b[0]] = q('[data-id="' + b[0] + '"]'); });
  var touche = {};
  var genre = {};
  G2E_BOUTONS.forEach(function (b) { touche[b[0]] = b[1]; genre[b[0]] = b[5]; });
  var panneau = q("#g2e-edition");
  var marche = { el: q(".marche"), tete: q(".marche i"), x: 0, y: 0, r: 52, doigt: null };
  var visee = { el: q(".visee"), tete: q(".visee i"), x: 0, y: 0, r: 52, doigt: null, dx: 0, dy: 0, bouton: null };
  var choisi = null;
  var presents = null;
  var bits = 0;
  var doigts = {};

  // --- Places ---

  function poserJoy(j, x, y) {
    j.x = x;
    j.y = y;
    j.el.style.left = x - j.r + "px";
    j.el.style.top = y - j.r + "px";
  }

  function placer() {
    var L = window.innerWidth;
    var H = window.innerHeight;
    var edition = racine.classList.contains("edition");
    var d = g2e_places_defaut(edition ? null : presents);
    [[marche, d.joyMarche], [visee, d.joyVisee]].forEach(function (x) {
      var j = x[0];
      j.repos = x[1];
      j.r = x[1].r * reglages.joystick;
      j.el.style.width = j.el.style.height = j.r * 2 + "px";
      if (j.doigt === null) poserJoy(j, j.repos.x, j.repos.y);
    });
    G2E_BOUTONS.forEach(function (b) {
      var e = els[b[0]];
      var place = d[b[0]];
      if (!place) return;
      var o = reglages.boutons[b[0]] || {};
      var t = Math.round(place.t * (o.s || 1));
      // Toujours entier à l'écran, même après une rotation ou sur un autre appareil.
      var x = Math.min(Math.max(o.x != null ? o.x * L : place.x, t / 2 + 2), L - t / 2 - 2);
      var y = Math.min(Math.max(o.y != null ? o.y * H : place.y, t / 2 + 2), H - t / 2 - 2);
      e.style.width = e.style.height = t + "px";
      e.style.left = Math.round(x - t / 2) + "px";
      e.style.top = Math.round(y - t / 2) + "px";
    });
    racine.style.setProperty("--op", String(reglages.opacite));
  }

  function montrerReglages() {
    ["aide", "joystick", "opacite"].forEach(function (c) { q('[data-reglage="' + c + '"]').value = reglages[c]; });
    q('[data-reglage="vibrer"]').checked = reglages.vibrer;
    q('[data-reglage="musique"]').checked = reglages.musique;
    g2e_musique.voulue = reglages.musique;
    g2e_musique_regler();
    var o = choisi && reglages.boutons[choisi.getAttribute("data-id")];
    q('[data-reglage="taille"]').value = (o && o.s) || 1;
    q('[data-reglage="taille"]').disabled = !choisi;
    Array.prototype.forEach.call(racine.querySelectorAll("[data-tir]"), function (a) { a.classList.toggle("pris", a.getAttribute("data-tir") === reglages.tir); });
    var f = g2e_tactile.mesure;
    var u = function (n, d) { return n.toFixed(d || 0).replace(".", g2e_dit(",", ".")); };
    q("[data-fluide]").textContent = f ? g2e_dit("Fluidité", "Smoothness") + g2e_dit(" : ", ": ") + u(f.ips) + g2e_dit(" images par seconde, écran ", " frames per second, screen ") + u(f.ecran) + " Hz, " + g2e_dit("calcul ", "work ") + u(f.travail) + " ms, " + g2e_dit("netteté ", "sharpness ") + u(f.finesse, 2) + g2e_dit(", allègement ", ", lightening ") + f.charge : "";
    q("[data-explique]").textContent = {
      auto: g2e_dit("Vise un ennemi : ton arme tire toute seule.", "Aim at an enemy: your weapon fires by itself."),
      bord: g2e_dit("Pousse le joystick de visée jusqu'au bord pour tirer.", "Push the aim stick all the way to fire."),
      bouton: g2e_dit("Garde le bouton rouge ; glisse dessus pour viser.", "Hold the red button; drag on it to aim."),
    }[reglages.tir];
  }

  placer();
  montrerReglages();
  window.addEventListener("resize", placer);

  // --- Le panneau des réglages (le doigt y agit comme sur une page ordinaire) ---

  panneau.addEventListener("input", function (e) {
    var cle = e.target.getAttribute("data-reglage");
    if (cle === "taille") {
      if (!choisi) return;
      var id = choisi.getAttribute("data-id");
      reglages.boutons[id] = Object.assign({}, reglages.boutons[id], { s: Number(e.target.value) });
    } else if (cle === "vibrer") reglages.vibrer = e.target.checked;
    else if (cle === "musique") {
      reglages.musique = g2e_musique.voulue = e.target.checked;
      g2e_musique_regler();
    }
    else if (cle) reglages[cle] = Number(e.target.value);
    placer();
    g2e_garder_reglages(reglages);
  });
  panneau.addEventListener("click", function (e) {
    var a = e.target.closest ? e.target.closest("a") : null;
    if (!a) return;
    if (a.hasAttribute("data-tir")) reglages.tir = a.getAttribute("data-tir");
    else if (a.getAttribute("data-action") === "defaut") {
      reglages = g2e_tactile.reglages = Object.assign({}, G2E_REGLAGES_DEFAUT, { boutons: {}, vu: reglages.vu });
      choisir(null);
    } else if (a.getAttribute("data-action") === "fini") g2e_tactile.disposition(false);
    placer();
    montrerReglages();
    g2e_garder_reglages(reglages);
  });
  ["touchstart", "touchmove", "touchend"].forEach(function (t) {
    panneau.addEventListener(t, function (e) { e.stopPropagation(); }, { passive: true });
  });

  function choisir(el) {
    if (choisi) choisi.classList.remove("choisi");
    choisi = el;
    if (el) el.classList.add("choisi");
  }

  // Ouvrir ou fermer la disposition des commandes.
  g2e_tactile.disposition = function (ouverte) {
    g2e_tactile.toutLacher();
    racine.classList.toggle("edition", ouverte);
    if (!ouverte) choisir(null);
    placer();
    montrerReglages();
  };

  // --- Se déplacer ---

  function deplacer(x, y) {
    var j = marche;
    var dx = x - j.x;
    var dy = y - j.y;
    var l = Math.hypot(dx, dy);
    // Le joystick suit un pouce qui va trop loin : revenir en arrière répond tout de suite.
    if (l > j.r * 1.35) {
      var k = 1 - (j.r * 1.35) / l;
      poserJoy(j, j.x + dx * k, j.y + dy * k);
      dx = x - j.x;
      dy = y - j.y;
      l = Math.hypot(dx, dy);
    }
    var v = Math.min(l, j.r);
    var ux = l ? dx / l : 0;
    var uy = l ? dy / l : 0;
    j.tete.style.transform = "translate(" + ux * v + "px," + uy * v + "px)";
    var force = v / j.r;
    var actif = force > 0.2;
    // Huit directions : une touche par axe (cos 67,5° pour les diagonales).
    g2e_touche("droite", "joy", actif && ux > 0.383);
    g2e_touche("gauche", "joy", actif && ux < -0.383);
    g2e_touche("bas", "joy", actif && uy > 0.383);
    g2e_touche("haut", "joy", actif && uy < -0.383);
    var sprint = force > 0.94;
    var silence = actif && force < 0.5;
    g2e_touche("sprint", "joy", sprint);
    g2e_touche("silence", "joy", silence);
    j.el.classList.toggle("sprint", sprint);
    j.el.classList.toggle("silence", silence);
    j.dir = actif ? { x: ux, y: uy } : null;
  }

  // --- Viser ---

  // Le déplacement du pouce depuis son point de départ donne la direction de l'arme, et sa force la distance du réticule.
  function viser(x, y) {
    var j = visee;
    var dx = x - j.x0;
    var dy = y - j.y0;
    var l = Math.hypot(dx, dy);
    if (l > j.r * 1.5) {
      var k = 1 - (j.r * 1.5) / l;
      j.x0 += dx * k;
      j.y0 += dy * k;
      if (!j.bouton) poserJoy(j, j.x0, j.y0);
      dx = x - j.x0;
      dy = y - j.y0;
      l = Math.hypot(dx, dy);
    }
    var v = Math.min(l, j.r);
    var force = v / j.r;
    if (!j.bouton) j.tete.style.transform = "translate(" + (l ? (dx / l) * v : 0) + "px," + (l ? (dy / l) * v : 0) + "px)";
    if (force < 0.16) return;
    var f = (force - 0.16) / 0.84;
    j.dx = (dx / l) * f;
    j.dy = (dy / l) * f;
    j.force = force;
    j.vise = true;
  }

  function commencerVisee(doigt, x, y, bouton) {
    var j = visee;
    j.doigt = doigt;
    j.x0 = x;
    j.y0 = y;
    j.bouton = bouton || null;
    j.vise = false;
    j.force = 0;
    if (!bouton) {
      poserJoy(j, x, y);
      j.el.classList.add("vu");
    }
  }

  function finirVisee() {
    var j = visee;
    j.doigt = null;
    j.bouton = null;
    j.vise = false;
    j.force = 0;
    j.el.classList.remove("vu", "cible");
    j.tete.style.transform = "";
    if (j.repos) poserJoy(j, j.repos.x, j.repos.y);
    g2e_touche("tir", "auto", false);
  }

  // --- Les doigts, un par un (événements tactiles : ils marchent sur tous les téléphones, iPhone compris) ---

  function debut(t) {
    var el = t.target && t.target.closest ? t.target.closest("button[data-id]") : null;
    if (racine.classList.contains("edition")) {
      choisir(el);
      if (el) {
        var r = el.getBoundingClientRect();
        doigts[t.identifier] = { role: "disposer", el: el, dx: r.left + r.width / 2 - t.clientX, dy: r.top + r.height / 2 - t.clientY };
      }
      montrerReglages();
      return;
    }
    if (el) {
      var id = el.getAttribute("data-id");
      el.classList.add("appui");
      doigts[t.identifier] = { role: "bouton", el: el, id: id };
      g2e_touche(touche[id], "doigt" + t.identifier, true);
      g2e_vibrer(8);
      if (genre[id].indexOf("vise") >= 0 && visee.doigt === null) commencerVisee(t.identifier, t.clientX, t.clientY, id);
      return;
    }
    if (t.clientX < window.innerWidth * 0.45) {
      if (marche.doigt !== null) return;
      marche.doigt = t.identifier;
      doigts[t.identifier] = { role: "marche" };
      // Près du joystick au repos, on le pousse là où il est ; ailleurs, il vient sous le pouce.
      var pres = Math.hypot(t.clientX - marche.repos.x, t.clientY - marche.repos.y) < marche.r * 0.8;
      if (!pres) poserJoy(marche, t.clientX, t.clientY);
      marche.el.classList.add("vu");
      deplacer(t.clientX, t.clientY);
      racine.classList.remove("debut");
      return;
    }
    if (visee.doigt !== null) return;
    doigts[t.identifier] = { role: "visee" };
    commencerVisee(t.identifier, t.clientX, t.clientY, null);
  }

  function glisse(t) {
    var d = doigts[t.identifier];
    if (!d) return;
    if (d.role === "disposer") {
      var id = d.el.getAttribute("data-id");
      reglages.boutons[id] = Object.assign({}, reglages.boutons[id], { x: (t.clientX + d.dx) / window.innerWidth, y: (t.clientY + d.dy) / window.innerHeight });
      placer();
    } else if (d.role === "marche") deplacer(t.clientX, t.clientY);
    else if (visee.doigt === t.identifier) viser(t.clientX, t.clientY);
  }

  function fin(id) {
    var d = doigts[id];
    if (!d) return;
    delete doigts[id];
    if (d.role === "marche") {
      marche.doigt = null;
      marche.dir = null;
      g2e_tout_relacher("joy");
      marche.el.classList.remove("vu", "sprint", "silence");
      marche.tete.style.transform = "";
      poserJoy(marche, marche.repos.x, marche.repos.y);
    } else if (d.role === "bouton") {
      d.el.classList.remove("appui");
      g2e_touche(touche[d.id], "doigt" + id, false);
    } else if (d.role === "disposer") g2e_garder_reglages(reglages);
    if (String(visee.doigt) === String(id)) finirVisee();
  }

  function chaque(f) {
    return function (e) {
      if (e.cancelable) e.preventDefault();
      for (var i = 0; i < e.changedTouches.length; i++) f(e.changedTouches[i]);
    };
  }
  racine.addEventListener("touchstart", chaque(debut), { passive: false });
  racine.addEventListener("touchmove", chaque(glisse), { passive: false });
  racine.addEventListener("touchend", chaque(function (t) { fin(t.identifier); }), { passive: false });
  racine.addEventListener("touchcancel", chaque(function (t) { fin(t.identifier); }), { passive: false });
  racine.addEventListener("contextmenu", function (e) { e.preventDefault(); });

  g2e_tactile.toutLacher = function () {
    Object.keys(doigts).forEach(fin);
    g2e_tout_relacher("doigt");
    g2e_tout_relacher("joy");
    g2e_tout_relacher("auto");
    g2e_viser_vers(0, 0, false, 0);
  };

  // --- À chaque image : la visée, le tir automatique, et les boutons utiles ---

  var regard = { x: 1, y: 0 };
  var derniereVisee = -1e9;
  var derniersBits = -1;
  var derniereRevue = -1e9;
  var videDepuis = 0;
  var derniereIcone = "";

  g2e_tactile.image = function (t, dt) {
    var b = g2e_tactile.module._g2e_commandes ? g2e_tactile.module._g2e_commandes() : 0;
    bits = b;
    // Deux fois par seconde, on relit aussi la liste des joueurs : elle change sans que les commandes changent.
    if ((b & 0xe7fff) !== derniersBits || t - derniereRevue > 500) {
      derniereRevue = t;
      derniersBits = b & 0xe7fff;
      contexte(b);
    }
    var enMain = (b >> 5) & 7;
    var cible = (b >> 15) & 3;

    // Mains vides après un lancer : l'arme revient d'elle-même (sauf dans le tutoriel, qui fait ranger l'arme).
    if ((b & 1) === 0 || enMain !== 0 || racine.classList.contains("regarde") || g2e_tutoriel()) videDepuis = t;
    else if (t - videDepuis > 350) {
      videDepuis = t + 700;
      g2e_touche("arme", "retour", true);
      setTimeout(function () { g2e_touche("arme", "retour", false); }, 90);
    }

    if (visee.doigt !== null && visee.vise) {
      derniereVisee = t;
      regard.x = visee.dx;
      regard.y = visee.dy;
      // Une grenade ou un couteau se lance là où on veut : l'aide ne sert qu'aux armes.
      g2e_viser_vers(visee.dx, visee.dy, true, enMain === 1 || enMain === 2 ? reglages.aide : 0);
      visee.el.classList.toggle("cible", cible === 2 && enMain === 1);
      var tirer = false;
      if (enMain === 1 && !visee.bouton) {
        if (reglages.tir === "auto") tirer = cible === 2;
        else if (reglages.tir === "bord") tirer = visee.force > 0.93;
      } else if (enMain === 2 && !visee.bouton) tirer = reglages.tir !== "bouton" && visee.force > 0.93;
      // Une arme qui tire coup par coup : une pression à la fois.
      if (tirer && enMain === 1 && !(b & 16384)) tirer = t % 170 < 85;
      if (tirer) racine.classList.remove("debut");
      g2e_touche("tir", "auto", tirer);
    } else if (marche.dir && visee.doigt === null && t - derniereVisee > 650) {
      // Sans viser, le personnage regarde où il va. Il tourne vite, sans à-coup.
      var a = Math.atan2(regard.y, regard.x);
      var e = Math.atan2(marche.dir.y, marche.dir.x) - a;
      e = Math.atan2(Math.sin(e), Math.cos(e));
      a += e * Math.min(1, dt * 9);
      var f = Math.max(0.3, Math.hypot(regard.x, regard.y) * (1 - Math.min(1, dt * 5)) + 0.3 * Math.min(1, dt * 5));
      regard.x = Math.cos(a) * f;
      regard.y = Math.sin(a) * f;
      g2e_viser_vers(regard.x, regard.y, true, 0);
    } else if (visee.doigt === null) {
      g2e_viser_vers(0, 0, false, 0);
    }
  };

  // Les boutons utiles maintenant. Bit 1 absent (le moteur ne sait pas : mort, spectateur) : l'essentiel seulement.
  function contexte(b) {
    var connu = (b & 1) !== 0;
    var enMain = (b >> 5) & 7;
    var g = (b >> 8) & 15;
    // Éliminé ou spectateur : il ne reste qu'à passer d'un joueur à l'autre, s'il y en a plusieurs à regarder.
    var match = typeof g2e_barre !== "undefined" ? g2e_barre.etat : null;
    var moi = match && match.joueurs.filter(function (j) { return j.moi; })[0];
    var regarde = !!match && match.joueurs.length > 0 && (moi ? !moi.vivant : !connu);
    var aRegarder = regarde ? match.joueurs.filter(function (j) { return j.vivant && !j.moi && (!moi || j.camp === moi.camp); }).length : 0;
    racine.classList.toggle("regarde", regarde);
    // Éliminé : ce que le moteur dit encore du personnage (son arme, ses grenades) ne sert plus.
    if (regarde) { b = 0; connu = false; enMain = 0; g = 0; }
    var utile = {
      tir: !regarde || aRegarder > 1, esquive: !regarde,
      recharger: (b & 16) !== 0,
      // Le tir secondaire : l'attaque forte à l'arme blanche, le lancer court d'une grenade, l'arme de la seconde main.
      tir2: connu && (enMain === 2 || enMain === 3 || (b & 524288) !== 0 || g2e_tutoriel()),
      arme: connu && ((b & 8192) !== 0 || enMain !== 1),
      interagir: (b & 2) !== 0,
      acheter: (b & 4) !== 0,
      bombe: (b & 8) !== 0 && enMain !== 4,
      gren: (g & 1) !== 0, ped: (g & 2) !== 0, flash: (g & 4) !== 0, interf: (g & 8) !== 0,
      couteau: (b & 4096) !== 0,
      sort1: ((b >> 17) & 3) > 0, sort2: ((b >> 17) & 3) > 1, sort3: ((b >> 17) & 3) > 2,
    };
    presents = utile;
    Object.keys(utile).forEach(function (id) {
      var avant = !els[id].classList.contains("absent");
      els[id].classList.toggle("absent", !utile[id]);
      if (utile[id] && !avant) {
        els[id].classList.remove("surgit");
        void els[id].offsetWidth;
        els[id].classList.add("surgit");
        if (id === "interagir" || id === "bombe") g2e_vibrer(15);
      }
    });
    var icone = regarde ? "suivant" : enMain === 2 ? "lame" : enMain === 3 ? "lancer" : enMain === 4 ? "poser" : "tir";
    if (icone !== derniereIcone) {
      derniereIcone = icone;
      els.tir.innerHTML = g2e_icone(icone);
      els.tir.setAttribute("aria-label", { tir: g2e_dit("Tirer", "Fire"), lame: g2e_dit("Frapper", "Strike"), lancer: g2e_dit("Lancer", "Throw"), poser: g2e_dit("Poser la bombe", "Plant the bomb"), suivant: g2e_dit("Joueur suivant", "Next player") }[icone]);
    }
    placer();
  }

  // Les noms des deux joysticks, pour les premières parties.
  if (reglages.vu < 3) {
    racine.classList.add("debut");
    reglages.vu++;
    g2e_garder_reglages(reglages);
  }
  return racine;
}

// --- Manette ---------------------------------------------------------------------------------------------------------

var G2E_MANETTE = { 0: "esquive", 1: "interagir", 2: "recharger", 3: "arme", 4: "bombe", 5: "acheter", 6: "tir2", 7: "tir", 8: "scores", 9: "pause" };
var g2e_manette_vise = false;
// Demander la liste des manettes prend du temps à chaque image : sans manette, on ne la demande qu'une fois par seconde.
var g2e_manette_tours = 0;

function g2e_manette() {
  if (!g2e_tactile.manette && ++g2e_manette_tours % 60) return;
  var manettes = navigator.getGamepads ? navigator.getGamepads() : [];
  var p = null;
  for (var i = 0; i < manettes.length; i++) if (manettes[i] && manettes[i].connected && manettes[i].buttons.length > 9) { p = manettes[i]; break; }
  if (!p) {
    if (g2e_tactile.manette) {
      g2e_tactile.manette = false;
      g2e_tout_relacher("manette");
      if (g2e_manette_vise) g2e_viser_vers(0, 0, false, 0);
      g2e_manette_vise = false;
    }
    return;
  }
  g2e_tactile.manette = true;
  var enJeu = g2e_tactile.enJeu;
  var b = function (n) { return !!(p.buttons[n] && (p.buttons[n].pressed || p.buttons[n].value > 0.5)); };
  // Pause et scores marchent aussi dans les menus (Start ferme le menu Échap) ; le reste seulement en partie.
  Object.keys(G2E_MANETTE).forEach(function (n) {
    var nom = G2E_MANETTE[n];
    g2e_touche(nom, "manette", (enJeu || nom === "pause" || nom === "scores") && b(Number(n)));
  });
  var ax = p.axes[0] || 0;
  var ay = p.axes[1] || 0;
  var zone = 0.35;
  g2e_touche("droite", "manette", enJeu && (ax > zone || b(15)));
  g2e_touche("gauche", "manette", enJeu && (ax < -zone || b(14)));
  g2e_touche("bas", "manette", enJeu && (ay > zone || b(13)));
  g2e_touche("haut", "manette", enJeu && (ay < -zone || b(12)));
  g2e_touche("sprint", "manette", enJeu && (b(10) || Math.hypot(ax, ay) > 0.97));
  // Le stick droit vise comme le joystick tactile : sa direction est celle de l'arme.
  var rx = p.axes[2] || 0;
  var ry = p.axes[3] || 0;
  var l = Math.hypot(rx, ry);
  if (enJeu && l > 0.22) {
    var f = Math.min(1, (l - 0.22) / 0.74);
    g2e_viser_vers((rx / l) * f, (ry / l) * f, true, 0.45);
    g2e_manette_vise = true;
  } else if (g2e_manette_vise) {
    g2e_viser_vers(0, 0, false, 0);
    g2e_manette_vise = false;
  }
}

g2e_tactile.ecranTactile = g2e_ecran_tactile();

// --- L'image : sa taille s'adapte à l'appareil -----------------------------------------------------------------------------

function g2e_ecran_tactile() {
  return (window.matchMedia && window.matchMedia("(any-pointer: coarse)").matches) || "ontouchstart" in window;
}

// Sur un écran tactile, l'image est calculée à 1,5 fois la taille de la page au plus (au lieu de 3 sur bien des
// téléphones). Si le téléphone n'arrive pas à suivre, on la calcule un peu moins fine, tant que cela aide vraiment.
var G2E_FINESSES = [1.5, 1.25, 1.05, 0.9];
// Le « 2 » : le moteur a été allégé depuis, ce qu'un appareil avait retenu avant ne vaut plus.
var G2E_FINESSE_CLE = "g2e-hypersomnia-finesse2";
var g2e_image = { niveau: 0, depart: 0, debut: 0, images: 0, tard: 0, duree: 0, travail: 0, avant: 0, fige: false, essai: 0, joue: 0, lent: 0, derniere: 0 };

// La finesse trouvée la dernière fois sert dès le départ. Une fois sur huit, on retente un cran au-dessus : une partie
// jouée téléphone chaud ou batterie faible ne condamne pas les suivantes.
(function () {
  try {
    var garde = JSON.parse(localStorage.getItem(G2E_FINESSE_CLE) || "{}");
    var n = Math.max(0, Math.min(G2E_FINESSES.length - 1, Math.floor(Number(garde.niveau) || 0)));
    var parties = (Math.floor(Number(garde.parties)) || 0) + 1;
    if (n > 0 && parties % 8 === 0) n--;
    g2e_image.niveau = g2e_image.depart = n;
    localStorage.setItem(G2E_FINESSE_CLE, JSON.stringify({ niveau: n, parties: parties }));
  } catch (_) {}
})();

function g2e_garder_finesse() {
  try {
    var garde = JSON.parse(localStorage.getItem(G2E_FINESSE_CLE) || "{}");
    localStorage.setItem(G2E_FINESSE_CLE, JSON.stringify({ niveau: g2e_image.niveau, parties: Math.floor(Number(garde.parties)) || 0 }));
  } catch (_) {}
}

function g2e_finesse() {
  return Math.min(window.devicePixelRatio || 1, g2e_tactile.ecranTactile ? G2E_FINESSES[g2e_image.niveau] : 2);
}

// Lire la taille de la page oblige le navigateur à la recalculer (près d'une milliseconde sur un petit téléphone) : on ne
// le fait que si la finesse ou l'écran change, et deux fois par seconde par sécurité.
var g2e_taille = { tours: 0, finesse: 0 };

function g2e_suivre_taille() {
  if (g2e_taille.finesse !== g2e_image.niveau || ++g2e_taille.tours >= 30) g2e_taille_canvas();
}

function g2e_taille_canvas() {
  g2e_taille.tours = 0;
  g2e_taille.finesse = g2e_image.niveau;
  if (!g2e_tactile.ecranTactile) return;
  var canvas = document.getElementById("canvas");
  if (!canvas) return;
  var f = g2e_finesse();
  var w = Math.round(canvas.clientWidth * f);
  var h = Math.round(canvas.clientHeight * f);
  if (w && h && (canvas.width !== w || canvas.height !== h)) {
    canvas.width = w;
    canvas.height = h;
  }
}

// --- La fluidité : un rythme régulier, puis le plus rapide possible ---------------------------------------------------------
//
// L'écran s'allume à pas fixes (60, 90 ou 120 fois par seconde). Une image prête trop tard attend le pas suivant : un jeu qui
// oscille entre 40 et 60 images par seconde montre des images qui durent 17 ms puis 33 ms, et l'œil voit des saccades. Une image
// tous les deux pas, toujours, paraît bien plus fluide. On compte donc les images en retard, et on agit sur ce qui les retarde :
//   1. le calcul est trop long : le moteur s'allège (g2e.h, allegement) ;
//   2. l'affichage est trop lent : l'image est calculée un peu moins fine ;
//   3. rien n'y fait : on passe à une image tous les deux pas (ou trois à 90 Hz, quatre à 120 Hz, jamais moins de 30 par
//      seconde, et 30 seulement si le téléphone n'en tient pas 43), et on retente le rythme supérieur quand le calcul le permet.
// L'appareil s'en souvient d'une partie à l'autre.
var G2E_CHARGE_CLE = "g2e-hypersomnia-charge2";
var G2E_RYTHME_CLE = "g2e-hypersomnia-rythme";
var g2e_charge = { niveau: 0 };
var g2e_travail = { total: 0, debut: 0, vu: 0, periode: 1000 / 60, pas: 1, images: 0, tard: 0, duree: 0, tours: 0, ecarts: [], change: 0, patience: 8000, tente: false, voulu: 0 };

function g2e_appliquer_charge(module) {
  if (module && typeof module._g2e_alleger === "function") module._g2e_alleger(g2e_charge.niveau);
}

(function () {
  try {
    var garde = JSON.parse(localStorage.getItem(G2E_CHARGE_CLE) || "{}");
    var n = Math.max(0, Math.min(2, Math.floor(Number(garde.niveau) || 0)));
    var parties = (Math.floor(Number(garde.parties)) || 0) + 1;
    // Une partie sur huit retente un cran au-dessus : un téléphone chaud ce jour-là ne condamne pas les suivantes.
    if (n > 0 && parties % 8 === 0) n--;
    g2e_charge.niveau = n;
    localStorage.setItem(G2E_CHARGE_CLE, JSON.stringify({ niveau: n, parties: parties }));
    g2e_travail.voulu = Math.max(0, Math.min(34, Number(localStorage.getItem(G2E_RYTHME_CLE)) || 0));
  } catch (_) {}
})();

function g2e_alleger_plus() {
  g2e_charge.niveau++;
  g2e_appliquer_charge(g2e_tactile.module);
  try {
    var garde = JSON.parse(localStorage.getItem(G2E_CHARGE_CLE) || "{}");
    localStorage.setItem(G2E_CHARGE_CLE, JSON.stringify({ niveau: g2e_charge.niveau, parties: Math.floor(Number(garde.parties)) || 0 }));
  } catch (_) {}
}

// Le plus petit et le plus grand nombre de pas de l'écran par image. À 120 Hz, une image sur deux au moins : le jeu avance à 60
// pas par seconde, et la batterie tient bien mieux.
function g2e_pas_min() { return Math.max(1, Math.floor(1000 / 60 / g2e_travail.periode + 0.15)); }
function g2e_pas_max() { return Math.max(g2e_pas_min(), Math.floor(34 / g2e_travail.periode)); }

function g2e_regler_pas(pas, t) {
  var r = g2e_travail;
  r.pas = Math.max(g2e_pas_min(), Math.min(g2e_pas_max(), pas));
  r.change = t;
  try { localStorage.setItem(G2E_RYTHME_CLE, r.pas > g2e_pas_min() ? String(Math.round(r.pas * r.periode)) : "0"); } catch (_) {}
}

// La durée d'un pas de l'écran : les plus courts écarts entre deux appels. Elle peut changer en pleine partie (bien des
// téléphones passent de 120 à 60 Hz) ; on n'accepte un écran plus lent que si le calcul n'y est pour rien.
function g2e_mesurer_ecran(travail) {
  var r = g2e_travail;
  var e = r.ecarts.slice().sort(function (a, b) { return a - b; });
  var p = e[Math.floor(e.length * 0.12)];
  r.ecarts.length = 0;
  if (p < 5) return;
  var change = p < r.periode * 0.85 || (p > r.periode * 1.18 && p < 17.6 && travail < p * 0.6);
  if (!change && r.connu) return;
  var duree = r.connu ? r.pas * r.periode : r.voulu;
  if (change) r.periode = p;
  r.connu = true;
  r.pas = Math.max(g2e_pas_min(), Math.min(g2e_pas_max(), Math.round(duree / r.periode)));
}

// Toutes les secondes et demie de jeu.
function g2e_adapter(t) {
  var m = g2e_image;
  var r = g2e_travail;
  // Les trois premières secondes ne comptent pas : le moteur chauffe (premiers sons, premiers effets), et changer la taille de
  // l'image à ce moment-là ajoutait un arrêt d'un quart de seconde à chaque début de partie.
  if (m.derniere && t - m.derniere < 400) m.joue += t - m.derniere;
  var arret = t - m.derniere > 400;
  m.derniere = t;
  if (m.joue < 3000) return void (m.debut = 0);
  if (!m.debut || arret) {
    m.debut = t;
    m.images = r.images;
    m.tard = r.tard;
    m.duree = r.duree;
    m.travail = r.total;
    return;
  }
  if (t - m.debut < 1500) return;
  var images = r.images - m.images;
  m.debut = 0;
  if (images < 20) return;
  var ips = (images * 1000) / (r.duree - m.duree);
  var travail = (r.total - m.travail) / images;
  var tard = (r.tard - m.tard) / images;
  var tactile = g2e_tactile.ecranTactile;
  var budget = tactile ? r.pas * r.periode : 1000 / 60;
  g2e_tactile.mesure = { ips: ips, travail: travail, finesse: g2e_finesse(), charge: g2e_charge.niveau, pas: r.pas, ecran: 1000 / r.periode, tard: tard };
  var mauvais = tactile ? tard > 0.14 : ips < 52;

  if (m.essai) {
    m.essai = 0;
    // Une image moins fine n'a rien changé : on la remet, et on n'y touche plus.
    if (tard > m.avant * 0.7) {
      m.niveau--;
      m.fige = true;
    }
    g2e_garder_finesse();
    if (m.fige) return;
  }
  if (!mauvais) {
    m.lent = 0;
    if (tactile && r.pas > g2e_pas_min() && travail < (r.pas * r.periode > 23 ? 1.05 : 0.6) * (r.pas - 1) * r.periode && t - r.change > r.patience) {
      g2e_regler_pas(r.pas - 1, t);
      r.tente = true;
    }
    return;
  }
  m.lent++;
  var ralentir = function () {
    if (!tactile || r.pas >= g2e_pas_max()) return;
    // Descendre à 30 images par seconde se voit aussi : seulement quand le téléphone n'en tient même pas 43,
    // trois mesures de suite (les premières secondes d'une nouvelle version sont plus lentes).
    if ((r.pas + 1) * r.periode > 23 && (ips > 43 || m.lent < 3)) return;
    // Le rythme supérieur vient d'échouer : on attendra deux fois plus avant de le retenter.
    if (r.tente && t - r.change < 20000) r.patience = Math.min(r.patience * 2, 240000);
    r.tente = false;
    m.lent = 0;
    g2e_regler_pas(r.pas + 1, t);
  };
  // À 90 images par seconde, 11 ms par image : peu de téléphones y arrivent. 45, régulières, avant de rien enlever au jeu.
  if (tactile && budget < 15 && r.pas < g2e_pas_max()) return ralentir();
  if (travail > 0.7 * budget && g2e_charge.niveau < 2) {
    m.lent = 0;
    m.joue = 2200;
    return g2e_alleger_plus();
  }
  if (m.lent < 2 && tard < 0.2) return;
  // Deux crans au plus par partie : le texte du jeu garde la taille choisie au départ (work.cpp, polices).
  if (tactile && travail < 0.8 * budget && !m.fige && m.niveau < Math.min(m.depart + 2, G2E_FINESSES.length - 1)) {
    m.avant = tard;
    m.essai = 1;
    m.lent = 0;
    m.niveau++;
    // Le moment du changement de taille ne compte pas : son à-coup ferait croire que la baisse n'a rien donné.
    m.joue = 2200;
    return;
  }
  ralentir();
}

// Chaque image du moteur : son rythme, son retard, son temps de calcul. « debut » est l'instant où l'écran a demandé l'image :
// le moteur y place tout ce qui bouge (g2e.h, heure_image).
(function () {
  var demander = window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame = function (f) {
    return demander(function appel(t) {
      if (f.g2e) return f(t);
      var r = g2e_travail;
      // Le moteur vient de calculer cette image-ci : ce qui la suit passe avec elle. Repoussé à la suivante, il trouverait
      // toujours le moteur devant lui et ne passerait jamais (l'écran de chargement restait affiché sur la partie).
      if (r.tours && r.debut === t) return f(t);
      var e = t - r.vu;
      r.vu = t;
      if (e > 0 && e < 60) r.ecarts.push(e);
      if (r.ecarts.length >= 60) g2e_mesurer_ecran(r.tours ? r.recent : 0);
      if (g2e_tactile.ecranTactile && r.pas > 1 && t - r.debut < (r.pas - 0.5) * r.periode) return demander(appel);
      var ecart = t - r.debut;
      if (r.debut && ecart < 400) {
        r.images++;
        r.duree += ecart;
        if (ecart > (r.pas + 0.5) * r.periode) r.tard++;
      }
      r.debut = t;
      r.tours++;
      var d = performance.now();
      try {
        f(t);
      } finally {
        d = performance.now() - d;
        r.total += d;
        r.recent = r.recent ? r.recent + (d - r.recent) * 0.05 : d;
      }
    });
  };
})();

// --- Démarrage -------------------------------------------------------------------------------------------------------

function g2e_tactile_demarrer(module) {
  if (g2e_tactile.module) return;
  g2e_tactile.module = module;
  var racine = g2e_tactile.ecranTactile ? g2e_creer_interface() : null;
  window.addEventListener("resize", g2e_taille_canvas);
  g2e_taille_canvas();
  g2e_appliquer_charge(module);
  var avant = 0;

  function image(t) {
    var dt = avant ? Math.min(0.1, (t - avant) / 1000) : 0;
    avant = t;
    var enJeu = typeof module._g2e_en_jeu === "function" ? module._g2e_en_jeu() === 1 : false;
    if (enJeu !== g2e_tactile.enJeu) {
      g2e_tactile.enJeu = enJeu;
      if (racine) racine.classList.toggle("actif", enJeu);
      // Un menu s'ouvre : rien ne reste appuyé.
      if (!enJeu && g2e_tactile.toutLacher) g2e_tactile.toutLacher();
    }
    if (enJeu) {
      g2e_adapter(t);
      if (racine && !racine.classList.contains("edition")) g2e_tactile.image(t, dt);
    }
    g2e_suivre_taille();
    g2e_manette();
    requestAnimationFrame(image);
  }
  image.g2e = true;
  requestAnimationFrame(image);
}

// Un message pour le joueur : tourner le téléphone (le jeu se joue en paysage).
(function () {
  if (!g2e_ecran_tactile()) return;
  var verifier = function () {
    var portrait = window.innerHeight > window.innerWidth;
    var el = document.getElementById("g2e-tourner");
    if (portrait && !el) {
      el = document.createElement("div");
      el.id = "g2e-tourner";
      el.style.cssText = "position:fixed;inset:0;z-index:9;display:flex;align-items:center;justify-content:center;background:rgba(6,10,18,.94);color:#e9f0ff;font:600 16px/1.5 system-ui,sans-serif;text-align:center;padding:24px";
      el.textContent = g2e_dit("Tourne ton téléphone pour jouer.", "Turn your phone to play.");
      document.body.appendChild(el);
    } else if (!portrait && el) {
      el.remove();
    }
  };
  window.addEventListener("resize", verifier);
  window.addEventListener("orientationchange", verifier);
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", verifier);
  else verifier();
})();

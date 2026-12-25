// Game2Earn : entre le clic et la partie. Le moteur prépare le terrain sur l'unique fil de la page, qui ne répond plus
// pendant ce temps. Deux choses pour que l'attente soit courte et vivante :
//   - les sons sont décodés d'avance par le navigateur, en parallèle, pendant que le joueur choisit sa carte ;
//   - l'écran de chargement ne bouge que par des transformations et des opacités, que le navigateur anime sans la page.

// --- Les sons ---------------------------------------------------------------------------------------------------------

// Chemin du son (sans « / » au début) -> tampon décodé. Le moteur les prend dans sound_buffer.cpp (g2e_prendre_son) ;
// ceux qui manquent (format inconnu du navigateur, comme l'Ogg des anciens iPhone), il les décode lui-même.
var g2e_sons_decodes = new Map();
var G2E_AIRS = /\/(arabesque|humoresque|warmup_theme)\.ogg$/;
var g2e_sons = { attente: Promise.resolve(), illisibles: false, vus: new Set() };

function g2e_trouver_sons(dossier, sauf) {
  var trouves = [];
  var noms;
  try { noms = FS.readdir(dossier); } catch (_) { return trouves; }
  noms.forEach(function (nom) {
    if (nom === "." || nom === "..") return;
    var chemin = dossier + "/" + nom;
    if (chemin === sauf) return;
    if (/\.ogg$/i.test(nom)) trouves.push(chemin);
    else if (nom.indexOf(".") < 0 && FS.isDir(FS.stat(chemin).mode)) trouves = trouves.concat(g2e_trouver_sons(chemin, sauf));
  });
  return trouves;
}

function g2e_decoder_sons(chemins) {
  var Contexte = window.OfflineAudioContext || window.webkitOfflineAudioContext;
  if (!Contexte || g2e_sons.illisibles) return Promise.resolve();
  var contexte;
  try { contexte = new Contexte(2, 1, 44100); } catch (_) { return Promise.resolve(); }
  var suite = chemins.filter(function (c) { return !g2e_sons.vus.has(c); });
  suite.forEach(function (c) { g2e_sons.vus.add(c); });
  // Les airs du jeu sont joués par la page (g2e-musique.js) : le moteur en reçoit un silence, qui ne coûte rien.
  suite = suite.filter(function (c) {
    if (!G2E_AIRS.test(c)) return true;
    g2e_sons_decodes.set(c.slice(1), contexte.createBuffer(1, 44100, 44100));
    return false;
  });
  var suivant = function () {
    var chemin = suite.shift();
    if (!chemin || g2e_sons.illisibles) return Promise.resolve();
    var octets;
    try { octets = FS.readFile(chemin); } catch (_) { return suivant(); }
    // L'ancienne forme, à deux fonctions, marche partout.
    return new Promise(function (ok) {
      var p = contexte.decodeAudioData(octets.slice().buffer, function (son) {
        g2e_sons_decodes.set(chemin.slice(1), son);
        g2e_sons.lus = true;
        ok(true);
      }, function () { ok(false); });
      if (p && p.catch) p.catch(function () { ok(false); });
    }).then(function (lu) {
      // Le premier est refusé : ce navigateur ne lit pas ce format, inutile d'insister.
      if (!lu && !g2e_sons.lus) g2e_sons.illisibles = true;
      return suivant();
    });
  };
  return Promise.all([suivant(), suivant(), suivant(), suivant()]);
}

function g2e_preparer_sons() {
  g2e_sons.attente = g2e_decoder_sons(g2e_trouver_sons("/content", "/content/arenas"));
}

// Les sons de la carte choisie, puis tout ce qui n'est pas fini : cinq secondes au plus.
function g2e_attendre_sons(carte) {
  var tout = g2e_sons.attente;
  if (carte) tout = Promise.all([tout, g2e_decoder_sons(g2e_trouver_sons("/content/arenas/" + carte))]);
  return Promise.race([tout, new Promise(function (ok) { setTimeout(ok, 5000); })]).catch(function () {});
}

// --- L'écran ----------------------------------------------------------------------------------------------------------

var G2E_DUREE_CLE = "g2e-hypersomnia-lancement";
var g2e_chargement = { el: null, debut: 0 };

var G2E_CONSEILS = {
  bots: [
    ["Pousse à peine le joystick pour marcher sans bruit.", "Push the stick gently to walk without a sound."],
    ["Herno monte de niveau quand tu gagnes. Il redescend quand tu perds, mais il ne le dira pas.", "Herno levels up when you win. He eases off when you lose, but he won't admit it."],
    ["Recharge à l'abri, jamais au milieu du couloir.", "Reload behind cover, never in the middle of a hallway."],
  ],
  course: [
    ["Une élimination par arme, dans l'ordre, et la dernière au couteau.", "One kill per weapon, in order, and the last one with the knife."],
    ["Le couteau te fait gagner deux rangs d'un coup, et ta victime en perd un.", "The knife moves you up two ranks at once, and your victim loses one."],
    ["Herno monte de niveau quand tu gagnes. Il redescend quand tu perds, mais il ne le dira pas.", "Herno levels up when you win. He eases off when you lose, but he won't admit it."],
  ],
  mort: [
    ["Tout le monde a la même arme. Le premier à {but} points gagne.", "Everyone has the same weapon. First to {but} points wins."],
    ["Au couteau, tu marques deux points et ta victime en perd un.", "A knife kill scores two points, and your victim loses one."],
    ["Recharge à l'abri, jamais au milieu du couloir.", "Reload behind cover, never in the middle of a hallway."],
  ],
  apprendre: [
    ["Joystick de gauche pour bouger, joystick de droite pour viser.", "Left stick to move, right stick to aim."],
    ["Quatre étapes courtes, puis tu peux défier Herno.", "Four short steps, then you can take on Herno."],
  ],
  defi: [
    ["Le premier qui tire n'a pas toujours raison. Le premier qui touche, si.", "Shooting first isn't everything. Hitting first is."],
    ["Écoute : les pas s'entendent à travers les murs.", "Listen: footsteps carry through walls."],
  ],
};

function g2e_chargement_style() {
  if (document.getElementById("g2e-chargement-style")) return;
  var s = document.createElement("style");
  s.id = "g2e-chargement-style";
  s.textContent = [
    "#g2e-chargement{position:fixed;inset:0;z-index:8;overflow:hidden;color:#eef4ff;font-family:system-ui,sans-serif;background:#0a1020;opacity:1;transition:opacity .35s ease-out;contain:strict}",
    "#g2e-chargement.fini{opacity:0;pointer-events:none}",
    "#g2e-chargement .decor{position:absolute;inset:-6%;background:center/cover;opacity:.3;animation:g2e-decor 14s ease-in-out infinite alternate;will-change:transform}",
    "#g2e-chargement .voile{position:absolute;inset:0;background:linear-gradient(90deg,rgba(8,13,27,.96) 0,rgba(8,13,27,.72) 48%,rgba(8,13,27,.2) 100%),linear-gradient(0deg,rgba(8,13,27,.95) 0,transparent 45%)}",
    "#g2e-chargement .halo{position:absolute;right:calc(var(--d) + 12vh);bottom:6vh;width:78vh;height:78vh;border-radius:50%;background:radial-gradient(circle,rgba(255,122,26,.42) 0,rgba(255,122,26,.12) 45%,transparent 68%);animation:g2e-halo 2.8s ease-in-out infinite alternate;will-change:transform,opacity}",
    "#g2e-chargement .orbite{position:absolute;right:calc(var(--d) + 4vh);bottom:-35vh;width:94vh;height:94vh;transform:rotateX(74deg)}",
    "#g2e-chargement .orbite i{position:absolute;inset:0;border-radius:50%;border:2px solid rgba(255,150,70,.18);border-top-color:#ff8a2b;border-right-color:rgba(255,150,70,.6);animation:g2e-tour 2.4s linear infinite;will-change:transform}",
    "#g2e-chargement .orbite i+i{inset:13%;border-color:rgba(120,170,255,.14);border-bottom-color:#6fa8ff;animation-duration:3.6s;animation-direction:reverse}",
    "#g2e-chargement .perso{position:absolute;right:calc(var(--d) + 24vh);bottom:7vh;height:82vh;width:54vh;object-fit:contain;object-position:bottom;animation:g2e-flotte 2.2s ease-in-out infinite alternate;will-change:transform;filter:drop-shadow(0 10px 24px rgba(0,0,0,.5))}",
    "#g2e-chargement .texte{position:absolute;left:max(26px,calc(env(safe-area-inset-left) + 18px));top:0;bottom:0;width:min(50%,470px);display:flex;flex-direction:column;justify-content:center;gap:clamp(8px,2.6vh,16px);padding-bottom:54px;box-sizing:border-box}",
    "#g2e-chargement .sur{font-size:13px;font-weight:600;color:#ffb27a}",
    "#g2e-chargement h1{margin:0;font-size:clamp(26px,9.5vh,52px);line-height:1.02;font-weight:850;letter-spacing:-.025em;text-wrap:balance}",
    "#g2e-chargement .duel{display:flex;align-items:center;gap:10px;font-size:14px;font-weight:700;color:#cfdcf6}",
    "#g2e-chargement .duel img,#g2e-chargement .duel .lettre{width:38px;height:38px;border-radius:50%;object-fit:cover;background:linear-gradient(180deg,#3a5fae,#22386d);box-shadow:0 0 0 2px rgba(160,190,240,.35);display:grid;place-items:center;font-size:16px;color:#fff}",
    "#g2e-chargement .duel .eux{object-fit:contain;background:#2b1a10;box-shadow:0 0 0 2px rgba(255,138,43,.75)}",
    "#g2e-chargement .duel em{font-style:normal;font-weight:600;color:#8ea3cb}",
    "#g2e-chargement .bas{position:absolute;left:max(26px,calc(env(safe-area-inset-left) + 18px));right:max(26px,calc(env(safe-area-inset-right) + 18px));bottom:max(18px,env(safe-area-inset-bottom));display:grid;gap:10px}",
    "#g2e-chargement .conseils{position:relative;height:36px;width:min(56%,470px)}",
    "#g2e-chargement .conseils p{position:absolute;left:0;right:0;bottom:0;margin:0;font-size:13px;line-height:18px;color:#a9bbdc;opacity:0;text-wrap:pretty}",
    "#g2e-chargement .barre{height:5px;border-radius:5px;overflow:hidden;background:rgba(160,190,240,.16)}",
    "#g2e-chargement .barre i{display:block;height:100%;border-radius:5px;background:linear-gradient(90deg,#ff6a1a,#ffb257);transform:scaleX(.02);transform-origin:0 50%;will-change:transform}",
    "@keyframes g2e-decor{from{transform:scale(1) translateX(0)}to{transform:scale(1.07) translateX(-1.4%)}}",
    "@keyframes g2e-halo{from{transform:scale(.94);opacity:.75}to{transform:scale(1.05);opacity:1}}",
    "@keyframes g2e-tour{to{transform:rotate(360deg)}}",
    "@keyframes g2e-flotte{from{transform:translateY(0)}to{transform:translateY(-2.4vh)}}",
    "@media (orientation:portrait){#g2e-chargement .perso{height:46vh;width:40vh;bottom:24vh;right:calc(50% - 20vh)}#g2e-chargement .halo{width:46vh;height:46vh;bottom:24vh;right:calc(50% - 23vh)}#g2e-chargement .orbite{width:46vh;height:46vh;bottom:3vh;right:calc(50% - 23vh)}#g2e-chargement .texte{width:auto;right:26px;bottom:auto;padding:max(40px,env(safe-area-inset-top)) 0 0}#g2e-chargement .conseils{width:100%}}",
    "@media (prefers-reduced-motion:reduce){#g2e-chargement .decor,#g2e-chargement .perso,#g2e-chargement .halo{animation:none}}",
  ].join("");
  document.head.appendChild(s);
}

// genre : bots (avec le mode, la carte et le nombre d'adversaires), apprendre ou defi (partie : le mode et la carte d'un match
// chacun pour soi).
function g2e_chargement_montrer(genre, bots, partie) {
  if (g2e_chargement.el) return;
  g2e_chargement_style();
  g2e_attente("");
  var libre = g2e_mode_seul(bots);
  var seul = !bots || (libre ? bots.bots === 1 : bots.taille === 1);
  var moi = (typeof g2e_barre !== "undefined" && g2e_barre.infos && g2e_barre.infos.moi) || null;
  var lui = (typeof g2e_barre !== "undefined" && g2e_barre.infos && g2e_barre.infos.lui) || null;
  var titre = genre === "apprendre" ? g2e_dit("Herno te montre les commandes", "Herno shows you the controls")
    : genre === "defi" ? g2e_dit("Entrée dans le match", "Joining the match")
    : seul ? g2e_dit("Tu joues contre Herno", "You're playing Herno")
    : g2e_dit("Herno a envoyé son clone et sa bande", "Herno sent his clone and his crew");
  var cartes = { fy_minilab: "Minilab", de_silo: "Silo", de_cyberaqua: "Cyberaqua" };
  var nomMode = function (mode) { return mode === "course" ? g2e_dit("course aux armes", "arms race") : g2e_dit("match à mort", "deathmatch"); };
  var sur = genre === "apprendre" ? g2e_dit("Tutoriel", "Tutorial") : genre === "defi" ? (partie ? cartes[partie.carte] + ", " + nomMode(partie.mode) : g2e_dit("Défi", "Challenge")) : g2e_dit("Entraînement", "Training") + ", " + cartes[bots.carte] + ", " +
    (libre ? nomMode(bots.mode) : bots.taille + g2e_dit(" contre ", " vs ") + bots.taille);

  var el = document.createElement("div");
  el.id = "g2e-chargement";
  el.setAttribute("role", "status");
  // La même marge à droite que l'écran est large : Herno reste près du bord sans être coupé.
  el.style.setProperty("--d", "max(0px, calc(6vw - 24px))");
  el.innerHTML = '<div class="decor"></div><div class="voile"></div><div class="halo"></div><div class="orbite"><i></i><i></i></div><img class="perso" alt="" draggable="false">' +
    '<div class="texte"><div class="sur"></div><h1></h1><div class="duel" hidden></div></div><div class="bas"><div class="conseils"></div><div class="barre"><i></i></div></div>';
  var q = function (s) { return el.querySelector(s); };
  q(".decor").style.backgroundImage = "url(assets/g2e-cartes/" + (bots ? bots.carte : partie ? partie.carte : "fy_minilab") + ".jpg)";
  q(".perso").src = "assets/g2e-herno/" + (genre === "apprendre" ? "salue" : genre === "bots" && !seul ? "clone" : "herno") + ".webp";
  q(".sur").textContent = sur;
  q("h1").textContent = titre;

  if (genre !== "apprendre") {
    var duel = q(".duel");
    var visage = function (nom, avatar, classe) {
      var v = document.createElement(avatar ? "img" : "span");
      if (avatar) { v.src = avatar; v.alt = ""; } else { v.textContent = nom.slice(0, 1).toUpperCase(); v.className = "lettre"; }
      if (classe) v.classList.add(classe);
      return v;
    };
    var mot = function (texte, balise) { var m = document.createElement(balise || "span"); m.textContent = texte; return m; };
    var nomMoi = (moi && moi.pseudo) || g2e_dit("Toi", "You");
    duel.append(visage(nomMoi, moi && moi.avatar), mot(nomMoi));
    if (genre === "bots") duel.append(mot(g2e_dit("contre", "vs"), "em"), visage("H", "assets/g2e-herno/" + (seul ? "tete" : "tete-clone") + ".webp", "eux"), mot(seul ? "Herno" : "Herno clone"));
    else if (lui) duel.append(mot(g2e_dit("contre", "vs"), "em"), visage(lui.pseudo, lui.avatar), mot(lui.pseudo));
    duel.hidden = false;
  }

  document.body.appendChild(el);
  g2e_chargement.el = el;
  g2e_chargement.debut = performance.now();
  g2e_chargement.genre = genre;

  // Les conseils se relaient, 4 s chacun : des animations d'opacité, qui continuent quand la page est occupée.
  var conseils = G2E_CONSEILS[libre ? bots.mode : partie ? partie.mode : genre] || [];
  // Entre joueurs, pas de conseil sur Herno.
  if (partie) conseils = conseils.filter(function (c) { return !/Herno/.test(c[0]); });
  conseils.forEach(function (c) {
    var p = document.createElement("p");
    p.textContent = g2e_dit(c[0], c[1]).replace("{but}", bots ? bots.but : partie ? partie.but : "");
    q(".conseils").appendChild(p);
  });
  var prevue = 9000;
  try { prevue = Math.min(40000, Math.max(2500, Number(localStorage.getItem(G2E_DUREE_CLE + "-" + genre)) || prevue)); } catch (_) {}
  if (el.animate) {
    var n = conseils.length;
    [].forEach.call(q(".conseils").children, function (p, i) {
      if (n === 1) return void (p.style.opacity = 1);
      var a = i / n, b = (i + 1) / n, f = 0.35 / (4 * n);
      p.animate([{ opacity: i ? 0 : 1, offset: 0 }].concat(i ? [{ opacity: 0, offset: a }, { opacity: 1, offset: a + f }] : [], [{ opacity: 1, offset: b - f }, { opacity: 0, offset: b }], b < 1 ? [{ opacity: 0, offset: 1 }] : []), { duration: 4000 * n, iterations: Infinity });
    });
    // La barre suit la durée du dernier lancement sur cet appareil, et ralentit si celui-ci est plus long.
    q(".barre i").animate([{ transform: "scaleX(.02)" }, { transform: "scaleX(.9)", offset: 0.4 }, { transform: "scaleX(.985)" }], { duration: prevue / 0.4, easing: "linear", fill: "forwards" });
  } else if (q(".conseils p")) q(".conseils p").style.opacity = 1;
}

// L'écran est à l'image et ses animations sont lancées : le moteur peut occuper la page.
function g2e_chargement_pret() {
  var img = g2e_chargement.el && g2e_chargement.el.querySelector(".perso");
  var image = img && img.decode ? Promise.race([img.decode().catch(function () {}), new Promise(function (ok) { setTimeout(ok, 700); })]) : Promise.resolve();
  return image.then(function () {
    return new Promise(function (ok) {
      var fini = false;
      var passer = function () { if (!fini) { fini = true; ok(); } };
      requestAnimationFrame(function () { requestAnimationFrame(function () { setTimeout(passer, 120); }); });
      // Onglet caché : les images ne sont plus demandées.
      setTimeout(passer, 600);
    });
  });
}

function g2e_chargement_finir() {
  var el = g2e_chargement.el;
  if (!el) return;
  g2e_chargement.el = null;
  try { localStorage.setItem(G2E_DUREE_CLE + "-" + g2e_chargement.genre, String(Math.round(performance.now() - g2e_chargement.debut))); } catch (_) {}
  el.classList.add("fini");
  setTimeout(function () { el.remove(); }, 400);
  if (g2e_barre.etat) g2e_musique_match(g2e_barre.etat);
  else g2e_musique_moment("action");
}

// Masqué dès que le joueur a son personnage à l'écran. Dans un défi, le jeu montre lui-même la connexion et ses erreurs :
// on lui laisse la place dès qu'il affiche ses images.
function g2e_chargement_suivre() {
  var debut = performance.now();
  var images = 0;
  var arrive = 0;
  var calmes = 0;
  var avant = 0;
  var voir = function (t) {
    if (!g2e_chargement.el) return;
    images++;
    calmes = t - avant < 26 ? calmes + 1 : 0;
    avant = t;
    var m = g2e_etat.module;
    var enJeu = m && typeof m._g2e_en_jeu === "function" && m._g2e_en_jeu() === 1;
    // Les toutes premières images saccadent (le navigateur finit de préparer le moteur) : l'écran de chargement les cache, deux
    // secondes et demie au plus, sauf dans un défi.
    if (enJeu && g2e_chargement.genre !== "defi") {
      if (!arrive) { arrive = t; calmes = 0; }
      enJeu = calmes >= 15 || t - arrive > 2500;
    }
    if (enJeu || (g2e_chargement.genre === "defi" && images > 20) || performance.now() - debut > 60000) {
      // Deux images de plus : la première est encore noire.
      var finir = function () { g2e_chargement_finir(); };
      var encore = function () { requestAnimationFrame(finir); };
      finir.g2e = encore.g2e = true;
      return requestAnimationFrame(encore);
    }
    requestAnimationFrame(voir);
  };
  voir.g2e = true;
  requestAnimationFrame(voir);
}

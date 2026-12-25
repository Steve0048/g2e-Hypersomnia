// Game2Earn : la barre des joueurs et le menu, au-dessus du jeu, comme dans les autres jeux de la plateforme.
//
//   - Moi à gauche, en face à droite, avec l'avatar et le pseudo du compte ; au centre, le score et le temps de la manche.
//     L'anneau de mon avatar est ma santé ; un joueur éliminé s'estompe.
//   - Un avatar touché ouvre la fiche du joueur dans la plateforme : messages rapides, emojis, appel vocal.
//   - Le bouton du menu ouvre celui de la plateforme (son, plein écran, règles, quitter). Sur un écran tactile, un second
//     bouton règle les commandes.
//   - Au clavier : Y ouvre les messages ; Tab montre les scores détaillés, comme le score touché.
// Le score, le temps et les joueurs du match viennent du moteur (_g2e_etat_match, correctif 0009) ; les comptes, l'appel
// et les bulles viennent de la plateforme (SDK).

// La taille de la mini-carte sur un écran tactile (en pixels de la page) ; l'argent et les jauges sont juste dessous.
var G2E_MINICARTE = 108;

// Le moteur compte la mini-carte pour un écran de 1080 points de haut, puis la réduit avec l'écran. On fixe sa taille au
// départ ; si la hauteur change ensuite (plein écran, barre du navigateur), l'argent et les jauges la suivent.
var g2e_minicarte_1080 = 0;
function g2e_minicarte() {
  if (!g2e_minicarte_1080) g2e_minicarte_1080 = Math.round((G2E_MINICARTE * 1080) / Math.max(280, Math.min(window.innerWidth, window.innerHeight)));
  return g2e_minicarte_1080;
}
function g2e_bas_minicarte() {
  return Math.round((g2e_minicarte() * window.innerHeight) / 1080 + 10 / g2e_finesse());
}

var g2e_barre = { infos: null, etat: null, cartes: {}, racine: null };

function g2e_barre_style() {
  var s = document.createElement("style");
  s.textContent = [
    "#g2e-barre{position:fixed;z-index:7;top:max(6px,env(safe-area-inset-top));left:0;right:0;height:0;font-family:system-ui,sans-serif;color:#f2f6ff;pointer-events:none;user-select:none;-webkit-user-select:none}",
    "#g2e-barre .match{position:absolute;top:0;left:50%;transform:translateX(-50%);display:flex;align-items:flex-start;gap:8px}",
    "#g2e-barre .match[hidden]{display:none}",
    "#g2e-barre .camp{display:flex;gap:6px}",
    "#g2e-barre .camp.eux{flex-direction:row-reverse}",
    "#g2e-barre .joueur{position:relative;display:flex;align-items:center;gap:7px;padding:0;border:0;background:none;color:inherit;font:inherit;pointer-events:auto;cursor:pointer;touch-action:manipulation;-webkit-tap-highlight-color:transparent}",
    "#g2e-barre .eux .joueur{flex-direction:row-reverse}",
    "#g2e-barre .avatar{--v:1;position:relative;width:40px;height:40px;border-radius:50%;padding:3px;box-sizing:border-box;background:conic-gradient(var(--c) calc(var(--v)*360deg),rgba(20,28,46,.9) 0);box-shadow:0 2px 6px rgba(0,0,0,.5)}",
    "#g2e-barre .avatar span,#g2e-barre .avatar img{position:absolute;inset:3px;width:34px;height:34px;border-radius:50%;object-fit:cover;display:flex;align-items:center;justify-content:center;background:linear-gradient(160deg,#33456e,#17203a);font-weight:700;font-size:15px}",
    "#g2e-barre .avatar span svg{width:22px;height:22px;opacity:.85}",
    "#g2e-barre .avatar img[hidden]{display:none}",
    "#g2e-barre .nous{--c:#43d3ff}#g2e-barre .eux{--c:#ff5f52}",
    "#g2e-barre .joueur.mort .avatar{filter:grayscale(1) brightness(.55)}",
    "#g2e-barre .joueur.mort .nom{opacity:.5;text-decoration:line-through}",
    "#g2e-barre .joueur.parle .avatar{box-shadow:0 0 0 3px #57e38b}",
    "#g2e-barre .niveau{position:absolute;bottom:-3px;right:-4px;min-width:17px;height:17px;padding:0 3px;box-sizing:border-box;border-radius:9px;background:linear-gradient(180deg,#ffd76b,#e8a11f);color:#3a2400;font-size:10px;font-weight:800;line-height:17px;text-align:center}",
    "#g2e-barre .niveau:empty{display:none}",
    "#g2e-barre .nom{max-width:92px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:12px;font-weight:700;text-shadow:0 1px 2px #000,0 0 6px rgba(0,0,0,.8)}",
    "#g2e-barre.equipe .nom{display:none}",
    "#g2e-barre.seul .camp.eux{flex-direction:row}",
    "#g2e-barre .score{display:grid;grid-template-columns:30px 58px 30px;align-items:center;height:36px;margin-top:2px;padding:0 6px;border-radius:12px;background:linear-gradient(180deg,rgba(34,46,74,.92),rgba(12,18,34,.94));border:1px solid rgba(170,196,245,.24);box-shadow:0 2px 6px rgba(0,0,0,.45);text-align:center;font-variant-numeric:tabular-nums;pointer-events:auto;cursor:pointer;color:inherit;font:inherit;touch-action:none;-webkit-tap-highlight-color:transparent}",
    "#g2e-barre .score b{font-size:20px;font-weight:800}",
    "#g2e-barre .score b:first-child{color:#6fdcff}#g2e-barre .score b:last-child{color:#ff8a80}",
    "#g2e-barre .score i{font-style:normal;font-size:14px;font-weight:700;line-height:1.05;color:#dfe8fb}",
    "#g2e-barre .score i small{display:block;font-size:9.5px;font-weight:600;color:#9fb3d6}",
    "#g2e-barre .score.urgent i{color:#ff6d62}",
    "#g2e-barre .outils{position:absolute;top:0;right:max(8px,env(safe-area-inset-right));display:flex;gap:8px}",
    "#g2e-barre .outils button{width:40px;height:40px;padding:0;display:flex;align-items:center;justify-content:center;border-radius:13px;color:#eef4ff;background:linear-gradient(180deg,rgba(52,70,110,.92),rgba(20,28,50,.94));border:1px solid rgba(170,196,245,.3);box-shadow:inset 0 1px 0 rgba(255,255,255,.18),0 2px 6px rgba(0,0,0,.45);pointer-events:auto;cursor:pointer;touch-action:manipulation;-webkit-tap-highlight-color:transparent}",
    "#g2e-barre .outils button:active{transform:translateY(1px)}",
    "#g2e-barre .outils svg{width:22px;height:22px}",
    "#g2e-barre .gestes{position:absolute;top:48px;right:max(8px,env(safe-area-inset-right));display:flex;gap:6px;padding:6px;border-radius:15px;background:rgba(12,18,34,.94);border:1px solid rgba(170,196,245,.26);pointer-events:auto}",
    "#g2e-barre .gestes[hidden]{display:none}",
    "#g2e-barre .gestes button{min-width:44px;height:40px;padding:0 11px;border-radius:10px;border:1px solid rgba(170,196,245,.24);background:linear-gradient(180deg,rgba(60,80,122,.9),rgba(28,38,66,.95));color:#eef4ff;font:700 13px system-ui,sans-serif;touch-action:none}",
    "#g2e-barre .gestes button.appui{background:linear-gradient(180deg,#4d8dff,#2a5fd6)}",
    "#g2e-barre button:focus-visible{outline:2px solid #8fd0ff;outline-offset:2px}",
    "#g2e-barre .bulle{position:absolute;top:46px;left:0;max-width:210px;padding:8px 12px;border-radius:4px 16px 16px 16px;background:#f7faff;color:#14203a;font-size:13px;font-weight:600;line-height:1.25;box-shadow:0 6px 18px rgba(0,0,0,.45);opacity:0;transform:scale(.7);transform-origin:20px 0;transition:opacity .16s,transform .16s;pointer-events:none;width:max-content}",
    "#g2e-barre .eux .bulle{left:auto;right:0;border-radius:16px 4px 16px 16px;transform-origin:calc(100% - 20px) 0}",
    "#g2e-barre .bulle.vue{opacity:1;transform:none}",
    "#g2e-barre .bulle.image{padding:0;background:none;box-shadow:none}",
    "#g2e-barre .bulle img{display:block;width:62px;height:62px;object-fit:contain}",
    // Le bilan : la mi-temps ou la fin du match.
    "#g2e-barre .bilan{position:absolute;left:50%;top:min(74px,18vh);transform:translateX(-50%);min-width:min(340px,80vw);padding:16px 26px 18px;box-sizing:border-box;display:grid;justify-items:center;gap:6px;border-radius:20px;text-align:center;background:linear-gradient(180deg,rgba(28,39,66,.95),rgba(10,15,29,.97));border:1px solid rgba(170,196,245,.28);box-shadow:0 14px 40px rgba(0,0,0,.55);animation:g2e-bilan .35s cubic-bezier(.2,1.3,.4,1)}",
    "#g2e-barre .bilan[hidden]{display:none}",
    "#g2e-barre .bilan h2{margin:0;font-size:25px;font-weight:800;letter-spacing:-.01em}",
    "#g2e-barre .bilan.gagne h2{color:#ffd76b}#g2e-barre .bilan.perdu h2{color:#ff8a80}",
    "#g2e-barre .bilan .points{display:flex;align-items:center;gap:14px;font-size:40px;font-weight:800;line-height:1;font-variant-numeric:tabular-nums}",
    "#g2e-barre .bilan .points span{color:#6fdcff}#g2e-barre .bilan .points span:last-child{color:#ff8a80}",
    "#g2e-barre .bilan .points i{width:16px;height:4px;border-radius:2px;background:rgba(170,196,245,.45)}",
    "#g2e-barre .bilan p{margin:2px 0 0;font-size:13px;color:#b9c8e6}",
    "@keyframes g2e-bilan{from{opacity:0;transform:translateX(-50%) scale(.9)}}",
    "@media (prefers-reduced-motion:reduce){#g2e-barre .bilan{animation:none}}",
    "#g2e-barre .jauges{position:absolute;left:8px;top:114px;width:" + G2E_MINICARTE + "px;display:grid;grid-template-columns:auto 1fr;align-items:center;gap:4px 8px}",
    "#g2e-barre .jauges[hidden]{display:none}",
    "#g2e-barre .jauges b{font-size:14px;font-weight:800;line-height:1;color:#ffd873;grid-row:1/3;text-shadow:0 1px 2px #000;font-variant-numeric:tabular-nums}",
    "#g2e-barre .jauges i{display:block;height:6px;border-radius:3px;overflow:hidden;background:rgba(8,13,25,.75)}",
    "#g2e-barre .jauges i u{display:block;height:100%;width:100%;transform-origin:0 0;border-radius:3px}",
    "#g2e-barre .endurance u{background:linear-gradient(180deg,#ffc46b,#e68a1c)}#g2e-barre .energie u{background:linear-gradient(180deg,#7cecff,#1fa9d8)}",
    "@media (max-width:700px){#g2e-barre .nom{display:none}}",
    "@media (min-width:1000px) and (min-height:600px){#g2e-barre .match,#g2e-barre .outils{zoom:1.15}}",
  ].join("");
  document.head.appendChild(s);
}

var G2E_BARRE_ICONES = {
  pause: '<path d="M9 6v12M15 6v12"/>',
  bot: '<rect x="5" y="8.5" width="14" height="10" rx="3"/><path d="M12 8.5V5M9.5 13v1M14.5 13v1"/><circle cx="12" cy="4" r="1"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  menu: '<path d="M4 6.5h16M4 12h16M4 17.5h16"/>',
  commandes: '<path d="M7 8h10a5 5 0 0 1 4.8 6.3l-.7 2.5a2.5 2.5 0 0 1-4.3 1L15 15.5H9l-1.8 2.3a2.5 2.5 0 0 1-4.3-1l-.7-2.5A5 5 0 0 1 7 8Z"/><path d="M8 10.5v3M6.5 12h3M15.5 11h.01M17.5 13h.01"/>',
};

function g2e_barre_icone(nom) {
  return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + G2E_BARRE_ICONES[nom] + "</svg>";
}

function g2e_ouvrir(quoi, cote, pseudo) {
  // Au clavier et à la souris, le jeu tient le pointeur : on le rend avant d'ouvrir un panneau de la plateforme.
  if (document.pointerLockElement && document.exitPointerLock) document.exitPointerLock();
  if (g2e_tactile.toutLacher) g2e_tactile.toutLacher();
  var sdk = g2e_etat.sdk;
  if (sdk && sdk.integre) sdk.ouvrir(quoi, cote, pseudo);
}

function g2e_barre_creer() {
  if (g2e_barre.racine) return;
  g2e_barre_style();
  var r = (g2e_barre.racine = document.createElement("header"));
  r.id = "g2e-barre";
  r.innerHTML =
    '<div class="match" hidden><div class="camp nous"></div>' +
    '<button type="button" class="score" aria-label="' + g2e_dit("Scores détaillés", "Detailed scores") + '"><b>0</b><i></i><b>0</b></button>' +
    '<div class="camp eux"></div></div>' +
    '<div class="bilan" role="status" hidden><h2></h2><div class="points"><span></span><i></i><span></span></div><p></p></div>' +
    '<div class="gestes" hidden></div><div class="jauges" hidden><b></b><i class="endurance"><u></u></i><i class="energie"><u></u></i></div>' +
    '<div class="outils">' +
    '<button type="button" data-outil="plus" aria-label="' + g2e_dit("Autres commandes", "More controls") + '">' + g2e_barre_icone("plus") + "</button>" +
    '<button type="button" data-outil="pause" aria-label="Pause">' + g2e_barre_icone("pause") + "</button>" +
    '<button type="button" data-outil="commandes" hidden aria-label="' + g2e_dit("Régler les commandes", "Controls settings") + '">' + g2e_barre_icone("commandes") + "</button>" +
    '<button type="button" data-outil="menu" aria-label="Menu">' + g2e_barre_icone("menu") + "</button></div>";
  document.body.appendChild(r);
  var commandes = r.querySelector('[data-outil="commandes"]');
  commandes.style.display = g2e_ecran_tactile() ? "" : "none";
  commandes.hidden = false;
  commandes.addEventListener("click", function () { if (g2e_tactile.disposition) g2e_tactile.disposition(!document.getElementById("g2e-tactile").classList.contains("edition")); });
  // Le tutoriel, au doigt : la pause (recommencer l'étape) et les gestes rares, chacun tenu tant que le doigt reste posé.
  var tenir = function (el, touches) {
    var appui = function (oui) {
      return function (e) {
        if (e.cancelable) e.preventDefault();
        el.classList.toggle("appui", oui);
        touches.forEach(function (t) { g2e_touche(t, "geste", oui); });
      };
    };
    el.addEventListener("pointerdown", appui(true));
    ["pointerup", "pointercancel", "pointerleave"].forEach(function (t) { el.addEventListener(t, appui(false)); });
  };
  var gestes = r.querySelector(".gestes");
  var plus = r.querySelector('[data-outil="plus"]');
  var pause = r.querySelector('[data-outil="pause"]');
  plus.style.display = pause.style.display = g2e_ecran_tactile() && g2e_tutoriel() ? "" : "none";
  tenir(pause, ["pause"]);
  plus.addEventListener("click", function () { gestes.hidden = !gestes.hidden; });
  [["1", ["arme1"]], ["2", ["arme2"]], ["1+2", ["arme1", "arme2"]], [g2e_dit("2 couteaux", "2 knives"), ["couteaux"]], [g2e_dit("Lâcher", "Drop"), ["lacher"]], [g2e_dit("Ranger", "Holster"), ["ranger"]], ["Laser", ["laser"]]].forEach(function (g) {
    var b = document.createElement("button");
    b.type = "button";
    b.textContent = g[0];
    tenir(b, g[1]);
    gestes.appendChild(b);
  });
  var menu = r.querySelector('[data-outil="menu"]');
  menu.style.display = g2e_etat.sdk && g2e_etat.sdk.integre ? "" : "none";
  menu.addEventListener("click", function () { g2e_ouvrir("menu", "lui"); });

  // Le score touché montre le tableau du jeu, tant que le doigt reste posé.
  var score = r.querySelector(".score");
  var montrer = function (oui) { return function (e) { if (e.cancelable) e.preventDefault(); g2e_touche("scores", "barre", oui); document.body.classList.toggle("g2e-tableau", oui); }; };
  score.addEventListener("pointerdown", montrer(true));
  ["pointerup", "pointercancel", "pointerleave"].forEach(function (t) { score.addEventListener(t, montrer(false)); });

  // Y : les messages rapides (l'adversaire, ou moi à l'entraînement).
  window.addEventListener("keydown", function (e) {
    if (e.code !== "KeyY" && e.key !== "y" && e.key !== "Y") return;
    if (e.repeat || !g2e_barre.infos) return;
    e.stopImmediatePropagation();
    e.preventDefault();
    var lui = g2e_barre.infos.lui || (g2e_barre.infos.joueurs || []).filter(function (j) { return j.pseudo !== g2e_barre.infos.moi.pseudo; })[0];
    if (lui) g2e_ouvrir("joueur", "lui", lui.pseudo);
    else g2e_ouvrir("joueur", "moi", g2e_barre.infos.moi.pseudo);
  }, true);

  setInterval(g2e_barre_lire, 250);
}

// Le jeu garde les pseudos en ASCII et uniques : on compare sans accents, sans espaces ni ponctuation.
function g2e_nom_simple(n) {
  return String(n || "").normalize("NFD").replace(/[^A-Za-z0-9]/g, "").toLowerCase();
}

function g2e_fiche(joueur, joueurs) {
  var infos = g2e_barre.infos;
  if (!infos) return null;
  if (joueur.moi) return infos.moi;
  if (joueur.bot) return null;
  var tous = infos.joueurs && infos.joueurs.length ? infos.joueurs : [infos.moi, infos.lui].filter(Boolean);
  var n = g2e_nom_simple(joueur.pseudo);
  var f = tous.filter(function (j) { return g2e_nom_simple(j.pseudo) === n; })[0];
  // À deux, l'autre joueur est forcément lui.
  if (!f && joueurs.length === 2) f = infos.lui;
  return f || null;
}

function g2e_barre_lire() {
  var m = g2e_tactile.module;
  if (!m || typeof m._g2e_etat_match !== "function" || typeof UTF8ToString !== "function") return;
  var texte = UTF8ToString(m._g2e_etat_match());
  var bits = m._g2e_jauges ? m._g2e_jauges() : 0;
  g2e_barre.sante = (bits & 1023) / 100;
  if (bits !== g2e_barre.bits) {
    g2e_barre.bits = bits;
    var r = g2e_barre.racine;
    r.querySelector(".energie u").style.transform = "scaleX(" + Math.min(1, ((bits >> 10) & 1023) / 100) + ")";
    r.querySelector(".endurance u").style.transform = "scaleX(" + Math.min(1, ((bits >> 20) & 1023) / 300) + ")";
  }
  if (texte === g2e_barre.texte && g2e_barre.sante === g2e_barre.derniereSante) return;
  g2e_barre.texte = texte;
  // Touché : une vibration.
  if (g2e_barre.derniereSante - g2e_barre.sante > 0.01 && g2e_barre.sante > 0 && g2e_tactile.enJeu) g2e_vibrer(28);
  g2e_barre.derniereSante = g2e_barre.sante;
  if (!texte) return;
  try { g2e_barre.etat = g2e_barre_seul(JSON.parse(texte)); } catch (_) { return; }
  g2e_barre_montrer();
  g2e_musique_match(g2e_barre.etat);
  if (typeof g2e_suivre_match === "function") g2e_suivre_match(g2e_barre.etat);
}

// Chacun pour soi (course aux armes, match à mort : « but » est donné par le moteur) : mes points à gauche, et tous les autres
// en face, le meilleur d'abord. Les points sont le niveau tenu par le moteur, et non les seules éliminations.
function g2e_barre_seul(e) {
  if (!e.but) return e;
  e.camp = 1;
  e.joueurs.forEach(function (j) {
    j.camp = j.moi ? 1 : 2;
    // Un coup de couteau vaut deux points : le dernier peut dépasser le but.
    j.score = Math.min(j.niveau, e.but);
  });
  e.joueurs.sort(function (a, b) { return b.moi - a.moi || b.score - a.score || (a.pseudo < b.pseudo ? -1 : 1); });
  return e;
}

// À l'entraînement, les bots sont Herno, son clone et sa bande.
function g2e_tete_bot(nom) {
  if (!/Herno/.test(nom)) return "";
  return "assets/g2e-herno/" + (nom === "Herno" ? "tete" : nom === "Herno clone" ? "tete-clone" : nom.length % 2 ? "ami" : "ami-2") + ".webp";
}

function g2e_minutes(s) {
  return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0");
}

function g2e_barre_montrer() {
  var r = g2e_barre.racine;
  var e = g2e_barre.etat;
  if (!r || !e) return;
  var match = r.querySelector(".match");
  match.hidden = !e.joueurs.length;
  // Mon camp à gauche ; un spectateur garde le premier camp à gauche.
  var nous = e.camp && e.joueurs.some(function (j) { return j.camp === e.camp; }) ? e.camp : (e.joueurs[0] || {}).camp;
  var camps = [
    e.joueurs.filter(function (j) { return j.camp === nous; }).sort(function (a, b) { return b.moi - a.moi; }),
    e.joueurs.filter(function (j) { return j.camp !== nous; }),
  ];
  r.classList.toggle("equipe", e.joueurs.length > 2);
  r.classList.toggle("seul", !!e.but);
  camps.forEach(function (joueurs, i) {
    var camp = r.querySelector(i ? ".eux" : ".nous");
    var garde = {};
    joueurs.slice(0, 5).forEach(function (j, rang) {
      var cle = i + ":" + j.pseudo;
      garde[cle] = true;
      var c = g2e_barre.cartes[cle] || (g2e_barre.cartes[cle] = g2e_barre_carte());
      var f = g2e_fiche(j, e.joueurs);
      var nom = f ? f.pseudo : j.moi && !g2e_barre.infos ? g2e_dit("Toi", "You") : j.pseudo;
      c.joueur = { moi: j.moi, pseudo: nom, fiche: f };
      if (c.nom.textContent !== nom) c.nom.textContent = nom;
      c.niveau.textContent = e.but ? String(j.score) : f && f.niveau ? f.niveau : "";
      c.racine.style.order = rang;
      if (j.bot) { if (!c.initiale.firstElementChild) c.initiale.innerHTML = g2e_barre_icone("bot"); }
      else c.initiale.textContent = nom.slice(0, 1).toUpperCase();
      var avatar = (f && f.avatar) || (j.bot ? g2e_tete_bot(j.pseudo) : "");
      if (avatar && c.image.getAttribute("src") !== avatar) { c.image.src = avatar; c.image.hidden = false; }
      if (!avatar) c.image.hidden = true;
      c.racine.classList.toggle("mort", !j.vivant);
      c.racine.classList.toggle("parle", !!(f && f.appel && f.parle && !f.muet));
      c.racine.setAttribute("aria-label", nom + (f ? g2e_dit(" : messages, emojis et appel", ": messages, emojis and call") : "") + (e.but ? ", " + j.score + g2e_dit(j.score > 1 ? " points" : " point", j.score === 1 ? " point" : " points") : ""));
      c.avatar.style.setProperty("--v", j.moi ? Math.min(1, g2e_barre.sante).toFixed(2) : "1");
      if (c.racine.parentNode !== camp) camp.appendChild(c.racine);
    });
    Array.prototype.slice.call(camp.children).forEach(function (el) {
      var cle = Object.keys(g2e_barre.cartes).filter(function (k) { return g2e_barre.cartes[k].racine === el; })[0];
      if (garde[cle]) return;
      el.remove();
      delete g2e_barre.cartes[cle];
    });
  });
  var moi = e.joueurs.filter(function (j) { return j.moi; })[0];
  var jauges = r.querySelector(".jauges");
  jauges.hidden = !moi || !g2e_tactile.ecranTactile;
  jauges.style.top = g2e_bas_minicarte() + 6 + "px";
  if (moi) jauges.querySelector("b").textContent = e.economie ? "$" + moi.argent : "";
  var points = r.querySelectorAll(".score b");
  points[0].textContent = camps[0].length ? camps[0][0].score : 0;
  points[1].textContent = camps[1].length ? camps[1][0].score : 0;
  g2e_barre_bilan(e, moi, camps);
  var temps = r.querySelector(".score i");
  var petit = "";
  var grand = "";
  var partie = g2e_etat.partie;
  if (e.echauffement && partie && e.joueurs.length < partie.joueurs) { grand = e.joueurs.length + "/" + partie.joueurs; petit = g2e_dit("joueurs", "players"); }
  else if (e.echauffement) { grand = e.avant ? g2e_minutes(e.avant) : g2e_dit("Prêt", "Ready"); petit = g2e_dit("échauffement", "warmup"); }
  // La dernière minute d'un match chacun pour soi : le temps, au bout duquel le meilleur score gagne.
  else if (e.but && partie && e.reste <= 60) {
    var scores = e.joueurs.map(function (j) { return j.score; }).sort(function (a, b) { return b - a; });
    grand = g2e_minutes(e.reste);
    // À égalité au bout du temps, on joue encore cinq minutes au plus : le premier qui passe devant gagne.
    petit = e.reste < 1 && scores[0] === scores[1] ? g2e_dit("prolongation", "overtime") : g2e_dit("reste", "left");
  }
  else if (e.but) { grand = e.but; petit = g2e_dit("pour gagner", "to win"); }
  else if (e.bombe) { grand = g2e_minutes(e.bombe); petit = g2e_dit("bombe", "bomb"); }
  else if (e.gele) { grand = g2e_minutes(e.gele); petit = g2e_dit("achats", "buy"); }
  else { grand = g2e_minutes(e.reste); petit = g2e_dit("manche ", "round ") + (e.manche + 1); }
  var html = "<span>" + grand + "</span>" + (petit ? "<small>" + petit + "</small>" : "");
  if (temps.innerHTML !== html) temps.innerHTML = html;
  r.querySelector(".score").classList.toggle("urgent", !e.echauffement && (e.but ? Math.max(points[0].textContent, points[1].textContent) >= e.but - 1 : e.bombe > 0 || (!e.gele && e.reste <= 15)));
}

// À la mi-temps et à la fin : qui mène, le score, et ce qui suit. Les commandes s'effacent pendant ce temps.
function g2e_barre_bilan(e, moi, camps) {
  var el = g2e_barre.racine.querySelector(".bilan");
  var visible = !!e.bilan && !e.echauffement && camps[0].length > 0 && camps[1].length > 0;
  el.hidden = !visible;
  document.body.classList.toggle("g2e-bilan", visible);
  if (!visible) return;
  var nous = camps[0][0].score;
  var eux = camps[1][0].score;
  var fin = e.bilan === 2;
  el.classList.toggle("gagne", !!moi && nous > eux);
  el.classList.toggle("perdu", fin && !!moi && nous < eux);
  el.querySelector("h2").textContent = !fin ? g2e_dit("Mi-temps", "Half-time")
    : !moi ? g2e_dit("Match terminé", "Match over")
    : nous > eux ? g2e_dit("Victoire", "Victory") : nous < eux ? g2e_dit("Défaite", "Defeat") : g2e_dit("Égalité", "Draw");
  var points = el.querySelectorAll(".points span");
  points[0].textContent = nous;
  points[1].textContent = eux;
  el.querySelector("p").textContent = fin
    ? e.but && nous < eux ? camps[1][0].pseudo + g2e_dit(" l'emporte", " wins") : g2e_etat.bots ? g2e_dit("Le niveau des bots s'adapte pour la prochaine partie", "The bots' level adapts for your next game") : g2e_dit("Le résultat arrive sur Game2Earn", "The result is on its way to Game2Earn")
    : g2e_dit("Changement de camp dans ", "Switching sides in ") + e.suite + " s";
}

function g2e_barre_carte() {
  var b = document.createElement("button");
  b.type = "button";
  b.className = "joueur";
  b.innerHTML = '<span class="avatar"><span></span><img alt="" hidden draggable="false"><em class="niveau"></em></span><span class="nom"></span><span class="bulle"></span>';
  var c = {
    racine: b, avatar: b.querySelector(".avatar"), initiale: b.querySelector(".avatar span"), image: b.querySelector("img"),
    niveau: b.querySelector(".niveau"), nom: b.querySelector(".nom"), bulle: b.querySelector(".bulle"), joueur: null, minuterie: 0,
  };
  c.niveau.style.fontStyle = "normal";
  c.image.addEventListener("error", function () { c.image.hidden = true; });
  b.addEventListener("click", function () {
    if (c.joueur && c.joueur.fiche) g2e_ouvrir("joueur", c.joueur.moi ? "moi" : "lui", c.joueur.fiche.pseudo);
  });
  return c;
}

// Un message ou un emoji envoyé par un joueur : une bulle sous son avatar.
function g2e_barre_bulle(b) {
  var infos = g2e_barre.infos;
  var de = b.pseudo || (infos && (b.cote === "moi" ? infos.moi : infos.lui) || {}).pseudo;
  var c = null;
  Object.keys(g2e_barre.cartes).forEach(function (k) {
    var x = g2e_barre.cartes[k];
    if (x.joueur && (x.joueur.pseudo === de || (!de && x.joueur.moi === (b.cote === "moi")))) c = x;
  });
  if (!c) return;
  c.bulle.textContent = "";
  if (b.image) {
    var i = document.createElement("img");
    i.src = b.image;
    i.alt = "";
    c.bulle.appendChild(i);
  } else c.bulle.textContent = b.texte || "";
  c.bulle.classList.toggle("image", !!b.image);
  c.bulle.classList.add("vue");
  clearTimeout(c.minuterie);
  c.minuterie = setTimeout(function () { c.bulle.classList.remove("vue"); }, 3200);
}

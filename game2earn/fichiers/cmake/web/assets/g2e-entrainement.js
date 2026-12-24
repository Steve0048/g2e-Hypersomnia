// Game2Earn : l'écran de l'entraînement. Le joueur choisit une partie contre Herno et sa bande (carte et format), jouée sur son
// appareil et sans connexion, ou le tutoriel du jeu. Son dernier choix est gardé sur l'appareil.
// Le niveau des bots se règle tout seul : il monte après une victoire et descend après une défaite.

var G2E_ENTRAINEMENT_CLE = "g2e-hypersomnia-entrainement";
var G2E_MANCHES_BOTS = 5;
var G2E_NIVEAU_CLE = "g2e-hypersomnia-niveau-bots";
var G2E_NIVEAUX_BOTS = ["VERY_EASY", "EASY", "MEDIUM", "HARD"];

function g2e_niveau_bots() {
  var n = 1;
  try {
    var garde = parseInt(localStorage.getItem(G2E_NIVEAU_CLE), 10);
    if (garde >= 0 && garde < G2E_NIVEAUX_BOTS.length) n = garde;
  } catch (_) {}
  return n;
}

function g2e_adapter_bots(victoire) {
  var n = Math.min(G2E_NIVEAUX_BOTS.length - 1, Math.max(0, g2e_niveau_bots() + (victoire ? 1 : -1)));
  try { localStorage.setItem(G2E_NIVEAU_CLE, String(n)); } catch (_) {}
}

function g2e_choisir_entrainement(suite) {
  var choix = { carte: "fy_minilab", taille: 1 };
  try {
    var garde = JSON.parse(localStorage.getItem(G2E_ENTRAINEMENT_CLE) || "null") || {};
    if (["fy_minilab", "de_silo", "de_cyberaqua"].indexOf(garde.carte) >= 0) choix.carte = garde.carte;
    if ([1, 2, 3].indexOf(garde.taille) >= 0) choix.taille = garde.taille;
  } catch (_) {}

  var style = document.createElement("style");
  style.textContent = [
    "#g2e-choix{position:fixed;inset:0;z-index:8;display:flex;align-items:center;justify-content:center;box-sizing:border-box;overflow:auto;color:#eef4ff;font-family:system-ui,sans-serif;",
    "padding:max(12px,env(safe-area-inset-top)) max(16px,env(safe-area-inset-right)) max(12px,env(safe-area-inset-bottom)) max(16px,env(safe-area-inset-left));background:radial-gradient(120% 90% at 50% 0,#1c2b4a 0,#0b1120 60%,#070a13 100%)}",
    "#g2e-choix form{width:min(720px,100%);margin:auto;display:grid;gap:14px}",
    "#g2e-choix h1{margin:0;font-size:22px;font-weight:800;letter-spacing:-.01em}",
    "#g2e-choix fieldset{margin:0;padding:0;border:0;min-width:0}",
    "#g2e-choix legend{padding:0;margin-bottom:7px;font-size:13px;font-weight:600;color:#a9bbdc}",
    "#g2e-choix input{position:absolute;opacity:0;pointer-events:none}",
    "#g2e-choix .cartes{display:grid;grid-template-columns:repeat(3,1fr);gap:10px}",
    "#g2e-choix .cartes span{position:relative;display:block;height:clamp(84px,24vh,150px);border-radius:16px;overflow:hidden;border:2px solid rgba(160,190,240,.18);background:#101a2e center/cover;cursor:pointer;transition:border-color .15s,transform .15s}",
    "#g2e-choix .cartes b{position:absolute;inset:auto 0 0 0;padding:18px 11px 8px;font-size:14px;line-height:1.2;background:linear-gradient(transparent,rgba(5,9,18,.92))}",
    "#g2e-choix .cartes small{display:block;font-size:11.5px;font-weight:500;color:#b9c8e6}",
    "#g2e-choix input:checked+span{border-color:#5fa4ff}",
    "#g2e-choix .cartes input:checked+span{box-shadow:0 0 0 3px rgba(95,164,255,.28)}",
    "#g2e-choix .segments{display:flex;gap:4px;padding:4px;border-radius:14px;background:rgba(0,0,0,.34);border:1px solid rgba(160,190,240,.12)}",
    "#g2e-choix .segments label{flex:1}",
    "#g2e-choix .segments span{display:block;padding:10px 4px;border-radius:10px;text-align:center;font-size:13px;font-weight:700;color:#b9c8e6;cursor:pointer}",
    "#g2e-choix .segments input:checked+span{color:#fff;background:linear-gradient(180deg,#4d8dff,#2a5fd6);box-shadow:inset 0 1px 0 rgba(255,255,255,.3),0 2px 6px rgba(20,60,160,.5)}",
    "#g2e-choix input:focus-visible+span,#g2e-choix button:focus-visible{outline:2px solid #a8d4ff;outline-offset:2px}",
    "#g2e-choix .actions{display:grid;grid-template-columns:1fr 1.5fr;gap:10px}",
    "#g2e-choix button{height:50px;border-radius:15px;font:700 15px system-ui,sans-serif;color:#eef4ff;cursor:pointer;touch-action:manipulation;border:1px solid rgba(170,196,245,.26);background:linear-gradient(180deg,rgba(60,80,122,.75),rgba(28,38,66,.85));box-shadow:inset 0 1px 0 rgba(255,255,255,.14)}",
    "#g2e-choix button.jouer{color:#fff;border-color:rgba(255,190,180,.5);background:linear-gradient(180deg,#f2604f,#bf2c2a);box-shadow:inset 0 1px 0 rgba(255,255,255,.35),0 6px 18px rgba(190,40,40,.35)}",
    "#g2e-choix button.jouer{display:flex;align-items:center;justify-content:center;gap:9px;border-color:rgba(255,205,150,.55);background:linear-gradient(180deg,#ff8f3a,#e2560f);box-shadow:inset 0 1px 0 rgba(255,255,255,.4),0 6px 18px rgba(226,86,15,.35)}",
    "#g2e-choix button.jouer img{width:34px;height:34px;margin:-4px 0}",
    "#g2e-choix button:active{transform:translateY(1px)}",
    "@media (max-height:380px){#g2e-choix form{gap:9px}#g2e-choix h1{font-size:18px}#g2e-choix button{height:44px}#g2e-choix legend{margin-bottom:4px}#g2e-choix .segments span{padding:8px 4px}}",
  ].join("");
  document.head.appendChild(style);

  var carte = function (id, nom, note) {
    return '<label><input type="radio" name="carte" value="' + id + '"' + (choix.carte === id ? " checked" : "") + '><span style="background-image:url(assets/g2e-cartes/' + id + '.jpg)"><b>' + nom + "<small>" + note + "</small></b></span></label>";
  };
  var segment = function (nom, valeur, texte) {
    return '<label><input type="radio" name="' + nom + '" value="' + valeur + '"' + (String(choix[nom]) === String(valeur) ? " checked" : "") + "><span>" + texte + "</span></label>";
  };
  var el = document.createElement("div");
  el.id = "g2e-choix";
  el.innerHTML = "<form><h1>" + g2e_dit("Entraînement", "Training") + "</h1>" +
    "<fieldset><legend>" + g2e_dit("Carte", "Map") + '</legend><div class="cartes">' +
    carte("fy_minilab", "Minilab", g2e_dit("Petite, combats rapides", "Small, fast fights")) +
    carte("de_silo", "Silo", g2e_dit("Moyenne", "Medium")) +
    carte("de_cyberaqua", "Cyberaqua", g2e_dit("Grande, plus tactique", "Large, more tactical")) + "</div></fieldset>" +
    "<fieldset><legend>" + g2e_dit("Format", "Format") + '</legend><div class="segments">' +
    segment("taille", 1, g2e_dit("1 contre 1", "1 vs 1")) + segment("taille", 2, g2e_dit("2 contre 2", "2 vs 2")) + segment("taille", 3, g2e_dit("3 contre 3", "3 vs 3")) + "</div></fieldset>" +
    '<div class="actions"><button type="button" class="apprendre">' + g2e_dit("Apprendre à jouer", "Learn to play") + '</button><button type="button" class="jouer">' + '<img src="assets/g2e-herno/tete.webp" alt="" draggable="false">' + g2e_dit("Jouer contre Herno", "Play against Herno") + "</button></div></form>";
  document.body.appendChild(el);

  var form = el.querySelector("form");
  var finir = function (resultat) {
    suite(resultat);
    // L'écran de chargement est déjà par-dessus : pas de noir entre les deux.
    requestAnimationFrame(function () { el.remove(); style.remove(); });
  };
  el.querySelector("button.apprendre").addEventListener("click", function () { finir({ apprendre: true }); });
  // Un clic, et pas l'envoi du formulaire : le cadre de la plateforme (sandbox) interdit d'envoyer un formulaire.
  el.querySelector("button.jouer").addEventListener("click", function () {
    var d = new FormData(form);
    choix = { carte: d.get("carte"), taille: Number(d.get("taille")) };
    try { localStorage.setItem(G2E_ENTRAINEMENT_CLE, JSON.stringify(choix)); } catch (_) {}
    finir(Object.assign({ manches: G2E_MANCHES_BOTS, niveau: G2E_NIVEAUX_BOTS[g2e_niveau_bots()] }, choix));
  });
}

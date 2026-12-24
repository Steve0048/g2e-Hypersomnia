// Game2Earn : la musique du jeu.
//
// Hypersomnia ne joue son thème que dans son menu, que personne ne voit dans la plateforme : une partie se jouait donc
// sans musique. La page le joue elle-même, présent au choix et au chargement, plus discret pendant les achats et les
// bilans, en retrait pendant l'action pour laisser entendre les pas et les tirs. À l'échauffement, le moteur lançait le même
// thème, presque inaudible et hors du réglage « Musique » : il ne reçoit plus qu'un silence (g2e-chargement.js).
//
// Le fichier est lu au fil de l'eau par le navigateur, hors du fil de la page : ni la mémoire d'un morceau décodé, ni un
// arrêt pendant que le moteur démarre. Il est gardé en entier d'abord : Safari exige sinon un serveur qui sait le découper.

var G2E_VOLUMES_MUSIQUE = { attente: 0.5, pause: 0.32, action: 0.13 };

var g2e_musique = { ctx: null, gain: null, el: null, son: true, voulue: true, moment: "attente", demandee: false };

function g2e_musique_demarrer() {
  if (g2e_musique.demandee) return;
  g2e_musique.demandee = true;
  g2e_musique.voulue = g2e_lire_reglages().musique;
  fetch(new URL("assets/g2e-musique.mp3", document.baseURI), { cache: "force-cache" })
    .then(function (r) {
      if (!r.ok) throw new Error("g2e-musique.mp3 : " + r.status);
      return r.arrayBuffer();
    })
    .then(function (d) {
      var C = window.AudioContext || window.webkitAudioContext;
      var el = (g2e_musique.el = new Audio());
      el.src = URL.createObjectURL(new Blob([d], { type: "audio/mpeg" }));
      el.loop = true;
      // Le volume d'un élément audio est ignoré sur iPhone : il se règle dans un contexte audio.
      var ctx = (g2e_musique.ctx = new C({ latencyHint: "playback" }));
      g2e_musique.gain = ctx.createGain();
      g2e_musique.gain.gain.value = 0;
      ctx.createMediaElementSource(el).connect(g2e_musique.gain);
      g2e_musique.gain.connect(ctx.destination);
      ["pointerdown", "keydown", "touchstart", "touchend"].forEach(function (type) {
        window.addEventListener(type, g2e_musique_regler, true);
      });
      document.addEventListener("visibilitychange", g2e_musique_regler);
      g2e_musique_regler();
    })
    .catch(function (e) { console.warn("Game2Earn : pas de musique", e); });
}

// Met la musique au volume du moment, ou en pause : rien ne tourne quand on ne l'entend pas.
function g2e_musique_regler() {
  var m = g2e_musique;
  if (!m.ctx) return;
  var volume = m.son && m.voulue && document.visibilityState === "visible" ? G2E_VOLUMES_MUSIQUE[m.moment] : 0;
  if (volume !== m.volume) {
    m.volume = volume;
    m.gain.gain.setTargetAtTime(volume, m.ctx.currentTime, 0.5);
    clearTimeout(m.arret);
    if (!volume) {
      m.arret = setTimeout(function () {
        m.el.pause();
        m.ctx.suspend().catch(function () {});
      }, document.visibilityState === "visible" ? 2500 : 0);
    }
  }
  if (!volume) return;
  // Le navigateur refuse le son avant un geste du joueur : on réessaie à chaque geste, sans rien afficher.
  if (m.ctx.state !== "running") m.ctx.resume().catch(function () {});
  if (m.el.paused) m.el.play().catch(function () {});
}

function g2e_musique_moment(moment) {
  if (g2e_musique.moment === moment) return;
  g2e_musique.moment = moment;
  g2e_musique_regler();
}

// L'état du match, relevé par la barre (g2e-barre.js).
function g2e_musique_match(e) {
  if (g2e_chargement.el) return;
  g2e_musique_moment(e.echauffement || e.gele || e.bilan ? "pause" : "action");
}

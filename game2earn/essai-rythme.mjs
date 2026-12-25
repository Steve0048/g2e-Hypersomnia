// Le limiteur d'images d'un téléphone (g2e-tactile.js) et l'écran de chargement (g2e-chargement.js), sans navigateur : un écran
// simulé à 60, 90 ou 120 images par seconde, un moteur qui demande chaque image, et un rythme réduit gardé de la partie d'avant.
// L'écran de chargement doit partir dès que le joueur est en jeu. Lancer : node game2earn/essai-rythme.mjs
import { readFileSync } from "node:fs";

const assets = new URL("fichiers/cmake/web/assets/", import.meta.url);
const lire = (f) => readFileSync(new URL(f, assets), "utf8").replace(/\r\n/g, "\n");
const bloc = (texte, debut, fin) => {
  const i = texte.indexOf(debut);
  const j = texte.indexOf(fin, i);
  if (i < 0 || j < 0) throw new Error("introuvable : " + debut);
  return texte.slice(i, j + fin.length);
};
const limiteur = bloc(lire("g2e-tactile.js"), "// Chaque image du moteur", "\n})();");
const suivi = bloc(lire("g2e-chargement.js"), "function g2e_chargement_suivre()", "\n}");

/** Joue `secondes` de jeu ; rend l'instant où l'écran part, et les images calculées par le moteur. */
function jouer({ hz, pas, moteurDabord, genre = "bots" }) {
  let file = [];
  let t = 1000;
  const window = { requestAnimationFrame: (f) => (file.push(f), file.length) };
  const travail = { total: 0, debut: 0, vu: 0, periode: 1000 / hz, pas, images: 0, tard: 0, duree: 0, tours: 0, ecarts: [] };
  let images = 0;
  let parti = null;
  new Function(
    "window", "performance", "g2e_travail", "g2e_tactile", "g2e_mesurer_ecran", "g2e_chargement", "g2e_etat", "g2e_chargement_finir", "moteur", "moteurDabord",
    limiteur + "\nvar requestAnimationFrame = function (f) { return window.requestAnimationFrame(f); };\n" + suivi +
      "\nif (moteurDabord) moteur(requestAnimationFrame); g2e_chargement_suivre(); if (!moteurDabord) moteur(requestAnimationFrame);"
  )(
    window, { now: () => t }, travail, { ecranTactile: true }, () => { travail.ecarts.length = 0; }, { el: {}, genre }, { module: { _g2e_en_jeu: () => 1 } },
    () => { parti ??= t; },
    (rAF) => { const image = () => { images++; rAF(image); }; rAF(image); },
    moteurDabord
  );
  for (let i = 0; i < hz * 6; i++) {
    t += 1000 / hz;
    const f = file;
    file = [];
    for (const g of f) g(t);
  }
  return { parti: parti && Math.round(parti - 1000), ips: Math.round(images / 6) };
}

let echecs = 0;
for (const hz of [60, 90, 120]) for (const pas of [1, 2, 3, 4]) for (const moteurDabord of [true, false]) for (const genre of ["bots", "defi"]) {
  const r = jouer({ hz, pas, moteurDabord, genre });
  const ok = r.parti !== null && r.parti < 3000 && Math.abs(r.ips - hz / pas) <= 2;
  if (!ok) echecs++;
  console.log(`${ok ? "ok   " : "ÉCHEC"} ${hz} Hz, une image sur ${pas}, ${genre}, moteur ${moteurDabord ? "d'abord" : "ensuite"} : écran parti ${r.parti === null ? "JAMAIS" : "après " + r.parti + " ms"}, ${r.ips} images/s`);
}
console.log(echecs ? `${echecs} échec(s).` : "Tout est bon.");
process.exit(echecs ? 1 : 0);

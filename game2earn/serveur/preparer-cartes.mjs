// Les cartes prêtes pour la course aux armes et le match à mort : la description de chaque carte est coupée en deux là où
// vont les règles du mode « gun_game ». Au départ d'un match, demarrer.sh y met les règles reçues de Game2Earn. La page du
// jeu écrit exactement la même description de son côté (g2e_preparer_carte) : le serveur n'admet qu'une carte identique.
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs"
import { join } from "node:path"

const [arenes, sortie] = process.argv.slice(2)
mkdirSync(sortie, { recursive: true })
for (const nom of readdirSync(arenes)) {
  let carte
  try {
    carte = JSON.parse(readFileSync(join(arenes, nom, `${nom}.json`), "utf8"))
  } catch {
    continue
  }
  if (!carte.game_modes) continue
  carte.game_modes.gun_game = "@@G2E@@"
  const [avant, apres, trop] = JSON.stringify(carte).split('"@@G2E@@"')
  if (apres === undefined || trop !== undefined) throw new Error(`Carte ${nom} : place des règles introuvable`)
  writeFileSync(join(sortie, `${nom}.avant`), avant)
  writeFileSync(join(sortie, `${nom}.apres`), apres)
  console.log("Carte prête :", nom)
}

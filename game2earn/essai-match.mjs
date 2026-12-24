// Game2Earn : un match de bout en bout, sans Edgegap ni hypersomnia.io.
//
// node essai-match.mjs preparer
//   Crée les clés de compte des deux places (comme le Worker g2e-hypersomnia) et écrit essai.env, les variables du
//   serveur du match : un tournoi à deux, chaque place liée à son compte, un mot de passe.
// node essai-match.mjs <dossier du client web> <adresse ws/wss de la mise en relation>
//   Le serveur du match (notre image) tourne déjà avec essai.env. On sert le client comme la plateforme (dans un cadre),
//   avec un faux Worker qui donne l'accès à la place 1 ; Chrome reçoit « demarrer » et doit entrer dans le match tout
//   seul : pseudo, mot de passe, clé de compte et mise en relation donnés par la page, rien à taper.
import { createServer } from "node:http"
import { generateKeyPairSync } from "node:crypto"
import { createReadStream, readFileSync, statSync, writeFileSync } from "node:fs"
import { extname, join, normalize } from "node:path"

const cle = () => {
    const { publicKey, privateKey } = generateKeyPairSync("ed25519")
    const graine = privateKey.export({ format: "der", type: "pkcs8" }).subarray(-32).toString("hex")
    const publique = publicKey.export({ format: "der", type: "spki" }).subarray(-32).toString("hex")
    return { cle: `hypersomnia-key-v1:${graine}`, compte: `0x${publique}` }
}

if (process.argv[2] === "preparer") {
  const places = [{ pseudo: "Testeur_G2E", ...cle() }, { pseudo: "Adversaire", ...cle() }]
  writeFileSync("essai-places.json", JSON.stringify(places))
  writeFileSync(
    "essai.env",
    [
      "HYPERSOMNIA_TOURNAMENT_TEAM_SIZE=1",
      `HYPERSOMNIA_TOURNAMENT_TEAMS=${places.map((p) => `${p.pseudo}=${p.compte}`).join("; ")}`,
      "HYPERSOMNIA_TOURNAMENT_MAPS=de_silo",
      "HYPERSOMNIA_TOURNAMENT_NAME=Game2Earn essai",
      "HYPERSOMNIA_TOURNAMENT_ROUND_1_MAX_WAIT=10",
      "HYPERSOMNIA_TOURNAMENT_PAGE=off",
      "HYPERSOMNIA_PASSWORD=essai",
      "HYPERSOMNIA_SERVER_NAME=Game2Earn essai",
      "HYPERSOMNIA_DAILY_UPDATE=off",
    ].join("\n") + "\n"
  )
  console.log("Places :", places.map((p) => `${p.pseudo}=${p.compte.slice(0, 10)}...`).join(", "))
  process.exit(0)
}

const { default: puppeteer } = await import("puppeteer-core")
const [dossier, signalisation] = process.argv.slice(2)
if (!dossier || !signalisation) throw new Error("Usage : node essai-match.mjs <client> <ws://hôte:port>")
const places = JSON.parse(readFileSync("essai-places.json", "utf8"))

const BANC = `<!doctype html><meta charset="utf-8"><title>Banc Game2Earn</title>
<style>body{margin:0;background:#111}iframe{width:100vw;height:100vh;border:0}</style>
<iframe id="f" src="index.html" sandbox="allow-scripts allow-same-origin allow-pointer-lock"></iframe>
<script>
const f = document.getElementById("f")
window.journal = []
window.addEventListener("message", (e) => { if (e.source === f.contentWindow) window.journal.push(e.data) })
window.demarrer = () => f.contentWindow.postMessage({ source: "g2e-plateforme", type: "demarrer", graine: 7, son: false, niveau: 3, langue: "fr",
  salle: { serveur: location.origin, code: "essai00000", place: 0, jeton: "0123456789abcdef0123456789abcdef", pause: false } }, "*")
</script>`

// L'accès que le faux Worker donne à la page : celui de la place 1, puis celui d'un imposteur.
const acces = (pseudo, cle) => ({ etat: "pret", lien: "https://jeu.example/game/127.0.0.1:8412", signalisation, pseudo, motDePasse: "essai", cle })
let ACCES = acces(places[0].pseudo, places[0].cle)

// Le SDK de la plateforme, réduit au protocole (Jeux/sdk/g2e-sdk.js de Game2Earn) : la release n'a pas le sien.
const SDK = `const integre = window.parent !== window
const ecouteurs = { demarrer: [], son: [] }
const envoyer = (m) => integre && window.parent.postMessage({ source: "g2e-jeu", ...m }, "*")
window.addEventListener("message", (e) => {
  if (e.source !== window.parent || !e.data || e.data.source !== "g2e-plateforme") return
  for (const f of ecouteurs[e.data.type] ?? []) f(e.data)
})
export const g2e = { integre, pret: () => envoyer({ type: "pret" }), score: (n) => envoyer({ type: "score", score: n }),
  fin: (n) => envoyer({ type: "fin", score: n }), surDemarrer: (f) => ecouteurs.demarrer.push(f),
  surSon: (f) => ecouteurs.son.push((m) => f(m.actif)), surBarre: () => {}, surBulle: () => {}, ouvrir: () => {} }`

const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".wasm": "application/wasm", ".data": "application/octet-stream", ".ico": "image/x-icon" }
createServer((req, res) => {
  const chemin = normalize(decodeURIComponent((req.url ?? "/").split("?")[0]))
  if (chemin === "/banc.html" || chemin === "/") return res.writeHead(200, { "content-type": TYPES[".html"] }).end(BANC)
  if (chemin.startsWith("/salles/")) return res.writeHead(200, { "content-type": TYPES[".json"] }).end(JSON.stringify(ACCES))
  if (chemin === "/g2e-sdk.js") return res.writeHead(200, { "content-type": TYPES[".js"] }).end(SDK)
  if (chemin === "/server_list") return res.writeHead(200, { "content-type": "application/octet-stream" }).end()
  const fichier = join(dossier, chemin === "/index.html" ? "Hypersomnia.html" : chemin)
  try {
    const taille = statSync(fichier).size
    res.writeHead(200, { "content-type": TYPES[extname(fichier)] ?? "application/octet-stream", "content-length": taille })
    createReadStream(fichier).pipe(res)
  } catch {
    res.writeHead(404).end()
  }
}).listen(8765)

const attendre = (ms) => new Promise((r) => setTimeout(r, ms))
const ouvrir = () => puppeteer.launch({
  executablePath: process.env.CHROME ?? "/usr/bin/google-chrome",
  headless: true,
  protocolTimeout: 1_800_000,
  args: ["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", "--window-size=1280,720"],
})
const navigateur = await ouvrir()
const t0 = Date.now()
const temps = () => `${((Date.now() - t0) / 1000).toFixed(0).padStart(4)} s`

// Un joueur ouvre la page du jeu, reçoit « demarrer » et entre seul dans le match. Rend s'il est entré, et s'il a été
// refusé ou sorti.
async function jouer(nom, capture) {
  const page = await navigateur.newPage()
  await page.setViewport({ width: 1280, height: 720 })

  let entre = false
  let echec = ""
  page.on("console", (m) => {
    const t = m.text()
    if (t.startsWith("set_status: Downloading data")) return
    console.log(temps(), `[${nom}]`, t.slice(0, 240))
    if (t.includes("Sent initial client configuration to the server")) entre = true
    if (/hypersomnia\.io/.test(t)) console.log(temps(), "!!! appel à hypersomnia.io :", t.slice(0, 200))
    if (/to 'disconnected'|Wrong password|password is incorrect|Connection failed|[Kk]icked|wrong match|not on the roster|already taken|SDK introuvable/.test(t)) echec = echec || t.slice(0, 200)
  })
  page.on("pageerror", (e) => {
    console.log(temps(), "[erreur page]", String(e.stack || e).slice(0, 3000))
    // Le moteur arrêté (RuntimeError) : inutile d'attendre la suite.
    if (/RuntimeError|Aborted/.test(String(e))) echec = echec || `plantage du jeu : ${String(e).slice(0, 160)}`
  })
  page.on("request", (r) => {
    if (/hypersomnia\.io/.test(r.url())) console.log(temps(), "!!! requête vers hypersomnia.io :", r.url())
  })

  await page.goto("http://localhost:8765/banc.html", { waitUntil: "domcontentloaded" })

  for (let i = 0; i < 600; i++) {
    await attendre(1000)
    const j = await page.evaluate(() => window.journal.map((m) => m.type))
    if (j.includes("pret")) break
  }
  console.log(temps(), "« pret » reçu, « demarrer » envoyé")
  await page.evaluate(() => window.demarrer())

  for (let i = 0; i < 600 && !entre && !echec; i++) await attendre(1000)
  // 30 secondes dans le match : le serveur vérifie le compte de la place juste après l'entrée.
  if (entre) for (let i = 0; i < 30 && !echec; i++) await attendre(1000)
  await page.screenshot({ path: capture })
  await page.close()
  return { entre, echec }
}

const vrai = await jouer("joueur", "essai-match.png")
if (!vrai.entre || vrai.echec) {
  await navigateur.close()
  console.log(`ÉCHEC : le joueur n'est pas entré dans le match, ou en a été sorti. ${vrai.echec}`)
  process.exit(1)
}
console.log(temps(), "RÉUSSI : le joueur est entré dans le match par notre mise en relation.")

// Essai négatif : un imposteur prend le pseudo de l'adversaire, avec une autre clé que celle de sa place. Le serveur
// doit le sortir (« Connected to a wrong match »).
ACCES = acces(places[1].pseudo, cle().cle)
const faux = await jouer("imposteur", "essai-imposteur.png")
await navigateur.close()
if (faux.entre && !faux.echec) {
  console.log("ÉCHEC : un joueur sans la clé de la place est resté dans le match.")
  process.exit(1)
}
console.log(temps(), `RÉUSSI : le joueur sans la bonne clé n'a pas pris la place (${faux.echec || "pas entré"}).`)

// Le duel : les deux joueurs, chacun dans son navigateur (un onglet caché ne dessine plus). La barre de chacun doit
// montrer les deux joueurs, dans deux camps, et le match doit avancer.
async function duelliste(place) {
  const nav = await ouvrir()
  const page = await nav.newPage()
  const erreurs = []
  page.on("pageerror", (e) => erreurs.push(String(e).slice(0, 200)))
  page.on("console", (m) => {
    const t = m.text()
    if (/resync|unpause|snapshot|state from|kick|error|timed out|disconnect|WebRTC: State/i.test(t)) console.log(temps(), `[duel ${place + 1}]`, t.slice(0, 200))
  })
  await page.setViewport({ width: 844, height: 390, isMobile: true, hasTouch: true })
  await page.goto("http://localhost:8765/banc.html", { waitUntil: "domcontentloaded" })
  await page.waitForFunction(() => window.journal.some((m) => m.type === "pret"), { timeout: 600_000, polling: 1000 })
  ACCES = acces(places[place].pseudo, places[place].cle)
  await page.evaluate(() => window.demarrer())
  const etat = () => page.frames()[1].evaluate(() => window.g2e_barre && window.g2e_barre.etat).catch(() => null)
  for (let i = 0; i < 300 && !((await etat())?.joueurs ?? []).some((j) => j.moi); i++) await attendre(1000)
  console.log(temps(), `[duel ${place + 1}] en place`)
  return { nav, page, erreurs, etat }
}
const un = await duelliste(0)
const deux = await duelliste(1)
// Sans carte graphique, le jeu tourne ici à quelques images par seconde. Sous dix, le serveur ne reprend un joueur mis en
// pause qu'à sa première action : chacun pousse donc un peu son joystick, comme un vrai joueur.
const pousser = async (j) => {
  const cdp = (j.cdp ??= await j.page.createCDPSession())
  const doigt = (type, x, y) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x, y, id: 1 }] })
  await doigt("touchStart", 115, 290)
  await doigt("touchMove", 135, 290)
  await attendre(700)
  await doigt("touchMove", 95, 290)
  await attendre(700)
  await doigt("touchEnd")
}
const images = (j) => j.page.frames()[1].evaluate(() => new Promise((r) => { let n = 0; const t = performance.now(); const f = () => (++n, performance.now() - t > 3000 ? r(Math.round(n / 3)) : requestAnimationFrame(f)); requestAnimationFrame(f) }))
console.log(temps(), "Images par seconde :", await images(un), await images(deux))
let vus = null
const manches = new Set()
for (let i = 0; i < 240; i++) {
  await attendre(1000)
  if (i % 5 === 0) await Promise.all([pousser(un), pousser(deux)])
  const [a, b] = [await un.etat(), await deux.etat()]
  if (a?.joueurs.length === 2 && b?.joueurs.length === 2) vus = { a, b }
  if (vus && !a.echauffement) manches.add(`${a.manche}:${a.gele ? "achats" : "jeu"}`)
  if (i % 15 === 0) console.log(temps(), "barres :", ...[a, b].map((e) => (e ? `${e.joueurs.length} joueurs, échauffement ${e.echauffement}, reste ${e.reste}` : "aucune")))
  if ([...manches].some((m) => m.endsWith("jeu"))) break
}
await un.page.screenshot({ path: "essai-duel-1.png" })
await deux.page.screenshot({ path: "essai-duel-2.png" })
console.log(temps(), "Barre du joueur 1 :", JSON.stringify(vus?.a), "phases :", [...manches].join(", "))

// Le téléphone du joueur 1 se fige cinq secondes (appel, autre application) : le serveur le met en pause, puis il doit
// retrouver le match, au plus tard quand il touche l'écran.
let revenu = false
if (vus) {
  await un.page.frames()[1].evaluate(() => { const fin = Date.now() + 5000; while (Date.now() < fin); })
  console.log(temps(), "Joueur 1 : figé cinq secondes")
  let avant = null
  let suite = 0
  for (let i = 0; i < 60 && !revenu; i++) {
    await attendre(1000)
    const [a, b] = [await un.etat(), await deux.etat()]
    if (i === 15) console.log(temps(), "Joueur 1 : touche l'écran")
    if (i >= 15 && i % 5 === 0) await Promise.all([pousser(un), pousser(deux)])
    if (i % 5 === 0) console.log(temps(), "temps restant vu par chacun :", a?.reste, b?.reste)
    suite = a && b && a.joueurs.length === 2 && Math.abs(a.reste - b.reste) <= 2 && a.reste !== avant ? suite + 1 : 0
    avant = a?.reste
    revenu = suite >= 4
  }
  await un.page.screenshot({ path: "essai-retour.png" })
}
await un.nav.close()
await deux.nav.close()
const camps = new Set((vus?.a.joueurs ?? []).map((j) => j.camp))
if (!vus || camps.size !== 2 || !manches.size || un.erreurs.length || deux.erreurs.length) {
  console.log("ÉCHEC : le duel n'a pas commencé normalement.", un.erreurs, deux.erreurs)
  process.exit(1)
}
console.log(temps(), "RÉUSSI : les deux joueurs se voient dans la barre, chacun dans son camp, et le match avance.")
if (!revenu) {
  console.log("ÉCHEC : un joueur figé cinq secondes n'est pas revenu dans le match.")
  process.exit(1)
}
console.log(temps(), "RÉUSSI : un joueur figé cinq secondes retrouve le match.")
process.exit(0)

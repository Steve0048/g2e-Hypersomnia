// Le banc des essais d'un match : les clés de compte, la page qui joue le rôle de la plateforme, son faux SDK et Chrome.
import { createServer } from "node:http"
import { generateKeyPairSync } from "node:crypto"
import { createReadStream, statSync } from "node:fs"
import { extname, join, normalize } from "node:path"

export const cle = () => {
    const { publicKey, privateKey } = generateKeyPairSync("ed25519")
    const graine = privateKey.export({ format: "der", type: "pkcs8" }).subarray(-32).toString("hex")
    const publique = publicKey.export({ format: "der", type: "spki" }).subarray(-32).toString("hex")
    return { cle: `hypersomnia-key-v1:${graine}`, compte: `0x${publique}` }
}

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
/** Sert le client comme la plateforme ; `acces()` : ce que la salle répond à la page du joueur qui entre. */
export const servir = (dossier, acces) => createServer((req, res) => {
  const chemin = normalize(decodeURIComponent((req.url ?? "/").split("?")[0]))
  if (chemin === "/banc.html" || chemin === "/") return res.writeHead(200, { "content-type": TYPES[".html"] }).end(BANC)
  if (chemin.startsWith("/salles/")) return res.writeHead(200, { "content-type": TYPES[".json"] }).end(JSON.stringify(acces()))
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

export const attendre = (ms) => new Promise((r) => setTimeout(r, ms))
export const ouvrir = async () => (await import("puppeteer-core")).default.launch({
  executablePath: process.env.CHROME ?? "/usr/bin/google-chrome",
  headless: true,
  protocolTimeout: 1_800_000,
  args: ["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", "--window-size=1280,720"],
})

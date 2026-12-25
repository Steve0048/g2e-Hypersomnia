// Game2Earn : un match chacun pour soi (course aux armes) de bout en bout, sans Edgegap ni hypersomnia.io.
//
// node essai-seul.mjs preparer          Les clés et les variables du serveur (seul.env), comme la salle de Game2Earn.
// node essai-seul.mjs salle             La salle : note ce que le conteneur envoie (seul.jsonl). Reste en marche.
// node essai-seul.mjs vide              Personne n'entre : la salle doit l'apprendre.
// node essai-seul.mjs <client> <ws>     Deux joueurs entrent, la partie part seule, le temps s'écoule, puis l'un d'eux
//                                       s'en va : la salle doit recevoir « debut », « limite » et le classement du jeu.
import { appendFileSync, existsSync, readFileSync, writeFileSync } from "node:fs"
import { createServer } from "node:http"
import { attendre, cle, ouvrir, servir } from "./banc.mjs"

const CARTE = "de_silo"
const ATTENTE = 45
const LIMITE = 40
// Mêmes règles que Jeux/hypersomnia/serveur/seul.ts de Game2Earn, en plus court.
const REGLES = JSON.stringify({ free_for_all: true, warmup_time: 5, round_time: LIMITE, respawn_after_ms: 1500, progression: ["bilmer2000", "vindicator", "cyberspray", "hunter"] })
const lignes = () => (existsSync("seul.jsonl") ? readFileSync("seul.jsonl", "utf8").trim().split("\n").filter(Boolean).map((l) => JSON.parse(l)) : [])
const recus = (quoi, type) => lignes().filter((l) => l.quoi === quoi && (!type || l.corps.type === type))

if (process.argv[2] === "preparer") {
  const places = [{ pseudo: "Testeur_G2E", ...cle() }, { pseudo: "Adversaire", ...cle() }]
  writeFileSync("seul-places.json", JSON.stringify(places))
  const config = {
    instances: { ranked: 1, casual: 0 },
    server_start: { slots: places.length },
    server: {
      map: CARTE, game_mode: "gun_game", map_cycle: [`${CARTE} gun_game`], map_cycle_random: false, bots: false, shutdown_after_one_match: true,
      allow_setting_speed: false, allow_setting_zoom: false, max_ranked_players_per_ip: 16, send_heartbeat_to_server_list_once_every_secs: 2,
      // Pour l'essai, un joueur parti est éliminé au bout de dix secondes, au lieu de deux minutes.
      ranked: { countdown_time: 600, rejoin_time_limit: 10 },
    },
    server_private: { report_ranked_match_url: "http://127.0.0.1:8766/resultat", allowed_accounts: places.map((p) => p.compte) },
  }
  writeFileSync("seul.env", [
    `HYPERSOMNIA_CONFIG=${JSON.stringify(config)}`, `G2E_CARTE=${CARTE}`, `G2E_REGLES=${REGLES}`, "G2E_SUIVI=http://127.0.0.1:8766/suivi",
    `G2E_ATTENTE=${ATTENTE}`, `G2E_LIMITE=${LIMITE}`, "HYPERSOMNIA_PASSWORD=essai", "HYPERSOMNIA_SERVER_NAME=Game2Earn essai", "HYPERSOMNIA_DAILY_UPDATE=off",
  ].join("\n") + "\n")
  process.exit(0)
}

if (process.argv[2] === "salle") {
  createServer((req, res) => {
    let texte = ""
    req.on("data", (d) => (texte += d))
    req.on("end", () => {
      const corps = JSON.parse(texte || "{}")
      appendFileSync("seul.jsonl", JSON.stringify({ le: Date.now(), quoi: req.url.slice(1), corps }) + "\n")
      console.log(req.url, texte.slice(0, 600))
      res.writeHead(200, { "content-type": "application/json" }).end('{"ok":true}')
    })
  }).listen(8766)
} else if (process.argv[2] === "vide") {
  for (let i = 0; i < 180 && !recus("suivi", "attente").length; i++) await attendre(1000)
  const [a] = recus("suivi", "attente")
  if (!a || a.corps.joueurs.length) { console.log("ÉCHEC : la salle ne sait pas que personne n'est entré.", a); process.exit(1) }
  console.log("RÉUSSI : personne n'est entré, la salle le sait.")
} else {
  const [dossier, signalisation] = process.argv.slice(2)
  const places = JSON.parse(readFileSync("seul-places.json", "utf8"))
  const t0 = Date.now()
  const temps = () => `${((Date.now() - t0) / 1000).toFixed(0).padStart(4)} s`
  const echec = (m) => { console.log("ÉCHEC :", m); process.exit(1) }
  let ACCES = null
  servir(dossier, () => ACCES)

  const entrer = async (place) => {
    const nav = await ouvrir()
    const page = await nav.newPage()
    page.on("pageerror", (e) => echec(`erreur dans la page du joueur ${place + 1} : ${String(e).slice(0, 300)}`))
    page.on("console", (m) => { if (/arena|download|hash|kick|disconnect|Game2Earn/i.test(m.text())) console.log(temps(), `[${place + 1}]`, m.text().slice(0, 200)) })
    await page.setViewport({ width: 844, height: 390, isMobile: true, hasTouch: true })
    // Comme à une revanche : la partie d'avant s'est finie à une image sur deux, et l'appareil s'en souvient.
    await page.evaluateOnNewDocument(() => { try { localStorage.setItem("g2e-hypersomnia-rythme", "33") } catch {} })
    await page.goto("http://localhost:8765/banc.html", { waitUntil: "domcontentloaded" })
    await page.waitForFunction(() => window.journal.some((m) => m.type === "pret"), { timeout: 600_000, polling: 1000 })
    ACCES = { etat: "pret", lien: "https://jeu.example/game/127.0.0.1:8412", signalisation, pseudo: places[place].pseudo, motDePasse: "essai", cle: places[place].cle,
      partie: { mode: "course", carte: CARTE, regles: REGLES, but: 5, joueurs: 2, attente: 600 } }
    await page.evaluate(() => window.demarrer())
    const etat = () => page.frames()[1].evaluate(() => window.g2e_barre && window.g2e_barre.etat).catch(() => null)
    for (let i = 0; i < 240 && !((await etat())?.joueurs ?? []).some((j) => j.moi); i++) await attendre(1000)
    const e = await etat()
    await page.screenshot({ path: `essai-seul-${place + 1}.png` })
    if (!e?.joueurs.some((j) => j.moi)) echec(`le joueur ${place + 1} n'est pas entré dans la partie`)
    console.log(temps(), `joueur ${place + 1} dans la partie`, JSON.stringify(e))
    let voile = true
    for (let i = 0; i < 20 && voile; i++) { await attendre(500); voile = await page.frames()[1].evaluate(() => Boolean(document.getElementById("g2e-chargement"))) }
    if (voile) echec(`l'écran de chargement du joueur ${place + 1} reste sur la partie`)
    return { nav, page, etat }
  }
  const un = await entrer(0)
  await attendre(8000)
  if (!(await un.etat())?.echauffement || recus("suivi", "debut").length) echec("la partie est partie avant l'arrivée du second joueur")
  const deux = await entrer(1)
  for (let i = 0; i < 60 && !recus("suivi", "debut").length; i++) await attendre(1000)
  const debut = recus("suivi", "debut")[0]
  if (debut?.corps.joueurs.length !== 2) echec(`« debut » attendu avec deux joueurs : ${JSON.stringify(debut?.corps)}`)
  const e = await un.etat()
  console.log(temps(), "RÉUSSI : la partie part dès que les deux joueurs sont là.", JSON.stringify(e))
  if (e.but !== 5) echec(`but attendu : 5, vu : ${e.but}`)
  await un.page.screenshot({ path: "essai-seul-partie.png" })
  for (let i = 0; i < 90 && !recus("suivi", "limite").length; i++) await attendre(1000)
  const limite = recus("suivi", "limite")[0]
  if (limite?.corps.joueurs.length !== 2) echec("« limite » attendu avec deux joueurs")
  console.log(temps(), `RÉUSSI : le temps écoulé est signalé ${Math.round((limite.le - debut.le) / 1000)} s après le début.`, JSON.stringify(limite.corps))
  await deux.nav.close()
  console.log(temps(), "le joueur 2 s'en va")
  for (let i = 0; i < 120 && !recus("resultat").length; i++) await attendre(1000)
  await un.page.screenshot({ path: "essai-seul-fin.png" })
  const r = recus("resultat")[0]?.corps
  await un.nav.close()
  // Dans ce rapport, le compte s'écrit « key_… » (« 0x… » ailleurs).
  if (r?.win_players?.[0]?.toLowerCase() !== places[0].compte.toLowerCase().replace(/^0x/, "key_")) echec(`classement attendu, reçu : ${JSON.stringify(r)?.slice(0, 600)}`)
  console.log(temps(), "RÉUSSI : le jeu rend le classement avec les comptes des places.", JSON.stringify({ ...r, player_infos: Object.fromEntries(Object.entries(r.player_infos).map(([k, x]) => [k.slice(0, 10), { ...x, avatar: undefined }])) }))
  process.exit(0)
}

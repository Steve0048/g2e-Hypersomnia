// Game2Earn : le pont entre le jeu (WebAssembly) et la plateforme.
//
// 1. La page télécharge le moteur et les données, installe le cache préparé (g2e-cache.js), fige les dates : le moteur
//    est prêt, mais le jeu ne démarre pas encore (noInitialRun). On prévient la plateforme : « pret ».
// 2. Au départ donné par la plateforme (« demarrer »), le jeu démarre avec la bonne entrée :
//    - entraînement : au choix du joueur (g2e-entrainement.js), une partie contre des bots, calculée sur l'appareil
//      (/host), ou le tutoriel du jeu (/tutorial) ;
//    - défi : directement le serveur du match (/game/<adresse>:8412), avec le pseudo et le mot de passe du joueur.
//    Avant le démarrage, la session est écrite pour le moteur (src/game2earn/g2e.h) : contexte, langue de la
//    plateforme (français par défaut), mot de passe, et la table de traduction de cette langue.
// 3. Hors de la plateforme (essai en local), le jeu démarre seul, sur son menu, en anglais et sans changement.
//
// Le SDK (g2e-sdk.js) est un module ES : il est chargé par import() depuis ce script classique.

var g2e_etat = { moteurPret: false, sdk: null, lance: false, attenteDepart: null, contexte: "", langue: "fr", traductions: {}, module: null };

// La table de la langue par défaut se télécharge pendant le chargement du jeu.
var G2E_LANGUE_DEFAUT = "fr";
var g2e_tables = {};

function g2e_table(langue) {
  if (langue === "en") return Promise.resolve({});
  if (!g2e_tables[langue]) {
    g2e_tables[langue] = fetch("assets/g2e-langues/" + langue + ".json")
      .then(function (r) {
        if (!r.ok) throw new Error(String(r.status));
        return r.json();
      })
      .catch(function (e) {
        console.warn("Game2Earn : pas de traduction « " + langue + " »", e);
        return langue === G2E_LANGUE_DEFAUT ? {} : g2e_table(G2E_LANGUE_DEFAUT);
      });
  }
  return g2e_tables[langue];
}
g2e_table(G2E_LANGUE_DEFAUT);

function g2e_message(texte) {
  var el = document.getElementById("g2e-message");
  if (!el) return;
  el.textContent = texte || "";
  el.hidden = !texte;
}

// L'attente, au milieu de l'écran : un cercle qui tourne et une phrase. Vide : l'attente est finie.
function g2e_attente(texte) {
  var el = document.getElementById("downloading-text");
  if (el) el.setAttribute("data-texte", texte || "");
  document.documentElement.classList.toggle("g2e-parti", !!texte);
}

function g2e_ecrire(chemin, contenu) {
  var dossier = chemin.slice(0, chemin.lastIndexOf("/"));
  if (dossier && !FS.analyzePath(dossier).exists) FS.mkdirTree(dossier);
  FS.writeFile(chemin, contenu);
}

// Une ligne de session ou de traduction : « \ » et les retours à la ligne échappés (lus par g2e.h).
function g2e_ligne(texte) {
  return String(texte).replace(/\\/g, "\\\\").replace(/\r?\n/g, "\\n");
}

// Ce que l'appareil peut afficher sans perdre d'images : « leger » (téléphones, petits ordinateurs), « moyen » ou
// « beau ». Le décor, les personnages et la lumière restent les mêmes ; ce sont les fumées, les étincelles et la finesse
// des ombres qui changent.
function g2e_profil() {
  if (typeof g2e_ecran_tactile === "function" && g2e_ecran_tactile()) return "leger";
  var coeurs = navigator.hardwareConcurrency || 4;
  var memoire = navigator.deviceMemory || 8;
  if (coeurs <= 4 || memoire <= 4) return "leger";
  return coeurs >= 8 ? "beau" : "moyen";
}

function g2e_reglages_qualite(profil) {
  if (profil === "beau") return {};
  var leger = profil === "leger";
  return {
    special_effects: {
      particle_stream_amount: leger ? 0.2 : 0.6,
      particle_burst_amount: leger ? 0.35 : 0.7,
      explosions: { smoke_amount: leger ? 0.2 : 0.5, sparkle_amount: leger ? 0.3 : 0.7, thunder_amount: leger ? 0.3 : 0.7 },
      portal_effects: "PARTICLES",
      portal_particle_amount: leger ? 0.1 : 0.4,
    },
    sun_shadows: { quality: leger ? "NONE" : "LOW" },
    point_light_shadows: { soft: !leger, heights: false },
  };
}

// Le pseudo donné par Game2Earn (le jeu ne demande pas d'en choisir un) et nos serveurs : la liste des serveurs vient
// du Worker de Game2Earn (vide : on n'entre que dans son match) et la mise en relation du conteneur du match.
function g2e_ecrire_config(session) {
  try {
    // Rien ne part vers hypersomnia.io : le compte du joueur est celui de Game2Earn (sa clé, auto-signée), et le jeu n'a
    // besoin ni de ses serveurs, ni de son classement, ni de ses cartes.
    var config = {
      prompted_for_sign_in_once: true,
      skip_tutorial: true,
      server_list_provider: session.listeServeurs || "",
      identity_broker_url: "",
      main_menu: { leaderboards_provider_url: "" },
      webrtc_signalling_server_url: session.signalisation || "",
      client: { record_demo: false, client_chat: { show_recent_chat_messages_num: 0 } },
      performance: g2e_reglages_qualite(g2e_profil()),
      // Les volumes du jeu sont prévus pour un casque : au haut-parleur d'un téléphone, il ne restait rien.
      audio_volume: { master: 1, sound_effects: 0.8, music: 0.62 },
    };
    if (session.pseudo) config.client.nickname = session.pseudo;
    if (typeof g2e_ecran_tactile === "function" && g2e_ecran_tactile()) {
      // Les jauges et l'argent sont dans la page, hors des pouces (g2e-barre.js) ; le cercle de santé et les munitions
      // restent autour du personnage. La stéréo simple coûte bien moins de calcul que le son spatialisé.
      config.drawing = { draw_hotbar: false, draw_character_status: false, minimap: { appearances: { NORMAL: { size: g2e_minicarte() } } } };
      // Les consignes passent au-dessus du personnage : en bas, elles seraient sous les pouces.
      config.arena_mode_gui = { knockout_indicators_position: "LEFT_TOP", show_recent_knockouts_num: 3, keep_recent_knockouts_for_seconds: 5, context_tip_settings: { tip_offset_mult: 0.23 } };
      config.audio = { output_mode: "AUTO" };
      // Chaque son lancé coûte du calcul : les douilles qui roulent par terre sont les premières à se taire.
      config.sound = { max_short_sounds: 12, max_shell_sounds_per_gun: 0, max_shell_roll_sounds_per_gun: 0 };
    }
    // Un petit ordinateur : le son simple, et moins de bruits à la fois (près d'un sixième du calcul d'une image).
    else if (g2e_profil() === "leger") {
      config.audio = { output_mode: "AUTO" };
      config.sound = { max_short_sounds: 16, max_shell_sounds_per_gun: 1, max_shell_roll_sounds_per_gun: 0 };
    }
    if (session.bots) {
      // La partie contre les bots se joue sur l'appareil, sans rien annoncer ni recevoir du réseau.
      config.server_start = { slots: 1 };
      // Course aux armes et match à mort : chacun pour soi, avec les règles « gun_game » du moteur (g2e_preparer_carte).
      var seul = g2e_mode_seul(session.bots);
      config.server = {
        map: session.bots.carte,
        game_mode: seul ? "gun_game" : "",
        bots: true,
        // Deux nombres : les bots de mon camp, puis ceux d'en face. Chacun pour soi, ils sont tous en face.
        bot_quota: seul ? [0, session.bots.bots] : [session.bots.bots],
        bot_difficulty: session.bots.niveau,
        max_team_score: seul ? 0 : session.bots.but,
        // Un joueur qui ouvre le menu ou pose son téléphone retrouve sa place, au lieu de finir spectateur.
        move_to_spectators_if_afk_for_secs: 7200,
        allow_webrtc_clients: false,
        notified_server_list: "",
        external_arena_files_provider: "",
        show_on_server_list: false,
      };
    }
    if (window.G2E_ESSAI && window.G2E_ESSAI.config) g2e_fusionner(config, window.G2E_ESSAI.config);
    g2e_ecrire("/user/conf.d/game2earn.json", JSON.stringify(config, null, 2));
  } catch (e) {
    console.warn("Game2Earn : configuration non écrite", e);
  }
}

function g2e_fusionner(dans, de) {
  Object.keys(de).forEach(function (c) {
    if (de[c] && typeof de[c] === "object" && !Array.isArray(de[c]) && dans[c] && typeof dans[c] === "object") g2e_fusionner(dans[c], de[c]);
    else dans[c] = de[c];
  });
}

// Les règles des modes chacun pour soi, écrites dans la description de la carte avant qu'elle soit lue. Dans un défi, elles
// viennent de Game2Earn (partie.regles) : le serveur du match écrit les mêmes, à l'identique, sinon il refuserait la carte.
//   Course aux armes : les armes du jeu, dans l'ordre, puis le couteau (G2E_COURSE, g2e-entrainement.js).
//   Match à mort : la même arme pour tous, du début à la fin ; chaque élimination compte un point, le premier au but gagne.
function g2e_preparer_carte(bots, partie) {
  if (partie) return g2e_ecrire_carte(partie.carte, JSON.parse(partie.regles));
  if (!g2e_mode_seul(bots)) return;
  var mode = { free_for_all: true, warmup_time: 5, respawn_after_ms: 1500 };
  if (bots.mode === "mort") {
    mode.progression = [];
    while (mode.progression.length < bots.but - 1) mode.progression.push(bots.arme);
    var finale = { firearm: bots.arme, melee: "electric_rapier", backpack: true, extra_ammo_pieces: 6, haste_time: 1.5 };
    mode.final_equipment = { metropolis: finale, resistance: finale };
  } else {
    mode.progression = G2E_COURSE;
  }
  g2e_ecrire_carte(bots.carte, mode);
}

function g2e_ecrire_carte(nom, mode) {
  var chemin = "/content/arenas/" + nom + "/" + nom + ".json";
  var carte = JSON.parse(FS.readFile(chemin, { encoding: "utf8" }));
  carte.game_modes.gun_game = mode;
  FS.writeFile(chemin, JSON.stringify(carte));
}

// La clé de compte de la place du joueur (créée par Game2Earn, remise à lui seul) : le serveur du match n'admet à sa
// place que ce compte - personne d'autre ne peut la prendre, même avec son pseudo et le mot de passe.
function g2e_ecrire_cle(cle) {
  try {
    if (cle) g2e_ecrire("/hypersomnia_keys/account.key", cle + "\n");
  } catch (e) {
    console.warn("Game2Earn : clé de compte non écrite", e);
  }
}

// La session lue par le moteur au démarrage (src/game2earn/g2e.h).
function g2e_ecrire_session(session, table) {
  try {
    var lignes = ["actif=1", "contexte=" + (session.contexte || ""), "langue=" + session.langue, "barre=1"];
    if (session.bots) lignes.push("camp=metropolis", "bots=" + (g2e_mode_seul(session.bots) ? session.bots.bots : session.bots.taille));
    // Au doigt : les jauges sont dans la page, sous la mini-carte ; à la souris, les boutons du menu sont en haut à droite.
    var doigt = typeof g2e_ecran_tactile === "function" && g2e_ecran_tactile();
    if (doigt) lignes.push("doigt=1");
    if (session.partie) lignes.push("seul=1");
    lignes.push("haut=" + Math.round((doigt ? 46 : 58) * g2e_finesse()));
    if (session.motDePasse) lignes.push("mot_de_passe=" + g2e_ligne(session.motDePasse));
    g2e_ecrire("/g2e/session.txt", lignes.join("\n") + "\n");
    // Sur un écran tactile, les consignes « tactile:<texte> » remplacent celles qui parlent du clavier et de la souris
    // (le tutoriel nomme alors le joystick et les boutons de l'écran, g2e-tactile.js).
    var tactile = typeof g2e_ecran_tactile === "function" && g2e_ecran_tactile();
    var finale = {};
    for (var cle in table) {
      if (!Object.prototype.hasOwnProperty.call(table, cle) || !table[cle]) continue;
      if (cle.indexOf("tactile:") === 0) {
        if (tactile) finale[cle.slice(8)] = table[cle];
      } else if (!(tactile && finale[cle])) {
        finale[cle] = table[cle];
      }
    }
    g2e_etat.traductions = finale;
    var paires = [];
    for (var anglais in finale) paires.push(g2e_ligne(anglais), g2e_ligne(finale[anglais]));
    g2e_ecrire("/g2e/traduction.txt", paires.join("\n") + "\n");
  } catch (e) {
    console.warn("Game2Earn : session non écrite", e);
  }
}

// Le bouton son de Game2Earn : le moteur lit Module.cg_mute_audio à chaque image (volume général à zéro).
function g2e_regler_son(actif) {
  if (g2e_etat.module) g2e_etat.module.cg_mute_audio = !actif;
  g2e_musique.son = !!actif;
  g2e_musique_regler();
}

// Le navigateur ne laisse jouer le son qu'après un geste du joueur dans la page qui le joue. Le jeu démarre sur un
// message de la plateforme : on tente de reprendre l'audio tout de suite, sinon au premier clic ou à la première touche,
// avec un mot pour le joueur tant qu'il reste muet.
function g2e_debloquer_son() {
  var audio = typeof AL !== "undefined" && AL.currentCtx && AL.currentCtx.audioCtx;
  if (!audio) return;
  // Un limiteur en sortie : le jeu peut sonner fort sur un petit haut-parleur sans saturer quand tout tire à la fois.
  var limiteur = audio.createDynamicsCompressor();
  limiteur.threshold.value = -10;
  limiteur.knee.value = 6;
  limiteur.ratio.value = 12;
  limiteur.attack.value = 0.003;
  limiteur.release.value = 0.15;
  AL.currentCtx.gain.disconnect();
  AL.currentCtx.gain.connect(limiteur);
  limiteur.connect(audio.destination);
  // Au doigt, la première commande suffit : pas de message sur le jeu.
  var tactile = typeof g2e_ecran_tactile === "function" && g2e_ecran_tactile();
  var message = g2e_t("Click in the game to turn on the sound.");
  var reprendre = function () {
    if (audio.state !== "running") audio.resume().catch(function () {});
  };
  var suivre = function () {
    var el = document.getElementById("g2e-message");
    if (audio.state === "running") {
      if (el && el.textContent === message) g2e_message("");
      return;
    }
    if (el && el.hidden && !tactile) g2e_message(message);
  };
  audio.addEventListener("statechange", suivre);
  ["pointerdown", "keydown", "touchstart", "touchend"].forEach(function (type) {
    window.addEventListener(type, reprendre, true);
  });
  reprendre();
  setTimeout(suivre, 1500);
}

// Le moteur garde quatre mille sources de son en réserve, et OpenAL, dans le navigateur, les parcourt toutes, à chaque
// image, pour en régler une quarantaine : jusqu'à trois millisecondes par image. On ne suit que celles qui jouent, on ne
// refait que les réglages qui ont changé, et la file des sons est regarnie vingt fois par seconde (elle a toujours un
// dixième de seconde d'avance).
function g2e_alleger_son() {
  if (typeof AL === "undefined" || AL.g2e || !AL.updateSourceGlobal || !AL.scheduleContextAudio || !AL.setSourceState) return;
  AL.g2e = true;
  var EN_LECTURE = 0x1012;
  var actives = new Map();
  var de = function (ctx) {
    var s = actives.get(ctx);
    if (!s) actives.set(ctx, (s = new Set()));
    return s;
  };

  var reglage = AL.updateSourceGlobal;
  AL.updateSourceGlobal = function (src) {
    if (!src.panner) return;
    var modele = src.context.sourceDistanceModel ? src.distanceModel : src.context.distanceModel;
    if (src.g2ePanner === src.panner && src.g2eRef === src.refDistance && src.g2eMax === src.maxDistance && src.g2ePente === src.rolloffFactor && src.g2eHrtf === src.context.hrtf && src.g2eModele === modele) return;
    src.g2ePanner = src.panner;
    src.g2eRef = src.refDistance;
    src.g2eMax = src.maxDistance;
    src.g2ePente = src.rolloffFactor;
    src.g2eHrtf = src.context.hrtf;
    src.g2eModele = modele;
    reglage(src);
  };
  AL.updateContextGlobal = function (ctx) {
    de(ctx).forEach(function (src) { AL.updateSourceGlobal(src); });
  };

  // La place de chaque son et celle du joueur changent plusieurs fois par image, et chaque changement refait tous les calculs :
  // on les note, et on les applique ensemble une quarantaine de fois par seconde, entre deux images.
  var placer = AL.updateSourceSpace;
  AL.updateSourceSpace = function (src) {
    if (src.panner && src.state === EN_LECTURE) src.g2ePlace = true;
  };
  var ecoute = AL.updateListenerSpace;
  AL.updateListenerSpace = function (ctx) { ctx.g2eEcoute = true; };
  var placer_tout = function (ctx) {
    var bouge = ctx.g2eEcoute;
    ctx.g2eEcoute = false;
    if (bouge) ecoute({ audioCtx: ctx.audioCtx, listener: ctx.listener, sources: { values: function () { return []; } } });
    de(ctx).forEach(function (src) {
      if (!src.panner || !(bouge || src.g2ePlace)) return;
      src.g2ePlace = false;
      placer(src);
    });
  };

  // Chaque source en réserve restait branchée sur la sortie du navigateur, même muette : quatre mille branchements que son
  // fil du son recalculait sans arrêt. Il n'avançait plus qu'au quart de sa vitesse sur un ordinateur, et un téléphone
  // restait muet. Seules les sources qui jouent sont branchées.
  var brancher = function (src) {
    if (src.g2eBranche) return;
    src.g2eBranche = true;
    (src.panner || src.gain).connect(src.context.gain);
  };
  // Débrancher deux fois fait lever une erreur au navigateur, et chaque erreur coûte cher : on retient l'état.
  var debrancher = function (src) {
    if (src.g2eBranche === false) return;
    src.g2eBranche = false;
    (src.panner || src.gain).disconnect(src.context.gain);
  };
  var relier = AL.initSourcePanner;
  AL.initSourcePanner = function (src) {
    var avant = src.panner;
    relier(src);
    // OpenAL vient de brancher un autre bout.
    if (src.panner !== avant) src.g2eBranche = true;
    if (src.state !== EN_LECTURE) debrancher(src);
  };

  var changer = AL.setSourceState;
  AL.setSourceState = function (src, etat) {
    // Une source au repos a pu manquer un réglage général : elle le reçoit en repartant.
    if (etat === EN_LECTURE) {
      AL.updateSourceGlobal(src);
      if (src.panner) placer(src);
      brancher(src);
    }
    changer(src, etat);
    if (src.state === EN_LECTURE) return void de(src.context).add(src);
    de(src.context).delete(src);
    debrancher(src);
  };
  AL.scheduleContextAudio = function (ctx) {
    var t = performance.now();
    if (!ctx.g2ePlaces || t - ctx.g2ePlaces > 20) {
      ctx.g2ePlaces = t;
      placer_tout(ctx);
    }
    if (ctx.g2eFile && t - ctx.g2eFile < 50) return;
    ctx.g2eFile = t;
    if (document.visibilityState !== "visible") return;
    de(ctx).forEach(function (src) {
      // Un son fini, ou supprimé, sort de la liste.
      if (src.state === EN_LECTURE && ctx.sources.get(src.id) === src) AL.scheduleSourceAudio(src);
      if (src.state === EN_LECTURE && ctx.sources.get(src.id) === src) return;
      de(ctx).delete(src);
      debrancher(src);
    });
  };
}

function g2e_lancer(argument) {
  if (g2e_etat.lance) return;
  g2e_etat.lance = true;
  g2e_message("");
  g2e_chargement_montrer(g2e_etat.contexte === "defi" ? "defi" : g2e_etat.bots ? "bots" : "apprendre", g2e_etat.bots, g2e_etat.partie);
  // Le moteur bloque la page plusieurs secondes : l'écran de chargement doit être affiché, et les sons prêts, avant.
  Promise.all([g2e_chargement_pret(), g2e_attendre_sons(g2e_etat.bots && g2e_etat.bots.carte)]).then(function () { g2e_lancer_moteur(argument); });
}

function g2e_lancer_moteur(argument) {
  console.log("Game2Earn : démarrage du jeu sur " + argument + ", " + g2e_sons_decodes.size + " sons déjà décodés");
  // Le jeu cherche beaucoup de fichiers facultatifs : chaque absence fabriquait une erreur et sa pile d'appels.
  var pile = Error.stackTraceLimit;
  Error.stackTraceLimit = 0;
  setTimeout(function () { Error.stackTraceLimit = pile; }, 20000);
  // La fonction globale d'Emscripten : lire Module.callMain quand elle n'est pas exportée arrête le moteur (garde-fou).
  if (typeof callMain === "function") {
    g2e_alleger_son();
    try {
      callMain([argument]);
    } finally {
      g2e_debloquer_son();
      // Commandes tactiles et manette (g2e-tactile.js).
      if (typeof g2e_tactile_demarrer === "function") g2e_tactile_demarrer(g2e_etat.module || Module);
      g2e_chargement_suivre();
    }
  } else console.error("Game2Earn : callMain introuvable, le jeu ne peut pas démarrer");
}

// Démarrer dans Game2Earn : la session et la configuration écrites, puis le jeu lancé sur son entrée.
function g2e_demarrer_dans_la_plateforme(langue, session, argument) {
  // Rien ne se garde sur l'appareil dans la plateforme : l'avertissement du jeu sur son stockage n'a pas lieu d'être.
  var sansAvis = document.createElement("style");
  sansAvis.textContent = "#storage-notice{display:none}";
  document.head.appendChild(sansAvis);
  session.langue = langue;
  g2e_etat.contexte = session.contexte;
  g2e_etat.bots = session.bots || null;
  // Course aux armes ou match à mort dans un défi : { mode, carte, regles, but, joueurs, attente }.
  g2e_etat.partie = session.partie || null;
  if (g2e_etat.partie) g2e_etat.partie.sansAttendre = Date.now() + 1000 * g2e_etat.partie.attente;
  if (g2e_etat.module) g2e_etat.module.cg_disable_chat = true;
  g2e_table(langue).then(function (table) {
    g2e_etat.traductions = table;
    g2e_ecrire_config(session);
    g2e_preparer_carte(session.bots, session.partie);
    g2e_ecrire_cle(session.cle);
    g2e_ecrire_session(session, table);
    g2e_lancer(argument);
    g2e_barre_creer();
  });
}

// Un texte de la page dans la langue du joueur (les messages de la page sont dans la même table que ceux du jeu).
function g2e_t(texte) {
  return g2e_etat.traductions[texte] || texte;
}

// Ce que la plateforme donne au départ : la langue, la salle du match (serveur g2e-hypersomnia), sinon rien.
function g2e_au_depart(donnees) {
  g2e_musique_demarrer();
  var langue = (donnees && donnees.langue) || G2E_LANGUE_DEFAUT;
  var salle = donnees && donnees.salle;
  g2e_etat.langue = langue;
  if (!salle) return g2e_entrainement(langue, {});
  var listeServeurs = salle.serveur + "/server_list";
  g2e_table(langue).then(function (table) { g2e_etat.traductions = table; });
  g2e_attente(g2e_dit("Préparation de la partie", "Preparing the game"));
  var lire = function () {
    fetch(salle.serveur + "/salles/" + salle.code + "/acces?jeton=" + encodeURIComponent(salle.jeton), { cache: "no-store" })
      .then(function (r) {
        if (!r.ok) throw new Error(String(r.status));
        return r.json();
      })
      .then(function (a) {
        if (a.etat === "entrainement") {
          g2e_attente("");
          return g2e_entrainement(langue, { pseudo: a.pseudo });
        }
        if (a.etat === "preparation") {
          g2e_attente(g2e_dit("Le serveur du match démarre près de toi. Encore quelques secondes.", "Your match server is starting near you. A few more seconds."));
          return setTimeout(lire, 3000);
        }
        if (a.etat === "pret") {
          var adresse = String(a.lien || "").split("/game/")[1];
          if (!adresse) return g2e_indisponible();
          var session = { contexte: "defi", pseudo: a.pseudo, motDePasse: a.motDePasse, listeServeurs: listeServeurs, signalisation: a.signalisation, cle: a.cle, partie: a.partie };
          return g2e_demarrer_dans_la_plateforme(langue, session, "/game/" + adresse);
        }
        g2e_indisponible(a.message);
      })
      .catch(function () {
        g2e_attente(g2e_dit("La connexion au match tarde. Nouvel essai dans un instant.", "The match is slow to answer. Trying again in a moment."));
        setTimeout(lire, 4000);
      });
  };
  lire();
}

function g2e_indisponible(message) {
  g2e_attente("");
  g2e_message(message || g2e_dit("Ce match n'est plus disponible.", "The match is no longer available."));
}

// L'entraînement : le joueur choisit entre une partie contre des bots et le tutoriel.
function g2e_entrainement(langue, session) {
  session.contexte = "entrainement";
  g2e_choisir_entrainement(function (choix) {
    if (!session.pseudo && g2e_barre.infos) session.pseudo = g2e_barre.infos.moi.pseudo;
    if (choix.apprendre) return g2e_demarrer_dans_la_plateforme(langue, session, "/tutorial");
    session.bots = choix;
    g2e_demarrer_dans_la_plateforme(langue, session, "/host");
  });
}

// Un match chacun pour soi commence quand tous ses joueurs se disent prêts : la page le fait pour le joueur dès qu'elle voit
// tout le monde. Après le temps d'attente, on joue avec ceux qui sont là.
function g2e_se_dire_pret(etat) {
  var p = g2e_etat.partie;
  if (!p || !etat.echauffement || !etat.joueurs.some(function (j) { return j.moi; })) return;
  var complet = etat.joueurs.length >= p.joueurs || (Date.now() > p.sansAttendre && etat.joueurs.length > 1);
  if (!complet || Date.now() - (p.pretLe || 0) < 3000) return;
  p.pretLe = Date.now();
  if (g2e_etat.module && g2e_etat.module._g2e_pret) g2e_etat.module._g2e_pret();
}

// L'état du match, relevé par la barre (g2e-barre.js) : contre les bots, la fin du match termine l'entraînement.
function g2e_suivre_match(etat) {
  g2e_se_dire_pret(etat);
  if (!g2e_etat.bots || g2e_etat.finie) return;
  var moi = etat.joueurs.filter(function (j) { return j.moi; })[0];
  var eux = etat.joueurs.filter(function (j) { return moi && j.camp !== moi.camp; })[0];
  if (!moi || !eux) return;
  var haut = Math.max(moi.score, eux.score);
  if (haut < g2e_etat.bots.but) return;
  g2e_etat.finie = true;
  g2e_adapter_bots(moi.score > eux.score);
  setTimeout(function () {
    if (g2e_etat.sdk && g2e_etat.sdk.integre) g2e_etat.sdk.fin(moi.eliminations || 0, { issue: moi.score > eux.score ? "victoire" : "defaite" });
  }, 4500);
}

// Ce que le moteur signale (g2e::evenement dans src/game2earn/g2e.h).
function g2e_evenement(code) {
  if (code === 1) {
    // Le portail de fin du tutoriel : l'entraînement est terminé.
    console.log("Game2Earn : entraînement terminé");
    if (g2e_etat.sdk && g2e_etat.sdk.integre) g2e_etat.sdk.fin(0);
  } else if (code === 2) {
    // Le joueur a quitté le serveur du match : le résultat arrive par le serveur, à la fin du match.
    console.log("Game2Earn : serveur du match quitté");
    g2e_message(g2e_t("You left the match server. The result will appear on Game2Earn at the end of the match."));
  }
}

function g2e_brancher_sdk() {
  import("../g2e-sdk.js")
    .then(function (m) {
      var g2e = m.g2e;
      g2e_etat.sdk = g2e;
      if (!g2e.integre) {
        // Essai en dehors de la plateforme : le jeu démarre dès que le moteur est prêt, sur son menu.
        g2e_etat.attenteDepart = g2e_depart_seul;
      } else {
        g2e.surSon(g2e_regler_son);
        // La barre des joueurs, l'appel, les messages et les emojis (g2e-barre.js).
        g2e.surBarre(function (infos) {
          g2e_barre.infos = infos;
          g2e_barre_montrer();
        });
        g2e.surBulle(g2e_barre_bulle);
        g2e.surDemarrer(function (d) {
          g2e_regler_son(!d || d.son !== false);
          if (g2e_etat.moteurPret) g2e_au_depart(d);
          else g2e_etat.attenteDepart = function () { g2e_au_depart(d); };
        });
      }
      if (g2e_etat.moteurPret) g2e_moteur_pret();
    })
    .catch(function (e) {
      console.warn("Game2Earn : SDK introuvable, le jeu démarre seul", e);
      g2e_etat.attenteDepart = g2e_depart_seul;
      if (g2e_etat.moteurPret) g2e_moteur_pret();
    });
}

// Hors de la plateforme, le jeu s'ouvre sur son menu. La recette de compilation (precache.mjs) et les essais choisissent
// une autre entrée et d'autres réglages avec window.G2E_ESSAI = { entree, config }.
function g2e_depart_seul() {
  var essai = window.G2E_ESSAI || {};
  // window.G2E_ESSAI.bots : la partie contre les bots, comme dans la plateforme (essais en local).
  if (essai.bots || essai.apprendre || essai.choix) {
    if (essai.choix) return g2e_entrainement(essai.langue || "fr", { pseudo: "Essai" });
    return g2e_demarrer_dans_la_plateforme(essai.langue || "fr", { contexte: "entrainement", pseudo: "Essai", bots: essai.bots }, essai.bots ? "/host" : "/tutorial");
  }
  if (essai.config) g2e_ecrire("/user/conf.d/game2earn.json", JSON.stringify(essai.config, null, 2));
  g2e_lancer(essai.entree || "/");
}

function g2e_moteur_pret() {
  g2e_etat.moteurPret = true;
  if (g2e_etat.sdk && g2e_etat.sdk.integre) g2e_etat.sdk.pret({ barre: true });
  if (g2e_etat.attenteDepart) {
    var suite = g2e_etat.attenteDepart;
    g2e_etat.attenteDepart = null;
    suite();
  }
}

function g2e_preparer_module(Module) {
  // Le jeu ne démarre qu'au départ donné par la plateforme.
  g2e_etat.module = Module;
  Module.noInitialRun = true;
  Module.onRuntimeInitialized = function () {
    g2e_figer_dates();
    g2e_moteur_pret();
    // Après l'affichage de l'écran de choix.
    setTimeout(g2e_preparer_sons, 60);
  };
  // Dans le cadre de la plateforme, la page ne change pas d'adresse (le jeu le ferait pour ses propres liens).
  Module.setBrowserLocation = function () {};
  // Pas de géolocalisation par hypersomnia.io : elle ne sert qu'à trier la liste des serveurs, absente ici.
  Module.getUserGeolocation = function () {};
  g2e_brancher_sdk();
}

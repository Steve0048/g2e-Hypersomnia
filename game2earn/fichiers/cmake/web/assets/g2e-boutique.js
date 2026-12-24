// La boutique au doigt : les rayons à gauche, les articles à droite, un achat par toucher.
//
// Le moteur tient la liste (g2e_boutique : prix, argent, place, images) et fait l'achat (g2e_acheter) ; sa propre
// fenêtre reste hors de l'écran. La page ne décide de rien : un article trop cher ou déjà porté est refusé par le jeu.
var g2e_boutique = { racine: null, texte: "", etat: null, rayon: null, images: {}, file: [], attente: 0, voulu: false };

var G2E_RAYONS = [
  ["PISTOLS", "Pistolets", "Pistols"],
  ["SUBMACHINE_GUNS", "Mitraillettes", "Submachine guns"],
  ["RIFLES", "Fusils", "Rifles"],
  ["SHOTGUNS", "Fusils à pompe", "Shotguns"],
  ["HEAVY_GUNS", "Armes lourdes", "Heavy guns"],
  ["ARMORS", "Protections", "Armor"],
  ["GRENADES", "Grenades", "Grenades"],
  ["SPELLS", "Sorts", "Spells"],
  ["MUNITIONS", "Munitions", "Ammo"],
  ["MELEE", "Couteaux", "Knives"],
  ["TOOLS", "Équipement", "Gear"],
];

function g2e_boutique_style() {
  var s = document.createElement("style");
  s.textContent = [
    "#g2e-boutique{position:fixed;z-index:8;top:calc(max(6px,env(safe-area-inset-top)) + 48px);bottom:max(8px,env(safe-area-inset-bottom));left:50%;transform:translateX(-50%);width:min(760px,calc(100vw - 24px - env(safe-area-inset-left) - env(safe-area-inset-right)));display:grid;grid-template:auto minmax(0,1fr)/148px minmax(0,1fr);border-radius:18px;overflow:hidden;font-family:system-ui,sans-serif;color:#f2f6ff;background:linear-gradient(180deg,rgba(24,33,56,.97),rgba(10,15,29,.98));border:1px solid rgba(170,196,245,.28);box-shadow:0 14px 40px rgba(0,0,0,.6);user-select:none;-webkit-user-select:none}",
    "#g2e-boutique[hidden]{display:none}",
    "#g2e-boutique button{font:inherit;color:inherit;cursor:pointer;-webkit-tap-highlight-color:transparent}",
    "#g2e-boutique .tete{grid-column:1/-1;display:flex;align-items:center;gap:10px;padding:7px 8px 7px 14px;border-bottom:1px solid rgba(170,196,245,.16)}",
    "#g2e-boutique .tete b{font-size:18px;font-weight:800;color:#ffd778;font-variant-numeric:tabular-nums;margin-right:auto}",
    "#g2e-boutique .tete button{height:40px;border-radius:12px;border:1px solid rgba(170,196,245,.28);background:linear-gradient(180deg,rgba(52,70,110,.92),rgba(20,28,50,.94))}",
    "#g2e-boutique .tete button:active,#g2e-boutique .article:active{transform:scale(.97)}",
    "#g2e-boutique .tete .rapide{padding:0 14px;font-size:13px;font-weight:700;border-color:rgba(255,214,120,.7);background:linear-gradient(180deg,#c98f22,#7d5009)}",
    "#g2e-boutique .tete .rapide:disabled{opacity:.4}",
    "#g2e-boutique .tete .fermer{width:44px;padding:0;display:flex;align-items:center;justify-content:center}",
    "#g2e-boutique .fermer svg{width:20px;height:20px}",
    "#g2e-boutique .rayons,#g2e-boutique .articles{overflow-y:auto;overscroll-behavior:contain;touch-action:pan-y;scrollbar-width:thin;scrollbar-color:rgba(170,196,245,.35) transparent}",
    "#g2e-boutique .rayons{padding:6px 6px 24px;-webkit-mask-image:linear-gradient(#000 calc(100% - 26px),transparent);mask-image:linear-gradient(#000 calc(100% - 26px),transparent);border-right:1px solid rgba(170,196,245,.16)}",
    "#g2e-boutique .rayons button{display:block;width:100%;min-height:38px;padding:4px 10px;margin-bottom:2px;border:0;border-radius:10px;background:none;text-align:left;font-size:13px;font-weight:600;color:#b9c8e6}",
    "#g2e-boutique .rayons button[aria-selected=true]{color:#fff;background:rgba(67,211,255,.2);box-shadow:inset 3px 0 0 #43d3ff}",
    "#g2e-boutique .articles{padding:8px;display:grid;grid-template-columns:repeat(auto-fill,minmax(138px,1fr));gap:8px;align-content:start}",
    "#g2e-boutique .article{position:relative;display:grid;grid-template-rows:52px auto auto;gap:2px;padding:8px 10px;border-radius:13px;border:1px solid rgba(170,196,245,.2);background:linear-gradient(180deg,rgba(48,64,102,.7),rgba(22,31,54,.8));text-align:left}",
    "#g2e-boutique .article canvas{justify-self:center;align-self:center;max-width:100%;max-height:52px;image-rendering:pixelated;filter:drop-shadow(0 2px 3px rgba(0,0,0,.6))}",
    "#g2e-boutique .article .nom{font-size:12.5px;font-weight:700;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}",
    "#g2e-boutique .article .bas{display:flex;justify-content:space-between;font-size:12.5px;color:#9fb3d6;font-variant-numeric:tabular-nums}",
    "#g2e-boutique .article .prix{font-weight:800;color:#ffd778}",
    "#g2e-boutique .article.non{opacity:.5}",
    "#g2e-boutique .article.non .prix{color:#ff8a80}",
    "#g2e-boutique .article.deja{opacity:1;border-color:rgba(87,227,139,.55)}",
    "#g2e-boutique .article.deja .prix{color:#57e38b}",
    "@keyframes g2e-achat{0%{box-shadow:0 0 0 0 rgba(87,227,139,.9)}100%{box-shadow:0 0 0 12px rgba(87,227,139,0)}}",
    "#g2e-boutique .article.achete{animation:g2e-achat .45s ease-out}",
    "body.g2e-boutique-ouverte #g2e-barre .jauges,body.g2e-boutique-ouverte #g2e-barre .argent{visibility:hidden}",
    "@media (prefers-reduced-motion:reduce){#g2e-boutique .article.achete{animation:none}}",
  ].join("\n");
  document.head.appendChild(s);
}

// L'image d'une arme : le corps et ses pièces (chargeur, chambre), placées comme dans le jeu.
function g2e_boutique_image(article) {
  var c = document.createElement("canvas");
  if (!article.img.length || typeof FS === "undefined") return c;
  Promise.all(article.img.map(function (i) {
    var chemin = "/content/" + i[0];
    if (!g2e_boutique.images[chemin]) {
      g2e_boutique.images[chemin] = Promise.resolve().then(function () {
        return createImageBitmap(new Blob([FS.readFile(chemin)], { type: "image/png" }));
      });
    }
    return g2e_boutique.images[chemin];
  })).then(function (images) {
    var boite = article.boite || [-images[0].width / 2, -images[0].height / 2, images[0].width, images[0].height];
    if (!(boite[2] > 0) || !(boite[3] > 0)) return;
    c.width = Math.ceil(boite[2]) + 2;
    c.height = Math.ceil(boite[3]) + 2;
    var zoom = Math.min(118 / c.width, 52 / c.height, 1.6);
    c.style.width = Math.round(c.width * zoom) + "px";
    var x = c.getContext("2d");
    images.forEach(function (image, n) {
      var i = article.img[n];
      x.save();
      x.translate(i[1] - boite[0] + 1, i[2] - boite[1] + 1);
      x.rotate((i[3] * Math.PI) / 180);
      x.drawImage(image, -image.width / 2, -image.height / 2);
      x.restore();
    });
  }).catch(function () {});
  return c;
}

function g2e_boutique_nom(nom) {
  var chargeur = /^(.+) magazine$/i.exec(nom);
  return chargeur ? g2e_dit("Chargeur " + chargeur[1], nom) : g2e_t(nom);
}

function g2e_boutique_acheter(n) {
  var m = g2e_tactile.module;
  if (m && m._g2e_acheter) m._g2e_acheter(n);
  g2e_vibrer(12);
}

function g2e_boutique_fermer() {
  g2e_boutique.file = [];
  g2e_touche("acheter", "boutique", true);
  setTimeout(function () { g2e_touche("acheter", "boutique", false); }, 90);
}

// Une grenade achetée reste en main : à la fermeture, l'arme à feu revient, pour ne pas lancer en croyant tirer.
function g2e_boutique_reprendre_arme() {
  var m = g2e_tactile.module;
  if (!m || !g2e_tactile.enJeu || ((m._g2e_commandes() >> 5) & 7) !== 3) return;
  g2e_touche("arme", "boutique", true);
  setTimeout(function () { g2e_touche("arme", "boutique", false); }, 90);
}

function g2e_boutique_articles(rayon) {
  var r = g2e_boutique.etat && g2e_boutique.etat.rayons.filter(function (x) { return x.nom === rayon; })[0];
  return r ? r.articles : [];
}

// L'achat rapide : une arme principale si on n'en a pas, une protection, puis un chargeur.
function g2e_boutique_conseil() {
  var argent = g2e_boutique.etat ? g2e_boutique.etat.argent : 0;
  var liste = [];
  var principales = ["RIFLES", "SUBMACHINE_GUNS", "SHOTGUNS", "HEAVY_GUNS"];
  var possedee = principales.some(function (r) { return g2e_boutique_articles(r).some(function (a) { return a.qte > 0; }); });
  var protections = g2e_boutique_articles("ARMORS").filter(function (a) { return a.ok; }).sort(function (a, b) { return a.prix - b.prix; });
  var reserve = protections.length ? protections[0].prix : 0;
  var prendre = function (a) { liste.push(a.n); argent -= a.prix; };
  var meilleure = function (articles, max) {
    return articles.filter(function (a) { return a.ok && a.prix <= max; }).sort(function (a, b) { return b.prix - a.prix; })[0];
  };
  if (!possedee) {
    var armes = g2e_boutique_articles("RIFLES").concat(g2e_boutique_articles("SUBMACHINE_GUNS"));
    var arme = meilleure(armes, argent - reserve) || meilleure(armes, argent);
    if (arme) prendre(arme);
  }
  var protection = meilleure(protections, argent);
  if (protection) prendre(protection);
  var munitions = g2e_boutique_articles("MUNITIONS").filter(function (a) { return a.ok && a.qte < 3 && a.prix <= argent; })[0];
  if (munitions) prendre(munitions);
  return liste;
}

function g2e_boutique_dessiner() {
  var e = g2e_boutique.etat;
  var r = g2e_boutique.racine;
  var presents = G2E_RAYONS.filter(function (x) { return e.rayons.some(function (y) { return y.nom === x[0]; }); });
  if (!presents.length) return;
  if (!presents.some(function (x) { return x[0] === g2e_boutique.rayon; })) {
    var abordable = presents.filter(function (x) { return x[0] !== "PISTOLS" && g2e_boutique_articles(x[0]).some(function (a) { return a.ok; }); })[0];
    g2e_boutique.rayon = (abordable || presents[0])[0];
  }
  r.querySelector(".tete b").textContent = e.argent + " $";
  r.querySelector(".rapide").disabled = !g2e_boutique_conseil().length;

  var rayons = r.querySelector(".rayons");
  var noms = presents.map(function (x) { return x[0]; }).join();
  if (rayons.dataset.noms !== noms) {
    rayons.dataset.noms = noms;
    rayons.textContent = "";
    presents.forEach(function (x) {
      var b = document.createElement("button");
      b.type = "button";
      b.setAttribute("role", "tab");
      b.dataset.rayon = x[0];
      b.textContent = g2e_dit(x[1], x[2]);
      b.addEventListener("click", function () {
        g2e_boutique.rayon = x[0];
        r.querySelector(".articles").scrollTop = 0;
        g2e_boutique_dessiner();
      });
      rayons.appendChild(b);
    });
  }
  Array.prototype.forEach.call(rayons.children, function (b) {
    b.setAttribute("aria-selected", String(b.dataset.rayon === g2e_boutique.rayon));
  });

  // Les fiches restent en place d'un relevé à l'autre : un achat ne fait ni clignoter ni défiler la liste.
  var articles = r.querySelector(".articles");
  var liste = g2e_boutique_articles(g2e_boutique.rayon);
  var cle = g2e_boutique.rayon + ":" + liste.map(function (a) { return a.n; }).join();
  if (articles.dataset.cle !== cle) {
    articles.dataset.cle = cle;
    articles.textContent = "";
    liste.forEach(function (a) {
      var b = document.createElement("button");
      b.type = "button";
      b.appendChild(g2e_boutique_image(a));
      ["nom", "bas"].forEach(function (c) { var s = document.createElement("span"); s.className = c; b.appendChild(s); });
      b.lastChild.innerHTML = '<span class="prix"></span><span class="qte"></span>';
      b.querySelector(".nom").textContent = g2e_boutique_nom(a.nom);
      b.addEventListener("click", function () {
        if (!b.classList.contains("non") && !b.classList.contains("deja")) g2e_boutique_acheter(a.n);
      });
      articles.appendChild(b);
    });
  }
  liste.forEach(function (a, i) {
    var b = articles.children[i];
    var avant = b.dataset.qte;
    b.className = "article" + (a.deja ? " deja" : a.ok ? "" : " non") + (avant !== undefined && a.qte > Number(avant) ? " achete" : b.classList.contains("achete") ? " achete" : "");
    b.dataset.qte = a.qte;
    b.setAttribute("aria-disabled", String(!a.ok));
    b.querySelector(".prix").textContent = a.deja ? g2e_dit("Équipé", "Equipped") : a.prix + " $";
    b.querySelector(".qte").textContent = a.deja || !a.qte ? "" : "× " + a.qte;
  });
}

function g2e_boutique_creer() {
  g2e_boutique_style();
  var r = document.createElement("div");
  r.id = "g2e-boutique";
  r.hidden = true;
  r.setAttribute("role", "dialog");
  r.setAttribute("aria-label", g2e_dit("Boutique", "Shop"));
  r.innerHTML =
    '<div class="tete"><b></b><button type="button" class="rapide"></button><button type="button" class="fermer"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>' +
    '<div class="rayons" role="tablist"></div><div class="articles"></div>';
  r.querySelector(".rapide").textContent = g2e_dit("Achat rapide", "Quick buy");
  r.querySelector(".rapide").addEventListener("click", function () { g2e_boutique.file = g2e_boutique_conseil(); g2e_boutique.attente = 0; });
  r.querySelector(".fermer").setAttribute("aria-label", g2e_dit("Fermer la boutique", "Close the shop"));
  r.querySelector(".fermer").addEventListener("click", g2e_boutique_fermer);
  document.body.appendChild(r);
  g2e_boutique.racine = r;
  setInterval(g2e_boutique_lire, 100);
}

function g2e_boutique_lire() {
  var m = g2e_tactile.module;
  if (!m || typeof m._g2e_boutique !== "function" || typeof UTF8ToString !== "function") return;
  var r = g2e_boutique.racine;
  // En pleine partie, la boutique est fermée : rien à demander au moteur.
  var texte = g2e_tactile.enJeu ? "" : UTF8ToString(m._g2e_boutique());
  if (texte !== g2e_boutique.texte) {
    g2e_boutique.texte = texte;
    if (texte) {
      try { g2e_boutique.etat = JSON.parse(texte); } catch (_) { return; }
      g2e_boutique_dessiner();
    } else {
      g2e_boutique.file = [];
      setTimeout(g2e_boutique_reprendre_arme, 300);
    }
    r.hidden = !texte;
    document.body.classList.toggle("g2e-boutique-ouverte", !!texte);
  }
  // L'achat rapide : un article à la fois, le temps que le jeu (ou le serveur) réponde.
  if (texte && g2e_boutique.file.length && Date.now() > g2e_boutique.attente) {
    g2e_boutique_acheter(g2e_boutique.file.shift());
    g2e_boutique.attente = Date.now() + 260;
  }
}

if (g2e_ecran_tactile()) g2e_boutique_creer();

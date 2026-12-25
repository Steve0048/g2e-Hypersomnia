#pragma once
/*
	Game2Earn : le jeu dans la plateforme Game2Earn (sa page, dans un cadre du site).

	Avant le démarrage du jeu, la page (cmake/web/assets/g2e-plateforme.js) écrit :
	  /g2e/session.txt    lignes « clé=valeur » : actif, contexte (entrainement, defi, tournoi), langue, mot_de_passe,
	                      camp (metropolis ou resistance : entrer directement dans ce camp, contre les bots), bots (joueurs
	                      par camp à l'entraînement : seul en face, le bot s'appelle Herno), barre (la page
	                      affiche le temps et le score), doigt (elle affiche aussi l'argent et les jauges), haut (la place
	                      qu'elle prend en haut, en pixels) ;
	  /g2e/traduction.txt paires de lignes : le texte anglais du jeu, puis sa traduction (« \n » écrit « \\n »).

	Sans ces fichiers (jeu hors de la plateforme, serveur), rien ne change : actif() est faux et tr() rend le texte tel quel.
*/
#include <algorithm>
#include <cstddef>
#include <cstdlib>
#include <fstream>
#include <functional>
#include <string>
#include <string_view>
#include <unordered_map>

#if PLATFORM_WEB
#include <emscripten.h>

/* Le crochet de traduction d'ImGui (patché dans imgui_draw.cpp : mesure et dessin du texte). */
extern bool (*GImGuiG2eTraduire)(const char** debut, const char** fin);
#endif

namespace g2e {
	struct hachage {
		using is_transparent = void;

		std::size_t operator()(const std::string_view s) const {
			return std::hash<std::string_view>{}(s);
		}
	};

	using table_type = std::unordered_map<std::string, std::string, hachage, std::equal_to<>>;

	struct etat_type {
		bool actif = false;
		std::string contexte;
		std::string langue = "en";
		std::string mot_de_passe;
		std::string camp;
		int bots_par_camp = 0;
		bool barre = false;
		bool doigt = false;
		bool seul = false;
		int haut = 0;
		table_type traductions;
	};

	inline std::string lire_ligne(std::string s) {
		if (!s.empty() && s.back() == '\r') {
			s.pop_back();
		}

		std::string resultat;
		resultat.reserve(s.size());

		for (std::size_t i = 0; i < s.size(); ++i) {
			if (s[i] == '\\' && i + 1 < s.size()) {
				if (s[i + 1] == 'n') { resultat += '\n'; ++i; continue; }
				if (s[i + 1] == '\\') { resultat += '\\'; ++i; continue; }
			}

			resultat += s[i];
		}

		return resultat;
	}

	/*
		Dans un défi, on revient seul dans le match : appelé à chaque image où le jeu montre un échec de connexion, vrai
		quand il faut réessayer (après deux secondes, douze fois de suite au plus). Une partie en cours remet à zéro.
	*/

	struct reessais_type {
		int faits = 0;
		double depuis = 0.0;
		double vu = -100.0;

		bool epuise() const {
			return faits >= 12;
		}

		bool encore(const double maintenant) {
			if (maintenant - vu > 1.0) {
				depuis = maintenant;
			}

			vu = maintenant;

			if (faits >= 12 || maintenant - depuis < 2.0) {
				return false;
			}

			++faits;
			vu = -100.0;
			return true;
		}
	};

	inline reessais_type& reessais() {
		static reessais_type r;
		return r;
	}

	inline etat_type charger() {
		etat_type e;

		std::ifstream session("/g2e/session.txt");
		std::string ligne;

		while (std::getline(session, ligne)) {
			ligne = lire_ligne(ligne);

			const auto egal = ligne.find('=');

			if (egal == std::string::npos) {
				continue;
			}

			const auto cle = ligne.substr(0, egal);
			const auto valeur = ligne.substr(egal + 1);

			if (cle == "actif") e.actif = valeur == "1";
			else if (cle == "contexte") e.contexte = valeur;
			else if (cle == "bots") e.bots_par_camp = std::atoi(valeur.c_str());
			else if (cle == "langue") e.langue = valeur;
			else if (cle == "mot_de_passe") e.mot_de_passe = valeur;
			else if (cle == "camp") e.camp = valeur;
			else if (cle == "barre") e.barre = valeur == "1";
			else if (cle == "doigt") e.doigt = valeur == "1";
			else if (cle == "seul") e.seul = valeur == "1";
			else if (cle == "haut") e.haut = std::atoi(valeur.c_str());
		}

		if (e.actif) {
			std::ifstream traduction("/g2e/traduction.txt");
			std::string anglais;
			std::string traduit;

			while (std::getline(traduction, anglais) && std::getline(traduction, traduit)) {
				auto cle = lire_ligne(anglais);
				auto valeur = lire_ligne(traduit);

				if (!cle.empty() && !valeur.empty()) {
					e.traductions.emplace(std::move(cle), std::move(valeur));
				}
			}
		}

		return e;
	}

	inline const std::string* trouver(const std::string_view texte);

	inline etat_type& etat() {
		static etat_type e = []() {
			auto lu = charger();

#if PLATFORM_WEB
			if (!lu.traductions.empty()) {
				GImGuiG2eTraduire = [](const char** debut, const char** fin) {
					if (const auto t = trouver(std::string_view(*debut, static_cast<std::size_t>(*fin - *debut)))) {
						*debut = t->data();
						*fin = t->data() + t->size();
						return true;
					}

					return false;
				};
			}
#endif

			return lu;
		}();

		return e;
	}

	inline const std::string* trouver(const std::string_view texte) {
		const auto& t = etat().traductions;

		if (t.empty() || texte.empty()) {
			return nullptr;
		}

		const auto trouve = t.find(texte);
		return trouve == t.end() ? nullptr : std::addressof(trouve->second);
	}

	/* En pleine partie (pas de menu ni de fenêtre ouverte) : la page affiche alors les commandes tactiles. */
	inline bool& en_jeu() {
		static bool e = false;
		return e;
	}

	/*
		Ce que le joueur peut faire maintenant, relevé à chaque image par l'interface du mode de jeu
		(view/mode_gui/arena/arena_context_tip.h) : la page n'affiche que les commandes tactiles utiles.
		en_main : ce que tient la main principale (0 rien, 1 arme à feu, 2 arme blanche, 3 grenade, 4 bombe).
		grenades : 1 explosive, 2 PED, 4 aveuglante, 8 interférence.
	*/
	struct commandes_type {
		double le = 0.0;
		bool interagir = false;
		bool acheter = false;
		bool bombe = false;
		bool arme_a_feu = false;
		int en_main = 0;
		int grenades = 0;
		bool couteaux = false;
		int armes = 0;
		bool automatique = false;
		bool deux_mains = false;
		int sorts = 0;
		int sante = 0;
		int energie = 0;
		int endurance = 0;
	};

	inline commandes_type& commandes() {
		static commandes_type c;
		return c;
	}

	/*
		La visée au joystick (visee.h). x et y : direction et force (0 à 1) données par la page ; aide : 0 (aucune) à 1.
		En retour : la place du réticule autour du personnage (pixels du monde), et cible : 0 personne, 1 un ennemi visible
		près de la direction visée, 2 un ennemi dans la ligne de tir.
	*/
	struct visee_type {
		bool active = false;
		float x = 0.f;
		float y = 0.f;
		float aide = 0.f;

		bool prete = false;
		float reticule_x = 0.f;
		float reticule_y = 0.f;
		int cible = 0;
	};

	inline visee_type& visee() {
		static visee_type v;
		return v;
	}

	/* Un match chacun pour soi : la page voit tout le monde arrivé, le joueur se dit prêt au prochain pas (client_setup.cpp). */
	inline bool& pret_demande() {
		static bool demande = false;
		return demande;
	}

	/* L'état du match en JSON (scores, temps, joueurs), écrit par view/mode_gui/arena/arena_mode_gui.cpp pour la page. */
	inline std::string& etat_match() {
		static std::string e;
		return e;
	}

	/*
		La boutique de la page (écrans tactiles) : ce qui est en vente, en JSON, relevé tant que la boutique est ouverte
		(arena_buy_menu_gui.cpp) ; l'article demandé par la page (-1 : aucun) ; et le fichier d'une image du jeu, donné par
		son numéro et sa version (work.cpp).
	*/

	struct boutique_type {
		std::string contenu;
		double le = -1e9;
		int demande = -1;
		std::function<std::string(int, int)> chemin_image;
	};

	inline boutique_type& boutique() {
		static boutique_type b;
		return b;
	}

	inline std::string json(const std::string_view texte) {
		std::string r = "\"";

		for (const char c : texte) {
			if (c == '"' || c == '\\') { r += '\\'; r += c; }
			else if (static_cast<unsigned char>(c) < 0x20) { r += ' '; }
			else { r += c; }
		}

		return r + "\"";
	}

	/* Le jeu tourne-t-il dans Game2Earn ? */
	inline bool actif() {
		return etat().actif;
	}

	inline bool defi() {
		return etat().actif && etat().contexte == "defi";
	}

	inline bool entrainement() {
		return etat().contexte == "entrainement";
	}

	/* La page affiche elle-même le temps et le score, dans sa barre. */
	inline bool barre_de_la_page() {
		return etat().actif && etat().barre;
	}

	/* Au doigt, la page affiche l'argent et les jauges, hors des pouces. */
	inline bool jauges_de_la_page() {
		return etat().actif && etat().doigt;
	}

	/* La place prise en haut de l'écran par la page (pixels de l'image), au-dessus de la liste des éliminations. */
	inline int haut_de_la_page() {
		return etat().actif ? std::clamp(etat().haut, 0, 400) : 0;
	}

	/*
		L'appareil peine à calculer : la page (g2e-tactile.js) demande d'alléger, de 0 (tout) à 2. À partir de 1, sans les
		poussières qui flottent, avec moins de sons à la fois et un champ de vision recalculé une image sur deux ; à 2, les
		éclairs des tirs ne projettent plus d'ombres. Rien de tout cela ne change ce que le joueur peut voir ou toucher.
	*/
	inline int& allegement() {
		static int niveau = 0;
		return niveau;
	}

	/*
		L'heure de l'image en cours, en secondes (0 : hors d'une image). Le jeu place les personnages selon l'heure ; lue au
		moment du dessin, elle varie de plusieurs millisecondes d'une image à l'autre avec le calcul, et les mouvements
		tremblent même à 60 images par seconde. Pendant une image, tout le jeu lit donc la même heure : celle où l'écran l'a
		demandée, qui avance à pas réguliers.
	*/
	inline double& heure_image() {
		static double secondes = 0.0;
		return secondes;
	}

	inline std::string tr(const std::string& texte) {
		if (const auto t = trouver(texte)) {
			return *t;
		}

		return texte;
	}

	/*
		Prévenir la page Game2Earn (fonction g2e_evenement de g2e-plateforme.js) :
		  1 : l'entraînement est terminé (le portail du menu principal, à la fin du tutoriel) ;
		  2 : le joueur a quitté le serveur du match (retour au menu demandé par le jeu).
	*/
	inline void evenement(const int code) {
#if PLATFORM_WEB
		EM_ASM({
			if (typeof g2e_evenement === "function") {
				g2e_evenement($0);
			}
		}, code);
#else
		(void)code;
#endif
	}
}

#pragma once
/*
	Game2Earn : la visée au joystick des téléphones et des tablettes.

	La page donne la direction et la force du joystick droit (g2e_viser_vers). À chaque image, on en déduit la place du
	réticule autour du personnage, on l'aide un peu à rester sur un ennemi visible proche de la ligne de tir, et on dit à
	la page si un ennemi est dans la ligne de tir : elle peut alors tirer toute seule.

	L'aide ne voit que ce que le joueur peut voir : il faut une ligne de vue libre entre les deux personnages, un ennemi
	à l'écran et le joystick déjà tourné vers lui.
*/
#include <algorithm>
#include <cmath>

#include "augs/math/vec2.h"
#include "game/components/sentience_component.h"
#include "game/cosmos/cosmos.h"
#include "game/cosmos/entity_handle.h"
#include "game/cosmos/for_each_entity.h"
#include "game/detail/sentience/sentience_getters.h"
#include "game/enums/filters.h"
#include "game/modes/ai/tasks/line_of_sight.hpp"
#include "game2earn/g2e.h"

namespace g2e {
	/* Demi-largeur d'un personnage, en pixels du monde : une ligne de tir qui passe plus près le touche. */
	constexpr float demi_personnage = 34.f;

	/* L'aide agit dans cet écart autour de la direction visée (en radians). */
	constexpr float ecart_aide = 0.24f;

	template <class H>
	void preparer_visee(const H& perso, const vec2 zone_visible) {
		auto& v = visee();
		v.cible = 0;

		if (!v.active || !::sentient_and_conscious(perso) || zone_visible.x <= 0.f || zone_visible.y <= 0.f) {
			return;
		}

		const auto force = std::min(1.f, std::sqrt(v.x * v.x + v.y * v.y));

		if (force < 0.001f) {
			return;
		}

		auto dir = vec2(v.x, v.y).normalize();

		/*
			Le réticule va d'un peu devant le personnage jusqu'au bord de l'écran : la caméra regarde du côté visé, donc
			pousser le joystick à fond montre plus loin.
		*/

		const auto rx = zone_visible.x * 0.42f;
		const auto ry = zone_visible.y * 0.42f;
		const auto bord = 1.f / std::sqrt((dir.x * dir.x) / (rx * rx) + (dir.y * dir.y) / (ry * ry));
		const auto distance = 110.f + (bord - 110.f) * force;

		const auto& cosm = perso.get_cosmos();
		const auto& physique = cosm.get_solvable_inferred().physics;
		const auto si = cosm.get_si();
		const auto filtre = predefined_queries::line_of_sight();
		const auto position = perso.get_logic_transform().pos;
		const auto camp = perso.get_official_faction();

		auto meilleur_ecart = ecart_aide;
		auto vers_cible = vec2(0.f, 0.f);
		auto touche = false;

		cosm.template for_each_having<components::sentience>(
			[&](const auto& autre) {
				if (autre == perso || autre.get_official_faction() == camp || !::sentient_and_conscious(autre)) {
					return;
				}

				const auto ecart = autre.get_logic_transform().pos - position;

				if (std::abs(ecart.x) > zone_visible.x * 0.85f || std::abs(ecart.y) > zone_visible.y * 0.85f) {
					return;
				}

				const auto loin = ecart.length();

				if (loin < 1.f || ecart.dot(dir) <= 0.f) {
					return;
				}

				const auto cote = dir.x * ecart.y - dir.y * ecart.x;
				const auto angle = std::abs(std::asin(std::clamp(cote / loin, -1.f, 1.f)));

				/* De près, un ennemi occupe un grand angle : la ligne de tir le touche même un peu décalée. */
				const auto dans_la_ligne = std::abs(cote) <= demi_personnage;

				if (angle >= meilleur_ecart && !(dans_la_ligne && !touche)) {
					return;
				}

				if (!::los_to_any_vertices_of(autre, position, physique, si, filtre)) {
					return;
				}

				meilleur_ecart = std::min(meilleur_ecart, angle);
				vers_cible = ecart / loin;
				touche = dans_la_ligne;
				v.cible = 1;
			}
		);

		if (v.cible != 0 && v.aide > 0.f) {
			/* Plus la direction est proche de l'ennemi, plus l'aide est forte ; elle s'éteint au bord de l'écart. */
			const auto t = std::clamp(meilleur_ecart / ecart_aide, 0.f, 1.f);
			const auto part = std::clamp(v.aide, 0.f, 1.f) * (1.f - t * t);

			dir = (dir + (vers_cible - dir) * part).normalize();
		}

		if (v.cible != 0) {
			const auto cote = dir.x * vers_cible.y - dir.y * vers_cible.x;

			/* La ligne de tir, après l'aide, à la distance de l'ennemi le plus proche de cette ligne. */
			if (touche || std::abs(cote) < 0.05f) {
				v.cible = 2;
			}
		}

		v.reticule_x = dir.x * distance;
		v.reticule_y = dir.y * distance;
		v.prete = true;
	}
}

#pragma once
/*
	Game2Earn : une table pointeur -> valeur à adresses ouvertes, réutilisée d'un appel à l'autre.

	Le client en ligne recopie le monde physique à chaque correction du serveur (physics_world_cache::clone_from), et cette
	copie passait l'essentiel de son temps à remplir puis vider des std::unordered_map : des milliers d'allocations par
	image sur un téléphone. Ici, vider ne coûte qu'un numéro de génération.

	Seulement ce dont clone_from a besoin : find, end, insert et at.
*/
#include <cstddef>
#include <cstdint>
#include <utility>
#include <vector>

#include "augs/ensure.h"

namespace g2e {
	template <class V>
	class carte_pointeurs {
		struct case_type {
			const void* first = nullptr;
			V second = {};
			uint32_t generation = 0;
		};

		struct reserve_type {
			std::vector<case_type> cases;
			uint32_t generation = 0;
		};

		reserve_type& r;
		std::size_t nombre = 0;

		std::size_t place(const void* const cle) const {
			const auto masque = r.cases.size() - 1;
			auto i = static_cast<std::size_t>((static_cast<uint32_t>(reinterpret_cast<std::uintptr_t>(cle) >> 2) * 2654435769u) >> 7) & masque;

			while (r.cases[i].generation == r.generation && r.cases[i].first != cle) {
				i = (i + 1) & masque;
			}

			return i;
		}

		void agrandir() {
			auto anciennes = std::move(r.cases);
			r.cases = std::vector<case_type>(anciennes.size() * 2);

			const auto ancienne = r.generation;
			r.generation = 1;

			for (const auto& c : anciennes) {
				if (c.generation == ancienne) {
					auto& nouvelle = r.cases[place(c.first)];
					nouvelle = c;
					nouvelle.generation = r.generation;
				}
			}
		}

	public:
		/* Une réserve par table (le jeu n'a qu'un fil dans le navigateur). */
		explicit carte_pointeurs(const int numero) : r(reserve(numero)) {
			if (r.cases.empty()) {
				r.cases.resize(std::size_t(1) << 12);
			}

			++r.generation;
		}

		static reserve_type& reserve(const int numero) {
			static reserve_type reserves[4];
			return reserves[numero];
		}

		case_type* end() {
			return nullptr;
		}

		case_type* find(const void* const cle) {
			auto& c = r.cases[place(cle)];
			return c.generation == r.generation ? &c : nullptr;
		}

		void insert(const std::pair<const void*, V>& p) {
			if ((nombre + 1) * 2 > r.cases.size()) {
				agrandir();
			}

			auto& c = r.cases[place(p.first)];

			if (c.generation != r.generation) {
				c.first = p.first;
				c.second = p.second;
				c.generation = r.generation;
				++nombre;
			}
		}

		V& at(const void* const cle) {
			const auto c = find(cle);
			ensure(c != nullptr);
			return c->second;
		}
	};
}

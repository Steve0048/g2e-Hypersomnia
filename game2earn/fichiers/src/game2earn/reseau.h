#pragma once
/*
	Game2Earn : le jeu en ligne quand la connexion perd des paquets (application/network/simulation_receiver.h).

	Les pas du serveur arrivent alors par paquets de dizaines, et chaque correction rejoue tout ce que le serveur n'a pas
	encore confirmé. Tout calculer dans la même image la bloque, l'image longue laisse arriver encore plus de pas, et le jeu
	ne s'en remet pas. Le calcul est donc réparti sur plusieurs images, selon ce que l'appareil sait faire.
*/

namespace g2e {
	struct reseau_type {
		/* Le temps donné par image aux pas du serveur (0 : tous à la fois), et le repos après une correction, en durées de correction. */
		double budget_des_pas_ms = 6.0;
		double repos_par_correction = 4.0;

		/* Le pire depuis la dernière lecture (g2e_reseau dans work.cpp), pour les mesures. */
		int pas_en_attente = 0;
		int pas_a_rejouer = 0;
		double ms_des_pas = 0.0;
		double ms_correction = 0.0;
		int corrections = 0;
	};

	inline reseau_type& reseau() {
		static reseau_type r;
		return r;
	}
}

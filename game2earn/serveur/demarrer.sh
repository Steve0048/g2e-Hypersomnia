#!/bin/sh
# Game2Earn : le serveur maître puis le serveur du match, dans le même conteneur.
set -eu
cd /home/hypersomniac

# Le serveur maître a son propre dossier (clés, journaux) et son propre dossier d'extraction, et aucune des
# variables HYPERSOMNIA_* du match. Il écoute la mise en relation (WebSocket, 8000) et les annonces (UDP 8430, local).
mkdir -p maitre/tmp
env -i HOME=/home/hypersomniac/maitre TMPDIR=/home/hypersomniac/maitre/tmp PATH="$PATH" \
  ./Hypersomnia-Headless.AppImage --appimage-extract-and-run --masterserver --no-update-on-launch &

# Réglages du serveur du match sans variable d'environnement : aucune carte demandée à hypersomnia.io (les cartes
# officielles sont dans l'image ; une autre carte se télécharge depuis le serveur du match lui-même), et un match court :
# premier à 7 manches gagnées (13 manches au plus, environ 30 minutes ; 16 sur PC, 10 dans le navigateur sans ce réglage).
# Les règles choisies pour ce match (HYPERSOMNIA_CONFIG, donné par Game2Earn) passent par-dessus.
# Un joueur immobile n'est sorti qu'après 10 minutes (2 sans ce réglage), le temps qu'on laisse à un adversaire pour
# arriver : celui qui l'attend sans toucher à rien garde sa place.
mkdir -p .config/Hypersomnia/user/conf.d
cat > .config/Hypersomnia/user/conf.d/game2earn.json <<'JSON'
{
  "server": {
    "external_arena_files_provider": "",
    "max_team_score": 7,
    "move_to_spectators_if_afk_for_secs": 600
  }
}
JSON

# Le port WebRTC (navigateurs) : avec le « 1:1 Port Mapping » d'Edgegap sur le port nommé « web », le port est tiré
# au hasard mais identique dedans et dehors ; Edgegap le donne dans ARBITRIUM_PORT_WEB_INTERNAL. Le serveur doit écouter
# sur ce port-là, sinon il annonce aux navigateurs un port (9000) que personne ne peut joindre de l'extérieur.
if [ -n "${ARBITRIUM_PORT_WEB_INTERNAL:-}" ]; then
  export HYPERSOMNIA_WEB_PORT="$ARBITRIUM_PORT_WEB_INTERNAL"
  echo "Game2Earn : port WebRTC $HYPERSOMNIA_WEB_PORT (Edgegap, 1:1)"
fi

# Course aux armes et match à mort (chacun pour soi) : Game2Earn donne la carte et ses règles. On les écrit dans la
# description de la carte, le serveur joue une partie classée, et le guetteur dit à la salle qui est là et quand le temps est
# écoulé. Après la partie, on laisse au résultat le temps de partir ; la salle arrête le conteneur.
if [ -n "${G2E_REGLES:-}" ] && [ -n "${G2E_CARTE:-}" ]; then
  arenes=$(find jeu -type d -path '*/content/arenas' | head -1)
  { cat "cartes/$G2E_CARTE.avant"; printf '%s' "$G2E_REGLES"; cat "cartes/$G2E_CARTE.apres"; } > "$arenes/$G2E_CARTE/$G2E_CARTE.json"
  echo "Game2Earn : $G2E_CARTE, chacun pour soi, $G2E_LIMITE s au plus"
  : > journal.txt
  sleep 3
  ./guetter.sh journal.txt &
  APPDIR="$PWD/jeu" ./jeu/AppRun --no-update-on-launch 2>&1 | tee -a journal.txt
  sleep 180
  exit 0
fi

# Le serveur du match (réglé par les variables HYPERSOMNIA_* données par Edgegap) ; il s'arrête avec le conteneur.
sleep 3
exec ./Hypersomnia-Headless.AppImage --appimage-extract-and-run --no-update-on-launch

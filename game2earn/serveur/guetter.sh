#!/bin/sh
# Game2Earn, course aux armes et match à mort : dit à la salle de Game2Earn quand la partie commence (et avec qui), quand
# le temps d'entrer est passé, et quand le temps de la partie est écoulé, avec les scores. C'est la salle qui décide.
# Les joueurs et leurs scores viennent de la liste de notre serveur maître, dans le même conteneur ; le jeu la met à jour
# toutes les deux secondes.
#   G2E_SUIVI (adresse de la salle), G2E_ATTENTE et G2E_LIMITE (secondes), journal du serveur en argument.
set -u
journal="$1"
pas=3
ecoule=0
absence=0
commence=0
nombre=0
prochain=0

liste() { curl -fsS -m 3 http://127.0.0.1:8420/server_list_json 2>/dev/null; }
joueurs() { liste | jq -c '[.[0] // {} | ((.players_resistance // []) + (.players_metropolis // []))[] | {nickname, score, deaths}]' 2>/dev/null || echo '[]'; }
envoyer() { curl -fsS -m 10 -o /dev/null -H 'content-type: application/json' -d "{\"type\":\"$1\",\"joueurs\":$2}" "$G2E_SUIVI" && echo "Game2Earn : $1 envoyé"; }

until liste | jq -e 'length > 0' >/dev/null 2>&1; do sleep 2; done
echo "Game2Earn : serveur annoncé, les joueurs peuvent entrer"

while sleep $pas; do
  vus=$(joueurs)
  n=$(printf '%s' "$vus" | jq length)

  if [ $commence = 0 ]; then
    ecoule=$((ecoule + pas))
    # Le jeu écrit cette ligne au moment où la partie classée commence pour de bon.
    if grep -q "Checking if there is a duel of honor" "$journal"; then
      sleep 3
      vus=$(joueurs)
      # Sans réponse de la salle, on recommence au tour suivant.
      if envoyer debut "$vus"; then
        commence=1
        ecoule=$((pas + 3))
        prochain=0
        nombre=$(printf '%s' "$vus" | jq length)
      fi
    elif [ "$ecoule" -ge "$G2E_ATTENTE" ] && [ "$ecoule" -ge "$prochain" ]; then
      envoyer attente "$vus"
      prochain=$((ecoule + 15))
    fi
    continue
  fi

  # Un joueur coupé fige la partie pour tous, deux minutes au plus en tout : ce temps-là ne compte pas.
  if [ "$n" -lt "$nombre" ] && [ $absence -lt 130 ]; then
    absence=$((absence + pas))
  else
    ecoule=$((ecoule + pas))
  fi
  if [ "$ecoule" -ge "$G2E_LIMITE" ] && [ "$ecoule" -ge "$prochain" ]; then
    envoyer limite "$vus"
    prochain=$((ecoule + 5))
  fi
done

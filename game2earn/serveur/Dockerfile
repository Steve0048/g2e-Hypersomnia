# Le serveur d'un match Game2Earn : le serveur officiel d'Hypersomnia et, dans le même conteneur, notre propre
# serveur maître (la mise en relation des joueurs dans le navigateur). Plus aucun appel à hypersomnia.io pendant un match.
#
#   8412/udp  le jeu (clients natifs) et la page des résultats du tournoi (tcp)
#   9000/udp  le jeu pour les navigateurs (WebRTC)
#   8000/tcp  la mise en relation des navigateurs (WebSocket ; Edgegap ajoute le TLS : wss://)
#
# La version officielle est épinglée : elle doit parler la même langue que notre client (UPSTREAM_SHA dans
# .github/workflows/web-game2earn.yml, protocole HS4.4), sinon personne n'entre dans le match. Les deux se changent ensemble.
FROM ghcr.io/teamhypersomnia/hypersomnia-server:4.4.0 AS jeu
# Le jeu sorti de son paquet : la course aux armes et le match à mort changent la description de la carte avant de démarrer.
USER hypersomniac
RUN ./Hypersomnia-Headless.AppImage --appimage-extract >/dev/null && mv squashfs-root /home/hypersomniac/jeu

FROM docker.io/library/node:22-bookworm-slim AS cartes
COPY --from=jeu /home/hypersomniac/jeu /jeu
COPY preparer-cartes.mjs /preparer-cartes.mjs
RUN node /preparer-cartes.mjs "$(find /jeu -type d -path '*/content/arenas' | head -1)" /cartes && test -f /cartes/de_silo.avant

FROM ghcr.io/teamhypersomnia/hypersomnia-server:4.4.0

USER root
# curl et jq : le guetteur des parties chacun pour soi (guetter.sh).
RUN apt-get update && apt-get install -y --no-install-recommends curl jq && rm -rf /var/lib/apt/lists/*
COPY --from=jeu --chown=hypersomniac:hypersomniac /home/hypersomniac/jeu /home/hypersomniac/jeu
COPY --from=cartes --chown=hypersomniac:hypersomniac /cartes /home/hypersomniac/cartes
COPY --chown=hypersomniac:hypersomniac demarrer.sh guetter.sh /home/hypersomniac/
RUN chmod 755 /home/hypersomniac/demarrer.sh /home/hypersomniac/guetter.sh
USER hypersomniac

# Le serveur du match s'annonce à notre serveur maître, dans le conteneur ; pas de mise à jour pendant un match.
ENV HYPERSOMNIA_SERVER_LIST=127.0.0.1:8430
ENV HYPERSOMNIA_DAILY_UPDATE=off

EXPOSE 8412/udp
EXPOSE 8412/tcp
EXPOSE 9000/udp
EXPOSE 8000/tcp

CMD ["/home/hypersomniac/demarrer.sh"]

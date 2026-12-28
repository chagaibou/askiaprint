# Même version de PostgreSQL que la base : pg_dump doit savoir la lire.
FROM restic/restic:0.20.0 AS restic

FROM postgres:16-alpine
COPY --from=restic /usr/bin/restic /usr/local/bin/restic
COPY sauvegarder restaurer signaler /usr/local/bin/
# Chaque nuit à 2 h (l'heure de Bamako est l'heure UTC). La sortie va dans « docker compose logs ».
RUN echo '0 2 * * * sauvegarder > /proc/1/fd/1 2>&1' > /etc/crontabs/root
ENTRYPOINT []
# Une sauvegarde tout de suite, puis chaque nuit. Un échec est signalé et n'arrête pas les suivantes.
CMD ["sh", "-c", "sauvegarder; exec crond -f -l 8"]

#!/usr/bin/env bash
set -e

# En Docker Desktop con bind-mount, el entrypoint oficial hace `chown -R` sobre
# /var/lib/mysql. MySQL deja un symlink `mysql.sock` cuyo destino (/var/run/mysqld)
# queda fuera del montaje compartido, lo que provoca "Operation not permitted".
# Lo eliminamos antes de arrancar; el servidor lo vuelve a crear si lo necesita.
rm -f /var/lib/mysql/mysql.sock /var/lib/mysql/mysql.sock.lock /var/lib/mysql/*.pid

if [ "$#" -eq 0 ]; then
  set -- mysqld
fi

exec /usr/local/bin/docker-entrypoint.sh "$@"

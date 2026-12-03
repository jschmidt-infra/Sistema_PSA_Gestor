#!/usr/bin/env bash
# Equivalente Linux/macOS de Testar-MariaDB.ps1: sobe um MariaDB descartável,
# executa "mvnw clean verify" e remove o contêiner ao final.
# Uso: scripts/testar-mariadb.sh [argumentos extras do Maven]
# JAVA_HOME deve apontar para um JDK 25.
set -euo pipefail

cd "$(dirname "$0")/.."

if [[ -z "${JAVA_HOME:-}" ]]; then
    echo 'Defina JAVA_HOME apontando para um JDK 25.' >&2
    exit 1
fi

nome="psa-db-test-$(head -c 6 /dev/urandom | od -An -tx1 | tr -d ' \n')"
senha="$(head -c 16 /dev/urandom | od -An -tx1 | tr -d ' \n')"

limpar() { docker rm -fv "$nome" >/dev/null 2>&1 || true; }
trap limpar EXIT

docker run -d --name "$nome" -e "MARIADB_ROOT_PASSWORD=$senha" -p '127.0.0.1::3306' mariadb:13.0.2 >/dev/null

pronto=false
for _ in $(seq 1 60); do
    if docker exec "$nome" sh -c 'healthcheck.sh --connect --innodb_initialized >/dev/null 2>&1'; then
        pronto=true
        break
    fi
    sleep 2
done
if [[ "$pronto" != true ]]; then
    echo 'MariaDB de testes não ficou pronto.' >&2
    exit 1
fi

docker exec -i -e "MYSQL_PWD=$senha" "$nome" mariadb -uroot <<SQL
CREATE DATABASE psa_auth_test;
CREATE DATABASE psa_fluxo_test;
CREATE USER 'psa_test'@'%' IDENTIFIED BY '$senha';
GRANT ALL ON psa_auth_test.* TO 'psa_test'@'%';
GRANT ALL ON psa_fluxo_test.* TO 'psa_test'@'%';
SQL

porta="$(docker port "$nome" 3306/tcp | head -n1 | awk -F: '{print $NF}')"

TEST_DB_URL="jdbc:mariadb://127.0.0.1:$porta/psa_auth_test" \
TEST_FLOW_DB_URL="jdbc:mariadb://127.0.0.1:$porta/psa_fluxo_test" \
TEST_DB_USERNAME='psa_test' \
TEST_DB_PASSWORD="$senha" \
    ./mvnw -B -ntp clean verify "$@" || {
        echo 'A verificação falhou. Consulte os relatórios em target/surefire-reports.' >&2
        exit 1
    }

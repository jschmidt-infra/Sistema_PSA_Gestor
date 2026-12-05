#!/usr/bin/env bash
# Ensaio de restauração (CT52) sem tocar na implantação: restaura a cópia num MariaDB
# temporário e isolado, compara com o banco em produção e mede o tempo de recuperação.
# Uso: backup/ensaio-restauracao.sh [arquivo .sql.gz.gpg]   (padrão: a cópia mais recente)
# O relatório fica em BACKUP_DIR/ensaios/.
set -Eeuo pipefail
umask 077
source "$(dirname "$0")/comum.sh"
carregar_config

arquivo="${1:-$(find "$BACKUP_DIR/banco" -maxdepth 1 -name 'psa_gestor-*.sql.gz.gpg' | sort | tail -n 1)}"
[[ -f "$arquivo" ]] || falhar 'nenhuma cópia encontrada'

imagem="$(dc config --images mariadb 2>/dev/null | head -n 1)"
imagem="${imagem:-mariadb:13.0.2}"
nome="psagestor-ensaio-restauracao-$$"
senha="$(head -c 24 /dev/urandom | base64 | tr -d '/+=')"
trap 'docker rm -f "$nome" >/dev/null 2>&1 || true' EXIT

registrar "ensaio com $(basename "$arquivo") em contêiner $imagem sem rede"
inicio=$SECONDS
verificar_dump "$arquivo"
docker run -d --name "$nome" --network none -e MARIADB_ROOT_PASSWORD="$senha" "$imagem" >/dev/null
for _ in $(seq 1 60); do
    docker exec "$nome" healthcheck.sh --connect --innodb_initialized >/dev/null 2>&1 && break
    sleep 2
done
decifrar "$arquivo" | gunzip -c | docker exec -i -e MYSQL_PWD="$senha" "$nome" mariadb -uroot
rto=$((SECONDS - inicio))

consulta_ensaio() { docker exec -e MYSQL_PWD="$senha" "$nome" mariadb -uroot -N -B psa_gestor -e "$1"; }
consulta_producao() {
    dc exec -T mariadb sh -c 'MYSQL_PWD="$MARIADB_ROOT_PASSWORD" exec mariadb -uroot -N -B psa_gestor -e "$1"' _ "$1"
}
tabelas="$(consulta_ensaio "SELECT table_name FROM information_schema.tables WHERE table_schema='psa_gestor' AND table_type='BASE TABLE' ORDER BY 1")"
contagens=''
for t in $tabelas; do contagens+="SELECT '$t', COUNT(*) FROM \`$t\` UNION ALL "; done
contagens="${contagens% UNION ALL }"

mkdir -p "$BACKUP_DIR/ensaios"
relatorio="$BACKUP_DIR/ensaios/ensaio-$(date -u +%Y%m%dT%H%M%SZ).md"
falhas=0
{
    echo "# Ensaio de restauração (CT52)"
    echo
    echo "- Data: $(date -u '+%Y-%m-%d %H:%M UTC')"
    echo "- Cópia: \`$(basename "$arquivo")\` ($(du -h "$arquivo" | cut -f1) cifrada)"
    echo "- Imagem: \`$imagem\`, contêiner sem rede, descartado ao final"
    echo "- Tempo de recuperação do banco (verificação, subida do MariaDB e importação): **${rto} s**"
    echo
    ultima_ensaio="$(consulta_ensaio 'SELECT MAX(installed_rank), SUM(success=0) FROM flyway_schema_history')"
    ultima_prod="$(consulta_producao 'SELECT MAX(installed_rank), SUM(success=0) FROM flyway_schema_history' || echo 'indisponível')"
    echo "- Migrações Flyway (última, com falha): ensaio \`$ultima_ensaio\`, produção \`$ultima_prod\`"
    echo
    echo '| Tabela | Cópia restaurada | Produção agora |'
    echo '| --- | ---: | ---: |'
    declare -A prod=()
    while read -r t n; do prod[$t]="$n"; done < <(consulta_producao "$contagens" || true)
    while read -r t n; do
        echo "| $t | $n | ${prod[$t]:-?} |"
    done < <(consulta_ensaio "$contagens")
    echo
    echo 'Diferenças na coluna "Produção agora" são esperadas para registros gravados depois da cópia.'
} >"$relatorio"

[[ -n "$tabelas" ]] || { registrar 'nenhuma tabela restaurada'; falhas=1; }
[[ "$(consulta_ensaio 'SELECT SUM(success=0) FROM flyway_schema_history')" == 0 ]] \
    || { registrar 'histórico Flyway com falha'; falhas=1; }

cat "$relatorio"
if ((falhas)); then falhar "ensaio reprovado; relatório em $relatorio"; fi
registrar "ensaio aprovado em ${rto} s; relatório em $relatorio"

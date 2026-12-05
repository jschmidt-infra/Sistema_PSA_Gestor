#!/usr/bin/env bash
# Restaura o banco da implantação a partir de uma cópia (Arquitetura, seção 13.3):
# interrompe as escritas, guarda o estado atual, recria o banco, limpa o cache e religa a API.
# Uso: backup/restaurar.sh <arquivo .sql.gz.gpg> --confirmar
# Objetos do R2 não são sobrescritos: o espelho em BACKUP_DIR/objetos é reenviado ao bucket
# somente com --objetos (sem apagar nada do bucket). Depois, siga a conferência do README.
set -Eeuo pipefail
umask 077
source "$(dirname "$0")/comum.sh"

arquivo="${1:-}"
[[ -f "$arquivo" && "${2:-}" == --confirmar ]] || {
    echo "Uso: $0 <arquivo .sql.gz.gpg> --confirmar [--objetos]" >&2
    exit 2
}
objetos="${3:-}"
carregar_config
arquivo="$(realpath "$arquivo")"

exec 9>"$BACKUP_DIR/.trava"
flock -n 9 || falhar 'uma cópia ou atualização está em andamento'
inicio=$SECONDS

# 1. Confere a cópia antes de parar qualquer serviço.
soma="${arquivo%.sql.gz.gpg}.sha256"
if [[ -f "$soma" ]]; then
    esperado="$(awk -v f="banco/${arquivo##*/}" '$2 == f {print $1}' "$soma")"
    [[ -z "$esperado" || "$esperado" == "$(sha256sum "$arquivo" | cut -d' ' -f1)" ]] \
        || falhar 'soma SHA-256 não confere'
fi
verificar_dump "$arquivo"
registrar 'cópia íntegra'

# 2. Interrompe as escritas: sem API, nada grava no banco.
registrar 'parando front e API'
dc stop front api

# 3. Guarda o estado atual antes de substituí-lo.
mkdir -p "$BACKUP_DIR/pre-restauracao"
anterior="$BACKUP_DIR/pre-restauracao/psa_gestor-$(date -u +%Y%m%dT%H%M%SZ).sql.gz.gpg"
dc exec -T mariadb sh -c 'MYSQL_PWD="$MARIADB_ROOT_PASSWORD" exec mariadb-dump -uroot \
    --single-transaction --quick --routines --triggers --events --hex-blob \
    --default-character-set=utf8mb4 --databases psa_gestor' | gzip -6 | cifrar "$anterior"
verificar_dump "$anterior"
registrar "estado anterior guardado em $anterior"

# 4. Recria o banco. As permissões de psa_app ficam em mysql.db e não são removidas.
registrar 'restaurando o banco'
{
    echo 'DROP DATABASE IF EXISTS psa_gestor;'
    decifrar "$arquivo" | gunzip -c
} | dc exec -T mariadb sh -c 'MYSQL_PWD="$MARIADB_ROOT_PASSWORD" exec mariadb -uroot'

# 5. Cache: nenhuma cópia temporária anterior pode sobreviver à restauração.
dc exec -T redis sh -c 'REDISCLI_AUTH="$REDIS_PASSWORD" redis-cli FLUSHALL' >/dev/null
registrar 'cache limpo'

# 6. Objetos (opcional): reenvia o espelho ao bucket operacional, sem apagar nada.
if [[ "$objetos" == --objetos ]]; then
    r2_bucket="$(valor_env R2_BUCKET)"
    [[ -n "$r2_bucket" ]] || falhar 'R2_BUCKET não definido no .env da implantação'
    registrar "reenviando objetos para $r2_bucket"
    s3 "$(valor_env R2_ENDPOINT)" "$(valor_env R2_ACCESS_KEY)" "$(valor_env R2_SECRET_KEY)" \
        s3 sync --only-show-errors /dados/objetos "s3://$r2_bucket"
fi

# 7. Religa a aplicação e espera a API responder.
registrar 'iniciando API e front'
dc start api front
for _ in $(seq 1 60); do
    if dc exec -T front wget -qO- http://api:8080/actuator/health/liveness 2>/dev/null | grep -q UP; then
        registrar "restauração concluída em $((SECONDS - inicio)) s"
        echo 'Agora confira: login dos perfis, um download de croqui e de contrato, e o saldo (README, seção Restauração).'
        exit 0
    fi
    sleep 2
done
falhar 'a API não respondeu em 120 s; veja docker compose logs api'

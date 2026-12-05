#!/usr/bin/env bash
# Cópia diária do PSA Gestor (Arquitetura, seção 13.3):
#   1. cópia lógica consistente do MariaDB (InnoDB, --single-transaction), compactada e cifrada;
#   2. configuração da implantação (compose, Nginx, .env), cifrada;
#   3. espelho dos objetos do bucket R2 operacional, sem apagar o que foi removido de lá;
#   4. envio opcional para um bucket de backup independente;
#   5. retenção das últimas BACKUP_RETENCAO cópias (padrão 7), local e remota.
# Uso: backup/backup.sh            (configuração em servidor/.env.backup)
# Execute também antes de cada atualização: as migrações rodam quando a API inicia, e a
# trava em BACKUP_DIR/.trava impede uma atualização simultânea que a respeite (ver README).
set -euo pipefail
umask 077
source "$(dirname "$0")/comum.sh"
carregar_config

mkdir -p "$BACKUP_DIR/banco" "$BACKUP_DIR/config" "$BACKUP_DIR/objetos"
exec 9>"$BACKUP_DIR/.trava"
flock -n 9 || falhar 'outra cópia ou atualização está em andamento'

inicio=$SECONDS
carimbo="$(date -u +%Y%m%dT%H%M%SZ)"
banco="$BACKUP_DIR/banco/psa_gestor-$carimbo.sql.gz.gpg"
config="$BACKUP_DIR/config/config-$carimbo.tar.gz.gpg"

# Qualquer falha remove o arquivo parcial e registra a data em ultima-falha, para monitoramento.
trap 'status=$?; if ((status)); then
    rm -f "$banco.parcial" "$config.parcial"
    date -u +%Y-%m-%dT%H:%M:%SZ >"$BACKUP_DIR/ultima-falha"
    registrar "cópia $carimbo falhou"
fi' EXIT

registrar "cópia $carimbo: banco"
# A senha vai por MYSQL_PWD dentro do contêiner, fora da linha de comando.
dc exec -T mariadb sh -c 'MYSQL_PWD="$MARIADB_ROOT_PASSWORD" exec mariadb-dump -uroot \
    --single-transaction --quick --routines --triggers --events --hex-blob \
    --default-character-set=utf8mb4 --databases psa_gestor' \
    | gzip -6 | cifrar "$banco.parcial"
verificar_dump "$banco.parcial"
mv "$banco.parcial" "$banco"

registrar "cópia $carimbo: configuração"
arquivos=()
for f in compose.yml compose.tunnel.yml nginx.conf api.Dockerfile front.Dockerfile .env .env.tunnel .env.backup; do
    [[ -f "$DIR_SERVIDOR/$f" ]] && arquivos+=("$f")
done
tar -czf - -C "$DIR_SERVIDOR" "${arquivos[@]}" | cifrar "$config.parcial"
mv "$config.parcial" "$config"

(cd "$BACKUP_DIR" && sha256sum "banco/${banco##*/}" "config/${config##*/}" >"banco/psa_gestor-$carimbo.sha256")

# Objetos: sync sem --delete preserva arquivos que tenham sido apagados do bucket operacional.
r2_bucket="$(valor_env R2_BUCKET)"
if [[ "${BACKUP_OBJETOS:-sim}" == sim && -n "$r2_bucket" ]]; then
    registrar "cópia $carimbo: objetos do bucket $r2_bucket"
    s3 "$(valor_env R2_ENDPOINT)" "$(valor_env R2_ACCESS_KEY)" "$(valor_env R2_SECRET_KEY)" \
        s3 sync --only-show-errors "s3://$r2_bucket" /dados/objetos
fi

# Retenção local: mantém as N cópias mais recentes do banco e da configuração.
podar() {
    local pasta="$1" padrao="$2"
    find "$pasta" -maxdepth 1 -name "$padrao" -printf '%f\n' | sort -r | tail -n +"$((BACKUP_RETENCAO + 1))" \
        | while read -r antigo; do rm -f "$pasta/$antigo"; done
}
podar "$BACKUP_DIR/banco" 'psa_gestor-*.sql.gz.gpg'
podar "$BACKUP_DIR/banco" 'psa_gestor-*.sha256'
podar "$BACKUP_DIR/config" 'config-*.tar.gz.gpg'

# Destino externo (bucket separado, com credenciais próprias).
if [[ -n "${BACKUP_S3_BUCKET:-}" ]]; then
    registrar "cópia $carimbo: envio para s3://$BACKUP_S3_BUCKET"
    remoto() { s3 "$BACKUP_S3_ENDPOINT" "$BACKUP_S3_ACCESS_KEY" "$BACKUP_S3_SECRET_KEY" "$@"; }
    remoto s3 cp --only-show-errors "/dados/banco/${banco##*/}" "s3://$BACKUP_S3_BUCKET/banco/"
    remoto s3 cp --only-show-errors "/dados/banco/psa_gestor-$carimbo.sha256" "s3://$BACKUP_S3_BUCKET/banco/"
    remoto s3 cp --only-show-errors "/dados/config/${config##*/}" "s3://$BACKUP_S3_BUCKET/config/"
    remoto s3 sync --only-show-errors /dados/objetos "s3://$BACKUP_S3_BUCKET/objetos"
    # Retenção remota das cópias do banco e da configuração (objetos não são podados).
    for prefixo in banco config; do
        remoto s3 ls "s3://$BACKUP_S3_BUCKET/$prefixo/" | awk '{print $4}' | sort -r \
            | awk -v n="$BACKUP_RETENCAO" '
                /^psa_gestor-.*\.sql\.gz\.gpg$|^config-/ { if (++c[1] > n) print; next }
                /\.sha256$/ { if (++c[2] > n) print }' \
            | while read -r antigo; do
                remoto s3 rm --only-show-errors "s3://$BACKUP_S3_BUCKET/$prefixo/$antigo"
            done
    done
fi

date -u +%Y-%m-%dT%H:%M:%SZ >"$BACKUP_DIR/ultimo-sucesso"
registrar "cópia $carimbo concluída em $((SECONDS - inicio)) s: $(du -h "$banco" | cut -f1) no banco"

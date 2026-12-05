# Funções compartilhadas pelos scripts de cópia e restauração. Não executar diretamente.
# shellcheck shell=bash

DIR_SERVIDOR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

registrar() { printf '%s %s\n' "$(date -u +%Y-%m-%dT%H:%M:%SZ)" "$*" >&2; }
falhar() { registrar "ERRO: $*"; exit 1; }

# Lê .env.backup (permissão 600) sem executar comandos: apenas linhas CHAVE=valor.
carregar_config() {
    local arquivo="${BACKUP_CONFIG:-$DIR_SERVIDOR/.env.backup}" linha chave valor
    [[ -f "$arquivo" ]] || falhar "configuração não encontrada: $arquivo (modelo em backup/.env.backup.example)"
    while IFS= read -r linha || [[ -n "$linha" ]]; do
        [[ "$linha" =~ ^[[:space:]]*(#|$) ]] && continue
        [[ "$linha" =~ ^([A-Z0-9_]+)=(.*)$ ]] || falhar "linha inválida em $arquivo: $linha"
        chave="${BASH_REMATCH[1]}"
        valor="${BASH_REMATCH[2]}"
        [[ -n "${!chave+x}" ]] || export "$chave=$valor"
    done <"$arquivo"

    COMPOSE_PROJECT="${COMPOSE_PROJECT:-psagestor-local}"
    COMPOSE_ENV_FILE="${COMPOSE_ENV_FILE:-$DIR_SERVIDOR/.env}"
    COMPOSE_FILES="${COMPOSE_FILES:-$DIR_SERVIDOR/compose.yml}"
    BACKUP_DIR="${BACKUP_DIR:-/var/backups/psagestor}"
    BACKUP_RETENCAO="${BACKUP_RETENCAO:-7}"
    AWS_CLI_IMAGE="${AWS_CLI_IMAGE:-amazon/aws-cli:2.15.0}"
    [[ -n "${BACKUP_PASSPHRASE_FILE:-}" ]] || falhar 'defina BACKUP_PASSPHRASE_FILE'
    [[ -r "$BACKUP_PASSPHRASE_FILE" ]] || falhar "frase-senha ilegível: $BACKUP_PASSPHRASE_FILE"
    [[ "$BACKUP_RETENCAO" =~ ^[1-9][0-9]*$ ]] || falhar 'BACKUP_RETENCAO deve ser um inteiro positivo'
}

# docker compose da implantação; COMPOSE_FILES aceita vários arquivos separados por ':'.
dc() {
    local args=(-p "$COMPOSE_PROJECT" --env-file "$COMPOSE_ENV_FILE") f
    IFS=: read -ra _arquivos <<<"$COMPOSE_FILES"
    for f in "${_arquivos[@]}"; do args+=(-f "$f"); done
    docker compose "${args[@]}" "$@"
}

# Valor de uma variável do .env da implantação, sem carregá-lo no ambiente do script.
valor_env() {
    sed -n "s/^$1=//p" "$COMPOSE_ENV_FILE" | tail -n 1
}

cifrar() {
    gpg --batch --yes --quiet --pinentry-mode loopback --passphrase-file "$BACKUP_PASSPHRASE_FILE" \
        --symmetric --cipher-algo AES256 --output "$1"
}

decifrar() {
    gpg --batch --quiet --pinentry-mode loopback --passphrase-file "$BACKUP_PASSPHRASE_FILE" \
        --decrypt "$1"
}

# A cópia lógica termina com esta linha; sem ela, o arquivo está truncado.
verificar_dump() {
    decifrar "$1" | gunzip -c | tail -c 300 | grep -q -- '-- Dump completed' \
        || falhar "cópia incompleta ou ilegível: $1"
}

# AWS CLI em contêiner para R2 ou outro serviço compatível com S3 (endereçamento por caminho).
s3() {
    local endpoint="$1" chave="$2" segredo="$3"
    shift 3
    local cfg
    cfg="$(mktemp -d)"
    printf '[default]\nregion = auto\ns3 =\n  addressing_style = path\n' >"$cfg/config"
    chmod 755 "$cfg"
    chmod 644 "$cfg/config"
    docker run --rm --network "${S3_REDE:-bridge}" \
        -e AWS_ACCESS_KEY_ID="$chave" -e AWS_SECRET_ACCESS_KEY="$segredo" \
        -e AWS_CONFIG_FILE=/cfg/config -v "$cfg:/cfg:ro" \
        -v "$BACKUP_DIR:/dados" --user "$(id -u):$(id -g)" -e HOME=/tmp \
        "$AWS_CLI_IMAGE" --endpoint-url "$endpoint" "$@"
    local status=$?
    rm -rf "$cfg"
    return $status
}

#!/usr/bin/env bash
# Equivalente Linux/macOS de Iniciar-ApiLocal.ps1: executa o jar com os perfis locais.
# Uso: scripts/iniciar-api-local.sh [--criar-administrador]
# JAVA_HOME deve apontar para um JDK 25.
# Arquivos: usa o R2 quando config/application-r2-local.yml existe; caso contrário,
# grava em ./data/arquivos (perfil arquivos-local). ARMAZENAMENTO=r2|local força a escolha.
set -euo pipefail

cd "$(dirname "$0")/.."

criar_admin=false
case "${1:-}" in
    '') ;;
    --criar-administrador) criar_admin=true ;;
    *) echo "Uso: $0 [--criar-administrador]" >&2; exit 2 ;;
esac

if [[ ! -f config/application-local.yml ]]; then
    echo 'Configure config/application-local.yml conforme docs/MARIADB_LOCAL.md.' >&2
    exit 1
fi
if [[ -z "${JAVA_HOME:-}" ]]; then
    echo 'Defina JAVA_HOME apontando para um JDK 25.' >&2
    exit 1
fi
if [[ ! -f target/psa-gestor-api.jar ]]; then
    echo 'Compile primeiro com scripts/testar-mariadb.sh.' >&2
    exit 1
fi

export BOOTSTRAP_ADMIN_ENABLED=false
trap 'unset BOOTSTRAP_ADMIN_PASSWORD' EXIT

if [[ "$criar_admin" == true ]]; then
    read -rp 'Nome do administrador: ' BOOTSTRAP_ADMIN_NAME
    read -rp 'E-mail do administrador: ' BOOTSTRAP_ADMIN_EMAIL
    read -rsp 'Senha (mínimo 12 caracteres e máximo 72 bytes UTF-8): ' BOOTSTRAP_ADMIN_PASSWORD
    echo
    caracteres="$(printf '%s' "$BOOTSTRAP_ADMIN_PASSWORD" | LC_ALL=C.UTF-8 wc -m)"
    bytes="$(printf '%s' "$BOOTSTRAP_ADMIN_PASSWORD" | wc -c)"
    if (( caracteres < 12 || bytes > 72 )); then
        echo 'Senha fora dos limites.' >&2
        exit 1
    fi
    export BOOTSTRAP_ADMIN_NAME BOOTSTRAP_ADMIN_EMAIL BOOTSTRAP_ADMIN_PASSWORD
    export BOOTSTRAP_ADMIN_ENABLED=true
fi

armazenamento="${ARMAZENAMENTO:-}"
if [[ -z "$armazenamento" ]]; then
    if [[ -f config/application-r2-local.yml ]]; then armazenamento=r2; else armazenamento=local; fi
fi
case "$armazenamento" in
    r2) perfis=local,demonstracao,r2,r2-local ;;
    local) perfis=local,demonstracao,arquivos-local ;;
    *) echo 'ARMAZENAMENTO deve ser r2 ou local.' >&2; exit 2 ;;
esac
echo "Perfis: $perfis"

"$JAVA_HOME/bin/java" -jar target/psa-gestor-api.jar \
    --spring.profiles.active="$perfis" || {
        echo 'A API terminou com erro. Consulte a mensagem acima.' >&2
        exit 1
    }

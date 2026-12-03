#!/usr/bin/env bash
# Cria as contas de técnico e gestor usadas no roteiro de testes manuais
# (testes/TESTES_MANUAIS.md), pela API local e com a sessão do administrador.
# Uso: scripts/preparar-contas-teste.sh [URL da API, padrão http://127.0.0.1:8080]
# As senhas geradas ficam em tmp/contas-teste.txt (ignorado pelo Git, permissão 600).
set -euo pipefail

cd "$(dirname "$0")/.."
BASE="${1:-http://127.0.0.1:8080}"
API="$BASE/api/v1"
ARQUIVO=tmp/contas-teste.txt

trabalho="$(mktemp -d)"
trap 'rm -rf "$trabalho"' EXIT

json() { python3 -I -c "import json,sys; print(json.load(sys.stdin)$1)"; }
senha_aleatoria() { head -c 18 /dev/urandom | base64 | tr -d '/+=' | head -c 20; }

# Requisição com o cookie da sessão; grava o corpo em $trabalho/resposta e devolve o status.
chamar() {
  local jar="$1" metodo="$2" rota="$3" corpo="${4:-}"
  local csrf=() args=()
  if [[ "$metodo" != GET ]]; then
    curl -sS -b "$jar" -c "$jar" "$API/auth/csrf" -o "$trabalho/csrf"
    csrf=(-H "$(json "['headerName']" <"$trabalho/csrf"): $(json "['token']" <"$trabalho/csrf")")
  fi
  [[ -n "$corpo" ]] && args=(-H 'Content-Type: application/json' --data "$corpo")
  curl -sS -b "$jar" -c "$jar" -X "$metodo" "${csrf[@]}" "${args[@]}" \
    -o "$trabalho/resposta" -w '%{http_code}' "$API$rota"
}

entrar() {
  local jar="$1" email="$2" senha="$3" corpo status
  corpo="$(python3 -I -c 'import json,sys; print(json.dumps({"email":sys.argv[1],"senha":sys.argv[2]}))' "$email" "$senha")"
  status="$(chamar "$jar" POST /auth/login "$corpo")"
  if [[ "$status" != 200 ]]; then
    echo "Login de $email recusado (HTTP $status): $(cat "$trabalho/resposta")" >&2
    exit 1
  fi
}

if ! curl -sf "$BASE/actuator/health/liveness" >/dev/null; then
  echo "A API não respondeu em $API. Inicie com scripts/iniciar-api-local.sh." >&2
  exit 1
fi

read -rp 'E-mail do administrador: ' admin_email
read -rsp 'Senha do administrador: ' admin_senha
echo
entrar "$trabalho/admin" "$admin_email" "$admin_senha"
unset admin_senha

mkdir -p tmp
umask 077
: >"$ARQUIVO.novo"

criar_conta() {
  local nome="$1" email="$2" perfil="$3" senha corpo status
  senha="$(senha_aleatoria)"
  corpo="$(python3 -I -c 'import json,sys; print(json.dumps({"nome":sys.argv[1],"email":sys.argv[2],"perfil":sys.argv[3],"ativo":True,"senha":sys.argv[4]}))' "$nome" "$email" "$perfil" "$senha")"
  status="$(chamar "$trabalho/admin" POST /usuarios "$corpo")"
  case "$status" in
    201) echo "$perfil  $email  $senha" >>"$ARQUIVO.novo"; echo "Conta criada: $email ($perfil)" ;;
    409) echo "Conta já existente, mantida sem alteração: $email ($perfil)" ;;
    *) echo "Falha ao criar $email (HTTP $status): $(cat "$trabalho/resposta")" >&2; exit 1 ;;
  esac
}

criar_conta 'Técnico de Campo (teste)' tecnico@example.test TECNICO
criar_conta 'Gestor do Programa (teste)' gestor@example.test GESTOR

if [[ -s "$ARQUIVO.novo" ]]; then
  { echo "# Contas de teste criadas em $(date '+%d/%m/%Y %H:%M'). Perfil, e-mail e senha."; cat "$ARQUIVO.novo"; } >>"$ARQUIVO"
  echo
  echo "Senhas salvas em api/$ARQUIVO:"
  cat "$ARQUIVO.novo"
fi
rm -f "$ARQUIVO.novo"

#!/usr/bin/env bash
# Executa o ensaio de desempenho (Arquitetura, seção 11.2) contra uma implantação de ENSAIO
# em Docker Compose e reúne as evidências numa pasta de resultados.
#
# Variáveis obrigatórias:
#   COMPOSE_ARGS   argumentos do docker compose da implantação de ensaio (-p, --env-file, -f ...)
#   ADMIN_EMAIL, ADMIN_SENHA   administrador (métricas do Actuator)
#   CONTAS_ARQUIVO contas criadas por popular.py (técnico e gestor)
# Opcionais: BASE (padrão http://127.0.0.1:18180), SAIDA (pasta), VUS_CONSULTAS (10 20, com pausa de ~1 s),
#   DURACAO (60s), K6_IMAGE.
# Fases: aquecimento, consultas com N usuários, estresse sem pausa, apuração, indicadores com cache frio,
# aquecido e indisponível (o Redis é parado e religado). Não use na implantação real.
set -euo pipefail
cd "$(dirname "$0")"

BASE="${BASE:-http://127.0.0.1:18180}"
SAIDA="${SAIDA:-resultados-$(date -u +%Y%m%dT%H%M%SZ)}"
DURACAO="${DURACAO:-60s}"
K6_IMAGE="${K6_IMAGE:-grafana/k6:0.54.0}"
read -ra compose <<<"$COMPOSE_ARGS"
dc() { docker compose "${compose[@]}" "$@"; }
mkdir -p "$SAIDA"
SAIDA="$(realpath "$SAIDA")"

conta() { python3 -I -c 'import json,sys; print(json.load(open(sys.argv[1]))[sys.argv[2]][sys.argv[3]])' "$CONTAS_ARQUIVO" "$1" "$2"; }
export GESTOR_EMAIL TECNICO_EMAIL GESTOR_SENHA TECNICO_SENHA
GESTOR_EMAIL="$(conta GESTOR email)"; GESTOR_SENHA="$(conta GESTOR senha)"
TECNICO_EMAIL="$(conta TECNICO email)"; TECNICO_SENHA="$(conta TECNICO senha)"

sql() { dc exec -T mariadb sh -c 'MYSQL_PWD="$MARIADB_ROOT_PASSWORD" exec mariadb -uroot -N -B -e "$1"' _ "$1"; }
redis() { dc exec -T redis sh -c 'REDISCLI_AUTH="$REDIS_PASSWORD" redis-cli "$@"' _ "$@"; }

# Métricas do Actuator com sessão de administrador.
# O Nginx só encaminha /api/: a consulta sai do contêiner do front direto para a API,
# com o cookie da sessão obtido no login.
metricas() {
    local cookie nome primeiro=1
    cookie="$(python3 -I - "$BASE" "$ADMIN_EMAIL" "$ADMIN_SENHA" <<'PY'
import http.cookiejar, json, sys, urllib.request
base, email, senha = sys.argv[1:]
jar = http.cookiejar.CookieJar()
op = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(jar))
c = json.loads(op.open(base + "/api/v1/auth/csrf").read())
op.open(urllib.request.Request(base + "/api/v1/auth/login", json.dumps({"email": email, "senha": senha}).encode(),
        {"Content-Type": "application/json", c["headerName"]: c["token"]}))
print(next(k.value for k in jar if k.name == "PSA_SESSION"))
PY
)"
    echo '{'
    for nome in "$@"; do
        ((primeiro)) || echo ','
        primeiro=0
        printf '"%s": ' "$nome"
        dc exec -T front wget -qO- --header "Cookie: PSA_SESSION=$cookie" "http://api:8080/actuator/metrics/$nome" \
            || printf '{"erro": "indisponível"}'
    done
    echo '}'
}

# Amostra a memória dos contêineres a cada 2 s enquanto a fase roda.
amostrar() {
    while :; do
        docker stats --no-stream --format '{{.Name}};{{.MemUsage}};{{.CPUPerc}}' \
            $(dc ps -q) | sed "s/^/$(date +%s);/"
        sleep 2
    done >>"$SAIDA/memoria.csv"
}

# Espera a API responder antes de cada fase.
aguardar_api() {
    for _ in $(seq 1 60); do
        curl -sf -o /dev/null "$BASE/api/v1/auth/csrf" && return 0
        sleep 1
    done
    echo 'a API não respondeu' >&2; exit 1
}

k6() {
    local fase="$1"; shift
    echo "== fase $fase${ROTULO:-}" >&2
    aguardar_api
    docker run --rm --network host --user "$(id -u):$(id -g)" -v "$PWD:/scripts:ro" -v "$SAIDA:/saida" \
        -e BASE="$BASE" -e FASE="$fase" -e GESTOR_EMAIL -e GESTOR_SENHA -e TECNICO_EMAIL -e TECNICO_SENHA \
        "$@" "$K6_IMAGE" run --quiet --summary-export "/saida/k6-$fase${ROTULO:-}.json" /scripts/carga.js \
        >"$SAIDA/k6-$fase${ROTULO:-}.txt" 2>&1 || echo "fase $fase: limites não atendidos (ver k6-$fase${ROTULO:-}.txt)" >&2
}

{
    echo "Data: $(date -u '+%Y-%m-%d %H:%M UTC')"
    echo "Host: $(nproc) CPUs, $(free -m | awk '/Mem:/ {print $2}') MiB RAM, $(uname -sr)"
    echo "Imagens:"; dc images --format '{{.Repository}}:{{.Tag}}' 2>/dev/null || dc images
    echo "Limites:"; for c in $(dc ps -q); do docker inspect "$c" --format '{{.Name}} mem={{.HostConfig.Memory}} cpus={{.HostConfig.NanoCpus}}'; done
    echo "Volume (registros):"
    for t in produtor propriedade diagnostico calculo_psa croqui contrato compromisso_anual pagamento auditoria_evento; do
        printf '%s\t%s\n' "$t" "$(sql "SELECT COUNT(*) FROM psa_gestor.$t")"
    done
} >"$SAIDA/ambiente.txt"

# Consultas lentas: registro em tabela durante o ensaio (acima de 200 ms).
sql "SET GLOBAL log_output='TABLE'; SET GLOBAL long_query_time=0.2; SET GLOBAL slow_query_log=1; TRUNCATE mysql.slow_log;"

amostrar & amostrador=$!
trap 'kill $amostrador 2>/dev/null || true; redis_ativo' EXIT
# docker stop/start no contêiner: "compose stop redis" também pararia a API, que depende dele.
redis_id="$(dc ps -q redis)"
redis_ativo() { docker start "$redis_id" >/dev/null 2>&1 || true; }

ROTULO=-aquecimento k6 consultas -e DURACAO=15s -e VUS=5 -e PAUSA=0
for vus in ${VUS_CONSULTAS:-10 20}; do
    ROTULO="-$vus" k6 consultas -e DURACAO="$DURACAO" -e VUS="$vus" -e PAUSA=1
done
# Capacidade: 20 usuários sem pausa entre as requisições.
ROTULO=-estresse k6 consultas -e DURACAO="$DURACAO" -e VUS=20 -e PAUSA=0
k6 apuracao -e DURACAO=30s -e VUS=5

redis FLUSHALL >/dev/null
ROTULO=-frio k6 indicadores -e ITERACOES=1
ROTULO=-aquecido k6 indicadores -e ITERACOES=300
docker stop "$redis_id" >/dev/null
ROTULO=-indisponivel k6 indicadores -e ITERACOES=300
redis_ativo

kill "$amostrador" 2>/dev/null || true
aguardar_api
metricas jvm.memory.used jvm.memory.max jvm.gc.pause hikaricp.connections.pending hikaricp.connections.acquire \
    hikaricp.connections.max psa.cache.redis.operacoes http.server.requests >"$SAIDA/actuator.json"
sql "SELECT start_time, query_time, rows_examined, LEFT(sql_text, 200) FROM mysql.slow_log ORDER BY query_time DESC LIMIT 20" \
    >"$SAIDA/consultas-lentas.tsv"
sql "SET GLOBAL slow_query_log=0;"
echo "Resultados em $SAIDA" >&2

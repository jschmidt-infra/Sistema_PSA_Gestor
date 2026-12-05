#!/usr/bin/env python3
"""Resume uma pasta de resultados de executar.sh em tabelas Markdown (stdout)."""
import csv, json, pathlib, re, sys
from collections import defaultdict

pasta = pathlib.Path(sys.argv[1])
fases = [("consultas-10", "10 usuários, pausa ~1 s"), ("consultas-20", "20 usuários, pausa ~1 s"),
         ("consultas-estresse", "20 usuários sem pausa"), ("apuracao", "Apuração, 5 técnicos sem pausa"),
         ("indicadores-frio", "Indicadores, cache frio (1 consulta)"),
         ("indicadores-aquecido", "Indicadores, cache aquecido (300)"),
         ("indicadores-indisponivel", "Indicadores, Redis parado (300)")]

def ms(v): return f"{v:.1f}" if v < 100 else f"{v:.0f}"

print("| Fase | Requisições | Req/s | Falhas | Mediana (ms) | p95 (ms) | Máx. (ms) |")
print("| --- | ---: | ---: | ---: | ---: | ---: | ---: |")
rotas = defaultdict(dict)
for chave, nome in fases:
    f = pasta / f"k6-{chave}.json"
    if not f.exists(): continue
    m = json.loads(f.read_text())["metrics"]
    d, r, falhas = m["http_req_duration"], m["http_reqs"], m["http_req_failed"]
    print(f"| {nome} | {r['count']} | {r['rate']:.0f} | {falhas['value']:.2%} | {ms(d['med'])} | {ms(d['p(95)'])} | {ms(d['max'])} |")
    for k, v in m.items():
        g = re.match(r"http_req_duration\{nome:(.+)\}$", k)
        if g and v.get("max", 0) > 0: rotas[g.group(1)][chave] = v

print("\n**Por rota** (mediana / p95, em ms):\n")
cols = [c for c, _ in fases if any(c in v for v in rotas.values())]
print("| Rota | " + " | ".join(c for c in cols) + " |")
print("| --- |" + " ---: |" * len(cols))
for rota in sorted(rotas):
    print(f"| `{rota}` | " + " | ".join(
        f"{ms(rotas[rota][c]['med'])} / {ms(rotas[rota][c]['p(95)'])}" if c in rotas[rota] else "" for c in cols) + " |")

# Memória máxima por contêiner durante o ensaio.
pico = {}
def mib(t):
    n, u = re.match(r"([\d.]+)\s*([KMG]i?B|B)", t).groups()
    return float(n) * {"B": 1 / 2**20, "KiB": 1 / 1024, "MiB": 1, "GiB": 1024, "kB": 1 / 1000, "MB": 1, "GB": 1000}[u]
lim = {}
for linha in csv.reader(open(pasta / "memoria.csv"), delimiter=";"):
    if len(linha) < 3: continue
    usado, limite = [x.strip() for x in linha[2].split("/")]
    pico[linha[1]] = max(pico.get(linha[1], 0), mib(usado))
    if mib(limite) > 0: lim[linha[1]] = mib(limite)
print("\n**Memória** (pico amostrado a cada 2 s):\n")
print("| Contêiner | Pico (MiB) | Limite (MiB) |")
print("| --- | ---: | ---: |")
for c in sorted(pico):
    print(f"| {c} | {pico[c]:.0f} | {lim[c]:.0f} |")

a = json.loads((pasta / "actuator.json").read_text())
def stat(nome, s):
    for x in a.get(nome, {}).get("measurements", []):
        if x["statistic"] == s: return x["value"]
print("\n**JVM, pool e cache** (Actuator, acumulado desde o início da API):\n")
gc_n, gc_t, gc_max = stat("jvm.gc.pause", "COUNT"), stat("jvm.gc.pause", "TOTAL_TIME"), stat("jvm.gc.pause", "MAX")
print(f"- Pausas de coleta de lixo: {gc_n:.0f}, total {gc_t * 1000:.0f} ms, maior recente {gc_max * 1000:.0f} ms" if gc_n is not None else "- Pausas de GC: indisponível")
acq = stat("hikaricp.connections.acquire", "MAX")
print(f"- Espera por conexão do pool (maior recente): {acq * 1000:.1f} ms; pool máximo {stat('hikaricp.connections.max', 'VALUE'):.0f}; pendentes agora {stat('hikaricp.connections.pending', 'VALUE'):.0f}" if acq is not None else "- Pool: indisponível")
mem = stat("jvm.memory.used", "VALUE")
if mem:
    print(f"- Memória JVM em uso ao final (heap e não heap): {mem / 2**20:.0f} MiB")
tags = {t["tag"]: t["values"] for t in a.get("psa.cache.redis.operacoes", {}).get("availableTags", [])}
ops = stat("psa.cache.redis.operacoes", "COUNT")
if ops is not None:
    print(f"- Operações do cache registradas: {ops:.0f} (resultados observados: {', '.join(sorted(tags.get('resultado', [])))})")

lentas = (pasta / "consultas-lentas.tsv").read_text().strip().splitlines()
print(f"\n**Consultas lentas** (acima de 200 ms no MariaDB): {len(lentas)}")
for l in lentas[:5]:
    print(f"- `{l[:160]}`")

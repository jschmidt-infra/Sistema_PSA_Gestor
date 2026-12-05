# Ensaio de desempenho

Evidências pedidas na seção 11.2 da arquitetura: latências mediana e p95, memória dos contêineres, pausas de coleta de lixo, espera pelo pool de conexões, consultas lentas e uso do Redis, com cache frio, aquecido e indisponível, além do cálculo em até cinco segundos. Os resultados da última execução estão em [RESULTADOS.md](RESULTADOS.md).

**Use somente uma implantação de ensaio.** Os scripts criam centenas de registros, param o Redis e ligam o registro de consultas lentas do MariaDB.

## Arquivos

| Arquivo | Função |
| --- | --- |
| `popular.py` | Cria pela API uma base representativa: contas de técnico e gestor, parâmetros demonstrativos, produtores, propriedades, diagnósticos concluídos, cálculos, croquis, contratos aprovados com PDF e pagamentos. |
| `carga.js` | Roteiro do [k6](https://k6.io): consultas do gestor, apuração do técnico e indicadores. |
| `executar.sh` | Executa as fases em sequência e reúne memória, métricas do Actuator e consultas lentas numa pasta de resultados. |
| `resumir.py` | Converte a pasta de resultados em tabelas Markdown. |

## Como reproduzir

1. Suba uma cópia da implantação com outro nome de projeto e outra porta, usando `servidor/compose.yml`. No ensaio registrado, um arquivo adicional aplicou os limites de memória da seção 11 (API 640 MiB com heap de 128 a 384 MiB, MariaDB 448 MiB com buffer pool de 192 MiB, front 48 MiB), o perfil `arquivos-local` e o cookie sem `Secure` para acesso por HTTP em 127.0.0.1.
2. Popule a base, fora do repositório (o arquivo de contas guarda senhas):
   ```sh
   ADMIN_EMAIL=... ADMIN_SENHA=... python3 -I testes/desempenho/popular.py http://127.0.0.1:18180 \
       --propriedades 1000 --contratos 700
   ```
3. Execute as fases e gere o resumo:
   ```sh
   COMPOSE_ARGS="-p psagestor-ensaio --env-file ... -f servidor/compose.yml -f limites.yml" \
   ADMIN_EMAIL=... ADMIN_SENHA=... CONTAS_ARQUIVO=contas-ensaio.json SAIDA=/tmp/resultados \
       testes/desempenho/executar.sh
   python3 -I testes/desempenho/resumir.py /tmp/resultados
   ```

O k6 roda na imagem `grafana/k6:0.54.0`, sem instalação local. Para repetir o ensaio com a mesma base, restaure a cópia feita logo após popular (`servidor/backup/restaurar.sh`): a fase de apuração cria um cálculo a cada iteração.

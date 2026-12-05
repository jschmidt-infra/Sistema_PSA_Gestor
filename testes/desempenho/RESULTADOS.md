# Resultados do ensaio de desempenho

Execução de 05/12/2026, código da branch `fix/revisao-codigo`. Roteiro e instruções em [README.md](README.md).

## Conclusão

- **Requisito de cinco segundos atendido com folga.** O cálculo do incentivo mais a abertura do resultado ficou com p95 de 4,8 ms no `POST /calculos` e 3,5 ms no `GET /calculos/{id}`, com 5 técnicos calculando sem pausa (cerca de 1.900 requisições por segundo).
- **Consultas.** Com 10 e 20 usuários navegando, a rota mais lenta (`/financeiro/saldo`, que confere toda a consolidação) ficou com p95 de 35 ms. Sem pausa entre telas, a API sustentou cerca de 1.000 requisições por segundo sem erros, com p95 de 44 ms na rota mais lenta.
- **Memória dentro dos limites da seção 11.** Picos: API 490 de 640 MiB, MariaDB 318 de 448 MiB, front 18 de 48 MiB, Redis 6 de 64 MiB.
- **Cache.** Com esta base, o Redis quase não altera o tempo dos indicadores: mediana de 2,8 ms aquecido e 3,7 ms com o Redis parado. A falha do Redis não gerou nenhum erro: as consultas seguiram pelo MariaDB, como prevê a arquitetura.

## Problema encontrado e corrigido

Na primeira execução, cerca de 80% das requisições sob carga contínua receberam **502 do Nginx**. O log mostrava `connect() failed (99: Address not available)`. O `nginx.conf` abria uma conexão TCP nova com a API a cada requisição, e as portas locais do contêiner se esgotavam. A API nem recebia essas chamadas. A correção, um `upstream` com `keepalive` em `servidor/nginx.conf`, eliminou os erros. Com o uso real, de poucos usuários, o problema dificilmente apareceria, mas uma rajada de requisições poderia derrubar o acesso.

## Observações

- **Picos de cerca de 1 s.** Aparecem só na abertura das fases, quando 10 a 20 usuários virtuais entram ao mesmo tempo **com a mesma conta**. O hash da senha soma-se à atualização da mesma linha em `tentativa_login`, e essa atualização foi a única consulta acima de 200 ms (14 ocorrências, de 205 a 230 ms). O pool chegou a esperar 757 ms nesse momento. Nas rotas de negócio, o maior tempo foi 132 ms, sob estresse. Com contas diferentes, como no uso real, essa disputa não ocorre.
- **Coleta de lixo.** Foram 836 pausas, que somaram 1,7 s em todo o ensaio. A maior recente durou 94 ms.
- **Ambiente.** Notebook com Intel Core i7-13650HX (20 CPUs) e 31 GiB de RAM. Os limites de **memória** da seção 11 foram aplicados; os de **CPU** não, porque a arquitetura não os define. Os tempos são, portanto, um limite otimista: o ensaio precisa ser repetido na VPS de 2 GiB antes de dar a configuração por validada, como pede a própria seção 11.2.
- **Diferenças entre a implantação atual e a seção 11:**
  - `servidor/compose.yml` não define os limites de memória da API, do MariaDB e do front.
  - `servidor/api.Dockerfile` usa heap máximo de 512 MiB, e a arquitetura prevê 384 MiB. Com 512 MiB de heap e um limite de 640 MiB no contêiner, a margem para memória nativa fica pequena.
  - O ensaio usou os valores da arquitetura. Recomendo adotá-los na implantação depois de confirmá-los na VPS.

## Base utilizada

1.004 produtores, propriedades, diagnósticos concluídos, cálculos e croquis; 703 contratos aprovados com PDF gerado e compromisso; 1.407 pagamentos; 11.553 eventos de auditoria. Parâmetros demonstrativos com 10 perguntas em 2 grupos.

## Números

Cada fase de consultas durou 60 s, e a de apuração 30 s. "Pausa ~1 s" significa um intervalo aleatório de 0,5 a 1,5 s entre telas, simulando uma pessoa.

| Fase | Requisições | Req/s | Falhas | Mediana (ms) | p95 (ms) | Máx. (ms) |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 10 usuários, pausa ~1 s | 683 | 11 | 0.00% | 6.6 | 29.7 | 508 |
| 20 usuários, pausa ~1 s | 1332 | 22 | 0.00% | 6.2 | 30.6 | 1012 |
| 20 usuários sem pausa | 60083 | 997 | 0.00% | 18.5 | 35.2 | 1030 |
| Apuração, 5 técnicos sem pausa | 58283 | 1928 | 0.00% | 2.3 | 4.3 | 291 |
| Indicadores, cache frio (1 consulta) | 70 | 263 | 0.00% | 1.7 | 5.1 | 59.3 |
| Indicadores, cache aquecido (300) | 369 | 266 | 0.00% | 2.6 | 7.4 | 57.5 |
| Indicadores, Redis parado (300) | 369 | 218 | 0.00% | 3.6 | 6.7 | 212 |

**Por rota** (mediana / p95, em ms):

| Rota | consultas-10 | consultas-20 | consultas-estresse | apuracao | indicadores-frio | indicadores-aquecido | indicadores-indisponivel |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| `GET /calculos/{id}` |  |  |  | 1.9 / 3.5 |  |  |  |
| `GET /contratos` | 6.4 / 9.2 | 5.7 / 11.6 | 22.8 / 36.0 |  |  |  |  |
| `GET /contratos/{id}` | 5.3 / 6.7 | 4.8 / 6.5 | 17.1 / 28.4 |  |  |  |  |
| `GET /contratos?status` | 6.0 / 7.5 | 5.4 / 6.8 | 22.7 / 35.5 |  |  |  |  |
| `GET /financeiro/saldo` | 27.6 / 35.1 | 27.3 / 35.3 | 32.2 / 43.5 |  |  |  |  |
| `GET /indicadores` | 10.3 / 11.9 | 9.5 / 11.3 | 14.8 / 24.7 |  | 5.7 / 5.7 | 2.8 / 7.5 | 3.7 / 6.8 |
| `GET /pagamentos` | 13.5 / 16.2 | 13.1 / 15.5 | 23.3 / 34.9 |  |  |  |  |
| `GET /produtores` | 6.6 / 7.8 | 5.9 / 7.6 | 11.9 / 21.8 |  |  |  |  |
| `GET /propriedades` | 6.8 / 8.2 | 6.2 / 8.0 | 12.0 / 22.3 |  |  |  |  |
| `GET /propriedades/{id}` | 4.8 / 6.4 | 4.2 / 5.9 | 11.5 / 21.1 |  |  |  |  |
| `GET /relatorios/aplicacao-recursos` | 17.8 / 22.0 | 17.1 / 20.7 | 20.9 / 30.7 |  |  |  |  |
| `POST /calculos` |  |  |  | 2.7 / 4.8 |  |  |  |

**Memória** (pico amostrado a cada 2 s):

| Contêiner | Pico (MiB) | Limite (MiB) |
| --- | ---: | ---: |
| psagestor-ensaio-api-1 | 490 | 640 |
| psagestor-ensaio-front-1 | 18 | 48 |
| psagestor-ensaio-mariadb-1 | 318 | 448 |
| psagestor-ensaio-redis-1 | 6 | 64 |

**JVM, pool e cache** (Actuator, acumulado desde o início da API):

- Pausas de coleta de lixo: 836, total 1699 ms, maior recente 94 ms
- Espera por conexão do pool (maior recente): 756.9 ms; pool máximo 5; pendentes agora 0
- Memória JVM em uso ao final (heap e não heap): 281 MiB
- Operações do cache registradas: 8317 (resultados observados: acerto, ausente, falha, ignorada, sucesso)

**Consultas lentas** (acima de 200 ms no MariaDB): 14
- `2026-12-05 16:34:30.575286	00:00:00.229723	0	SET STATEMENT max_statement_time=60 FOR INSERT INTO tentativa_login(email_chave,falhas) VALUES ('9caddb13ef68fb5e74`
- `2026-12-05 16:33:30.410736	00:00:00.208329	0	SET STATEMENT max_statement_time=60 FOR INSERT INTO tentativa_login(email_chave,falhas) VALUES ('0114bdc7eb1979b854`
- `2026-12-05 16:32:27.665506	00:00:00.207956	0	SET STATEMENT max_statement_time=60 FOR INSERT INTO tentativa_login(email_chave,falhas) VALUES ('0114bdc7eb1979b854`
- `2026-12-05 16:32:28.369192	00:00:00.206053	0	SET STATEMENT max_statement_time=60 FOR INSERT INTO tentativa_login(email_chave,falhas) VALUES ('0114bdc7eb1979b854`
- `2026-12-05 16:32:27.615747	00:00:00.205652	0	SET STATEMENT max_statement_time=60 FOR INSERT INTO tentativa_login(email_chave,falhas) VALUES ('0114bdc7eb1979b854`

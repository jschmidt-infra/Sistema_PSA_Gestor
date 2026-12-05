# 🌿 PSA Gestor — Pagamento por Serviços Ambientais

Projeto acadêmico desenvolvido na disciplina de **Análise e Projeto de Sistemas**, voltado à gestão de um programa de Pagamento por Serviços Ambientais (PSA).

O sistema reúne cadastro de produtores e propriedades, diagnóstico ambiental, cálculo de incentivos, contratação e acompanhamento financeiro simulado. A interface web é responsiva, acessível pelo navegador em computadores e celulares.

O objetivo é entregar um **protótipo funcional**, acompanhado de documentação de requisitos, arquitetura, diagramas UML e testes.

## 🎯 Escopo do projeto

As funcionalidades previstas incluem:

- Autenticação e controle de acesso por perfis.
- Cadastro de produtores, propriedades, fontes hídricas, sub-bacias e projetos.
- Registro explícito da ausência de fontes hídricas na propriedade.
- Diagnóstico ambiental com salvamento progressivo, retomada e correção controlada.
- Configuração de questionários, pesos e parâmetros de cálculo.
- Apuração da pontuação ambiental e do valor anual do PSA.
- Registro de croquis e visitas técnicas.
- Geração de contratos a partir do modelo definido para o programa.
- Registro de assinatura simulada.
- Gestão de saldo inicial, aportes, reservas e pagamentos totais ou parciais.
- Consulta de saldos, contratos, vigências e relatórios.
- Acesso restrito do produtor às próprias informações e repasses.

**Os pagamentos são simulados.** O sistema não realiza transferências bancárias.

Integração bancária, assinatura digital com validade jurídica, sistema completo de informações geográficas, integração com MUDA e sincronização offline não integram o escopo atual.

## 🏗️ Arquitetura

O backend adota uma arquitetura de **monólito modular**: uma aplicação Spring Boot organizada por módulos de negócio, com separação entre API, serviços, persistência e modelos.

O frontend Angular consome a API REST. A implantação atual utiliza um servidor local, com backend, frontend, MariaDB, Redis e Cloudflare Tunnel em contêineres Docker exclusivos do projeto. O Nginx serve o frontend e encaminha `/api/` para a API, mantendo a mesma origem no navegador. O acesso público HTTPS é realizado pelo Cloudflare Tunnel.

### Organização do repositório

```text
Sistema_PSA_Gestor/
├── README.md               # Visão geral do projeto
├── api/                    # Backend Java e Spring Boot
│   └── README.md           # Execução, endpoints, segurança e testes
├── front/                  # Frontend Angular
│   └── README.md           # Execução, telas, rotas e integração
└── testes/                 # Roteiros de testes manuais e aceitação
```

Os arquivos da implantação atual são mantidos separadamente no servidor. A pasta `vps/` da área de trabalho local reúne as stacks de apoio; ela não integra necessariamente esta cópia do repositório.

### Módulos do backend

| Módulo | Responsabilidade |
| --- | --- |
| `acesso` | Contas, autenticação, sessões e autorização. |
| `cadastros` | Produtores, propriedades, sub-bacias e projetos. |
| `configuracao` | Parâmetros de cálculo e questionários versionados. |
| `diagnostico` | Avaliações ambientais e respostas. |
| `calculo` | Fórmula do PSA e memória de cálculo. |
| `contratos` | Contratos, exercícios anuais e documentos relacionados. |
| `financeiro` | Recursos, reservas e pagamentos simulados. |
| `consultas` | Consultas e relatórios conforme o perfil. |
| `arquivos` | Integração com o armazenamento privado de arquivos. |
| `cache` | Cache opcional de indicadores não financeiros. |
| `comum` | Tratamento de erros e recursos compartilhados. |

A existência de um módulo na estrutura não significa que todas as suas funcionalidades estejam implementadas.

## 🛠️ Tecnologias

| Camada | Tecnologia | Versão ou definição |
| --- | --- | --- |
| Backend | Java | 25; JDK utilizado no desenvolvimento: 25.0.4.1 |
| Framework | Spring Boot | 4.1.1 |
| API REST | Spring Web MVC | Versão gerenciada pelo Spring Boot |
| Segurança | Spring Security | Autenticação por sessão e proteção CSRF |
| Persistência | Spring Data JPA e Hibernate ORM | Versões gerenciadas pelo Spring Boot |
| Validação | Jakarta Validation e Hibernate Validator | Versões gerenciadas pelo Spring Boot |
| Banco de dados | MariaDB Server | 13.0.2 |
| Migrações | Flyway | Evolução versionada do esquema |
| Frontend | Angular | 21 |
| Build do backend | Maven Wrapper | 3.9.11 |
| Testes | JUnit Jupiter, Spring Test e MockMvc | Testes unitários e de integração |
| Banco de teste | MariaDB descartável | Contêiner isolado para os testes de integração |
| Cache | Redis | 8.2.2-alpine; ativo na implantação atual |
| Arquivos | Cloudflare R2 | Bucket privado, compatível com a API S3 |
| Contêineres | Docker | Execução dos serviços no servidor local |
| Acesso público | Cloudflare Tunnel | Túnel exclusivo do PSA Gestor e entrada HTTPS |
| Arquivos estáticos | Nginx | Publicação do frontend |

As versões das dependências gerenciadas são herdadas do Spring Boot. As definições efetivamente utilizadas devem ser consultadas no `pom.xml`, no Maven Wrapper e nos arquivos de dependências do frontend.

A documentação interativa com **OpenAPI/Swagger UI** (springdoc) está habilitada no perfil local, com acesso restrito a administradores.

## 🔐 Autenticação e permissões

Não há cadastro público de usuários. O administrador inicial já foi provisionado; as demais contas são gerenciadas pelo administrador. Existem contas de demonstração para os quatro perfis, com credenciais fornecidas separadamente ao professor.

| Perfil | Responsabilidades previstas |
| --- | --- |
| Administrador | Gerenciar contas, perfis e parâmetros de cálculo por projeto. |
| Gestor | Preparar e aprovar contratos, calcular PSA, registrar recursos e pagamentos e acompanhar a gestão financeira. |
| Técnico | Cadastrar produtores e propriedades, realizar diagnósticos, calcular PSA e registrar croquis e visitas. |
| Produtor | Consultar exclusivamente suas informações, contratos e repasses. |

A matriz de permissões do projeto detalha as operações autorizadas e suas exceções. O administrador não herda automaticamente as atribuições dos demais perfis.

A autenticação utiliza:

- Sessão HTTP mantida no servidor.
- Cookie `HttpOnly`, `Secure` em produção e `SameSite=Lax`.
- Proteção CSRF nas operações que alteram dados.
- Rotação do identificador da sessão após o login.
- Senhas armazenadas com hash.
- Verificação da situação da conta, do perfil e da validade da sessão.
- Autorização por operação e por vínculo com os dados acessados.

O frontend utiliza caminhos relativos, como `/api/v1`, na mesma origem da aplicação web. Em desenvolvimento, essa comunicação será encaminhada pelo proxy do Angular.

## 🧮 Cálculo do PSA

A fórmula adotada é:

```text
Valor anual = (Valor da terra por hectare × Percentual) × Pontuação × Área contratada
```

Regras consideradas:

- A área contratada é expressa em hectares.
- O percentual é representado como fração no cálculo: `4%`, por exemplo, corresponde a `0.04`.
- O serviço inicial trabalha com pontuação normalizada entre `0` e `1`.
- Valores monetários e demais componentes da fórmula utilizam `BigDecimal`.
- A área contratada não pode ultrapassar a área total da propriedade.
- Questionários, pesos e parâmetros devem ser definidos e versionados.
- Cada memória de cálculo deverá preservar os valores e as versões utilizados.
- Alterações posteriores de parâmetros não devem modificar automaticamente contratos e cálculos históricos.

A implementação inicial arredonda o resultado final para duas casas decimais com `HALF_UP`. Essa decisão técnica deverá ser confirmada antes da conclusão do fluxo financeiro.

O questionário definitivo, seus pesos e os valores oficiais dos parâmetros não são presumidos pelo código.

## 💰 Gestão financeira simulada

O módulo financeiro registra os recursos disponíveis, o comprometimento decorrente dos contratos aprovados e os pagamentos simulados.

Uma obrigação anual poderá receber pagamento integral ou vários pagamentos parciais. Cada lançamento permanece vinculado ao contrato, ao produtor beneficiado e ao projeto de origem.

O acompanhamento financeiro considera:

```text
Saldo em caixa = recursos recebidos − pagamentos registrados

Comprometido pendente = valores reservados ainda não pagos

Saldo disponível = saldo em caixa − comprometido pendente
```

O processamento implementa:

- Reserva do valor correspondente na aprovação do contrato.
- Validação do saldo e dos limites da obrigação.
- Atualização consistente de pagamentos e compromissos.
- Registro de auditoria.
- Proteção contra pagamentos duplicados por reenvio de requisições.
- Controle de concorrência nas operações financeiras.

O MariaDB é a fonte dos dados financeiros. Saldos, reservas e pagamentos não dependem do Redis.

## 📁 Arquivos e documentos

Croquis e documentos contratuais são armazenados em **bucket privado do Cloudflare R2**.

O MariaDB mantém os metadados, a chave do objeto e o vínculo com o registro correspondente. As credenciais do armazenamento ficam exclusivamente no backend.

O fluxo implementado inclui:

- Upload e download controlados pela API.
- Validação de perfil e permissão sobre o documento.
- Validação de tamanho e tipo de arquivo.
- Preservação dos documentos de contratos aprovados.
- Tratamento de falhas entre o armazenamento no R2 e a persistência no banco.
- Identificação e compensação de objetos órfãos.

A integração utiliza a interface compatível com S3 do Cloudflare R2. URLs temporárias não serão utilizadas como referências permanentes no banco.

## ⚡ Cache

O Redis está ativo na implantação atual (`CACHE_ENABLED=true`) e atende somente indicadores não financeiros, como contagens e áreas agregadas.

A estratégia definida contempla:

- Tempo de expiração de 60 segundos.
- Timeout de 200 milissegundos.
- Consulta ao banco quando o cache estiver indisponível.

Permissões, sessões, documentos, saldos e pagamentos não serão armazenados nesse cache.

O contêiner Redis é exclusivo do PSA Gestor, exige senha e não publica porta externa. O cache possui limite de 32 MiB, política `allkeys-lru` e expiração de 60 segundos; o contêiner tem limite de 64 MiB. Foram confirmadas gravação, leitura com acerto e expiração configurada no servidor. O padrão do código continua desativado quando não configurado; nesta implantação ele está explicitamente ativado.

## 🚀 Infraestrutura

A implantação atual utiliza o servidor local `192.168.1.240`, com serviços exclusivos do PSA Gestor:

- Backend Java/Spring Boot e frontend Angular servido pelo Nginx.
- MariaDB **13.0.2**, com volume próprio e sem porta externa publicada.
- Redis **8.2.2-alpine**, com autenticação e acesso pela rede interna.
- Cloudflare Tunnel em contêiner exclusivo, `psa-gestor-cloudflared`.
- Cloudflare R2 privado para croquis e documentos, com referências no MariaDB.

O projeto Docker `psagestor-local` utiliza rede e banco independentes. Os serviços de outras aplicações do servidor não são reutilizados. O frontend publica a porta `18080` no endereço local; a API e os bancos permanecem sem portas externas próprias.

| Finalidade | Endereço definido |
| --- | --- |
| Aplicação web | `https://psagestor.josueschmidt.com.br` |
| Base da API | `https://psagestor.josueschmidt.com.br/api/v1` |
| Exemplo de consulta da sessão | `https://psagestor.josueschmidt.com.br/api/v1/auth/me` |

No painel do Tunnel, o hostname público deve apontar para **HTTP → `front:80`**, sem restringir o caminho. O Nginx encaminha `/api/` ao backend. Não é necessário outro subdomínio para a API. Esses são os endereços definidos; a validação do domínio público e do fluxo pelo navegador ainda precisa ser registrada.

Os cookies de sessão estão configurados como seguros; o acesso autenticado deve ocorrer por **HTTPS**. A API utiliza o perfil `demonstracao`, permitindo testar a metodologia demonstrativa sem apresentá-la como metodologia oficial. O Swagger não está habilitado nesta implantação.

A instalação fica em `/home/sysadmin/psagestor-local-20261203`, com a stack do Tunnel na subpasta `tunnel/`. Segredos ficam em arquivos privados, fora do repositório. O provisionamento inicial do administrador foi desativado após a criação da conta.

Os scripts de cópia cifrada, restauração e ensaio de restauração estão em `servidor/backup/` e foram validados numa cópia local da implantação (ver `servidor/README.md`). Falta ativar o agendamento diário e o bucket de cópias no servidor e registrar o primeiro ensaio lá. O ensaio de desempenho e seus resultados estão em `testes/desempenho/`. A implantação atual em servidor local substitui o planejamento anterior de publicação na VPS Loophost com Nginx Proxy Manager para este ambiente.

## 🧪 Desenvolvimento e testes

O ambiente de desenvolvimento do backend utiliza:

- JDK 25.
- Visual Studio Code.
- Git.
- DBeaver para administração e consulta do banco.
- Postman para testes das requisições.
- Maven Wrapper incluído no projeto.

A API pode ser executada localmente no Windows, conectando-se a um banco MariaDB de desenvolvimento por acesso privado, como túnel SSH.

Os testes automatizados utilizam um MariaDB descartável e isolado, preparado por `api/scripts/Testar-MariaDB.ps1`, e não dependem da VPS. A validação local não substitui a homologação das migrações, dos tipos e da concorrência no MariaDB da VPS.

As instruções de configuração, execução e testes devem ser mantidas no README do backend.

## 📚 Documentação

O desenvolvimento é orientado pelos seguintes artefatos:

- Documento de Visão.
- Especificação de Requisitos, casos de uso e user stories.
- Documento de Arquitetura e Diagramas UML.
- Modelo do Banco de Dados.
- Contrato da API.
- Fluxos e Regras Principais.
- Guia de Execução.
- Matriz de Permissões dos Perfis.
- Modelo Preliminar de Contrato.
- Plano e casos de teste, a serem atualizados conforme a implementação.

Os guias de cada módulo complementam esses documentos:

| Guia | Conteúdo |
| --- | --- |
| `api/README.md` | Configuração local, autenticação, endpoints e testes. |
| `front/README.md` | Execução, telas, rotas e integração com a API. |
| `testes/TESTES_MANUAIS.md` | Roteiro de testes manuais e aceitação. |

## 🚦 Estado do desenvolvimento

*Atualizado em 03/12/2026.*

| Camada | Situação |
| --- | --- |
| Backend (`api/`) | Implantado no servidor; fluxos principais testados; aceitação em andamento. |
| Frontend (`front/`) | Telas TL01–TL12 implementadas; validação no navegador em andamento. |
| Infraestrutura | Backend, frontend, MariaDB, Redis e Tunnel executando em Docker no servidor local; R2 configurado. |

### Backend

- Todos os módulos de negócio implementados, com 21 entidades JPA, repositórios por entidade e migrações Flyway V1–V7.
- Acesso: sessão, CSRF, perfis, titularidade, administração de usuários, bloqueio após cinco tentativas de login e auditoria de eventos de acesso.
- Cadastros: produtores, propriedades, fontes hídricas com ausência explícita, visitas, localidades, sub-bacias e projetos.
- Parâmetros versionados por projeto e questionário por grupos; metodologia demonstrativa restrita aos perfis `demonstracao` e `test`.
- Diagnóstico com salvamento progressivo, conclusão, reapuração e correção com revisão; cálculo do PSA com memória preservada.
- Croquis no Cloudflare R2, com validação de conteúdo, download autorizado e limpeza compensatória de objetos órfãos.
- Contratos com PDF preliminar, fotografia dos dados, assinatura simulada, aprovação com reserva atômica e alertas de vencimento.
- Financeiro com aportes, saldo inicial único, pagamentos parciais idempotentes, controle de concorrência e conferência de inconsistências.
- Relatórios, indicadores com cache opcional e histórico exclusivo do produtor.
- Observabilidade com Actuator restrito, logs correlacionados por requisição e Swagger UI local.
- Última execução registrada da suíte (18/10/2026): **75 testes aprovados**, sem falhas; dois testes opcionais de serviços externos não executados. As evidências estão em `api/docs/ACEITACAO_RESULTADOS.md`.

### Frontend

- Implementadas todas as telas da Entrega 4 (TL01–TL12): acesso, cadastros, parâmetros e avisos, diagnóstico com salvamento progressivo, cálculo do PSA e croquis, contratos com assinatura simulada e aprovação com reserva, saldo e aportes, pagamentos idempotentes, relatório, indicadores e histórico do produtor.
- A API ganhou `GET /api/v1/diagnosticos/{id}/calculos` para listar os cálculos de um diagnóstico.
- A validação manual segue `testes/TESTES_MANUAIS.md`.

### Pendências externas

- Questionário, pesos e metodologia oficiais; texto definitivo do contrato.
- Esclarecer eventual fluxo de renovação: os alertas não renovam contratos automaticamente.
- Validação final do domínio HTTPS, cookies e navegação pelo Cloudflare Tunnel.
- Ativar as cópias diárias no servidor (scripts prontos em `servidor/backup/`) e registrar o ensaio de restauração.
- Repetir o ensaio de desempenho (`testes/desempenho/`) no servidor de produção.
- Validação manual de usabilidade e aceitação com os quatro perfis.

### Implantação e verificações realizadas

- Imagens do backend e frontend construídas e executadas no servidor.
- Migrações aplicadas no MariaDB exclusivo; banco saudável.
- Login e sessão testados nos quatro perfis.
- Diagnóstico e cálculo demonstrativos executados pela API.
- Upload e download de croqui no R2 confirmados.
- Contrato preliminar PDF gerado, armazenado no R2 e baixado com sucesso.
- Redis saudável; consultas de indicadores confirmaram utilização e TTL do cache.
- Novo Cloudflare Tunnel conectado; destino interno definido como `http://front:80`.

Essas verificações de implantação não substituem uma nova execução integral da suíte automatizada nem a aceitação visual de todas as telas. Os dados fictícios utilizados permanecem identificáveis no ambiente de demonstração.

### Próximas etapas

1. Confirmar o hostname no Tunnel e validar o domínio HTTPS no navegador.
2. Executar os testes manuais completos dos quatro perfis e atualizar as evidências.
3. Ativar as cópias diárias no servidor e registrar o ensaio de restauração nele; os scripts já foram validados localmente.
4. Incorporar a metodologia e o modelo contratual oficiais quando definidos.

---

*Projeto Integrador — tecnologia aplicada à gestão de incentivos à conservação ambiental.*

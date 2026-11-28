# Roteiro de testes manuais — PSA Gestor

Roteiro para validar no navegador as telas TL01–TL12 e o fluxo completo dos quatro perfis. Os identificadores CT, RN, MSG e TL são os da Entrega 4 (*Especificação de Classes, Regras, Interfaces e Testes*). Os testes automatizados da API e do front não substituem esta execução.

Marque cada item com `[x]` ao aprovar. Quando algo falhar, anote o que foi observado e o **código para suporte** exibido na mensagem de erro (é o `requisicaoId` da API).

> Os valores numéricos, perguntas e pesos abaixo são **demonstrativos**: valem só no perfil `demonstracao` e não representam a metodologia oficial do programa.

---

## 0. Preparação

Execute uma vez, na pasta `api/`, com o JDK 25 (`export JAVA_HOME=/antara/java/temurin-25`, ou o caminho da sua instalação).

| # | Passo | Comando |
| --- | --- | --- |
| 0.1 | Subir MariaDB e Redis | `docker compose -f docker-compose.dev.yml up -d --wait` |
| 0.2 | (Se o código da API mudou) testar e gerar o jar | `scripts/testar-mariadb.sh` |
| 0.3 | Iniciar a API (terminal 1) | `scripts/iniciar-api-local.sh` |
| 0.4 | Criar as contas de técnico e gestor | `scripts/preparar-contas-teste.sh` — informe o e-mail e a senha do administrador; as senhas geradas ficam em `api/tmp/contas-teste.txt` |
| 0.5 | Iniciar o front (terminal 2, pasta `front/`) | `npm start` |
| 0.6 | Abrir no navegador | `http://127.0.0.1:4200` — use `127.0.0.1`, não `localhost` |

Sem `config/application-r2-local.yml`, a API grava os arquivos em `api/data/arquivos` (perfil `arquivos-local`). Arquivos de teste prontos:

- `api/tmp/croqui-teste.png` — imagem válida.
- `api/tmp/croqui-falso.png` — texto com extensão `.png`, deve ser recusado.

**Dica:** use uma janela anônima para cada perfil (ou navegadores diferentes). Assim, administrador, técnico, gestor e produtor ficam logados ao mesmo tempo sem um derrubar a sessão do outro.

### Massa de dados e resultados esperados

| Item | Valor usado no roteiro | Resultado esperado |
| --- | --- | --- |
| Valor da terra / percentual | R$ 20.000,00 / 4% | R$ 800,00 por hectare antes da pontuação |
| Questionário (demonstração) | 3 perguntas, pesos 0,5 + 0,3 + 0,2 | Soma dos pesos 1,000000 |
| Respostas | P1 = Sim (1) · P2 = Parcial (0,5) · P3 = Parcial (0,5) | Pontuação 0,750000 (0,5 + 0,15 + 0,1) |
| Propriedade / área contratada | 10 ha / 2 ha | Valor anual R$ 1.200,00 (RN03) |
| Saldo inicial | R$ 2.000,00 | Disponível R$ 2.000,00 |
| Após aprovar o contrato | Reserva de R$ 1.200,00 | Disponível R$ 800,00 |
| Após pagar R$ 300,00 | — | Caixa R$ 1.700,00 · pendente R$ 900,00 · disponível R$ 800,00 |
| Após pagar R$ 900,00 | — | Compromisso quitado; restante R$ 0,00 |

---

## 1. Fluxo completo (CT45)

Execute em ordem. Cada etapa indica o perfil.

### 1.1 Administrador — parâmetros e avisos (TL05)

- [ ] **Parâmetros dos projetos** › Projeto de demonstração: aparece "Este projeto ainda não tem parâmetros".
- [ ] Metodologia **Demonstração**, valor 20000,00, percentual 4. Monte o questionário:

  | Grupo | Pergunta | Obrigatória | Peso | Alternativas (valor) |
  | --- | --- | --- | --- | --- |
  | Conservação do solo | P1 — A vegetação nativa está isolada do gado? | Sim | 0,5 | Sim (1) · Não (0) |
  | Recursos hídricos | P2 — Situação de proteção da nascente | Sim | 0,3 | Protegida (1) · Parcial (0,5) · Sem proteção (0) |
  | Recursos hídricos | P3 — Há práticas de conservação do solo? | Não | 0,2 | Sim (1) · Parcial (0,5) · Não (0) |

- [ ] O contador mostra **3 perguntas** e **soma dos pesos 1,000000**.
- [ ] **Salvar nova versão** → "Versão 1 criada"; a versão vigente mostra R$ 20.000,00/ha e 4%.
- [ ] **Avisos de vencimento**: aparece 30 dias (padrão). Mantenha por enquanto.

### 1.2 Técnico — produtor, propriedade e fontes (TL03, TL04)

- [ ] **Produtores** › novo: "Produtor Teste A", telefone preenchido, **sem documento e sem endereço**. Salva.
- [ ] **Propriedades** › nova: "Sítio Teste A", produtor A, localidade de demonstração, sub-bacia de demonstração, área total **10**, CAR "Não possui". Abre o detalhe.
- [ ] Fontes hídricas aparecem como "Não avaliado". Cadastre uma nascente protegida e ativa.
- [ ] Registre uma visita com a data de hoje e observações.

### 1.3 Administrador — conta do produtor (TL02)

- [ ] **Usuários** › nova conta: perfil **Produtor**, vinculada ao "Produtor Teste A", e-mail `produtor.a@example.test`, senha com 12 ou mais caracteres. Anote a senha.

### 1.4 Técnico — diagnóstico (TL06)

- [ ] No detalhe da propriedade › **Iniciar diagnóstico**: projeto de demonstração, data da visita = hoje → abre o questionário com os 2 grupos.
- [ ] Marque P1 = Sim. A barra inferior mostra "Salvando…" e depois "Salvo", com "1 de 2 obrigatórias".
- [ ] Saia para a propriedade e volte em **Continuar**: P1 continua marcada (rascunho retomado, CT10).
- [ ] Marque P2 = Parcial e P3 = Parcial. **Concluir e apurar** → pontuação **0,750000**, revisão 1.
- [ ] As respostas ficam somente leitura.

### 1.5 Técnico — cálculo e croqui (TL07)

- [ ] **Calcular PSA e croqui**: base mostra pontuação 0,750000, área total 10 ha, R$ 20.000,00/ha e 4%.
- [ ] Área contratada **2** → **Calcular e registrar** → **R$ 1.200,00 por ano**; a fórmula mostra os valores usados.
- [ ] **Memória da pontuação**: contribuições 0,500000 · 0,150000 · 0,100000; soma 0,750000.
- [ ] Croquis › **Enviar croqui**: `api/tmp/croqui-teste.png`, área **2** → aparece na lista com o selo **"igual ao cálculo"**.
- [ ] **Baixar** o croqui abre ou salva a imagem.

### 1.6 Técnico — correção do diagnóstico (RN05, CT15)

- [ ] Volte ao diagnóstico › **Abrir correção**, motivo "Conferência de campo" → revisão 2, pontuação invalidada, respostas editáveis.
- [ ] Sem mudar respostas, **Concluir e apurar** → 0,750000, revisão 2.
- [ ] Na tela de cálculo, a lista ainda mostra o **cálculo anterior (revisão 1)**, inalterado, com o aviso de que há cálculos de revisões anteriores.
- [ ] Calcule de novo com 2 ha → novo cálculo, revisão 2, R$ 1.200,00.

### 1.7 Gestor — saldo inicial (TL09)

- [ ] **Saldo e conferência**: tudo zerado, aviso "Ainda não existem registros financeiros", conferência **Completa**.
- [ ] **Aportes** › Novo lançamento: Saldo inicial, data de hoje, 2000, origem "Repasse simulado do Fundo Municipal" → **Revisar** mostra o resumo → **Voltar e corrigir** não grava → **Revisar** → **Confirmar**.
- [ ] Recursos R$ 2.000,00 e disponível R$ 2.000,00. No próximo lançamento, "Saldo inicial" aparece desativado.

### 1.8 Gestor — contrato (TL08)

- [ ] Abra o cálculo da **revisão 2** (Propriedades › Sítio Teste A › diagnóstico › Calcular PSA e croqui) › **Preparar contrato com este cálculo**.
- [ ] O croqui de 2 ha vem selecionado. Vigência: início = hoje, fim = hoje + 1 ano − 1 dia. **Criar rascunho**.
- [ ] Aparece o aviso de cadastro do produtor sem documento ou endereço. **Gerar PDF** é recusado (CT24).
- [ ] Complete o produtor A (documento `12345678901`, endereço). Volte ao contrato › **Gerar PDF** → documento "Gerado"; **Baixar PDF** abre o contrato preliminar com R$ 1.200,00.
- [ ] **Registrar assinatura simulada** com data de hoje → "Registrada em …"; aparece o aviso fixo "sem validade jurídica".
- [ ] **Aprovar e reservar**: o painel mostra R$ 1.200,00, o exercício do ano corrente e disponível R$ 2.000,00 → **Confirmar** → Aprovado. A edição fica bloqueada e o compromisso anual aparece com R$ 1.200,00.
- [ ] **Contratos**: o contrato aparece como Aprovado, com aviso **"Dentro do prazo"**.
- [ ] **Saldo e conferência**: comprometido pendente R$ 1.200,00 e disponível R$ 800,00.

### 1.9 Gestor — pagamentos (TL10)

- [ ] No contrato › **Registrar pagamento simulado**: restante R$ 1.200,00.
- [ ] Valor 300, data de hoje, referência "Parcela 1/2" → **Revisar** mostra a chave da operação → **Confirmar** → "Pagamento simulado registrado".
- [ ] **Saldo e conferência**: caixa R$ 1.700,00, pendente R$ 900,00, disponível R$ 800,00, total pago R$ 300,00 (RN11, CT36).
- [ ] **Registrar outro pagamento**: 900, "Parcela 2/2" → registrado; o compromisso aparece como **quitado** e não aceita novo valor.
- [ ] **Pagamentos**: as duas parcelas aparecem com produtor, contrato e projeto.

### 1.10 Gestor — relatório e indicadores (TL11)

- [ ] **Relatório de aplicação** sem filtros: 2 pagamentos, total R$ 1.200,00.
- [ ] Filtro com data inicial e final iguais a hoje: mesmo resultado. Período de ontem → "Não há registros para o recorte selecionado".
- [ ] **Indicadores**: 1 produtor participante, área 2 ha, total pago R$ 1.200,00, média R$ 600,00, com a data e a hora da apuração.

### 1.11 Produtor — meu histórico (TL12)

- [ ] Entre como `produtor.a@example.test` → vai direto a **Meu histórico** (TL01).
- [ ] O contrato aparece com valor anual R$ 1.200,00, já registrado R$ 1.200,00, restante R$ 0,00 e aviso "Dentro do prazo".
- [ ] **Ver contrato** → **Baixar documento** e **Baixar croqui** funcionam.
- [ ] **Meus repasses**: Parcela 1/2 e Parcela 2/2.
- [ ] O menu mostra apenas Início, Meu histórico e Alterar senha.

---

## 2. Testes por tela

Exceções e limites. Use os dados criados no fluxo completo, exceto quando o passo indicar outro.

### TL01 — Login e sessão

- [ ] **CT01** Login nos quatro perfis; cada um vê só o seu menu (o administrador não vê cadastros, contratos nem financeiro).
- [ ] **CT02** Errar a senha do técnico 5 vezes seguidas → na 5ª, aviso de bloqueio com o tempo de espera (429). A senha certa também é recusada durante o bloqueio.
- [ ] **CT02** Administrador › Usuários › técnico › **liberar bloqueio** → o técnico entra.
- [ ] **CT03** Desative uma conta → ela não consegue entrar; reative depois.
- [ ] **CT04** Sair → voltar com o botão do navegador não mostra dados; a tela pede login.
- [ ] **CT04** Com a sessão ativa, troque a própria senha → a sessão termina e a nova senha passa a valer.
- [ ] Recarregar a página (F5) mantém a sessão.

### TL02 — Usuários

- [ ] **CT53** Tentar desativar o único administrador → recusado.
- [ ] Senha com menos de 12 caracteres é recusada na criação.
- [ ] Conta de produtor exige produtor vinculado; os outros perfis não mostram esse campo.

### TL03 — Produtor e propriedade

- [ ] **CT07** Salvar sem nome ou sem área → erro no campo.
- [ ] **CT07** Documento com 10 dígitos → recusado (aceita 11 ou 14).
- [ ] CAR "Possui" exige o número; trocar para "Não possui" esconde e limpa o campo.
- [ ] Área total 0 → recusada.

### TL04 — Fontes hídricas e visitas

- [ ] **CT08** Em uma propriedade nova, registre **ausência** de fontes → situação "Ausentes".
- [ ] **CT09** Na propriedade com nascente ativa, tentar registrar ausência → recusado (MSG05).
- [ ] **CT44** Visita com data futura ou sem observações → não salva.

### TL05 — Parâmetros e avisos

- [ ] **CT20** Pesos que não somam 1 (ex.: 0,5 + 0,3 + 0,1) → "Revise o questionário" com a soma atual.
- [ ] **CT20** Dois grupos com o mesmo identificador → recusado; o identificador `LEGADO_SEM_GRUPO` → recusado.
- [ ] **CT20** Grupo sem perguntas → recusado.
- [ ] **CT19** Salvar uma versão 2 com valor 25000,00 → o cálculo já registrado continua com R$ 20.000,00 (confira na tela de cálculo).
- [ ] **CT12** Versão com metodologia **Pendente** salva só os valores; um diagnóstico novo criado com ela não conclui (MSG06). Salve outra versão de demonstração ao final.
- [ ] Alterar um campo e tentar sair da tela → o navegador pede confirmação; trocar de projeto também.
- [ ] **CT42** Antecedência 3651 → recusada; 400 → salva, e o contrato do fluxo passa a mostrar **"Vence em N dias"** na lista de contratos. Volte para 30.

### TL06 — Diagnóstico

- [ ] **CT11** Concluir com obrigatória sem resposta → as perguntas pendentes ficam destacadas, aparece a lista (MSG07) e o foco vai para a primeira.
- [ ] Pergunta opcional respondida mostra **Limpar resposta**; a obrigatória não.
- [ ] **CT54** Com o DevTools em **Offline** (aba Rede), marque uma resposta → "Não salvo" e o botão "Tentar salvar novamente". Volte a Online › Tentar salvar → "Salvo". Recarregue a página: a resposta persiste.
- [ ] Data da visita futura ao iniciar → recusada.
- [ ] Abrir correção sem motivo → recusado.
- [ ] Gestor abre o diagnóstico → tudo em leitura, sem botões de ação.

### TL07 — Cálculo e croqui

- [ ] **CT17** Área contratada 0 → MSG08; 10,0001 (maior que a total) → MSG08; **10** (igual à total) → aceito.
- [ ] **CT17** Área com 5 casas decimais → recusada.
- [ ] **CT22** Enviar `api/tmp/croqui-falso.png` → recusado pelo servidor (conteúdo não aceito); a lista não mostra o arquivo como salvo.
- [ ] **CT22** Arquivo acima de 10 MiB ou de outro tipo (ex.: `.txt`) → recusado antes do envio.
- [ ] **CT56** **Substituir** o croqui de um contrato aprovado → recusado (409).
- [ ] Gestor: vê o cálculo e pode calcular, mas não vê "Enviar croqui".

### TL08 — Contratos

- [ ] **CT55** Fim da vigência anterior ao início → erro; início igual ao fim → aceito.
- [ ] O croqui com área diferente da do cálculo aparece desativado na seleção.
- [ ] **CT25** Em um rascunho com PDF gerado, edite a vigência e salve → é preciso gerar o PDF de novo antes de aprovar (MSG09).
- [ ] **CT26** Contrato acima do disponível: use o cálculo de **10 ha (R$ 6.000,00)** criado no teste da TL07 e envie um croqui de 10 ha. Prepare o contrato, gere o PDF e clique em **Aprovar e reservar** → o painel avisa que o saldo é insuficiente, e a confirmação é recusada (MSG10). O saldo não muda.
- [ ] **CT28** Assinatura com data futura → recusada; assinatura sem documento gerado → o botão não aparece.
- [ ] Filtros da lista: situação "Aprovado", aviso "Dentro do prazo" e "Fim da vigência até" combinados; o filtro sem resultado mostra a lista vazia.
- [ ] Técnico abre o contrato → consulta e baixa o PDF, sem ações.

### TL09 — Saldo e aportes

- [ ] **CT30** Aporte com valor 0, data futura ou sem origem → erro no campo.
- [ ] **CT29** Novo **Aporte** de 500 → recursos somam R$ 2.500,00; o histórico mantém os dois lançamentos.
- [ ] Filtro "Todos os projetos" × projeto de demonstração: os mesmos totais (só há um projeto).
- [ ] Com a API parada (Ctrl+C no terminal 1), clicar em **Atualizar** → aviso de serviço indisponível (MSG14), sem mostrar zeros. Inicie a API de novo.

### TL10 — Pagamentos

- [ ] **CT32** Valor acima do restante → erro no campo antes de revisar.
- [ ] **CT33** Resultado indeterminado — faça este teste **no lugar da 2ª parcela do passo 1.9** (restante R$ 900,00): revise o pagamento, ponha o DevTools em **Offline** e **Confirmar** → MSG13; os dados e a chave ficam travados. Volte a Online › **Consultar pela chave** → "Nenhum pagamento foi registrado com esta chave" › **Reenviar a mesma operação** → registrado uma única vez.
- [ ] Durante o resultado indeterminado, tentar sair da tela → o navegador pede confirmação.
- [ ] **CT33** Reenvio idêntico (status 200) e chave conflitante (MSG12) são cobertos pelos testes automatizados da API (`pagamentosConcorrentesComMesmaChaveGeramUmLancamento`); pela interface, a chave não é editável.
- [ ] Filtro por chave na lista de pagamentos encontra o registro exato.

### TL11 — Relatórios e indicadores

- [ ] **CT39** Data inicial depois da final → não consulta e mostra o erro.
- [ ] **CT38** Com mais de 20 pagamentos (opcional), a 2ª página mantém o mesmo total do recorte.
- [ ] **CT40** Indicadores com período sem pagamentos → média "Não disponível" (não R$ 0,00).
- [ ] Indicadores com data de referência anterior ao início do contrato → 0 produtores e área 0.

### TL12 — Meu histórico

- [ ] **CT43** Crie o "Produtor Teste B" (técnico) e a conta `produtor.b@example.test` (administrador). Entre como B → "Você ainda não tem contratos" e "Nenhum repasse registrado".
- [ ] **CT43/CT56** Como B, abra `http://127.0.0.1:4200/api/v1/contratos/<id do contrato de A>/documento` → não baixa (404); como A, o mesmo endereço baixa o PDF.
- [ ] Como B, abra `http://127.0.0.1:4200/contratos` → "acesso negado" (rota exclusiva de gestor e técnico).

---

## 3. Testes transversais

- [ ] **CT05** Como técnico, abra direto `http://127.0.0.1:4200/financeiro/saldo` → acesso negado. Como administrador, `/contratos` → acesso negado.
- [ ] **CT46** DevTools › modo dispositivo (largura de 360 px): menu recolhível, formulários em uma coluna e tabelas como cartões, sem rolagem horizontal da página. Faça o diagnóstico (1.4) nessa largura.
- [ ] **CT46** Navegação só pelo teclado (Tab/Shift+Tab/Enter/Espaço) no login, no diagnóstico e no pagamento; o foco fica sempre visível.
- [ ] **CT47** Concluir o diagnóstico e calcular o PSA apresentam o resultado em até 5 segundos.
- [ ] Sessão expirada: com a sessão aberta, reinicie a API e clique em qualquer ação → a tela de login aparece com o aviso de sessão expirada (MSG02).

---

## Registro de execução

| Data | Responsável | Seção | Resultado | Observações / código para suporte |
| --- | --- | --- | --- | --- |
| | | | | |

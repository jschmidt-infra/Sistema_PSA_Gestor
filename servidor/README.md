# Implantação do PSA Gestor

Arquivos públicos para reproduzir a implantação em Docker Compose. Não contêm senhas, chaves R2, token do Tunnel nem contas de demonstração. As imagens são construídas a partir de `api/` e `front/` desta versão do projeto.

## Arquivos

- `compose.yml`: API, frontend Nginx, MariaDB 13.0.2 e Redis 8.2.2-alpine, com rotação de logs de três arquivos de 10 MiB por contêiner.
- `compose.tunnel.yml`: Cloudflare Tunnel exclusivo, conectado à rede da aplicação.
- `api.Dockerfile` e `front.Dockerfile`: construção das imagens.
- `nginx.conf`: frontend e encaminhamento de `/api/` ao backend.
- `api.Dockerfile.dockerignore`: contexto de build da API; sem ele, o `api/.dockerignore` esconde o código-fonte e a compilação falha.
- `backup/`: cópias cifradas, restauração e ensaio de restauração (seção abaixo).
- `.env.example` e `.env.tunnel.example`: modelos sem credenciais.

## Configurar

No Linux com Docker e o plugin Compose instalados, entre nesta pasta e prepare os arquivos privados:

```sh
cp .env.example .env
cp .env.tunnel.example .env.tunnel
chmod 600 .env .env.tunnel
```

Edite os arquivos no servidor. Preencha senhas novas para MariaDB/Redis, os quatro valores R2 e o token do túnel. Não use as credenciais de demonstração como modelo de produção. `R2_ENDPOINT` é a URL S3 da conta e `R2_BUCKET` é o bucket privado existente. A API precisa de permissão de leitura, escrita e exclusão nesse bucket.

O padrão publica o frontend apenas no loopback. Para acesso pela LAN, defina `BIND_ADDRESS` com o IP do servidor; na implantação atual foi utilizado `192.168.1.240`. MariaDB, Redis e API não publicam portas próprias.

Para o primeiro administrador, defina temporariamente `BOOTSTRAP_ADMIN_ENABLED=true`, nome, e-mail e uma senha de pelo menos 12 caracteres, com no máximo 72 bytes UTF-8. Após a primeira inicialização, volte para `false`, remova a senha de provisionamento e recrie somente a API. Não existe senha inicial fixa nestes arquivos.

## Implantar

```sh
docker compose --env-file .env -f compose.yml config --quiet
docker compose --env-file .env -f compose.yml up -d --build
docker compose --env-file .env -f compose.yml ps
```

O projeto `psagestor-local` cria a rede `psagestor-local_default` e um volume próprio do MariaDB. Redis é descartável, com cache limitado a 32 MiB e contêiner limitado a 64 MiB. Não execute uma segunda implantação com o mesmo nome no mesmo host. Para atualizar a instalação existente, confira seus caminhos e volumes antes de executar comandos.

Após desabilitar o provisionamento inicial:

```sh
docker compose --env-file .env -f compose.yml up -d --no-deps api
```

## Cloudflare Tunnel e domínio

Inicie o túnel depois de existir a rede da aplicação:

```sh
docker compose --env-file .env.tunnel -f compose.tunnel.yml config --quiet
docker compose --env-file .env.tunnel -f compose.tunnel.yml up -d
```

O contêiner se chama `psa-gestor-cloudflared`, evitando conflito com outros túneis. No painel Cloudflare, configure `psagestor.josueschmidt.com.br` com destino **HTTP → `front:80`**, sem limitar o caminho.

- Sistema: `https://psagestor.josueschmidt.com.br`.
- API: `https://psagestor.josueschmidt.com.br/api/v1`.

Os cookies são seguros: use HTTPS para autenticar. A porta HTTP local serve de origem do túnel; o login direto por HTTP no navegador não mantém o cookie seguro.

## Cópias e restauração

Os scripts em `backup/` seguem a seção 13.3 da arquitetura. Precisam de `docker`, `gpg`, `gzip` e `flock` no servidor; o envio ao bucket usa a imagem `amazon/aws-cli`, sem instalação local.

| Script | O que faz |
| --- | --- |
| `backup/backup.sh` | Cópia lógica consistente do MariaDB (`--single-transaction`), compactada e cifrada com GPG (AES-256); configuração da implantação (compose, Nginx, `.env`), também cifrada; espelho dos objetos do R2 sem apagar o que saiu do bucket; envio opcional a um bucket de backup separado; retenção das 7 cópias mais recentes, local e remota. |
| `backup/ensaio-restauracao.sh` | Ensaio sem tocar na implantação (CT52): restaura a cópia num MariaDB temporário e sem rede, compara as tabelas com a produção, mede o tempo e grava um relatório em `BACKUP_DIR/ensaios/`. |
| `backup/restaurar.sh` | Restauração real: confere a cópia, para front e API, guarda o estado atual em `pre-restauracao/`, recria o banco, limpa o Redis e religa a aplicação. Com `--objetos`, reenvia o espelho ao bucket operacional sem apagar nada. |

Configurar uma vez, como root:

```sh
install -d -m 700 /etc/psagestor /var/backups/psagestor
head -c 32 /dev/urandom | base64 > /etc/psagestor/backup.chave
chmod 600 /etc/psagestor/backup.chave
cp backup/.env.backup.example .env.backup && chmod 600 .env.backup   # ajuste os valores
backup/backup.sh && backup/ensaio-restauracao.sh                      # primeira cópia e ensaio
```

Guarde a frase-senha fora do servidor (por exemplo, no cofre de senhas da equipe): sem ela nenhuma cópia pode ser lida. Para o destino externo, crie um bucket R2 só para cópias, com um token próprio; o token operacional da API não deve conseguir apagá-lo.

Agendar a cópia diária com systemd (ajuste o caminho em `ExecStart`):

```sh
cp backup/psagestor-backup.service backup/psagestor-backup.timer /etc/systemd/system/
systemctl daemon-reload && systemctl enable --now psagestor-backup.timer
systemctl list-timers psagestor-backup.timer
```

Acompanhe `BACKUP_DIR/ultimo-sucesso` e `BACKUP_DIR/ultima-falha`, ou `journalctl -u psagestor-backup`. Repita o ensaio de restauração periodicamente e após mudanças de versão do MariaDB.

**Antes de atualizar**, faça uma cópia e use a mesma trava, para que a migração não rode durante uma cópia:

```sh
backup/backup.sh
flock /var/backups/psagestor/.trava docker compose --env-file .env -f compose.yml up -d --build
```

**Restauração.** Escolha a cópia em `/var/backups/psagestor/banco/` e execute `backup/restaurar.sh <arquivo> --confirmar` (acrescente `--objetos` se arquivos do R2 se perderam). Em seguida, confira: login dos quatro perfis, download de um croqui e de um contrato, saldo financeiro com consolidação completa e um registro controlado (por exemplo, uma visita de teste). A política diária admite perder o que foi gravado depois da última cópia válida.

No ensaio local (base com 1.004 propriedades e 703 contratos), a cópia levou de 1 a 7 s (808 KiB cifrados), o ensaio isolado 5 s e a restauração completa, da parada da API até ela responder de novo, 9 s.

## Operação e limites

A API usa o perfil `demonstracao`, mantendo a metodologia demonstrativa restrita a esse ambiente. Swagger permanece desabilitado. Cache não armazena saldos, pagamentos ou sessões. Arquivos ficam no R2, com referências no MariaDB. Migrações Flyway são aplicadas ao iniciar a API.

As verificações realizadas no servidor incluíram login dos quatro perfis, diagnóstico, cálculo, upload/download no R2, geração e download de contrato PDF e utilização do Redis. Isso não substitui a aceitação completa no navegador. Cópias e restauração estão descritas abaixo; o agendamento ainda precisa ser ativado no servidor.

As tags das imagens correspondem às utilizadas na implantação; `latest` e outras tags mutáveis não fixam um digest. O servidor atual utiliza fontes e arquivos em `/home/sysadmin/psagestor-local-20261203`. Esta pasta versionada reproduz a configuração com contextos de build adaptados à estrutura do repositório; não contém os arquivos privados desse servidor.

Nunca publique `.env`, `.env.tunnel`, dumps ou saídas de `docker compose config` com segredos resolvidos. Use `config --quiet` para validar sem imprimi-los. O `.gitignore` não remove segredos já presentes no histórico de commits.

# Implantação do PSA Gestor

Arquivos públicos para reproduzir a implantação em Docker Compose. Não contêm senhas, chaves R2, token do Tunnel nem contas de demonstração. As imagens são construídas a partir de `api/` e `front/` desta versão do projeto.

## Arquivos

- `compose.yml`: API, frontend Nginx, MariaDB 13.0.2 e Redis 8.2.2-alpine.
- `compose.tunnel.yml`: Cloudflare Tunnel exclusivo, conectado à rede da aplicação.
- `api.Dockerfile` e `front.Dockerfile`: construção das imagens.
- `nginx.conf`: frontend e encaminhamento de `/api/` ao backend.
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

## Operação e limites

A API usa o perfil `demonstracao`, mantendo a metodologia demonstrativa restrita a esse ambiente. Swagger permanece desabilitado. Cache não armazena saldos, pagamentos ou sessões. Arquivos ficam no R2, com referências no MariaDB. Migrações Flyway são aplicadas ao iniciar a API.

As verificações realizadas no servidor incluíram login dos quatro perfis, diagnóstico, cálculo, upload/download no R2, geração e download de contrato PDF e utilização do Redis. Isso não substitui a aceitação completa no navegador. Backups e restauração ainda precisam ser implantados e testados.

As tags das imagens correspondem às utilizadas na implantação; `latest` e outras tags mutáveis não fixam um digest. O servidor atual utiliza fontes e arquivos em `/home/sysadmin/psagestor-local-20261203`. Esta pasta versionada reproduz a configuração com contextos de build adaptados à estrutura do repositório; não contém os arquivos privados desse servidor.

Nunca publique `.env`, `.env.tunnel`, dumps ou saídas de `docker compose config` com segredos resolvidos. Use `config --quiet` para validar sem imprimi-los. O `.gitignore` não remove segredos já presentes no histórico de commits.

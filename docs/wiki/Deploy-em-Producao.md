# Deploy em Produção — AWS EC2 + Cloudflare Tunnel

Documentação da infraestrutura e do processo de publicação em produção do **Pernas Solidárias**, rodando em uma instância **AWS EC2** com **Docker Compose**, acesso público HTTPS via **Cloudflare Tunnel**, entrega contínua via **GitHub Actions + GHCR** e observabilidade com **Prometheus + Grafana**.

## Endereços Publicados

| Endereço | Serviço |
|---|---|
| `https://pernassolidarias.social.br` | Frontend SPA (React 19 + Vite servido pelo Nginx 1.27 Alpine) |
| `https://pernassolidarias.social.br/api` | API Backend (Node.js 20 + Express 5), via proxy reverso do Nginx; health check em `/api/health` |
| `https://www.pernassolidarias.social.br` | Redireciona (301) para `https://pernassolidarias.social.br` |
| `https://monitor.pernassolidarias.social.br` | Observabilidade (**Grafana + Prometheus**), protegido por login, via Cloudflare Tunnel |

## Topologia de Produção

O container `frontend` (Nginx) atua como servidor de arquivos estáticos e **proxy reverso** de `/api/*` para `backend:3000`. Essa decisão evita problemas de CORS (mesma origem) e permite compilar a imagem do frontend uma única vez com `VITE_API_URL=/api`.

O acesso externo ocorre exclusivamente pelo container `tunnel` (`cloudflared`), que abre uma conexão de **saída** da EC2 até a Cloudflare. Nenhuma porta HTTP, HTTPS, API, banco ou monitoramento fica exposta no host da EC2.

```text
Usuário ──HTTPS──► Cloudflare Edge ══túnel══► tunnel (cloudflared)
                                                ├─ pernassolidarias.social.br ──► frontend (Nginx:80)
                                                │                                  ├─ /      (SPA React/Vite)
                                                │                                  └─ /api/* ──► backend (Express:3000) ──► db (PostgreSQL 16)
                                                └─ monitor.pernassolidarias.social.br ──► grafana (:3000) ──► prometheus (:9090) ──► backend (/metrics)
                                             (6 containers na rede interna isolada do Docker na EC2)
```

### Arquivos de Infraestrutura no Repositório

- [`docker-compose.prod.yml`](https://github.com/LuizFelipeSchroderMarcon/Pernas_Solidarias/blob/main/docker-compose.prod.yml): orquestra os 6 containers (`db`, `backend`, `frontend`, `tunnel`, `prometheus`, `grafana`), sem portas expostas no host, com healthchecks nativos (`pg_isready`, `node -e "fetch(...)"`, `wget`), limites de memória para `prometheus`/`grafana` (`192m`) e imagens do GHCR parametrizadas por `TAG_IMAGEM` e `AMBIENTE`.
- [`frontend/nginx.conf`](https://github.com/LuizFelipeSchroderMarcon/Pernas_Solidarias/blob/main/frontend/nginx.conf): roteamento SPA, `resolver 127.0.0.11 valid=10s`, proxy reverso `location ^~ /api/` preservando `Content-Disposition` (exportação Excel) e cabeçalhos de segurança.
- [`backend/Dockerfile.prod`](https://github.com/LuizFelipeSchroderMarcon/Pernas_Solidarias/blob/main/backend/Dockerfile.prod): build multi-stage Node 20 Alpine com inicialização `CMD ["sh", "-c", "node dist/database/setup.js && exec node dist/server.js"]` (criação idempotente de schema/seed + repasse de `SIGTERM`).
- [`deploy/monitoring/`](https://github.com/LuizFelipeSchroderMarcon/Pernas_Solidarias/tree/main/deploy/monitoring): configuração de scrape do Prometheus (`prometheus.yml`, retenção 7d / 512 MB) e provisionamento automático do datasource e dashboard do Grafana (`pernas-solidarias.json`).
- [`deploy/env.producao.example`](https://github.com/LuizFelipeSchroderMarcon/Pernas_Solidarias/blob/main/deploy/env.producao.example): modelo das variáveis de ambiente de produção.
- [`deploy/backup.sh`](https://github.com/LuizFelipeSchroderMarcon/Pernas_Solidarias/blob/main/deploy/backup.sh): backup diário e pré-deploy do PostgreSQL com `pg_dump --clean --if-exists` e retenção de 7 dias.
- [`deploy/atualizar.sh`](https://github.com/LuizFelipeSchroderMarcon/Pernas_Solidarias/blob/main/deploy/atualizar.sh): deploy *pull-based* protegido com `flock`, backup preventivo, validação de `/api/health`, rollback automático e registro de imagem rejeitada para evitar loops de rollback.
- [`.github/workflows/ci.yml`](https://github.com/LuizFelipeSchroderMarcon/Pernas_Solidarias/blob/main/.github/workflows/ci.yml) e [`.github/workflows/cd.yml`](https://github.com/LuizFelipeSchroderMarcon/Pernas_Solidarias/blob/main/.github/workflows/cd.yml): pipelines de CI (build, banco, unitários com cobertura, integração, SonarCloud) e CD (publicação no GHCR).

---

## 1. Domínio e DNS (Registro.br + Cloudflare)

O domínio `pernassolidarias.social.br` está registrado no Registro.br com servidores DNS apontados para a **Cloudflare (plano Free)**, que fornece DNS, certificado SSL/TLS universal, proteção contra bots e Cloudflare Tunnel.

Ajustes ativos na zona da Cloudflare:
- **Rules → Redirect Rules (Wildcard pattern):** redireciona `https://www.pernassolidarias.social.br/*` (301) para `https://pernassolidarias.social.br/${1}` com *Preserve query string* ativado.
- **SSL/TLS → Edge Certificates:** **Always Use HTTPS** habilitado.
- **Security → Settings:** **Bot Fight Mode** ativo.
- **Caching → Cache Rules:** *Bypass cache* para requisições cujo URI Path começa com `/api/`.

---

## 2. Instância AWS EC2 Provisionada

| Parâmetro | Configuração em Produção |
|---|---|
| Região | Estados Unidos (Ohio) — `us-east-2` |
| Nome | `pernas-solidarias-prod` |
| Sistema Operacional (AMI) | Ubuntu Server 24.04 LTS (64-bit x86) |
| Tipo de Instância | `t3.micro` (2 vCPUs, 1 GB RAM + 2 GB de swap em `/swapfile`) |
| Armazenamento | 20 GB `gp3` com **criptografia EBS habilitada** (`aws/ebs`) |
| Fuso horário | `America/Sao_Paulo` (logs e agendamentos do `cron` no horário de Brasília) |
| Chave SSH | `pernas-solidarias-prod.pem` (ED25519) |
| Grupo de Segurança | `pernas-solidarias-prod-sg` — apenas **porta 22 (SSH)** restrita por **IPv4 `/32` administrativo** |

> Nenhuma porta de aplicação (80, 443, 3000, 5432, 9090) está aberta no Security Group. A instância não depende de Elastic IP porque o Cloudflare Tunnel restabelece a conexão de saída automaticamente.

---

## 3. Cloudflare Tunnel (`pernas-solidarias-prod`)

Configurado em **Cloudflare → Networking → Tunnels** com o conector Docker (`cloudflare/cloudflared:latest`, autenticado via variável `TUNNEL_TOKEN` no `.env`) e as seguintes rotas publicadas (*Published application routes*):

| Subdomínio | Domínio | Service URL (Rede Docker) |
|---|---|---|
| *(vazio)* | `pernassolidarias.social.br` | `http://frontend:80` |
| `www` | `pernassolidarias.social.br` | `http://frontend:80` |
| `monitor` | `pernassolidarias.social.br` | `http://grafana:3000` |

---

## 4. Variáveis de Ambiente (`.env` no Servidor)

O arquivo `.env` fica apenas na raiz do repositório na EC2 com permissão restrita (`chmod 600 .env`), baseado em [`deploy/env.producao.example`](https://github.com/LuizFelipeSchroderMarcon/Pernas_Solidarias/blob/main/deploy/env.producao.example):

```env
AMBIENTE=prod

# Banco de dados PostgreSQL
DB_USER=postgres
DB_PASSWORD=<gerado com openssl rand -hex 24>
DB_NAME=pernas_solidarias

# Autenticação JWT e CORS
JWT_SECRET=<gerado com openssl rand -hex 32>
JWT_EXPIRES_IN=7d
CORS_ORIGIN=https://pernassolidarias.social.br

# Coordenador inicial (seed executado apenas se a tabela USER estiver vazia)
INITIAL_ADMIN_EMAIL=admin@pernassolidarias.org.br
INITIAL_ADMIN_PASSWORD=<senha forte de produção>

# Frontend (proxy reverso no mesmo domínio via Nginx)
VITE_API_URL=/api

# Cloudflare Tunnel
CLOUDFLARE_TUNNEL_TOKEN=<token do túnel pernas-solidarias-prod>

# Observabilidade (Grafana)
GRAFANA_ADMIN_USER=admin
GRAFANA_ADMIN_PASSWORD=<senha forte do Grafana>
GRAFANA_ROOT_URL=https://monitor.pernassolidarias.social.br

# Tag das imagens no GHCR (padrão: latest; descomente com sha-<commit> para fixar versão)
# TAG_IMAGEM=latest
```

---

## 5. Entrega Contínua (CI/CD), Backups e Operação

### Agendamentos ativos no `crontab` da EC2

```cron
# Backup diário do PostgreSQL às 03:00 (retenção de 7 dias)
0 3 * * * /bin/bash /home/ubuntu/Pernas_Solidarias/deploy/backup.sh >> /home/ubuntu/backups/backup.log 2>&1

# Atualização automática (pull GHCR + backup pré-deploy + health check + rollback)
*/5 * * * * /bin/bash /home/ubuntu/Pernas_Solidarias/deploy/atualizar.sh >> /home/ubuntu/deploy.log 2>&1
```

### Fluxo de Atualização em Produção

1. Um merge na `main` dispara o CI (`.github/workflows/ci.yml`: build, `db:init`/`db:reset`, testes unitários com cobertura, testes de integração com PostgreSQL e análise no SonarCloud) e o CD (`.github/workflows/cd.yml`), que publica as imagens públicas no GHCR:
   - `ghcr.io/luizfelipeschrodermarcon/pernas-solidarias-backend:latest` (e `sha-<commit>`)
   - `ghcr.io/luizfelipeschrodermarcon/pernas-solidarias-frontend:latest` (e `sha-<commit>`)
2. Em até 5 minutos, o `deploy/atualizar.sh` na EC2 detecta a nova imagem, gera um backup preventivo do banco, atualiza `backend` e `frontend`, recarrega o Nginx e valida `/api/health`.
3. Se o health check não responder `200 OK` em até 4 minutos, o script restaura automaticamente as imagens anteriores e registra a versão com falha em `~/.pernas-solidarias-rejected-prod`, impedindo novas tentativas em loop até a próxima publicação.

### Comandos de Operação e Manutenção

```bash
# Status e logs dos serviços
docker compose -f docker-compose.prod.yml ps
docker compose -f docker-compose.prod.yml logs -f tunnel frontend backend prometheus grafana

# Acompanhar histórico de deploys automáticos
tail -f ~/deploy.log

# Rollback manual para um commit específico do GHCR
# Adicione TAG_IMAGEM=sha-<commit> no .env e execute:
docker compose -f docker-compose.prod.yml pull backend frontend
docker compose -f docker-compose.prod.yml up -d

# Restaurar um backup do PostgreSQL (dumps já possuem --clean --if-exists)
source .env
docker compose -f docker-compose.prod.yml stop backend
gunzip -c ~/backups/ARQUIVO.sql.gz | docker compose -f docker-compose.prod.yml exec -T db psql -v ON_ERROR_STOP=1 -U "${DB_USER:-postgres}" -d "${DB_NAME:-pernas_solidarias}"
docker compose -f docker-compose.prod.yml start backend
```

> **Suporte a homologação:** a mesma estrutura (`docker-compose.prod.yml`, `cd.yml` com tag `dev` na branch `dev`, `atualizar.sh` e `backup.sh`) já é parametrizada por `AMBIENTE` e `TAG_IMAGEM`, permitindo subir um ambiente de homologação isolado (`AMBIENTE=hml`, `TAG_IMAGEM=dev`) sem alterar o código caso seja necessário no futuro.

---

## 6. Custo Mensal Estimado (Ohio — `us-east-2`)

| Item | Custo Estimado |
|---|---|
| EC2 `t3.micro` ligada 24h | ~US$ 7,60/mês |
| IPv4 público da instância | ~US$ 3,65/mês |
| Disco EBS 20 GB `gp3` criptografado | ~US$ 1,60/mês |
| Cloudflare (DNS, HTTPS e Tunnel) | Grátis (plano Free) |
| GitHub Actions, GHCR e SonarCloud | Grátis (repositório público) |
| Prometheus + Grafana OSS (self-hosted) | Grátis (open-source) |
| Domínio `.social.br` (Registro.br) | ~R$ 3,50/mês (R$ 40/ano) |
| **Total AWS estimado** | **~US$ 12,85/mês** *(coberto por créditos/Free Tier enquanto vigentes)* |

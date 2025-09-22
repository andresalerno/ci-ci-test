# Projeto Base: React + Express com CI/CD (GitHub Actions + AWS)

Estrutura mínima para um monorepo com `frontend` (React + Vite) e `backend` (Node.js/Express), incluindo pipelines de CI e CD via GitHub Actions e deploy na AWS (ECS para backend e S3/CloudFront para frontend).

## Estrutura

```
.
├─ backend/
│  ├─ src/index.js             # API Express básica
│  ├─ Dockerfile               # Build da imagem do backend
│  ├─ .dockerignore
│  └─ ecs-task-def.json        # Modelo de task definition (ECS/Fargate)
├─ frontend/
│  ├─ index.html
│  ├─ src/App.jsx
│  ├─ src/main.jsx
│  └─ vite.config.js
└─ .github/workflows/
   ├─ ci.yml                   # CI: instalar, testar (se houver) e build
   ├─ deploy-backend.yml       # CD backend: build/push ECR e deploy ECS
   └─ deploy-frontend.yml      # CD frontend: build e sync para S3 (+ CF)
```

## Rodando localmente

- Backend
  - `cd backend && npm install`
  - `npm start`
  - Acesse `http://localhost:3000/` e `http://localhost:3000/healthz`

- Frontend
  - `cd frontend && npm install`
  - `npm run dev`
  - Acesse `http://localhost:5173/`

## CI (GitHub Actions)

O workflow `ci.yml` roda em `push`/`pull_request` para `main` e:
- Backend: instala deps, executa `lint`/`test` (se existirem) e um build no-op.
- Frontend: instala deps, executa `lint`/`test` (se existirem) e `npm run build`.

Adicione seus testes e linters nos scripts de `package.json` para ativá-los automaticamente.

## CD Backend (ECS/Fargate)

Workflow: `.github/workflows/deploy-backend.yml` (dispara em push no `backend/**` ou manual).
Passos principais:
1. Login no ECR e build/push da imagem Docker do `backend`.
2. Renderização do `backend/ecs-task-def.json` trocando a imagem do container.
3. Deploy no ECS Service informado, esperando estabilizar.

Atualize `backend/ecs-task-def.json` com seus ARNs, CPU/MEM e `containerDefinitions[0].name` (por padrão: `app`).

Secrets necessários no repositório (Settings → Secrets and variables → Actions):
- `AWS_ACCESS_KEY_ID`
- `AWS_SECRET_ACCESS_KEY`
- `AWS_REGION` (ex.: `us-east-1`)
- `ECR_REPOSITORY` (ex.: `my-backend-repo` já criado no ECR)
- `ECS_CLUSTER` (ex.: `my-ecs-cluster`)
- `ECS_SERVICE` (ex.: `my-backend-service`)
- `CONTAINER_NAME` (ex.: `app`, deve bater com o nome no task definition)

Pré-requisitos na AWS (alto nível):
- Repositório ECR criado (`ECR_REPOSITORY`).
- Cluster ECS Fargate com VPC/Subnets/SG configurados.
- Service + TargetGroup/ALB (se necessário) apontando para a porta `3000` do container.
- Roles: `ecsTaskExecutionRole` e, opcionalmente, `ecsTaskRole` com permissões necessárias.

## CD Frontend (S3 + CloudFront)

Workflow: `.github/workflows/deploy-frontend.yml` (dispara em push no `frontend/**` ou manual).
Passos principais:
1. Build do frontend (`vite build`).
2. Sync do diretório `frontend/dist` para um bucket S3 público para site estático.
3. Invalidação opcional no CloudFront para atualizar `index.html`.

Secrets necessários:
- `AWS_ACCESS_KEY_ID`
- `AWS_SECRET_ACCESS_KEY`
- `AWS_REGION`
- `S3_BUCKET` (ex.: `meu-site-frontend`) – bucket deve existir.
- `CLOUDFRONT_DISTRIBUTION_ID` (opcional, para invalidação após o deploy)

Pré-requisitos na AWS:
- Bucket S3 para hosting estático habilitado (ou via CloudFront com origem no S3).
- CloudFront Distribution com origem no S3 (recomendado), políticas de cache adequadas.

## Personalização rápida

- Ajuste versões de Node nas Actions (padrão: 18).
- Adicione linters: ESLint/Prettier (e scripts `lint`/`format`).
- Adicione testes: Jest/RTL no frontend e Jest/Supertest no backend.
- Se preferir, troque ECS por Elastic Beanstalk, ou Amplify para o frontend.

## Dúvidas?

Abra uma issue com seu cenário de AWS (ECS, VPC, ALB, S3/CF) que eu ajudo a ajustar os YAMLs e o `ecs-task-def.json` para produção.


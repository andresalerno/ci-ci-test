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

### Environments (staging/production) e execução manual

Para separar segredos/variáveis por ambiente e permitir disparo manual pelos Actions:

1) Crie os Environments no GitHub
- Em `Settings → Environments`, crie `staging` e/ou `production` (ou `prod`).
- Opcional: adicione regras de proteção (aprovadores) para `production`.

2) Adicione os mesmos nomes de Secrets em cada Environment
- Backend (ECS): `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `AWS_REGION`, `ECR_REPOSITORY`, `ECS_CLUSTER`, `ECS_SERVICE`, `CONTAINER_NAME`.
- Frontend (S3/CF): `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `AWS_REGION`, `S3_BUCKET`, `CLOUDFRONT_DISTRIBUTION_ID` (opcional).
- Observação: se um Secret existir tanto no repositório quanto no Environment, o do Environment tem precedência quando o job usa aquele Environment.

3) Disparo manual (workflow_dispatch)
- CI: vá em `Actions → CI → Run workflow` e execute na branch desejada.
- Backend: `Actions → Deploy Backend (ECS) → Run workflow` e escolha `environment` (`staging` ou `production`).
- Frontend: `Actions → Deploy Frontend (S3 + CloudFront) → Run workflow` e escolha `environment`.

4) Dica (opcional): OIDC ao invés de chaves estáticas
- Em vez de `AWS_ACCESS_KEY_ID`/`AWS_SECRET_ACCESS_KEY`, use OIDC com `aws-actions/configure-aws-credentials@v4` e `role-to-assume` por Environment. Assim você guarda apenas `AWS_REGION` e a Role (ou nem isso, se fixar no YAML) e elimina chaves estáticas.

O workflow `ci.yml` roda em `push`/`pull_request` para `main` e:
- Backend: instala deps, executa `lint`/`test` (se existirem) e um build no-op.
- Frontend: instala deps, executa `lint`/`test` (se existirem) e `npm run build`.

Adicione seus testes e linters nos scripts de `package.json` para ativá-los automaticamente.


### Exemplo OIDC (sem chaves estáticas)

1) Crie uma IAM Role com trust policy para GitHub OIDC (ajuste `ACCOUNT_ID`, `ORG` e `REPO`):

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Effect": "Allow",
      "Principal": { "Federated": "arn:aws:iam::<ACCOUNT_ID>:oidc-provider/token.actions.githubusercontent.com" },
      "Action": "sts:AssumeRoleWithWebIdentity",
      "Condition": {
        "StringEquals": { "token.actions.githubusercontent.com:aud": "sts.amazonaws.com" },
        "StringLike": {
          "token.actions.githubusercontent.com:sub": [
            "repo:ORG/REPO:*"
            /* ou: "repo:ORG/REPO:ref:refs/heads/main" */
            /* ou: "repo:ORG/REPO:environment:production" */
          ]
        }
      }
    }
  ]
}
```

2) Permissões da Role (mínimo sugerido):
- Backend (ECR/ECS): permissões para `ecr:GetAuthorizationToken`, `ecr:BatchCheckLayerAvailability`, `ecr:CompleteLayerUpload`, `ecr:UploadLayerPart`, `ecr:InitiateLayerUpload`, `ecr:PutImage`, `ecr:DescribeRepositories`, `ecs:Describe*`, `ecs:UpdateService`, e `iam:PassRole` se a task usar roles.
- Frontend (S3/CloudFront): `s3:ListBucket` no bucket e `s3:PutObject`/`s3:DeleteObject` no prefixo do site; `cloudfront:CreateInvalidation` na distribuição (se usar invalidação).

3) Use a Role nos workflows (sem chaves):

Backend (`.github/workflows/deploy-backend.yml`):
```yaml
- name: Configure AWS credentials (OIDC)
  uses: aws-actions/configure-aws-credentials@v4
  with:
    role-to-assume: arn:aws:iam::<ACCOUNT_ID>:role/ECSDeployRole
    aws-region: ${{ secrets.AWS_REGION }}
```

Frontend (`.github/workflows/deploy-frontend.yml`):
```yaml
- name: Configure AWS credentials (OIDC)
  uses: aws-actions/configure-aws-credentials@v4
  with:
    role-to-assume: arn:aws:iam::<ACCOUNT_ID>:role/ECSDeployRole
    aws-region: ${{ secrets.AWS_REGION }}
```

Notas:
- Mantenha `permissions: id-token: write` no workflow (já está configurado).
- Você pode mover `AWS_REGION` para `vars` do Environment.
- Ao migrar para OIDC, remova `AWS_ACCESS_KEY_ID`/`AWS_SECRET_ACCESS_KEY` dos Environments em que a Role for usada.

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

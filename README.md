# Eletiva Gil

Sistema de inscrição em eletivas escolares. O aluno entra com matrícula e data de nascimento, consulta as opções do seu ano e escolhe uma eletiva. A administração organiza turmas e vagas, define períodos de inscrição e acompanha os relatórios. O painel recebe atualizações de vagas via Socket.IO.

## Executar no computador

Use Node.js 22, pnpm 10.4.1 e um banco MySQL de desenvolvimento. Copie `.env.example` para `.env`, informe a conexão em `DATABASE_URL` e gere um valor exclusivo para `JWT_SECRET`. A configuração Manus só é necessária para o fluxo de login via OAuth.

```sh
pnpm install --frozen-lockfile
pnpm exec drizzle-kit migrate
pnpm dev
```

Abra `http://localhost:3000` ou a porta exibida no terminal. As migrações criam a estrutura do banco. Para testar a inscrição, cadastre turmas, eletivas e identidades fictícias em um banco separado. O painel administrativo aceita uma sessão de aluno com a função administrativa. As rotas da integração Manus também verificam a função administrativa na sessão correspondente.

## Verificar

```sh
pnpm check
pnpm test
pnpm build
pnpm start
```

`docker-compose.yml` prepara MySQL, aplicação e Nginx. Use senhas próprias no ambiente, ajuste o domínio em `nginx.conf` e providencie os certificados para o proxy TLS. A implantação também precisa das migrações e dos dados iniciais do ambiente.

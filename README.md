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

### Integração com MySQL descartável

Em um terminal Bash com Docker, Node.js 22 e pnpm 10.4.1, execute na raiz após instalar as dependências. Use somente um banco local vazio. Se a porta 3306 estiver ocupada, libere outra porta e ajuste a URL antes de continuar.

```bash
(
  set -e
  id=$(docker run -d --rm -p 127.0.0.1:3306:3306 -e MYSQL_RANDOM_ROOT_PASSWORD=yes -e MYSQL_DATABASE=app_test -e MYSQL_USER=runner -e MYSQL_PASSWORD=local_test mysql:8.4)
  trap 'docker stop "$id"' EXIT
  for i in {1..60}; do
    if docker exec "$id" mysqladmin ping -h 127.0.0.1 --silent; then break; fi
    sleep 2
  done
  docker exec "$id" mysqladmin ping -h 127.0.0.1 --silent
  export DATABASE_URL=mysql://runner:local_test@127.0.0.1:3306/app_test
  pnpm exec drizzle-kit migrate
  pnpm test:integration
)
```

A integração cria uma turma e dois alunos fictícios para disputar uma vaga. Uma inscrição deve ser confirmada e a outra recusada. Após o cancelamento, o segundo aluno consegue se inscrever.

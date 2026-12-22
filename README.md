# Eletiva Gil

Sistema de inscrição em eletivas escolares. O aluno entra com matrícula e data de nascimento, consulta as opções do seu ano e escolhe uma eletiva. A administração organiza turmas e vagas, define períodos de inscrição e acompanha os relatórios. O painel recebe atualizações de vagas via Socket.IO.

## Executar no computador

Use Node.js 22, pnpm 10.4.1 e um banco MySQL de desenvolvimento. Copie `.env.example` para `.env`, informe a conexão em `DATABASE_URL` e gere um valor exclusivo para `JWT_SECRET`. A configuração Manus só é necessária para o fluxo de login via OAuth.

```sh
pnpm install --frozen-lockfile
pnpm exec drizzle-kit migrate
pnpm dev
```

Abra `http://localhost:3000` ou a porta exibida no terminal. As migrações criam a estrutura do banco. Para testar a inscrição, cadastre turmas, eletivas e identidades fictícias em um banco separado. Para abrir o painel, entre com a matrícula de uma pessoa marcada com `isAdmin` na tabela `students` ou use uma conta Manus com a função `admin`. Não há senha separada para o painel.

O parâmetro `allowPublicKeyRetrieval=true` aceita a chave do MySQL sem TLS. Use-o só no próprio computador ou na rede interna do Compose. Para um banco em outro servidor, conecte com TLS.

## Regras de inscrição

- O aluno vê as eletivas do ano e do curso da turma e escolhe uma.
- Inscrição e cancelamento só funcionam com o período aberto. Depois disso, a mudança é feita pela administração.
- Eletivas desativadas somem para os alunos e continuam no painel para reativação.
- O limite de vagas não pode ficar abaixo do número de inscritos.
- Após oito tentativas erradas, a matrícula espera até quinze minutos para entrar.

## Verificar

```sh
pnpm check
pnpm test
pnpm build
pnpm start
```

`docker-compose.yml` prepara MySQL, aplicação e Nginx. Use senhas próprias no ambiente, ajuste o domínio em `nginx.conf` e providencie os certificados para o proxy TLS. As migrações rodam sozinhas antes de a aplicação iniciar. Fora do Compose, use `pnpm build && pnpm db:migrate`. A implantação ainda precisa dos dados iniciais do ambiente.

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
  export DATABASE_URL="mysql://runner:local_test@127.0.0.1:3306/app_test?allowPublicKeyRetrieval=true"
  pnpm exec drizzle-kit migrate
  pnpm test:integration
)
```

A integração cria uma turma e dois alunos fictícios para disputar uma vaga. Uma inscrição deve ser confirmada e a outra recusada. Após o cancelamento, o segundo aluno consegue se inscrever.

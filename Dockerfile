# ─── Build Stage ─────────────────────────────────────────────────────────────
FROM node:22-alpine AS builder

WORKDIR /app

# Instala pnpm
RUN npm install -g pnpm@10.4.1

# Copia arquivos de dependência
COPY package.json pnpm-lock.yaml* ./
COPY patches ./patches

# Instala dependências (incluindo devDependencies para o build)
RUN pnpm install --frozen-lockfile

# Copia o restante do projeto
COPY . .

# Build do frontend (Vite) + backend (esbuild)
RUN pnpm build

# ─── Production Stage ─────────────────────────────────────────────────────────
FROM node:22-alpine AS production

WORKDIR /app

RUN npm install -g pnpm@10.4.1

# Copia apenas o necessário para produção
COPY package.json pnpm-lock.yaml* ./
COPY patches ./patches
RUN pnpm install --frozen-lockfile --prod

# Copia o build gerado
COPY --from=builder /app/dist ./dist

# Copia arquivos de configuração necessários em runtime
COPY drizzle ./drizzle
COPY shared ./shared

ENV NODE_ENV=production
ENV PORT=3000

EXPOSE 3000

# Health check
HEALTHCHECK --interval=30s --timeout=10s --start-period=30s --retries=3 \
  CMD wget -qO- 'http://localhost:3000/api/trpc/system.health?input=%7B%22json%22%3A%7B%22timestamp%22%3A0%7D%7D' || exit 1

# O processo não precisa de acesso de root
USER node

CMD ["node", "dist/index.js"]

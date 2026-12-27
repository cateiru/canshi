FROM node:26-slim

# Node.js 25 以降は corepack が Node.js 本体に同梱されないため、npm で入れてから有効にする。
# pnpm のバージョンは package.json の packageManager に従う
RUN npm install -g corepack && corepack enable

# 開発サーバーが動かす Workers のランタイム（workerd）は、CA 証明書がないと起動しない。slim のイメージには入っていない
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates && rm -rf /var/lib/apt/lists/*

ENV PNPM_CONFIG_STORE_DIR=/root/.local/share/pnpm/store

WORKDIR /app

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile

COPY . .

EXPOSE 3000

CMD ["pnpm", "dev"]

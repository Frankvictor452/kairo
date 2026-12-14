FROM node:24-bookworm-slim
WORKDIR /app
COPY package.json package-lock.json ./
COPY apps/web/package.json apps/web/
COPY chain/package.json chain/
RUN npm ci --workspace chain --include=dev --no-audit --no-fund
COPY chain/tsconfig.json chain/hardhat.config.ts chain/
COPY chain/contracts chain/contracts
COPY chain/scripts/sessionRelay.ts chain/scripts/
RUN npm run compile -w chain
WORKDIR /app/chain
ENV SESSION_RELAY_ENABLED=preflight SESSION_LEDGER=/data
VOLUME ["/data"]
CMD ["node", "../node_modules/ts-node/dist/bin.js", "scripts/sessionRelay.ts"]

FROM node:22-bookworm-slim AS base
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates && rm -rf /var/lib/apt/lists/*
COPY backend/certs/supabase-root-2021.crt /usr/local/share/ca-certificates/supabase-root-2021.crt
WORKDIR /app

FROM base AS tools
COPY backend/package*.json backend/tsconfig.json ./
RUN npm ci
COPY backend/prisma ./prisma
RUN npm run db:generate
COPY backend/src ./src
RUN npm run build
USER node

FROM tools AS dependencies
USER root
RUN npm prune --omit=dev --ignore-scripts

FROM base AS runtime
ENV NODE_ENV=production
COPY --from=dependencies /app/node_modules ./node_modules
COPY --from=tools /app/dist ./dist
USER node
CMD ["node", "dist/main.js"]

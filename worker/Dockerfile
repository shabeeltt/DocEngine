# pdf rendering worker: node + debian chromium
FROM node:22-slim

# chromium and basic fonts from debian. puppeteer uses this browser instead of downloading its own
RUN apt-get update \
  && apt-get install -y --no-install-recommends chromium fonts-liberation fonts-noto-color-emoji \
  && rm -rf /var/lib/apt/lists/*

ENV PUPPETEER_SKIP_DOWNLOAD=true \
    PUPPETEER_EXECUTABLE_PATH=/usr/bin/chromium

WORKDIR /app

COPY package*.json ./
RUN npm ci

COPY tsconfig.json ./
COPY src ./src
RUN npm run build && npm prune --omit=dev

ENV NODE_ENV=production
USER node
EXPOSE 4000
CMD ["node", "dist/server.js"]

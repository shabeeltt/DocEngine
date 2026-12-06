# builds the worker into a small image with chrome and its system libraries included

# step 1: compile typescript to javascript
FROM node:22-bookworm-slim AS build
WORKDIR /app
# chrome is not needed just to compile
ENV PUPPETEER_SKIP_DOWNLOAD=true
COPY package.json package-lock.json ./
RUN npm ci
COPY tsconfig.json ./
COPY src ./src
RUN npm run build

# step 2: the image that actually runs
FROM node:22-bookworm-slim
WORKDIR /app
ENV NODE_ENV=production
# keep chrome inside the app folder so the app user can find it
ENV PUPPETEER_CACHE_DIR=/app/.cache/puppeteer

# fonts for the pdfs: liberation matches arial, times and courier, dejavu covers most other characters,
# noto core adds indian scripts (devanagari, malayalam, bengali, telugu, kannada and more).
# lohit tamil is added because chrome falls back to noto's tamil supplement font, which has no normal letters.
# unzip is needed to unpack the chrome download
RUN apt-get update \
  && apt-get install -y --no-install-recommends fonts-liberation fonts-dejavu-core fonts-noto-core fonts-lohit-taml ca-certificates unzip \
  && rm -rf /var/lib/apt/lists/*

# installs production packages, then the chrome that matches puppeteer and the libraries it needs.
# the automatic download during npm ci is skipped because it can stop halfway without failing
COPY package.json package-lock.json ./
RUN PUPPETEER_SKIP_DOWNLOAD=true npm ci --omit=dev \
  && apt-get update \
  && npx puppeteer browsers install chrome --install-deps \
  && npm cache clean --force \
  && rm -rf /var/lib/apt/lists/*

COPY --from=build /app/dist ./dist

# run as a normal user, not root
RUN useradd --create-home worker && chown -R worker:worker /app
USER worker

# render sets PORT itself, 4000 is only the local default
EXPOSE 4000
CMD ["node", "dist/server.js"]

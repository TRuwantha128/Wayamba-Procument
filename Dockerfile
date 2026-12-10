# One image for the whole system: the web pages and the API are the same
# Next.js application.
#   docker compose up -d --build

# ── build ────────────────────────────────────────────────────────────────────
FROM node:22-bookworm-slim AS build

WORKDIR /srv/app

# Build tools are only needed here, for the password-hashing library.
RUN apt-get update && apt-get install -y --no-install-recommends python3 make g++ \
 && rm -rf /var/lib/apt/lists/*

COPY package.json package-lock.json* ./
RUN npm ci

COPY . .

# The pages and the API are served from the same address, so the API is /api.
ENV NEXT_PUBLIC_API_BASE_URL=/api
# A value is only needed so the build can run; the real one comes from .env
# when the container starts.
ENV JWT_SECRET=build-time-placeholder-value-not-used-at-runtime
RUN npm run build

# ── run ──────────────────────────────────────────────────────────────────────
FROM node:22-bookworm-slim

ENV NODE_ENV=production \
    TZ=Asia/Colombo \
    PORT=3000 \
    HOSTNAME=0.0.0.0 \
    UPLOAD_DIR=/data/uploads

WORKDIR /srv/app

# The "standalone" output holds the server and only the packages it needs.
COPY --from=build /srv/app/.next/standalone ./
COPY --from=build /srv/app/.next/static ./.next/static
COPY --from=build /srv/app/public ./public

COPY docker/entrypoint.sh /usr/local/bin/entrypoint.sh
RUN chmod +x /usr/local/bin/entrypoint.sh \
 && mkdir -p /data/uploads /srv/app/src/uploads \
 && chown -R node:node /data/uploads /srv/app/src/uploads

EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=90s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||3000)+'/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

ENTRYPOINT ["/usr/local/bin/entrypoint.sh"]
CMD ["node", "server.js"]

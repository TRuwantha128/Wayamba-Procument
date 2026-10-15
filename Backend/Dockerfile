# Build from the project root:  docker compose build backend
FROM node:22-bookworm-slim

ENV NODE_ENV=production \
    TZ=Asia/Colombo \
    PORT=3000 \
    UPLOAD_DIR=/data/uploads

WORKDIR /srv/app/Backend

COPY Backend/package.json Backend/package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force

COPY Backend/ ./
# PDF reports fall back to this logo when Backend/uploads/logo.jpeg is not present.
COPY Frontend/src/assets/1.jpeg /srv/app/Frontend/src/assets/1.jpeg
COPY Backend/docker/entrypoint.sh /usr/local/bin/entrypoint.sh

RUN chmod +x /usr/local/bin/entrypoint.sh \
 && mkdir -p /data/uploads /srv/app/Backend/uploads \
 && chown -R node:node /data/uploads /srv/app/Backend/uploads

EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=60s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||3000)+'/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

ENTRYPOINT ["/usr/local/bin/entrypoint.sh"]
CMD ["node", "server.js"]

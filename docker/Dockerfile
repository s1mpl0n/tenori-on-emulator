# TENORI-ON Web Emulator – static web server (unprivileged nginx).
# The build context is the repository root:
#   docker build -f docker/Dockerfile -t tenori-on-emulator .
#   docker run -d -p 8080:8080 --name tenori-on tenori-on-emulator
# or simply: cd docker && docker compose up -d --build

# 1) Build the single-file version (dist/tenori-on-emulator.html)
FROM node:lts-alpine AS build
WORKDIR /app
COPY src ./src
COPY scripts ./scripts
RUN node scripts/build.js

# 2) Serve
FROM nginxinc/nginx-unprivileged:stable-alpine
LABEL org.opencontainers.image.title="TENORI-ON Web Emulator" \
      org.opencontainers.image.description="Unofficial browser emulator of the TENORI-ON" \
      org.opencontainers.image.licenses="MIT"
COPY docker/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/src /usr/share/nginx/html
COPY --from=build /app/dist /usr/share/nginx/html/dist
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
  CMD wget -q -O /dev/null http://127.0.0.1:8080/healthz || exit 1

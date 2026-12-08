# TENORI-ON Web-Emulator – statischer Webserver (nginx, ohne Root-Rechte)
#   docker build -t tenori-on-emulator .
#   docker run -d -p 8080:8080 --name tenori-on tenori-on-emulator

# 1) Ein-Datei-Version bauen (dist/tenori-on-emulator.html)
FROM python:3-alpine AS build
WORKDIR /src
COPY index.html ./
COPY css ./css
COPY js ./js
COPY tools ./tools
RUN python3 tools/bundle.py

# 2) Ausliefern
FROM nginxinc/nginx-unprivileged:stable-alpine
LABEL org.opencontainers.image.title="TENORI-ON Web-Emulator" \
      org.opencontainers.image.description="Inoffizieller Browser-Emulator des TENORI-ON" \
      org.opencontainers.image.licenses="MIT"
COPY docker/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /src/index.html /usr/share/nginx/html/
COPY --from=build /src/css /usr/share/nginx/html/css
COPY --from=build /src/js /usr/share/nginx/html/js
COPY --from=build /src/dist /usr/share/nginx/html/dist
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
  CMD wget -q -O /dev/null http://127.0.0.1:8080/healthz || exit 1

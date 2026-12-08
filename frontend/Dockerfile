# ---------- Stage 1: build the site (compile Tailwind, self-host Anime.js) ----------
FROM node:22-alpine AS build

WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci

COPY tailwind.config.cjs index.html favicon.svg sbt-logo.png ./
COPY css ./css
COPY js ./js
COPY scripts ./scripts
RUN npm run build


# ---------- Stage 2: serve with nginx (non-root) ----------
FROM alpine:3.23

RUN apk update \
    && apk upgrade --no-cache \
    && apk add --no-cache nginx gettext-envsubst \
    && rm -f /etc/nginx/http.d/default.conf \
    && apk info -v nginx

COPY nginx-main.conf /etc/nginx/nginx.conf
COPY default.conf.template /etc/nginx/templates/default.conf.template

# The built site (no node, no npm and no build tools reach the runtime image)
COPY --from=build /app/dist/ /usr/share/nginx/html/

# Set FORCE_HTTPS=true where TLS is terminated by a proxy/ingress in front of this container.
ENV FORCE_HTTPS=false
# Set CSP_REPORT_ONLY=true to have browsers report (not block) CSP violations during a first rollout.
ENV CSP_REPORT_ONLY=false

USER nginx

EXPOSE 8080

HEALTHCHECK --interval=30s --timeout=3s --start-period=10s --retries=3 \
  CMD wget -q -O /dev/null http://127.0.0.1:8080/ || exit 1

CMD ["/bin/sh", "-c", "envsubst '${BACKEND_URL} ${FORCE_HTTPS} ${CSP_REPORT_ONLY}' < /etc/nginx/templates/default.conf.template > /tmp/default.conf && exec nginx -e /dev/stderr -g 'daemon off;'"]

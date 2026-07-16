#!/usr/bin/env bash
# One-time bootstrap for the Let's Encrypt certificate used by deploy/nginx.conf.
#
# nginx's 443 server block refuses to start without a certificate already on
# disk, but certbot needs nginx serving HTTP-01 challenges to issue one. This
# script breaks that chicken-and-egg problem the standard way: it creates a
# temporary self-signed cert so nginx can boot, requests the real certificate
# over HTTP, then reloads nginx with it.
#
# Run once from the repo root before `docker compose -f docker-compose.prod.yml up`:
#   DOMAIN=campcare.example.com CERTBOT_EMAIL=admin@example.com ./deploy/init-letsencrypt.sh
#
# After this succeeds, the `certbot` service in docker-compose.prod.yml keeps
# the certificate renewed automatically.

set -euo pipefail

DOMAIN="${DOMAIN:?Set DOMAIN to your public hostname, e.g. campcare.example.com}"
CERTBOT_EMAIL="${CERTBOT_EMAIL:?Set CERTBOT_EMAIL to the address used for Let's Encrypt renewal notices}"
STAGING="${STAGING:-0}" # set STAGING=1 to hit Let's Encrypt's staging API while testing

cd "$(dirname "$0")/.."

DATA_PATH="./deploy/certbot"
COMPOSE="docker compose -f docker-compose.prod.yml"

echo "### Creating dummy certificate for $DOMAIN so nginx can start ..."
mkdir -p "$DATA_PATH/conf/live/$DOMAIN" "$DATA_PATH/www"
docker run --rm -v "$(pwd)/$DATA_PATH/conf:/etc/letsencrypt" \
  --entrypoint openssl certbot/certbot req -x509 -nodes -newkey rsa:2048 -days 1 \
  -keyout "/etc/letsencrypt/live/$DOMAIN/privkey.pem" \
  -out "/etc/letsencrypt/live/$DOMAIN/fullchain.pem" \
  -subj "/CN=localhost"

echo "### Starting nginx ..."
DOMAIN="$DOMAIN" $COMPOSE up -d nginx

echo "### Deleting dummy certificate for $DOMAIN ..."
docker run --rm -v "$(pwd)/$DATA_PATH/conf:/etc/letsencrypt" \
  --entrypoint rm certbot/certbot -rf "/etc/letsencrypt/live/$DOMAIN" "/etc/letsencrypt/archive/$DOMAIN" "/etc/letsencrypt/renewal/$DOMAIN.conf"

echo "### Requesting real Let's Encrypt certificate for $DOMAIN ..."
STAGING_ARG=""
if [ "$STAGING" = "1" ]; then
  STAGING_ARG="--staging"
fi

docker run --rm \
  -v "$(pwd)/$DATA_PATH/conf:/etc/letsencrypt" \
  -v "$(pwd)/$DATA_PATH/www:/var/www/certbot" \
  certbot/certbot certonly --webroot -w /var/www/certbot \
  $STAGING_ARG \
  --email "$CERTBOT_EMAIL" -d "$DOMAIN" \
  --rsa-key-size 2048 --agree-tos --non-interactive

echo "### Reloading nginx with the new certificate ..."
DOMAIN="$DOMAIN" $COMPOSE exec nginx nginx -s reload

echo "Done. Certificates live in $DATA_PATH/conf/live/$DOMAIN/"

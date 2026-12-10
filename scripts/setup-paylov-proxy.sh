#!/usr/bin/env bash
# Paylov uchun statik IP li HTTPS CONNECT proxy o'rnatish (Ubuntu/Debian).
#
# Ishlatish:
#   sudo bash scripts/setup-paylov-proxy.sh
#
# Skript Squid o'rnatadi, Basic Auth yaratadi va faqat gw.paylov.uz:443 ga
# CONNECT ruxsat beradi. Oxirida PAYLOV_PROXY_URL ni chop etadi.

set -euo pipefail

if [ "$(id -u)" -ne 0 ]; then
  echo "Xato: sudo bilan ishga tushiring: sudo bash scripts/setup-paylov-proxy.sh" >&2
  exit 1
fi

PROXY_USER="${PAYLOV_PROXY_USER:-agroserv}"
PROXY_PASS="${PAYLOV_PROXY_PASS:-}"
PROXY_PORT="${PAYLOV_PROXY_PORT:-3128}"

echo "==> Paketlar o'rnatilmoqda..."
export DEBIAN_FRONTEND=noninteractive
apt-get update -y
apt-get install -y squid openssl curl

if [ -z "$PROXY_PASS" ]; then
  PROXY_PASS="$(openssl rand -hex 18)"
fi

echo "==> Proxy foydalanuvchisi yaratilmoqda..."
# Apache MD5 hash — Squid basic_ncsa_auth barcha versiyalarida ishlaydi.
PROXY_HASH="$(openssl passwd -apr1 "$PROXY_PASS")"
printf '%s:%s\n' "$PROXY_USER" "$PROXY_HASH" > /etc/squid/paylov_passwd
chmod 640 /etc/squid/paylov_passwd
chown root:proxy /etc/squid/paylov_passwd 2>/dev/null || true

if [ -f /etc/squid/squid.conf ] && [ ! -f /etc/squid/squid.conf.agroserv-original ]; then
  cp /etc/squid/squid.conf /etc/squid/squid.conf.agroserv-original
fi

echo "==> Squid konfiguratsiyasi yozilmoqda..."
cat > /etc/squid/squid.conf <<EOF
# AgroServ Paylov proxy. Faqat autentifikatsiya qilingan foydalanuvchi
# gw.paylov.uz:443 ga CONNECT qila oladi. Boshqa manzillar bloklangan.
visible_hostname agroserv-paylov-proxy
coredump_dir /var/spool/squid
access_log /var/log/squid/access.log squid
cache_log /var/log/squid/cache.log
cache deny all

auth_param basic program /usr/lib/squid/basic_ncsa_auth /etc/squid/paylov_passwd
auth_param basic realm Paylov
acl authenticated proxy_auth REQUIRED

acl SSL_ports port 443
acl paylov_host dstdomain gw.paylov.uz

http_access deny !Safe_ports
http_access deny CONNECT !SSL_ports
http_access allow authenticated paylov_host SSL_ports
http_access deny all

http_port ${PROXY_PORT}
EOF

mkdir -p /var/spool/squid
chown -R proxy:proxy /var/spool/squid /var/log/squid 2>/dev/null || true

echo "==> Squid tekshirilmoqda..."
squid -k parse >/dev/null
systemctl enable squid >/dev/null 2>&1 || true
systemctl restart squid

if command -v ufw >/dev/null 2>&1 && ufw status | grep -q "Status: active"; then
  echo "==> UFW porti ochilmoqda..."
  ufw allow "${PROXY_PORT}/tcp" >/dev/null || true
fi

PUBLIC_IP="$(curl -4 -fsS --max-time 10 https://api.ipify.org || true)"
if [ -z "$PUBLIC_IP" ]; then
  PUBLIC_IP="$(hostname -I | awk '{print $1}')"
fi

echo
echo "Tayyor. Paylovga quyidagi statik IP ni whitelist qildiring:"
echo "  ${PUBLIC_IP}"
echo
echo "Vercel yoki Admin → Sozlamalar uchun:"
echo "  PAYLOV_PROXY_URL=http://${PROXY_USER}:${PROXY_PASS}@${PUBLIC_IP}:${PROXY_PORT}"
echo
echo "Tekshirish (401 yoki 400 javobi normal — muhimi TCP ulanish ishlashi):"
echo "  curl -sS -o /dev/null -w '%{http_code}\\n' -x 'http://${PROXY_USER}:${PROXY_PASS}@127.0.0.1:${PROXY_PORT}' \\"
echo "    -X POST 'https://gw.paylov.uz/merchant/oauth2/token/' -H 'content-type: application/json' -d '{}'"
echo
echo "Eslatma: proxy parolini hech kimga bermang. Paylov hisobi aktivlashtirilgan"
echo "bo'lishi va shu IP whitelist qilingan bo'lishi shart."

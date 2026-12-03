#!/usr/bin/env bash
# shellcheck disable=SC2015 # `test && pass || fail`: pass only echoes, so it never falls through
# Launch checks against the live site (ROADMAP M8.7). Run from anywhere with curl and openssl:
#
#   deploy/launch-check.sh ember.example.com
#   deploy/launch-check.sh ember.example.com --rate-limit   # also proves login is rate limited
#
# --rate-limit sends 21 failed logins for a made-up address, so logins from your IP address are
# blocked for 15 minutes afterwards. INSECURE=1 skips certificate checks (local test stacks only).
set -uo pipefail

HOST="${1:?Usage: deploy/launch-check.sh DOMAIN [--rate-limit]}"
RATE_LIMIT=false
[[ "${2:-}" == --rate-limit ]] && RATE_LIMIT=true
BASE="https://$HOST"
CURL=(curl -s --max-time 15)
[[ "${INSECURE:-}" == 1 ]] && CURL+=(-k)

failures=0
pass() { echo "  ok    $*"; }
fail() { echo "  FAIL  $*"; failures=$((failures + 1)); }
header() { # headers text, name → value
  grep -i "^$2:" <<< "$1" | head -n 1 | cut -d: -f2- | tr -d '\r' | sed 's/^ *//'
}

echo "Checking $BASE"

echo "HTTPS"
redirect="$("${CURL[@]}" -o /dev/null -w '%{http_code} %{redirect_url}' "http://$HOST/login")"
[[ "$redirect" =~ ^30[18]\ https://$HOST/login$ ]] && pass "http:// redirects to https://" || fail "http:// redirects to https:// (got: $redirect)"
if [[ "${INSECURE:-}" != 1 ]]; then
  expiry="$(echo | openssl s_client -connect "$HOST:443" -servername "$HOST" 2>/dev/null | openssl x509 -noout -enddate 2>/dev/null | cut -d= -f2)"
  if [[ -n "$expiry" ]]; then pass "certificate valid until $expiry"; else fail "could not read the TLS certificate"; fi
fi

echo "API"
health="$("${CURL[@]}" "$BASE/api/health")"
[[ "$health" == *'"status":"ok"'* ]] && pass "/api/health is ok" || fail "/api/health (got: $health)"
api_headers="$("${CURL[@]}" -D - -o /dev/null "$BASE/api/health")"
[[ "$(header "$api_headers" content-security-policy)" == "default-src 'none';frame-ancestors 'none'" ]] \
  && pass "API Content-Security-Policy" || fail "API Content-Security-Policy"
for path in /api/docs /api/swagger /api/openapi.json /api/docs-json; do
  code="$("${CURL[@]}" -o /dev/null -w '%{http_code}' "$BASE$path")"
  [[ "$code" == 404 ]] && pass "$path is not exposed" || fail "$path returned $code"
done

echo "Pages"
page_headers="$("${CURL[@]}" -D - -o /dev/null "$BASE/login")"
csp="$(header "$page_headers" content-security-policy)"
[[ "$csp" =~ script-src\ \'self\'\ \'nonce-[A-Za-z0-9+/=]+\'\ \'strict-dynamic\' ]] && pass "page CSP has a nonce and strict-dynamic" || fail "page CSP nonce (got: $csp)"
[[ "$csp" != *unsafe-eval* ]] && pass "page CSP has no unsafe-eval" || fail "page CSP allows unsafe-eval"
[[ "$(header "$page_headers" strict-transport-security)" == *max-age=31536000* ]] && pass "Strict-Transport-Security" || fail "Strict-Transport-Security"
[[ "$(header "$page_headers" x-content-type-options)" == nosniff ]] && pass "X-Content-Type-Options" || fail "X-Content-Type-Options"
[[ "$(header "$page_headers" referrer-policy)" == strict-origin-when-cross-origin ]] && pass "Referrer-Policy" || fail "Referrer-Policy"
[[ -n "$(header "$page_headers" permissions-policy)" ]] && pass "Permissions-Policy" || fail "Permissions-Policy"
[[ -z "$(header "$page_headers" server)" ]] && pass "no Server header" || fail "Server header present"
[[ "$("${CURL[@]}" -o /dev/null -w '%{http_code}' "$BASE/privacy")" == 200 ]] && pass "privacy page is public" || fail "privacy page is not reachable"

if $RATE_LIMIT; then
  echo "Rate limits"
  email="launch-check-$RANDOM@example.invalid"
  code=""
  for _ in $(seq 1 21); do
    code="$("${CURL[@]}" -o /dev/null -w '%{http_code}' -X POST "$BASE/api/auth/login" \
      -H 'Content-Type: application/json' -H 'X-Requested-With: ember' -H "Origin: $BASE" \
      -d "{\"email\":\"$email\",\"password\":\"not-the-password\"}")"
    [[ "$code" == 429 ]] && break
  done
  [[ "$code" == 429 ]] && pass "login is rate limited (429)" || fail "login was not rate limited after 21 attempts (last: $code)"
fi

echo
if ((failures > 0)); then
  echo "$failures check(s) failed."
  exit 1
fi
echo "All checks passed. Also run a header scanner, e.g. https://securityheaders.com/?q=$HOST"

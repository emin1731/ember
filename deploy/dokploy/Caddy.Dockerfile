# Caddy with the Dokploy Caddyfile built in. Dokploy re-clones the repository on every deploy,
# so a file bind-mounted from the checkout can end up empty; baking it into the image cannot.
FROM caddy:2
COPY deploy/dokploy/Caddyfile /etc/caddy/Caddyfile

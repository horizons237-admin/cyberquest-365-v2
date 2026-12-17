# Let's Encrypt — CyberQuest 365 (`92.6.127.144`)

Certificates are short-lived Let's Encrypt **IP certificates** managed on the VPS with
[vps_ssl_manager](https://github.com/horizons237-admin/vps_ssl_manager) (Certbot snap, HTTP-01 webroot).

## Repo integration (already in place)

- `docker-compose.yml` (`web`): `./certs:/etc/nginx/certs:ro` and `./acme-webroot:/var/www/acme:ro`
- `apps/web/nginx.conf`: port 80 serves `/.well-known/acme-challenge/` from `/var/www/acme`, redirects everything else to HTTPS
- `certs/` and `acme-webroot/` are git-ignored — never commit keys

## VPS with an existing certificate and renewal hook

Do **not** rerun `issue` or `install-hook`. After `git pull && docker compose up -d --build web`:

```bash
sudo python3 vps_ssl_manager_v2.py status
sudo /snap/bin/certbot renew --dry-run --run-deploy-hooks
```

## Fresh setup

```bash
ARGS="--ip 92.6.127.144 --project /home/ubuntu/cyberquest-365 --container cyberquest-365-web-1"
sudo python3 vps_ssl_manager_v2.py install-packages
sudo python3 vps_ssl_manager_v2.py prepare   $ARGS
sudo python3 vps_ssl_manager_v2.py preflight $ARGS
sudo python3 vps_ssl_manager_v2.py issue --staging $ARGS
sudo python3 vps_ssl_manager_v2.py issue     $ARGS
sudo python3 vps_ssl_manager_v2.py deploy    $ARGS
sudo python3 vps_ssl_manager_v2.py install-hook $ARGS
sudo /snap/bin/certbot renew --dry-run --run-deploy-hooks
```

## After HTTPS works

Set `COOKIE_SECURE=true` and `CORS_ORIGIN=https://92.6.127.144` in `.env`, then `docker compose up -d api`.

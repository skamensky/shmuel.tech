#!/usr/bin/env bash
# Publish the sites to the personal VM, where Caddy serves them as static files.
#   deploy/deploy.sh            both sites
#   deploy/deploy.sh blog       blog.shmuel.tech only
#   deploy/deploy.sh main-site  shmuel.tech only
#   deploy/deploy.sh dns        point shmuel.tech, www, blog and radar at the VM (see deploy/dns.py)
set -euo pipefail
root=$(cd "$(dirname "$0")/.." && pwd)
vm() {
	gcloud compute ssh safe-phone-controller --project=shmuel-safe-phone --zone=us-central1-a \
		--tunnel-through-iap --account=shmuelkamensky@gmail.com --command "$1"
}

publish() { # publish <local dir> <name under /var/www/shmuel.tech>
	tar -C "$1" -cz . | vm "set -e; d=/var/www/shmuel.tech; sudo install -d -o \$USER -g \$USER \$d
		rm -rf \$d/$2.new \$d/$2.old; mkdir \$d/$2.new; tar -C \$d/$2.new -xz
		chmod -R a+rX \$d/$2.new; [ -d \$d/$2 ] && mv \$d/$2 \$d/$2.old; mv \$d/$2.new \$d/$2; rm -rf \$d/$2.old"
}

blog() {
	work=$(mktemp -d)
	cp -r "$root/services/blog" "$work/site"
	rm -rf "$work/site/public" "$work/site/public-drafts"
	docker run --rm -u "$(id -u):$(id -g)" -v "$work:/work" ghcr.io/gohugoio/hugo:v0.172.0 \
		--source /work/site --destination /work/out --minify --enableGitInfo=false --cacheDir /work/cache
	publish "$work/out" blog
	rm -rf "$work"
}

main_site() { publish "$root/services/main-site/public" main; }

caddy() {
	vm "set -e; sudo install -d /etc/caddy/sites; sudo tee /etc/caddy/sites/shmuel.tech.caddy >/dev/null
		grep -q '^import sites/\*.caddy' /etc/caddy/Caddyfile || sudo sed -i '1i import sites/*.caddy\n' /etc/caddy/Caddyfile
		sudo caddy validate --adapter caddyfile --config /etc/caddy/Caddyfile >/dev/null
		sudo systemctl reload caddy" < "$root/deploy/sites.caddy"
}

dns() {
	secrets=$(mktemp)
	trap 'rm -f "$secrets"' EXIT
	python3 ~/repos/skamensky/personal-gcp/scripts/personal-secrets.py get /hosting --output "$secrets" >/dev/null
	vm "python3 -c $(printf %q "$(cat "$root/deploy/dns.py")")" < "$secrets"
}

case "${1:-all}" in
	blog) blog; caddy ;;
	main-site) main_site; caddy ;;
	all) blog; main_site; caddy ;;
	dns) dns ;;
	*) echo "usage: $0 [all|blog|main-site|dns]" >&2; exit 2 ;;
esac

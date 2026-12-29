#!/usr/bin/env bash
# Publish the sites to the personal cloud (served as safe-phone infra/oracle/web/Caddyfile says).
#   deploy/deploy.sh            both sites
#   deploy/deploy.sh blog       blog.shmuel.tech only
#   deploy/deploy.sh main-site  shmuel.tech only
#   deploy/deploy.sh dns        write the DNS records (see deploy/dns.py)
set -euo pipefail
root=$(cd "$(dirname "$0")/.." && pwd)
publish() { # publish <local dir> <name under /sites/shmuel.tech>
	local script="set -e; d=/sites/shmuel.tech
		rm -rf \$d/$2.new \$d/$2.old; mkdir \$d/$2.new; tar -C \$d/$2.new -xz
		if [ '$2' = main ] && [ -d \$d/main.new/family ]; then
			for file in family.bin history.json public.json; do
				if [ ! -e \$d/main.new/family/\$file ]; then
					cp \$d/main/family/\$file \$d/main.new/family/
				fi
			done
		fi
		chmod -R a+rX \$d/$2.new; [ -d \$d/$2 ] && mv \$d/$2 \$d/$2.old; mv \$d/$2.new \$d/$2; rm -rf \$d/$2.old"
	tar -C "$1" -cz . | tailscale ssh ubuntu@personal-cloud docker exec -i personal-cloud-agent-1 bash -c "$(printf %q "$script")"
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

dns() {
	secrets=$(mktemp)
	trap 'rm -f "$secrets"' EXIT
	python3 ~/repos/skamensky/personal-gcp/scripts/personal-secrets.py get /hosting --output "$secrets" >/dev/null
	# Namecheap's API answers only the server's address.
	tailscale ssh ubuntu@personal-cloud docker exec -i personal-cloud-agent-1 python3 -c "$(printf %q "$(cat "$root/deploy/dns.py")")" < "$secrets"
}

case "${1:-all}" in
	blog) blog ;;
	main-site) main_site ;;
	all) blog; main_site ;;
	dns) dns ;;
	*) echo "usage: $0 [all|blog|main-site|dns]" >&2; exit 2 ;;
esac

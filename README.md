# shmuel.tech

The source of [shmuel.tech](https://shmuel.tech) and [blog.shmuel.tech](https://blog.shmuel.tech).
Both are static files that the personal cloud serves.

| Path | What it is |
| --- | --- |
| `services/main-site/public/` | The homepage, published as it is |
| `services/main-site/desk-src/` | Builds the homepage's 3D desk: `build.py` bakes it in Blender, `pack.py` turns the bake into the files the page loads |
| `services/blog/` | The blog, a Hugo site |
| safe-phone `infra/oracle/web/Caddyfile` | How the personal cloud serves both sites |
| `deploy/deploy.sh` | Publishes to the personal cloud |
| `deploy/dns.py` | Points the domain's records at the personal cloud |

## Publishing

```bash
deploy/deploy.sh            # both sites
deploy/deploy.sh main-site  # shmuel.tech only
deploy/deploy.sh blog       # blog.shmuel.tech only (builds it with Hugo in Docker)
deploy/deploy.sh dns        # point shmuel.tech, www, blog and the other names at it
```

Publishing goes over Tailscale SSH. The DNS step runs on the old VM, the only address
Namecheap answers, and reads its Namecheap
credentials from the personal secret store. CI only checks that the blog builds.

## Working on the blog

```bash
docker run --rm -it -p 1313:1313 -v "$PWD/services/blog:/src" -w /src ghcr.io/gohugoio/hugo:latest \
  server --bind 0.0.0.0 --buildDrafts
```

Each post is a page bundle at `services/blog/content/post/<slug>/index.md`, with its
pictures beside it.

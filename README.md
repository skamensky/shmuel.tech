# shmuel.tech

The source of [shmuel.tech](https://shmuel.tech) and [blog.shmuel.tech](https://blog.shmuel.tech).
Both are static files that Caddy serves from the personal VM.

| Path | What it is |
| --- | --- |
| `services/main-site/public/` | The homepage, published as it is |
| `services/main-site/desk-src/` | Builds the homepage's 3D desk: `build.py` bakes it in Blender, `pack.py` turns the bake into the files the page loads |
| `services/blog/` | The blog, a Hugo site |
| `deploy/sites.caddy` | The Caddy configuration for both sites |
| `deploy/deploy.sh` | Publishes to the VM |
| `deploy/dns.py` | Points the domain's records at the VM |

## Publishing

```bash
deploy/deploy.sh            # both sites
deploy/deploy.sh main-site  # shmuel.tech only
deploy/deploy.sh blog       # blog.shmuel.tech only (builds it with Hugo in Docker)
deploy/deploy.sh dns        # point shmuel.tech, www and blog at the VM
```

Publishing needs `gcloud` access to the VM. The DNS step reads its Namecheap
credentials from the personal secret store. CI only checks that the blog builds.

## Working on the blog

```bash
docker run --rm -it -p 1313:1313 -v "$PWD/services/blog:/src" -w /src ghcr.io/gohugoio/hugo:latest \
  server --bind 0.0.0.0 --buildDrafts
```

Each post is a page bundle at `services/blog/content/post/<slug>/index.md`, with its
pictures beside it.

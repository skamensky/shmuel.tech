# blog.shmuel.tech

A Hugo site with the beautifulhugo theme (a git submodule under `themes/`).
`deploy/deploy.sh blog` builds it with Hugo in Docker and publishes it. The
repository README shows how to run it locally.

Each post is a page bundle: `content/post/<slug>/index.md` with its pictures beside
it. Posts start as drafts; set `draft: false` to publish one. The RSS feed is
`/index.xml` and the search index is `/index.json`.

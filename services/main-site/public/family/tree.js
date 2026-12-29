"use strict";
// This file is both the page and its worker: loading, decrypting, indexing and
// searching happen in the worker so that gestures and typing never wait.
const norm = (s) =>
  String(s ?? "")
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase();
const bare = (name) =>
  String(name)
    .replace(/\([^)]*\)/g, " ")
    .replace(/,.*$/, "")
    .replace(/^\s*(rabbi|rebbetzin|rav|dr\.?|r['’.])\s+/i, "")
    .trim() || String(name);

if (typeof document === "undefined") worker();
else app();

function worker() {
  let people, ids;

  function walk(start, field, skip = () => false) {
    const seen = new Set(start);
    for (const id of seen)
      for (const n of people[id][field]) if (!skip(n)) seen.add(n);
    return seen;
  }

  function index(db, unlocked) {
    people = db.people;
    for (const p of Object.values(people)) {
      Object.assign(p, { parents: [], kids: [], partners: [], others: [] });
      p.text = norm(
        [p.name, p.years, p.birth, p.death, p.town].filter(Boolean).join(" "),
      );
    }
    const add = (list, id) => list.includes(id) || list.push(id);
    const inverse = {
      aunt: "niece or nephew",
      uncle: "niece or nephew",
      niece: "aunt or uncle",
      nephew: "aunt or uncle",
      grandparent: "grandchild",
      grandchild: "grandparent",
    };
    for (let [a, b, kind] of db.links) {
      if (!Object.hasOwn(people, a) || !Object.hasOwn(people, b)) continue;
      if (kind === "child") [a, b, kind] = [b, a, "parent"];
      if (kind === "parent") {
        add(people[a].kids, b);
        add(people[b].parents, a);
      } else {
        const field = /spouse|partner/.test(kind) ? "partners" : "others";
        people[b][field].push([a, kind]);
        people[a][field].push([b, inverse[kind] || kind]);
      }
    }

    // Every person gets one colour group: 0 our family, 1-2 the father's
    // parents, 3-4 the mother's parents. In-laws follow whoever links them.
    const branches = db.branches.filter((id) => Object.hasOwn(people, id));
    const mark = (set, g) => {
      for (const id of set) people[id].g ??= g;
    };
    const taken = (id) => people[id].g !== undefined;
    if (branches.length > 1)
      mark(
        walk(
          people[branches[0]].kids.filter((k) =>
            people[branches[1]].kids.includes(k),
          ),
          "kids",
        ),
        0,
      );
    mark([db.root], 0);
    branches.forEach((id, i) => mark([id], 1 + i * 2));
    const lines = branches.map((id) =>
      people[id].parents
        .map((gp) => [gp, walk([gp], "parents")])
        .sort((a, b) => b[1].size - a[1].size)
        .slice(0, 2),
    );
    branches.forEach((id, i) => {
      people[id].parents.sort(
        (a, b) =>
          lines[i].findIndex((l) => l[0] === a) -
          lines[i].findIndex((l) => l[0] === b),
      );
      lines[i].forEach(([gp], j) => mark([gp], 1 + i * 2 + j));
    });
    branches.forEach((id, i) => {
      mark(walk([id], "kids", taken), 1 + i * 2);
      lines[i].forEach(([, up], j) =>
        mark(walk(up, "kids", taken), 1 + i * 2 + j),
      );
    });
    const near = (id) => [
      ...people[id].parents.map((n) => [n, "parent"]),
      ...people[id].kids.map((n) => [n, "child"]),
      ...people[id].partners,
      ...people[id].others,
    ];
    const queue = Object.keys(people).filter(taken);
    for (const id of queue)
      for (const [n] of near(id))
        if (!taken(n)) {
          people[n].g = people[id].g;
          queue.push(n);
        }

    // Shortest route from the root, shown as "how they are connected".
    const reached = new Set([db.root]);
    for (const id of reached)
      for (const [n, kind] of near(id))
        if (!reached.has(n)) {
          reached.add(n);
          people[n].via = [id, kind];
        }

    const surname = (id) => bare(people[id].name).split(/\s+/).pop();
    const filters = branches.map((branch, i) => ({
      label: ["Father’s side", "Mother’s side"][i] || people[branch].name,
      groups: [1 + i * 2, 2 + i * 2],
      branch,
    }));
    branches.forEach((branch, i) =>
      lines[i].forEach(([gp, up], j) => {
        if (up.size > 1)
          filters.push({
            label: surname(people[gp].parents[0]),
            groups: [1 + i * 2 + j],
            branch,
            gp,
          });
      }),
    );
    const collator = new Intl.Collator();
    ids = Object.keys(people).sort((a, b) =>
      collator.compare(people[a].name, people[b].name),
    );
    postMessage({
      type: "data",
      db: { people, ids, root: db.root, branches, filters, unlocked },
    });
  }

  function find({ n, q, groups }) {
    q = norm(q).trim();
    const words = q.split(/\s+/);
    const score = (id) => {
      const name = norm(people[id].name);
      return name.startsWith(q)
        ? 0
        : name.includes(" " + q)
          ? 1
          : name.includes(q)
            ? 2
            : 3;
    };
    const hits = ids
      .filter(
        (id) =>
          (!groups || groups.includes(people[id].g)) &&
          words.every((w) => people[id].text.includes(w)),
      )
      .map((id) => [id, q ? score(id) : 0])
      .sort((a, b) => a[1] - b[1])
      .map((h) => h[0]);
    postMessage({ type: "hits", n, ids: hits });
  }

  async function get(file) {
    const r = await fetch(file, { cache: "no-store" });
    if (!r.ok) throw Error(r.status);
    return r;
  }

  async function decrypt(key) {
    const raw = Uint8Array.from(
      atob(key.replaceAll("-", "+").replaceAll("_", "/")),
      (c) => c.charCodeAt(0),
    );
    const buf = new Uint8Array(await (await get("family.bin")).arrayBuffer());
    const k = await crypto.subtle.importKey("raw", raw, "AES-GCM", false, [
      "decrypt",
    ]);
    const plain = await crypto.subtle.decrypt(
      { name: "AES-GCM", iv: buf.slice(0, 12) },
      k,
      buf.slice(12),
    );
    return JSON.parse(new TextDecoder().decode(plain));
  }

  async function load(key) {
    const secret = key && decrypt(key);
    if (secret) secret.catch(() => {});
    let open;
    try {
      open = await (await get("public.json")).json();
      index(open, false);
    } catch {
      if (!key)
        return postMessage({
          type: "error",
          text: "The tree is unavailable. Please try again later.",
        });
    }
    if (!key) return;
    try {
      const db = await secret;
      for (const [id, p] of Object.entries(db.people)) {
        const known =
          open && Object.hasOwn(open.people, id) ? open.people[id] : {};
        for (const f of ["birth", "death", "years", "geni"])
          if (known[f]) p[f] = known[f];
      }
      index(db, true);
    } catch {
      postMessage({
        type: "error",
        text: open
          ? "This private link could not be opened. Showing the public tree."
          : "The tree is unavailable. Reopen the original link.",
      });
    }
  }

  onmessage = ({ data }) => (data.load ? load(data.key) : find(data));
}

function app() {
  const $ = (id) => document.getElementById(id);
  const esc = (s) =>
    String(s ?? "").replace(/[<>&"']/g, (c) => "&#" + c.charCodeAt() + ";");
  const plural = (n, one, many = one + "s") =>
    n.toLocaleString() + " " + (n === 1 ? one : many);
  const stage = $("stage"),
    canvas = $("canvas"),
    sheet = $("sheet"),
    search = $("search"),
    directory = $("directory");
  const CARD = 150,
    GAP = 34,
    RISE = 84,
    BUS = 46;
  const TONES = ["", "a", "c", "b", "d"];
  const jobs = new Worker(document.currentScript.src);
  const hashKey = () =>
    new URLSearchParams(location.hash.slice(1)).get("k") || "";
  const key = hashKey();

  let db, P; // the current edition and its people
  // Route: p focused person, as child|parent, fam which family, side filter,
  // view, sheet the person whose details are open, n history steps to close it.
  let R;
  let navigated = false,
    drawn = "",
    timer;
  const opened = new Map(); // ancestors the visitor opened or closed
  let x = 0,
    y = 0,
    z = 1,
    box,
    upper,
    home;

  function message(text, ms = 2400) {
    clearTimeout(timer);
    $("notice").textContent = text;
    $("notice").hidden = false;
    if (ms) timer = setTimeout(() => ($("notice").hidden = true), ms);
  }

  /* People */
  const has = (id) => typeof id === "string" && Object.hasOwn(P, id);
  const tone = (id) => "tone " + (TONES[P[id].g] ?? "n");
  const name = (id) => "<bdi>" + esc(P[id].name) + "</bdi>";
  const given = (id) => bare(P[id].name).split(/\s+/)[0];
  const famKey = (id) => [...P[id].parents].sort().join("+");
  function avatar(id) {
    const letters = bare(P[id].name)
      .split(/\s+/)
      .map((w) => w.match(/\p{L}/u)?.[0])
      .filter(Boolean);
    const text =
      letters.length > 1 ? letters[0] + letters.at(-1) : letters[0] || "?";
    return (
      '<span class="avatar ' +
      tone(id) +
      '" aria-hidden="true">' +
      esc(text.toUpperCase()) +
      "</span>"
    );
  }
  function families(id) {
    const map = new Map();
    for (const k of P[id].kids) {
      const f = famKey(k);
      if (!map.has(f)) map.set(f, []);
      map.get(f).push(k);
    }
    return map;
  }
  const bornIn = (id) => +(String(P[id].birth ?? "").match(/\d{4}/)?.[0] || 0);
  const byAge = (list) =>
    list.every(bornIn) ? [...list].sort((a, b) => bornIn(a) - bornIn(b)) : list;
  function siblings(id) {
    const full = [],
      half = [],
      unsure = [];
    const mine = famKey(id);
    for (const n of new Set(P[id].parents.flatMap((a) => P[a].kids))) {
      if (n === id) continue;
      if (famKey(n) === mine) full.push(n);
      else if (P[n].parents.length > 1 && P[id].parents.length > 1)
        half.push(n);
      else unsure.push(n);
    }
    return { full: byAge(full), half, unsure };
  }
  function tileNote(id) {
    const p = P[id],
      mate = p.partners.find((m) => !m[1].startsWith("former"));
    return mate
      ? "and " + given(mate[0])
      : p.years ||
          (p.kids.length ? plural(p.kids.length, "child", "children") : "");
  }
  function rowNote(id) {
    const p = P[id],
      facts = [p.years, p.town].filter(Boolean);
    if (p.parents.length)
      facts.push("Child of " + p.parents.map((n) => given(n)).join(" and "));
    else if (p.partners.length)
      facts.push(p.partners[0][1] + " of " + P[p.partners[0][0]].name);
    else if (p.kids.length) facts.push("Parent of " + P[p.kids[0]].name);
    else if (p.others.length)
      facts.push(p.others[0][1] + " of " + P[p.others[0][0]].name);
    const text = facts.join(" · ");
    return text.charAt(0).toUpperCase() + text.slice(1);
  }
  const row = (id, note = rowNote(id)) =>
    '<button class="row" data-id="' +
    esc(id) +
    '">' +
    avatar(id) +
    "<span>" +
    name(id) +
    "<small>" +
    esc(note) +
    "</small></span></button>";

  /* Tree pieces */
  const card = (id) =>
    '<button class="card' +
    (id === R.p ? " selected" : "") +
    '" data-id="' +
    esc(id) +
    '">' +
    avatar(id) +
    name(id) +
    "<small>" +
    esc(P[id].years || "") +
    "</small></button>";
  function tile(id, withKids, note = tileNote(id)) {
    const kids = withKids ? byAge(P[id].kids) : [];
    const names = kids.map(given);
    return (
      '<div class="tile' +
      (id === R.p ? " selected" : "") +
      '"><button class="who" data-id="' +
      esc(id) +
      '">' +
      avatar(id) +
      "<span>" +
      name(id) +
      "<small>" +
      esc(note) +
      "</small></span></button>" +
      (kids.length
        ? '<div class="chips ' +
          tone(id) +
          '">' +
          kids
            .map((k, i) => {
              const twice =
                names.indexOf(names[i]) !== names.lastIndexOf(names[i]);
              const text = twice ? P[k].name : names[i];
              return (
                '<button dir="auto" data-id="' +
                esc(k) +
                '" title="' +
                esc(P[k].name) +
                '"' +
                (text.length > 9 ? ' class="wide"' : "") +
                ">" +
                esc(text) +
                "</button>"
              );
            })
            .join("") +
          "</div>"
        : "") +
      "</div>"
    );
  }
  const group = (cls, cols, head, tiles, foot = "") =>
    '<div class="' +
    cls +
    '"><div class="group-head">' +
    head +
    "</div>" +
    (tiles
      ? '<div class="tiles" style="grid-template-columns:repeat(' +
        cols +
        ',minmax(0,1fr))">' +
        tiles +
        "</div>"
      : "") +
    foot +
    "</div>";

  // The family in the middle: a set of parents and exactly their children.
  function unit() {
    const p = P[R.p];
    let as = R.as || (R.p !== db.root && p.kids.length ? "parent" : "child");
    if (as === "child" && !p.parents.length) as = "parent";
    if (as === "parent" && !p.kids.length)
      as = p.parents.length ? "child" : "alone";
    if (as === "alone")
      return {
        parents: [R.p, ...p.partners.slice(0, 1).map((m) => m[0])],
        kids: [],
        as,
      };
    let fam = famKey(R.p),
      parents = p.parents;
    if (as === "parent") {
      const all = families(R.p);
      fam = all.has(R.fam)
        ? R.fam
        : [...all].sort((a, b) => b[1].length - a[1].length)[0][0];
      parents = P[all.get(fam)[0]].parents;
    }
    const order = (id) => db.branches.indexOf(id) + 1 || 9;
    return {
      parents: [...parents].sort((a, b) => order(a) - order(b)),
      kids: byAge(P[parents[0]].kids.filter((k) => famKey(k) === fam)),
      fam,
      as,
    };
  }

  function isOpen(id, depth) {
    if (opened.has(id)) return opened.get(id);
    const f = db.filters[R.side];
    if (!f) return depth < 2;
    if (depth === 0) return id === f.branch;
    if (depth === 1) return !f.gp || id === f.gp;
    return depth === 2 && !!f.gp;
  }

  // An ancestor with everything above them. Blocks take disjoint horizontal
  // ranges and wires stay inside their block, so nothing can cross.
  function block(id, side, depth, path) {
    const p = P[id],
      items = [],
      wires = [],
      toggles = [];
    const ups = p.parents.filter((n) => !path.has(n));
    const open = ups.length > 0 && isOpen(id, depth);
    let trayW = 0,
      sibs;
    if (open) {
      sibs = siblings(id);
      sibs.rest = sibs.half.length + sibs.unsure.length;
      if (sibs.full.length || sibs.rest)
        trayW = sibs.full.length > 3 ? 336 : 178;
    }
    const next = new Set(path).add(id);
    const blocks = open
      ? ups.map((n, i) =>
          block(n, ups.length === 1 ? side : i ? "R" : "L", depth + 1, next),
        )
      : [];
    const rowW = CARD + (trayW ? trayW + GAP : 0);
    const upW = blocks.reduce((s, b) => s + b.w + GAP, -GAP);
    const w = Math.max(rowW, upW);
    const cardX = side === "L" ? w - CARD : 0;
    const cx = cardX + CARD / 2;
    items.push({ level: -depth, x: cardX, w: CARD, id, html: card(id) });
    const downs = [cx];
    if (trayW) {
      const tx = side === "L" ? w - rowW : CARD + GAP;
      const shown = sibs.full.slice(0, 12);
      const more = sibs.full.length - shown.length;
      const link = (text) =>
        '<button class="also" data-id="' + esc(id) + '">' + text + "</button>";
      items.push({
        level: -depth,
        x: tx,
        w: trayW,
        tone: P[id].g,
        html: group(
          "tray " + tone(id),
          trayW > 200 ? 2 : 1,
          sibs.full.length
            ? plural(sibs.full.length, "sibling") + " of " + esc(given(id))
            : "Other relatives",
          shown.map((n) => tile(n)).join(""),
          (more ? link("+ " + more + " more siblings") : "") +
            (sibs.rest
              ? link("+ " + sibs.rest + " through one shared parent")
              : ""),
        ),
      });
      if (sibs.full.length) downs.push(tx + trayW / 2);
    }
    if (ups.length) toggles.push({ id, x: cx, level: -depth, open });
    if (open) {
      let left = side === "L" ? w - upW : 0;
      const from = [];
      for (const b of blocks) {
        const shift = (list) => list.map((i) => ({ ...i, x: i.x + left }));
        items.push(...shift(b.items));
        toggles.push(...shift(b.toggles));
        wires.push(
          ...b.wires.map((v) => ({
            ...v,
            ups: v.ups.map((u) => ({ ...u, x: u.x + left })),
            downs: v.downs.map((d) => d + left),
          })),
        );
        from.push({ x: b.cx + left, item: b.id });
        left += b.w + GAP;
      }
      wires.push({ level: -depth, ups: from, downs });
    }
    return { id, w, cx, items, wires, toggles };
  }

  // Parents run down into one bus at height `bus`, which runs to each child.
  function branchPath(ups, downs, bus) {
    const c = ups.reduce((s, u) => s + u.x, 0) / ups.length;
    let d = "";
    for (const u of ups) {
      const dx = c - u.x,
        r = Math.min(16, Math.abs(dx)),
        s = Math.sign(dx);
      d += `M${u.x} ${u.y}V${bus - r}q0 ${r} ${s * r} ${r}H${c}`;
    }
    for (const t of downs) {
      const dx = t.x - c,
        r = Math.min(16, Math.abs(dx)),
        s = Math.sign(dx);
      d += `M${c} ${bus}H${t.x - s * r}q${s * r} 0 ${s * r} ${r}V${t.y}`;
    }
    return '<path d="' + d + '"/>';
  }
  const leaves = (lx, ly) =>
    `<path fill="#7fb069" d="M${lx - 3} ${ly + 5}q-5-13-24-8 7 13 24 8"/>` +
    `<path fill="#9cc684" d="M${lx + 3} ${ly + 11}q6-13 24-7-8 13-24 7"/>`;

  function render() {
    const u = unit();
    const width = stage.clientWidth;
    const items = [],
      wires = [],
      toggles = [];
    const blocks = u.parents.map((id, i) =>
      block(id, i ? "R" : "L", 0, new Set()),
    );
    const mid = [];
    let left = 0;
    for (const b of blocks) {
      mid.push(left + b.cx);
      left += b.w + GAP;
    }
    const zero = mid.reduce((s, m) => s + m, 0) / mid.length;
    left = -zero;
    for (const b of blocks) {
      for (const i of b.items) items.push({ ...i, x: i.x + left });
      for (const t of b.toggles) toggles.push({ ...t, x: t.x + left });
      for (const v of b.wires)
        wires.push({
          level: v.level,
          ups: v.ups.map((q) => ({ ...q, x: q.x + left })),
          downs: v.downs.map((d) => d + left),
        });
      left += b.w + GAP;
    }
    if (u.kids.length) {
      const n = u.kids.length,
        most = width < 700 ? 2 : width < 1050 ? 4 : 6;
      const cols = Math.min(n, most, n > 6 ? Math.ceil(n / 2) : 6);
      const grand = new Set(u.kids.flatMap((k) => P[k].kids)).size;
      const w = Math.max(
        270,
        cols * (width < 700 ? 165 : 156) + (cols - 1) * 8 + 24,
      );
      const also = u.parents
        .flatMap((id) =>
          [...families(id)]
            .filter(([f]) => f !== u.fam)
            .map(([f, kids]) => {
              const mates = P[kids[0]].parents.filter((m) => m !== id);
              return (
                '<button class="also" data-p="' +
                esc(id) +
                '" data-fam="' +
                esc(f) +
                '">' +
                esc(P[id].name) +
                " also has " +
                plural(kids.length, "child", "children") +
                (mates.length
                  ? " with " + esc(mates.map((m) => P[m].name).join(" and "))
                  : " (other parent not listed)") +
                " ›</button>"
              );
            }),
        )
        .join("");
      items.push({
        level: 1,
        x: -w / 2,
        w,
        tone: 0,
        html: group(
          "panel",
          cols,
          plural(n, "child", "children") +
            (grand
              ? "<span>" +
                plural(grand, "grandchild", "grandchildren") +
                "</span>"
              : ""),
          u.kids.map((k) => tile(k, true)).join(""),
          also,
        ),
      });
      wires.push({
        level: 1,
        ups: mid.map((m, i) => ({ x: m - zero, item: u.parents[i] })),
        downs: [0],
      });
    } else if (P[R.p].others.length) {
      const shown = P[R.p].others.slice(0, 8),
        w = 344;
      items.push({
        level: 1,
        x: -w / 2,
        w,
        tone: P[R.p].g,
        html: group(
          "tray " + tone(R.p),
          2,
          "Also related to " + esc(given(R.p)),
          shown
            .map(([n, kind]) => tile(n, false, kind + " of " + given(R.p)))
            .join(""),
        ),
      });
    }

    canvas.innerHTML =
      "<svg></svg>" +
      items
        .map(
          (i) =>
            '<div class="item" style="left:' +
            i.x +
            "px;width:" +
            i.w +
            'px">' +
            i.html +
            "</div>",
        )
        .join("") +
      toggles
        .map(
          (t) =>
            '<button class="toggle" data-toggle="' +
            esc(t.id) +
            '" aria-expanded="' +
            t.open +
            '" aria-label="' +
            (t.open ? "Hide" : "Show") +
            " parents of " +
            esc(P[t.id].name) +
            '"><i>' +
            (t.open ? "−" : "+") +
            "</i></button>",
        )
        .join("");

    // Read real heights once, then place the rows.
    const els = canvas.querySelectorAll(".item"),
      tall = new Map();
    items.forEach((i, n) => (i.h = els[n].offsetHeight));
    for (const i of items)
      tall.set(i.level, Math.max(tall.get(i.level) || 0, i.h));
    const topOf = new Map([
      [0, 0],
      [1, tall.get(0) + RISE],
    ]);
    for (let l = -1; tall.has(l); l--)
      topOf.set(l, topOf.get(l + 1) - RISE - tall.get(l));
    items.forEach((i, n) => {
      i.y = topOf.get(i.level);
      els[n].style.top = i.y + "px";
    });
    canvas.querySelectorAll(".toggle").forEach((el, n) => {
      el.style.left = toggles[n].x - 20 + "px";
      el.style.top = topOf.get(toggles[n].level) - 38 + "px";
    });

    let wood = "",
      green = "";
    for (const t of toggles)
      if (!t.open) {
        const ty = topOf.get(t.level);
        wood += `<path d="M${t.x} ${ty - 18}V${ty + 4}"/>`;
      }
    for (const v of wires) {
      const top = topOf.get(v.level);
      const ups = v.ups.map((q) => {
        const i = items.find(
          (n) =>
            n.id === q.item &&
            n.level === v.level - 1 &&
            Math.abs(n.x + CARD / 2 - q.x) < 1,
        );
        return { x: q.x, y: i.y + i.h - 4 };
      });
      wood += branchPath(
        ups,
        v.downs.map((d) => ({ x: d, y: top + 4 })),
        top - BUS,
      );
      for (const q of ups) green += leaves(q.x, q.y + 12);
    }
    if (u.as === "alone" && u.parents[1]) {
      const [a, b] = mid.map((m) => m - zero);
      wood += `<path stroke-dasharray="1 13" d="M${a + CARD / 2} 78H${b - CARD / 2}"/>`;
      const kind = P[R.p].partners[0][1];
      canvas.insertAdjacentHTML(
        "beforeend",
        '<div class="tie" style="left:0;top:' +
          (Math.max(
            ...items.filter((i) => i.level === 0 && i.id).map((i) => i.h),
          ) +
            18) +
          'px">' +
          esc(kind.charAt(0).toUpperCase() + kind.slice(1) + "s") +
          "</div>",
      );
    }
    canvas.firstChild.innerHTML =
      '<g fill="none" stroke="#b39577" stroke-width="9" stroke-linecap="round" stroke-linejoin="round">' +
      wood +
      "</g>" +
      green;

    const bounds = (list) => {
      const l = Math.min(...list.map((i) => i.x)),
        t = Math.min(...list.map((i) => i.y));
      return {
        x: l,
        y: t,
        w: Math.max(...list.map((i) => i.x + i.w)) - l,
        h: Math.max(...list.map((i) => i.y + i.h)) - t,
      };
    };
    box = bounds(items);
    upper = bounds(items.filter((i) => i.level <= 0));
    home = {
      w: Math.max(
        mid.length > 1 ? mid.at(-1) - mid[0] + CARD : CARD,
        ...items.filter((i) => i.level === 1).map((i) => i.w),
      ),
      bottom: box.y + box.h,
    };
    $("map").setAttribute(
      "viewBox",
      [box.x - 20, box.y - 20, box.w + 40, box.h + 40].join(" "),
    );
    $("map").innerHTML =
      items
        .map(
          (i) =>
            '<rect class="tone ' +
            (TONES[i.tone ?? P[i.id]?.g] ?? "n") +
            '" x="' +
            i.x +
            '" y="' +
            i.y +
            '" width="' +
            i.w +
            '" height="' +
            i.h +
            '" rx="18"/>',
        )
        .join("") + '<rect id="eye" rx="12"/>';
  }

  /* Camera */
  function move(glide) {
    canvas.classList.toggle("glide", !!glide);
    canvas.style.transform = `translate(${x}px,${y}px) scale(${z})`;
    const eye = $("eye");
    if (!eye) return;
    eye.setAttribute("x", -x / z);
    eye.setAttribute("y", -y / z);
    eye.setAttribute("width", stage.clientWidth / z);
    eye.setAttribute("height", stage.clientHeight / z);
  }
  function zoom(
    f,
    cx = stage.clientWidth / 2,
    cy = stage.clientHeight / 2,
    glide,
  ) {
    const to = Math.max(0.1, Math.min(2.5, z * f));
    x = cx + ((x - cx) * to) / z;
    y = cy + ((y - cy) * to) / z;
    z = to;
    move(glide);
  }
  function fit(area, least, glide) {
    const w = stage.clientWidth,
      h = stage.clientHeight,
      top = 72,
      room = h - top - 80;
    z = Math.max(least, Math.min(1, (w - 24) / area.w, room / (area.h + 24)));
    x = w / 2 - (area.x + area.w / 2) * z;
    y = top + room / 2 - (area.y + area.h / 2) * z;
    move(glide);
  }
  function reveal(el, glide) {
    const r = el.getBoundingClientRect(),
      s = stage.getBoundingClientRect();
    const nudge = (lo, hi, min, max) =>
      lo < min || hi - lo > max - min ? min - lo : hi > max ? max - hi : 0;
    const dx = nudge(r.left, r.right, s.left + 10, s.right - 10),
      dy = nudge(r.top, r.bottom, s.top + 72, s.bottom - 84);
    if (!dx && !dy) return;
    x += dx;
    y += dy;
    move(glide);
  }
  function frame() {
    if (db.filters[R.side]) return fit(upper, 0.5);
    const w = stage.clientWidth,
      h = stage.clientHeight;
    z = Math.max(0.6, Math.min(1, (w - 14) / home.w));
    x = w / 2;
    y =
      w < 700
        ? 104
        : Math.max(104, Math.min(h * 0.42, h - 24 - home.bottom * z));
    move();
    const el = canvas.querySelector(".selected");
    if (el && R.p !== db.root) reveal(el);
  }

  /* List: rows are added as they scroll into reach. */
  let hits = [],
    shown = 0,
    asked = 0;
  function moreRows() {
    const grid = directory.querySelector(".grid");
    if (!grid || shown >= hits.length) return;
    grid.insertAdjacentHTML(
      "beforeend",
      hits
        .slice(shown, (shown += 60))
        .map((id) => row(id))
        .join(""),
    );
  }
  directory.onscroll = () => {
    if (
      directory.scrollTop + directory.clientHeight * 2.5 >
      directory.scrollHeight
    )
      moreRows();
  };
  function showHits(list) {
    hits = list;
    shown = 0;
    directory.innerHTML =
      "<h2>" +
      plural(hits.length, "person", "people") +
      '</h2><div class="grid"></div>' +
      (hits.length
        ? ""
        : "<p>Nobody found. Try another spelling, or choose Everyone.</p>");
    directory.scrollTop = 0;
    moreRows();
  }
  function list() {
    const n = ++asked,
      filter = db.filters[R.side];
    if (!search.value.trim() && !filter) showHits(db.ids);
    else
      jobs.postMessage({ n, q: search.value, groups: filter && filter.groups });
  }

  /* Details */
  function geniUrl(id) {
    try {
      const u = new URL(P[id].geni);
      if (
        u.protocol === "https:" &&
        (u.hostname === "geni.com" || u.hostname.endsWith(".geni.com"))
      )
        return u.href;
    } catch {}
    return "";
  }
  function details(id) {
    const p = P[id],
      geni = geniUrl(id),
      sibs = siblings(id);
    const section = (title, rows) =>
      rows.length
        ? "<h2>" +
          esc(title) +
          (rows.length > 1 ? " <span>" + rows.length + "</span>" : "") +
          "</h2>" +
          rows.join("")
        : "";
    const plain = (ids) => ids.map((n) => row(n));
    const facts = [
      ["Born", p.birth],
      ["Died", p.death],
    ].filter((f) => f[1]);
    const both = p.parents.length && p.kids.length;
    const mates = new Map();
    for (const [n, kind] of p.partners) mates.set(n, kind);
    let html =
      '<button class="close" aria-label="Close">×</button>' +
      avatar(id) +
      '<h1 id="person" tabindex="-1" dir="auto">' +
      esc(p.name) +
      "</h1><p>" +
      esc([p.years, p.town].filter(Boolean).join(" · ")) +
      "</p>" +
      (facts.length
        ? "<dl>" +
          facts
            .map(([k, v]) => "<dt>" + k + "</dt><dd>" + esc(v) + "</dd>")
            .join("") +
          "</dl>"
        : "") +
      (geni
        ? '<a class="geni" target="_blank" rel="noopener noreferrer" href="' +
          esc(geni) +
          '">View Geni profile <span aria-hidden="true">↗</span></a>'
        : "") +
      '<div class="actions">' +
      (both
        ? '<button class="primary" data-show="child">With parents</button><button class="primary" data-show="parent">With children</button>'
        : '<button class="primary" data-show="">Show on tree</button>') +
      '<button id="send">Share</button></div>' +
      section("Parents", plain(p.parents)) +
      section(
        "Partners",
        [...mates].map(([n, kind]) =>
          row(
            n,
            [kind.charAt(0).toUpperCase() + kind.slice(1), P[n].years]
              .filter(Boolean)
              .join(" · "),
          ),
        ),
      ) +
      section("Children", plain(byAge(p.kids))) +
      section("Siblings", plain(sibs.full)) +
      section("Half-siblings", plain(sibs.half)) +
      section("Share one listed parent", plain(sibs.unsure)) +
      section(
        "Other relatives",
        p.others.map(([n, kind]) =>
          row(
            n,
            kind.charAt(0).toUpperCase() + kind.slice(1) + " of " + p.name,
          ),
        ),
      );
    if (p.via) {
      const path = [];
      for (let cur = id; P[cur].via; cur = P[cur].via[0]) {
        const [from, kind] = P[cur].via;
        path.unshift(
          row(
            cur,
            kind.charAt(0).toUpperCase() +
              kind.slice(1) +
              " of " +
              P[from].name,
          ),
        );
      }
      html +=
        "<details><summary>How they connect to " +
        esc(P[db.root].name) +
        "</summary>" +
        row(db.root, "Start here") +
        path.join("") +
        "</details>";
    }
    sheet.innerHTML =
      html +
      "<p><small>" +
      (db.unlocked ? "Private family edition" : "Public family tree") +
      "</small></p>";
    if (!sheet.open) sheet.showModal();
    sheet.scrollTop = 0;
    $("person").focus({ preventScroll: true });
  }
  function closeSheet() {
    sheet.close();
    if (R.n) history.go(-R.n);
    else go({ sheet: null });
  }

  /* Navigation */
  const link = (id, k) =>
    "#" + new URLSearchParams({ p: id, ...(k ? { k } : {}) });
  function parse() {
    const p = new URLSearchParams(location.hash.slice(1)).get("p");
    return {
      p: has(p) ? p : db.root,
      view: "tree",
      side: -1,
      sheet: null,
      n: 0,
    };
  }
  function go(change) {
    navigated = true;
    R = { ...R, ...change };
    history.pushState(R, "", link(R.sheet || R.p, key));
    apply();
  }
  const show = (p, as, fam) =>
    go({ p, as, fam, side: -1, view: "tree", sheet: null, n: 0 });
  function apply() {
    if (!has(R.p)) R.p = db.root;
    if (!R.sheet && sheet.open) sheet.close();
    const onList = R.view === "list";
    $("tree").setAttribute("aria-pressed", !onList);
    $("list").setAttribute("aria-pressed", onList);
    for (const b of $("filters").children)
      b.setAttribute("aria-pressed", +b.dataset.side === R.side);
    const wasList = !directory.hidden;
    directory.hidden = !onList;
    for (const id of ["stage", "tools", "center"]) $(id).hidden = onList;
    $("map").style.visibility = onList ? "hidden" : "";
    if (onList) {
      const want = "list" + R.side + search.value;
      if (!wasList || directory.dataset.want !== want) {
        directory.dataset.want = want;
        list();
      }
    } else {
      search.value = "";
      const want = JSON.stringify([R.p, R.as, R.fam, R.side]);
      if (want !== drawn) {
        drawn = want;
        opened.clear();
        render();
        frame();
      }
    }
    if (R.sheet && has(R.sheet)) details(R.sheet);
  }
  async function share(id) {
    if (
      db.unlocked &&
      !confirm(
        "Anyone with this link can read the full family tree. Share only with trusted relatives.",
      )
    )
      return;
    const url =
      location.origin + location.pathname + link(id, db.unlocked ? key : "");
    try {
      if (navigator.share)
        await navigator.share({ title: "The Kamensky Family", url });
      else {
        await navigator.clipboard.writeText(url);
        if (sheet.open) $("send").textContent = "Link copied";
        else message("Link copied");
      }
    } catch (e) {
      if (e.name !== "AbortError") prompt("Copy this link", url);
    }
  }
  window.onpopstate = (e) => {
    if (hashKey() !== key) return location.reload();
    if (!db) return;
    R = e.state || parse();
    apply();
  };

  /* Gestures */
  const pointers = new Map();
  let moved = false;
  const at = (e) => {
    const r = stage.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };
  function grip() {
    const [a, b] = pointers.values();
    return b
      ? {
          x: (a.x + b.x) / 2,
          y: (a.y + b.y) / 2,
          d: Math.hypot(a.x - b.x, a.y - b.y),
        }
      : { ...a, d: 0 };
  }
  stage.onpointerdown = (e) => {
    if (e.button || pointers.size > 1) return;
    if (!pointers.size) moved = false;
    pointers.set(e.pointerId, at(e));
    e.target.setPointerCapture(e.pointerId);
  };
  stage.onpointermove = (e) => {
    if (!pointers.has(e.pointerId) || !db) return;
    const a = grip(),
      next = at(e);
    if (
      !moved &&
      pointers.size === 1 &&
      Math.hypot(next.x - a.x, next.y - a.y) < 7
    )
      return;
    moved = true;
    pointers.set(e.pointerId, next);
    const b = grip();
    if (a.d && b.d) zoom(b.d / a.d, a.x, a.y);
    x += b.x - a.x;
    y += b.y - a.y;
    move();
  };
  stage.onpointerup =
    stage.onpointercancel =
    stage.onlostpointercapture =
      (e) => pointers.delete(e.pointerId);
  stage.onwheel = (e) => {
    e.preventDefault();
    if (!db) return;
    const p = at(e),
      step = e.deltaY * (e.deltaMode ? 16 : 1) * (e.ctrlKey ? 4 : 1);
    zoom(Math.exp(-Math.max(-240, Math.min(240, step)) * 0.002), p.x, p.y);
  };
  stage.onscroll = () => (stage.scrollTop = stage.scrollLeft = 0);
  stage.addEventListener("focusin", (e) => {
    if (e.target !== stage && e.target.matches(":focus-visible")) {
      stage.scrollTop = stage.scrollLeft = 0;
      reveal(e.target);
    }
  });
  $("map").onclick = (e) => {
    const m = $("map").getScreenCTM().inverse(),
      p = new DOMPoint(e.clientX, e.clientY).matrixTransform(m);
    x = stage.clientWidth / 2 - p.x * z;
    y = stage.clientHeight / 2 - p.y * z;
    move(true);
  };

  function toggle(id, el) {
    const before = el.getBoundingClientRect();
    opened.set(id, el.getAttribute("aria-expanded") !== "true");
    render();
    move();
    const same = [...canvas.querySelectorAll(".toggle")].filter(
      (b) => b.dataset.toggle === id,
    );
    const far = (b) => {
      const r = b.getBoundingClientRect();
      return Math.hypot(r.left - before.left, r.top - before.top);
    };
    const now = same.sort((a, b) => far(a) - far(b))[0];
    if (!now) return;
    const after = now.getBoundingClientRect();
    x += before.left - after.left;
    y += before.top - after.top;
    move();
    now.focus({ preventScroll: true, focusVisible: false });
  }

  document.addEventListener("click", (e) => {
    if (!db) return;
    if (e.target === sheet) {
      const r = sheet.getBoundingClientRect();
      if (
        e.clientX < r.left ||
        e.clientX > r.right ||
        e.clientY < r.top ||
        e.clientY > r.bottom
      )
        closeSheet();
      return;
    }
    const b = e.target.closest("button");
    if (!b || (stage.contains(b) && moved && e.detail)) return;
    const d = b.dataset;
    if (d.id) {
      if (d.id !== R.sheet) go({ sheet: d.id, n: (R.sheet ? R.n : 0) + 1 });
    } else if (d.toggle) toggle(d.toggle, b);
    else if (d.p) show(d.p, "parent", d.fam);
    else if (d.show !== undefined) show(R.sheet, d.show || undefined);
    else if (d.side !== undefined) {
      const side = +d.side;
      b.scrollIntoView({ block: "nearest", inline: "center" });
      if (R.view === "list") go({ side });
      else {
        go({ p: db.root, as: undefined, fam: undefined, side });
      }
    } else if (b.className === "close") closeSheet();
    else if (b.id === "send") share(R.sheet);
    else if (b.id === "share") share(R.p);
    else if (b.id === "home" || b.id === "center") {
      drawn = "";
      show(db.root);
    } else if (b.id === "tree") {
      if (R.view !== "tree")
        go({
          view: "tree",
          ...(R.side < 0 ? {} : { p: db.root, as: undefined }),
        });
    } else if (b.id === "list") {
      if (R.view !== "list") go({ view: "list" });
    } else if (b.id === "fit") fit(box, 0.1, true);
    else if (b.id === "plus") zoom(1.35, undefined, undefined, true);
    else if (b.id === "minus") zoom(1 / 1.35, undefined, undefined, true);
  });
  sheet.addEventListener("cancel", (e) => {
    e.preventDefault();
    closeSheet();
  });
  search.oninput = () => {
    $("notice").hidden = true;
    if (!db) return;
    if (R.view !== "list") go({ view: "list" });
    else apply();
  };
  search.onkeydown = (e) => {
    if (!db) return;
    if (e.key === "Escape" && R.view === "list") go({ view: "tree" });
    if (e.key === "Enter") search.blur();
  };
  let lastWidth = innerWidth;
  window.onresize = () => {
    if (!db || innerWidth === lastWidth) return;
    lastWidth = innerWidth;
    drawn = "";
    if (R.view === "tree") {
      drawn = JSON.stringify([R.p, R.as, R.fam, R.side]);
      render();
      frame();
    }
  };

  jobs.onmessage = ({ data }) => {
    if (data.type === "error") return message(data.text, db ? 7000 : 0);
    if (data.type === "hits") {
      if (data.n === asked) showHits(data.ids);
      return;
    }
    db = data.db;
    P = db.people;
    $("filters").innerHTML =
      '<button class="tone" data-side="-1">Everyone</button>' +
      db.filters
        .map(
          (f, i) =>
            '<button class="tone ' +
            TONES[f.groups[0]] +
            '" data-side="' +
            i +
            '">' +
            esc(f.label) +
            "</button>",
        )
        .join("");
    if (db.unlocked) {
      search.placeholder = "Find a name, year or town";
      search.setAttribute("aria-label", search.placeholder);
    }
    R = navigated ? R : history.state?.p ? history.state : parse();
    drawn = "";
    directory.dataset.want = "";
    if (!navigated && search.value) R = { ...R, view: "list" };
    apply();
    message(
      key && !db.unlocked
        ? "Opening the private edition…"
        : plural(db.ids.length, "person", "people") + " · Drag or tap a name",
    );
  };
  jobs.onerror = () =>
    message("The tree is unavailable. Please reload the page.", 0);
  jobs.postMessage({ load: true, key });
}

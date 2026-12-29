"use strict";
const $ = (id) => document.getElementById(id),
  esc = (s) =>
    String(s ?? "").replace(/[<>&"']/g, (c) => "&#" + c.charCodeAt() + ";");
const norm = (s) => s.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase();
const canvas = $("canvas"),
  stage = $("stage"),
  sheet = $("sheet"),
  search = $("search");
let db,
  people,
  ids,
  root,
  focus,
  branch = "",
  key = "",
  view = "tree",
  scope,
  timer,
  showAll = false;
let x = 0,
  y = 0,
  z = 1,
  box,
  anchor;
const message = (s, ms = 3300) => {
  clearTimeout(timer);
  $("notice").textContent = s;
  $("notice").hidden = false;
  if (ms) timer = setTimeout(() => ($("notice").hidden = true), ms);
};
function relatives(id, kind) {
  return people[id].links
    .filter((a) => !kind || a[1] === kind)
    .map((a) => a[0]);
}
function walk(id, kind) {
  const queue = [id],
    seen = new Set(queue);
  for (const n of queue)
    for (const k of relatives(n, kind))
      if (!seen.has(k)) {
        queue.push(k);
        seen.add(k);
      }
  return queue;
}
const initials = (id) =>
  people[id].name
    .split(/\s+/)
    .map((s) => s.match(/\p{L}/u)?.[0])
    .filter(Boolean)
    .slice(0, 2)
    .join("")
    .toUpperCase();
const avatar = (id) =>
  '<span class="avatar ' +
  people[id].color +
  '">' +
  esc(initials(id)) +
  "</span>";
function row(id, sub) {
  const p = people[id];
  return (
    '<button class="row" data-id="' +
    id +
    '">' +
    avatar(id) +
    "<span><bdi>" +
    esc(p.name) +
    "</bdi><small>" +
    esc(
      sub ||
        [p.years, p.town].filter(Boolean).join(" · ") ||
        p.links.length + " connections",
    ) +
    "</small></span></button>"
  );
}
function card(id) {
  const p = people[id];
  return (
    avatar(id) +
    "<bdi>" +
    esc(p.name) +
    "</bdi><small>" +
    esc(
      p.years ||
        (id === focus
          ? "Selected"
          : relatives(id, "child").length + " children"),
    ) +
    "</small>"
  );
}
function transform() {
  canvas.style.transform =
    "translate(" + x + "px," + y + "px) scale(" + z + ")";
}
function zoom(f, cx = stage.clientWidth / 2, cy = stage.clientHeight / 2) {
  const scale = Math.max(0.005, Math.min(2.8, z * f));
  x = cx + ((x - cx) * scale) / z;
  y = cy + ((y - cy) * scale) / z;
  z = scale;
  transform();
}
function center() {
  const w = stage.clientWidth,
    h = stage.clientHeight;
  z = showAll
    ? Math.min(1, (w - 28) / box.w, (h - 148) / box.h)
    : Math.min(1.05, (w - 18) / 386, Math.max(0.6, (h - 146) / 546));
  x = w / 2 - (showAll ? box.w / 2 : anchor.x + 87) * z;
  y = h / 2 - (showAll ? box.h / 2 : anchor.y + 78) * z;
  transform();
}
function render() {
  let rows = [],
    edges = [],
    placed = new Set();
  function add(id, level, via, kind) {
    if (placed.has(id) || !scope.has(id)) return;
    placed.add(id);
    const item = { id, level };
    if (via) edges.push([via, item, kind]);
    rows.push(item);
    return item;
  }
  anchor = add(focus, 0);
  if (showAll) {
    for (const id of [focus, ...scope]) {
      if (id !== focus && placed.has(id)) continue;
      const start = id === focus ? 0 : rows.length;
      if (id !== focus) add(id, Math.max(...rows.map((n) => n.level)) + 2);
      for (let i = start; i < rows.length; i++) {
        const item = rows[i];
        for (const [n, kind] of people[item.id].links)
          add(n, item.level + 1, item, kind);
      }
    }
  } else {
    for (const item of rows) {
      for (const [n, kind] of people[item.id].links) {
        if (kind === "parent" && item.level <= 0 && item.level > -4)
          add(n, item.level - 1, item, kind);
        else if (kind === "child" && item.level >= 0 && item.level < 2)
          add(n, item.level + 1, item, kind);
      }
    }
    for (const [n, kind] of people[focus].links)
      if (
        !relatives(focus, "parent").length &&
        !relatives(focus, "child").length
      )
        add(n, 0, anchor, kind);
  }
  const levels = new Map();
  for (const n of rows) {
    if (!levels.has(n.level)) levels.set(n.level, []);
    levels.get(n.level).push(n);
  }
  let min = Math.min(...levels.keys()),
    max = Math.max(...levels.keys());
  box = {
    w: Math.max(...[...levels.values()].map((g) => g.length)) * 202,
    h: (max - min) * 218 + 156,
  };
  for (const [level, group] of levels) {
    group.forEach((n, i) => {
      n.x = box.w / 2 + (i - (group.length - 1) / 2) * 202 - 87;
      n.y = (level - min) * 218;
    });
  }
  const wires = edges
    .map(([a, b, kind]) => {
      const sx = a.x + 87,
        tx = b.x + 87,
        sy = a.y + 78,
        ty = b.y + 78,
        mid = (sy + ty) / 2;
      return (
        '<path d="M' +
        sx +
        " " +
        sy +
        (sy === ty
          ? " H" + tx
          : " C" +
            sx +
            " " +
            mid +
            " " +
            tx +
            " " +
            mid +
            " " +
            tx +
            " " +
            ty) +
        '" ' +
        (!["parent", "child"].includes(kind) ? 'stroke-dasharray="4 9"' : "") +
        "/>"
      );
    })
    .join("");
  canvas.innerHTML =
    '<svg aria-hidden="true"><g fill="none" stroke="#b89d83" stroke-width="5" stroke-linecap="round" stroke-linejoin="round">' +
    wires +
    "</g></svg>" +
    rows
      .map(
        (n) =>
          '<button class="card ' +
          (n.id === focus ? "selected" : "") +
          '" data-id="' +
          n.id +
          '" style="left:' +
          n.x +
          "px;top:" +
          n.y +
          'px">' +
          card(n.id) +
          "</button>",
      )
      .join("");
  $("fit").textContent = showAll ? "Close up" : "Whole tree";
  center();
}
function list() {
  const q = norm(search.value.trim()),
    words = q.split(/\s+/);
  const hits = ids.filter(
    (id) => scope.has(id) && words.every((w) => people[id].text.includes(w)),
  );
  if (q)
    hits.sort(
      (a, b) =>
        Number(norm(people[b].name).includes(q)) -
        Number(norm(people[a].name).includes(q)),
    );
  $("directory").innerHTML =
    "<h2>" +
    hits.length +
    " " +
    (q ? "results" : "people") +
    '</h2><div class="grid">' +
    hits.map((id) => row(id)).join("") +
    "</div>" +
    (!hits.length ? "<p>Try another spelling or select everyone.</p>" : "");
  $("directory").scrollTop = 0;
  $("notice").hidden = true;
}
function switchView(v) {
  view = v;
  for (const id of ["tree", "list"])
    $(id).setAttribute("aria-pressed", id === v);
  $("directory").hidden = v !== "list";
  for (const id of ["tools", "center", "stage"]) $(id).hidden = v !== "tree";
  if (v === "list") list();
  else {
    search.value = "";
    render();
  }
}
function choose(id, group = "") {
  branch = group;
  scope = new Set(
    group ? [...walk(group, "parent"), ...walk(group, "child")] : ids,
  );
  focus = id;
  showAll = false;
  $("notice").hidden = true;
  for (const b of $("filters").children)
    b.setAttribute("aria-pressed", b.dataset.group === branch);
  if (sheet.open) sheet.close();
  switchView("tree");
  history.replaceState(
    null,
    "",
    "#" + new URLSearchParams({ p: id, ...(key ? { k: key } : {}) }),
  );
}
function details(id) {
  const p = people[id];
  let html =
    '<button class="close" aria-label="Close">×</button>' +
    avatar(id) +
    '<h1 dir="auto">' +
    esc(p.name) +
    "</h1><p>" +
    esc([p.years, p.town].filter(Boolean).join(" · ")) +
    '</p><div class="actions"><button class="primary" id="open">Center on tree</button><button id="send">Share ↗</button></div>';
  const groups = new Map();
  for (const [n, k] of p.links) {
    const label =
      {
        parent: "Parents",
        child: "Children",
        spouse: "Spouse",
        partner: "Partner",
        "former spouse": "Former spouse",
      }[k] || k;
    if (!groups.has(label)) groups.set(label, new Set());
    groups.get(label).add(n);
  }
  const sib = new Set(
    relatives(id, "parent").flatMap((a) => relatives(a, "child")),
  );
  sib.delete(id);
  if (sib.size) groups.set("Siblings & half siblings", sib);
  for (const [label, set] of groups)
    html +=
      "<h2>" +
      esc(label) +
      " · " +
      set.size +
      "</h2>" +
      [...set].map((n) => row(n)).join("");
  if (!groups.size) html += "<p>No other linked people in this edition.</p>";
  if (key && id !== root) {
    const q = [root],
      prev = new Map([[root, null]]);
    for (const k of q) {
      if (k === id) break;
      for (const [n, relation] of people[k].links)
        if (!prev.has(n)) {
          prev.set(n, [k, relation]);
          q.push(n);
        }
    }
    if (prev.has(id)) {
      let path = [],
        cur = id;
      while (cur !== root) {
        const [k, rel] = prev.get(cur);
        path.unshift(row(cur, rel + " of " + people[k].name));
        cur = k;
      }
      html +=
        "<h2>Connection to " +
        esc(people[root].name) +
        "</h2>" +
        row(root, "Start") +
        path.join("");
    }
  }
  html +=
    "<small>" +
    (key
      ? "Private family edition"
      : "Historical edition · Only profiles with a recorded death year are shown.") +
    "</small>";
  sheet.innerHTML = html;
  sheet.querySelector(".close").onclick = () => sheet.close();
  $("open").onclick = () => choose(id);
  $("send").onclick = () => share(id);
  if (!sheet.open) sheet.showModal();
  sheet.scrollTop = 0;
}
async function share(id) {
  if (
    key &&
    !confirm(
      "Anyone with this link can read the full family tree. Share only with trusted relatives.",
    )
  )
    return;
  const url =
    location.origin +
    location.pathname +
    "#" +
    new URLSearchParams({ p: id, ...(key ? { k: key } : {}) });
  try {
    if (navigator.share)
      await navigator.share({ title: "Kamensky Family", url });
    else {
      await navigator.clipboard.writeText(url);
      if (sheet.open) $("send").textContent = "Copied";
      else message("Link copied");
    }
  } catch (e) {
    if (e.name !== "AbortError") prompt("Copy this link", url);
  }
}
let pointers = new Map(),
  moved = false;
function gesture() {
  let [a, b] = pointers.values();
  if (!b) return { ...a, d: 0 };
  return {
    x: (a.x + b.x) / 2,
    y: (a.y + b.y) / 2,
    d: Math.hypot(a.x - b.x, a.y - b.y),
  };
}
stage.onpointerdown = (e) => {
  if (!pointers.size) moved = false;
  const r = stage.getBoundingClientRect();
  pointers.set(e.pointerId, { x: e.clientX - r.left, y: e.clientY - r.top });
  e.target.setPointerCapture(e.pointerId);
};
stage.onpointermove = (e) => {
  if (!pointers.has(e.pointerId)) return;
  const a = gesture(),
    r = stage.getBoundingClientRect(),
    next = { x: e.clientX - r.left, y: e.clientY - r.top };
  if (
    !moved &&
    pointers.size === 1 &&
    Math.hypot(next.x - a.x, next.y - a.y) < 5
  )
    return;
  moved = true;
  pointers.set(e.pointerId, next);
  const b = gesture();
  if (a.d && b.d) zoom(b.d / a.d, a.x, a.y);
  x += b.x - a.x;
  y += b.y - a.y;
  transform();
};
stage.onpointerup = stage.onpointercancel = (e) => pointers.delete(e.pointerId);
stage.onwheel = (e) => {
  e.preventDefault();
  const r = stage.getBoundingClientRect();
  zoom(Math.exp(-e.deltaY * 0.002), e.clientX - r.left, e.clientY - r.top);
};
window.onresize = () => {
  if (focus && view === "tree") center();
};
document.onclick = (e) => {
  const btn = e.target.closest("[data-id]");
  if (btn && (!stage.contains(btn) || !moved || !e.detail))
    details(btn.dataset.id);
  if (e.target === sheet && e.target.getBoundingClientRect().top > e.clientY)
    sheet.close();
};
async function start() {
  const params = new URLSearchParams(location.hash.slice(1));
  key = params.get("k") || "";
  const response = await fetch(key ? "family.bin" : "history.json", {
    cache: "no-store",
  });
  if (key) {
    const buf = new Uint8Array(await response.arrayBuffer());
    const raw = Uint8Array.from(
      atob(key.replaceAll("-", "+").replaceAll("_", "/")),
      (c) => c.charCodeAt(0),
    );
    const k = await crypto.subtle.importKey("raw", raw, "AES-GCM", false, [
      "decrypt",
    ]);
    db = JSON.parse(
      new TextDecoder().decode(
        await crypto.subtle.decrypt(
          { name: "AES-GCM", iv: buf.slice(0, 12) },
          k,
          buf.slice(12),
        ),
      ),
    );
  } else db = await response.json();
  people = db.people;
  root = db.root;
  ids = Object.keys(people).sort((a, b) =>
    people[a].name.localeCompare(people[b].name),
  );
  for (const p of Object.values(people)) {
    p.links = [];
    p.text = norm([p.name, p.years, p.town].join(" "));
    p.color = "";
  }
  for (const [a, b, k] of db.links) {
    people[a].links.push([
      b,
      k === "parent"
        ? "child"
        : ["aunt", "uncle"].includes(k)
          ? "niece/nephew"
          : k,
    ]);
    people[b].links.push([a, k]);
  }
  const groups = [["", "Everyone"]];
  for (const [i, id] of db.branches.entries()) {
    groups.push([
      id,
      key
        ? ["Father’s side", "Mother’s side"][i]
        : people[id].name.split(" ").at(-1),
    ]);
    for (const n of [...walk(id, "parent"), ...walk(id, "child")])
      people[n].color = "abcd"[i % 4];
  }
  people[root].color = "";
  if (!key) {
    search.placeholder = "Find a name or year";
    search.setAttribute("aria-label", search.placeholder);
  }
  $("filters").innerHTML = groups
    .map(([k, n]) => '<button data-group="' + k + '">' + esc(n) + "</button>")
    .join("");
  $("filters").onclick = (e) => {
    const g = e.target.dataset.group;
    if (g === undefined) return;
    const old = view,
      q = search.value;
    choose(g || root, g);
    if (old === "list") {
      search.value = q;
      switchView(old);
    }
  };
  $("tree").onclick = () => switchView("tree");
  $("list").onclick = () => switchView("list");
  $("home").onclick = () => choose(root);
  $("center").onclick = () => {
    showAll = false;
    render();
  };
  $("plus").onclick = () => zoom(1.3);
  $("minus").onclick = () => zoom(1 / 1.3);
  $("fit").onclick = () => {
    showAll = !showAll;
    render();
    if (showAll)
      message(
        scope.size + " people · One connection per person · Pinch to zoom",
      );
  };
  $("share").onclick = () => share(focus);
  search.oninput = () => switchView("list");
  search.onkeydown = (e) => {
    if (e.key === "Escape") switchView("tree");
  };
  const id = params.get("p");
  choose(Object.hasOwn(people, id) ? id : root);
  message(
    (key ? "Private" : "Historical") +
      " · " +
      ids.length.toLocaleString() +
      " people · Tap any name",
  );
}
start().catch(() => message("Tree unavailable. Reopen the original link.", 0));

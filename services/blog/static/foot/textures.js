// A worker that paints the room's procedural textures, so the page never stalls while they are made.
// Asked for {name}, it answers {name, width, height, data}: RGBA rows bottom-up, ready for a DataTexture.

function rng(seed) {
  return () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

// 1-D value noise, smooth and cheap; it wraps every n.
function noise1(n, rand) {
  const v = Float32Array.from({ length: n + 1 }, rand);
  v[n] = v[0];
  return (x) => {
    const i = ((Math.floor(x) % n) + n) % n, f = x - Math.floor(x), s = f * f * (3 - 2 * f);
    return v[i] * (1 - s) + v[i + 1] * s;
  };
}

// 2-D value noise on a wrapping lattice of n × n cells.
function noise2(n, rand) {
  const v = Float32Array.from({ length: n * n }, rand);
  const at = (i, j) => v[(((j % n) + n) % n) * n + (((i % n) + n) % n)];
  return (x, y) => {
    const i = Math.floor(x), j = Math.floor(y), fx = x - i, fy = y - j;
    const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
    const a = at(i, j) + (at(i + 1, j) - at(i, j)) * sx, b = at(i, j + 1) + (at(i + 1, j + 1) - at(i, j + 1)) * sx;
    return a + (b - a) * sy;
  };
}

function pixels(w, h, fn) {
  const d = new Uint8ClampedArray(w * h * 4);
  for (let j = 0; j < h; j++) {
    for (let i = 0; i < w; i++) {
      const k = 4 * ((h - 1 - j) * w + i), c = fn(i, j);
      d[k] = c[0]; d[k + 1] = c[1]; d[k + 2] = c[2]; d[k + 3] = 255;
    }
  }
  return d;
}

function painted(w, h, paint) {
  const c = new OffscreenCanvas(w, h), x = c.getContext("2d");
  paint(x, w, h);
  const src = x.getImageData(0, 0, w, h).data, d = new Uint8ClampedArray(src.length), row = w * 4;
  for (let j = 0; j < h; j++) d.set(src.subarray(j * row, (j + 1) * row), (h - 1 - j) * row);
  return d;
}

// Light oak, the grain along X: fine straight streaks, faint growth rings, scattered pores.
function oak(w, h) {
  const rand = rng(7);
  const streak = noise1(4096, rand), wander = noise1(256, rand), pore = noise1(65536, rand), fine = noise1(8192, rand);
  return pixels(w, h, (i, j) => {
    const u = i / w, v = j / h;
    const bend = 0.006 * (wander(u * 5 + 3) - 0.5) + 0.003 * (wander(u * 19 + 40) - 0.5);
    const ring = 0.5 + 0.5 * Math.sin((v + bend) * 2 * Math.PI * 23 + 2 * wander(v * 17 + 90));
    const s = streak((v + bend) * 1600 + 0.4 * streak(u * 12 + v * 5));
    const f = fine((v + bend) * 5200 + u * 3);
    const p = pore(i * 0.9 + j * 37.1);
    const t = 0.18 * ring ** 4 + 0.45 * s + 0.25 * f - 1.2 * Math.max(p - 0.88, 0);
    return [204 - 40 * t, 176 - 38 * t, 140 - 32 * t];
  });
}

// Smoked-oak floorboards running along V: five boards across a tile, each its own tone, with dark seams.
function floor(w, h) {
  const rand = rng(21);
  const streak = noise1(4096, rand), wander = noise1(256, rand);
  const boards = 5, tone = Array.from({ length: boards * 3 }, () => 0.85 + 0.3 * rand()), ends = Array.from({ length: boards }, () => rand());
  return pixels(w, h, (i, j) => {
    const u = (i / w) * boards, b = Math.floor(u), f = u - b, v = j / h;
    const end = (v + ends[b]) % 1, piece = b * 3 + Math.floor(((v + ends[b]) % 3));
    const seam = f < 0.012 || f > 0.988 || end < 0.004 ? 0.45 : 1;
    const s = streak(f * 160 + b * 977 + 3 * wander(v * 5 + b * 31));
    const t = (0.55 * s + 0.45 * wander(f * 12 + v * 2 + b * 50)) * tone[piece % tone.length];
    const k = seam * tone[piece % tone.length];
    return [(118 - 34 * t) * k, (92 - 28 * t) * k, (70 - 22 * t) * k];
  });
}

// Plaster: a faint, broad mottle, near white (tinted by the material).
function plaster(w, h) {
  const n = noise2(16, rng(5)), m = noise2(64, rng(6));
  return pixels(w, h, (i, j) => {
    const g = 238 + 10 * n((i / w) * 16, (j / h) * 16) + 7 * m((i / w) * 64, (j / h) * 64);
    return [g, g, g];
  });
}

// Sansevieria leaf, base at the bottom: dark green with pale wavy cross-bands and a yellow rim.
function leaf(w, h) {
  const wob = noise1(64, rng(9)), band = noise1(512, rng(10));
  return pixels(w, h, (i, j) => {
    const u = i / w, v = j / h, edge = Math.min(u, 1 - u);
    if (edge < 0.06) return [178, 170, 72];
    const b = band(v * 90 + 2.5 * wob(u * 4 + v * 7)), s = b > 0.58 ? (b - 0.58) * 1.4 : 0;
    const d = 0.75 + 0.25 * wob(u * 9 + v * 40);
    return [(36 + 70 * s) * d, (62 + 80 * s) * d, (34 + 40 * s) * d];
  });
}

// A flat-woven wool rug: off-white field, charcoal and rust bands near the ends, a little fibre noise.
function rug(w, h) {
  const fibre = noise2(256, rng(13)), coarse = noise2(32, rng(14));
  return pixels(w, h, (i, j) => {
    const u = i / w, v = j / h, e = Math.min(v, 1 - v), side = Math.min(u, 1 - u);
    const n = 0.92 + 0.08 * fibre(u * 256, v * 256) + 0.04 * coarse(u * 32, v * 32) - 0.04 * ((i + j) % 3 === 0);
    let c = [226, 218, 202];
    if (side < 0.03 || (e > 0.06 && e < 0.075) || (e > 0.1 && e < 0.105)) c = [58, 54, 50];
    else if (e > 0.08 && e < 0.095) c = [150, 82, 52];
    else if (e < 0.03) c = [205, 196, 178];
    return c.map((x) => x * n);
  });
}

// A code editor: dark theme, file tree, line numbers, syntax-coloured lines.
function screen(w, h) {
  return painted(w, h, (x) => {
    const rand = rng(11);
    x.fillStyle = "#1d2026"; x.fillRect(0, 0, w, h);
    x.fillStyle = "#16181d"; x.fillRect(0, 0, w, 0.05 * h);
    x.fillStyle = "#191c21"; x.fillRect(0, 0.05 * h, 0.2 * w, h);
    ["#ff5f57", "#febc2e", "#28c840"].forEach((col, i) => {
      x.fillStyle = col; x.beginPath(); x.arc(0.018 * w + i * 0.022 * w, 0.025 * h, 0.007 * w, 0, 7); x.fill();
    });
    const line = 0.031 * h;
    for (let r = 0; r < 26; r++) {
      if (r === 6) { x.fillStyle = "#2c313a"; x.fillRect(0, 0.07 * h + r * line - 0.4 * line, 0.2 * w, line); }
      x.fillStyle = r % 5 === 0 ? "#8b93a1" : "#5f6673";
      x.fillRect(0.02 * w + (r % 5 === 0 ? 0 : 0.012 * w), 0.07 * h + r * line - 0.12 * line, (0.05 + 0.07 * rand()) * w, 0.26 * line);
    }
    const ink = ["#c678dd", "#61afef", "#98c379", "#e5c07b", "#abb2bf", "#abb2bf", "#56b6c2", "#d19a66"];
    let indent = 0;
    for (let r = 0; r < 29; r++) {
      const y = 0.075 * h + r * line;
      x.fillStyle = "#4b5260"; x.fillRect(0.215 * w, y - 0.12 * line, 0.012 * w, 0.26 * line);
      if (rand() < 0.12) { indent = Math.max(0, indent - 1); continue; }
      let px = 0.245 * w + indent * 0.025 * w;
      for (let t = 0, n = 1 + Math.floor(rand() * 6); t < n; t++) {
        const tw = (0.012 + 0.05 * rand()) * w;
        x.fillStyle = ink[Math.floor(rand() * ink.length)]; x.fillRect(px, y - 0.12 * line, tw, 0.26 * line);
        px += tw + 0.008 * w;
      }
      if (rand() < 0.25) indent = Math.min(indent + 1, 4);
      if (r === 17) { x.fillStyle = "#e6e6e6"; x.fillRect(px + 0.004 * w, y - 0.32 * line, 0.003 * w, 0.64 * line); }
    }
    x.fillStyle = "#3d7fd9"; x.fillRect(0, 0.975 * h, w, 0.025 * h);
  });
}

// The keyboard well: black keys in staggered rows on aluminium.
function keys(w, h) {
  return painted(w, h, (x) => {
    x.fillStyle = "#b9bbbf"; x.fillRect(0, 0, w, h);
    const pitch = w / 15.2, key = pitch * 0.84;
    const cap = (cx, r, width = key) => { x.beginPath(); x.roundRect(cx * pitch, r * pitch * 0.98, width, key * 0.95, key * 0.12); x.fill(); };
    x.fillStyle = "#1c1d20";
    [[14, 0], [14, 0.6], [13, 0.9], [12, 1.4], [11, 1.9]].forEach(([n, off], r) => { for (let i = 0; i < n; i++) cap(0.3 + off * 0.5 + i, 0.15 + r); });
    cap(4.2, 5.2, 6.2 * pitch);
    [[0.3, 3.7], [10.6, 4.3]].forEach(([s, n]) => { for (let i = 0; i < n; i++) cap(s + i, 5.2); });
  });
}

// An abstract print on warm paper: soft overlapping forms in earth tones and one fine line.
function print(w, h) {
  return painted(w, h, (x) => {
    const rand = rng(31);
    x.fillStyle = "#efe6d6"; x.fillRect(0, 0, w, h);
    const blob = (cx, cy, r, col) => {
      x.fillStyle = col; x.beginPath();
      for (let a = 0; a <= 24; a++) {
        const t = (a / 24) * Math.PI * 2, rr = r * (0.85 + 0.3 * rand());
        x[a ? "lineTo" : "moveTo"](cx + rr * Math.cos(t), cy + rr * Math.sin(t) * 1.1);
      }
      x.fill();
    };
    x.globalAlpha = 0.92;
    blob(0.42 * w, 0.36 * h, 0.24 * w, "#c4693f");
    blob(0.6 * w, 0.62 * h, 0.2 * w, "#3d4a3f");
    blob(0.33 * w, 0.7 * h, 0.12 * w, "#d9a441");
    x.globalAlpha = 1;
    x.strokeStyle = "#2a211b"; x.lineWidth = 0.006 * w; x.beginPath();
    x.moveTo(0.18 * w, 0.84 * h); x.bezierCurveTo(0.4 * w, 0.5 * h, 0.55 * w, 0.95 * h, 0.82 * w, 0.2 * h); x.stroke();
    const grain = x.getImageData(0, 0, w, h);
    for (let k = 0; k < grain.data.length; k += 4) {
      const n = (rand() - 0.5) * 10;
      grain.data[k] += n; grain.data[k + 1] += n; grain.data[k + 2] += n;
    }
    x.putImageData(grain, 0, 0);
  });
}

// Sky through the window: bright, cooler at the top, a soft line of distant trees near the sill.
function sky(w, h) {
  const n = noise1(128, rng(41));
  return pixels(w, h, (i, j) => {
    const v = j / h, u = i / w, tree = 0.13 + 0.07 * n(u * 14) + 0.03 * n(u * 60 + 9);
    if (v > 1 - tree) return [150, 160, 140];
    const t = v ** 1.5;
    return [228 + 22 * t, 236 + 12 * t, 246 - 6 * t];
  });
}

const MAKERS = { oak, floor, plaster, leaf, rug, screen, keys, print, sky };

self.onmessage = ({ data: { name, width, height } }) => {
  const data = MAKERS[name](width, height);
  self.postMessage({ name, width, height, data }, [data.buffer]);
};

// Build the website editions from a resolved Family Desk graph.
// Run with node deploy/family.mjs <private graph file> <private key JSON file>.
import { readFileSync, writeFileSync } from "node:fs";
import { createCipheriv, randomBytes, createHash } from "node:crypto";
const read = (file) => JSON.parse(readFileSync(file));
const { names, links, geni } = read(process.argv[2]);

const dir = new URL("../services/main-site/public/family/", import.meta.url);
const id = (k) => createHash("sha256").update(k).digest("hex").slice(0, 16);
function year(s) {
  const line = s?.split("\n")[0] || "";
  if (/after|before|estimated|between/i.test(line)) return "";
  const y = line.match(/\b(1\d{3}|20[012]\d)\b/)?.[0];
  return y && +y <= new Date().getFullYear()
    ? (/circa/i.test(line) ? "c. " : "") + y
    : "";
}
function edition(full) {
  const people = {};
  for (const [k, name] of Object.entries(names)) {
    const f = geni[k]?.facts || {},
      birth = year(f.Birth),
      death = year(f.Death);
    if (!full && !death) continue;
    people[id(k)] = {
      name,
      years: death
        ? birth
          ? birth + " – " + death
          : "Died " + death
        : birth
          ? "Born " + birth
          : "",
      town: full ? f.Birth?.split("\n")[1] : undefined,
    };
  }
  const edges = links
    .filter((e) => people[id(e.from)] && people[id(e.to)])
    .map((e) => [id(e.from), id(e.to), e.kind]);
  const root = id(full ? "shmuel" : "geni-6000000014476808959");
  if (!people[root]) throw Error("Check edition root");
  const branches = (
    full
      ? ["moshe", "hadassa"]
      : ["geni-6000000014476808959", "feiga-chaya", "geni-6000000006712225101"]
  )
    .map(id)
    .filter((i) => people[i]);
  console.log(
    full ? "Full" : "History",
    Object.keys(people).length,
    edges.length,
  );
  return JSON.stringify({ people, links: edges, root, branches });
}
// The public graph is allowlisted independently of the richer editions.
const full = edition(true);
const graph = JSON.parse(full);
// A Geni date can contain a location, age or cause of death. Publish only dates.
function date(value) {
  const line = value?.split(/[\n(]/)[0].trim() || "";
  return (/\d/.test(line) ||
    /^(January|February|March|April|May|June|July|August|September|October|November|December)$/i.test(
      line,
    )) &&
    /^(?:(?:January|February|March|April|May|June|July|August|September|October|November|December|circa|before|after|estimated|between|and)\b|[0-9, .-])+$/i.test(
      line,
    )
    ? line
    : undefined;
}
for (const [k, name] of Object.entries(names)) {
  const profile = geni[k];
  const person = { name };
  if (
    profile &&
    /^\/people\/[^/?#]+\/\d+$/.test(profile.path) &&
    profile.path.endsWith("/" + profile.id)
  ) {
    person.geni = "https://www.geni.com" + profile.path;
  }
  const f = profile?.facts;
  if (f?.Death?.trim()) {
    person.birth = date(f.Birth);
    person.death = date(f.Death);
    person.years = graph.people[id(k)].years;
  }
  graph.people[id(k)] = person;
}
writeFileSync(new URL("public.json", dir), JSON.stringify(graph));
// Without a key, refresh only the public graph.
if (!process.argv[3]) process.exit(0);
const { key } = read(process.argv[3]);
const iv = randomBytes(12),
  cipher = createCipheriv("aes-256-gcm", Buffer.from(key, "base64url"), iv);
const data = Buffer.concat([
  iv,
  cipher.update(full),
  cipher.final(),
  cipher.getAuthTag(),
]);
writeFileSync(new URL("history.json", dir), edition(false));
writeFileSync(new URL("family.bin", dir), data);

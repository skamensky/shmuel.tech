import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import {
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";

test("public export separates dates from private profile fields", (t) => {
  const root = mkdtempSync(join(tmpdir(), "tree-test-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  mkdirSync(join(root, "deploy"));
  mkdirSync(join(root, "services/main-site/public/family"), {
    recursive: true,
  });
  copyFileSync(
    new URL("family.mjs", import.meta.url),
    join(root, "deploy/family.mjs"),
  );
  const data = {
    names: { shmuel: "Root", parent: "Parent", other: "Other" },
    links: [
      {
        from: "parent",
        kind: "parent",
        to: "shmuel",
        source: "private evidence",
      },
    ],
    geni: {
      shmuel: {
        id: "10",
        path: "/people/Root/10",
        facts: { Birth: "March 15, 1990\nCity", About: "private" },
      },
      parent: {
        id: "11",
        path: "/people/Parent/11",
        facts: {
          Birth: "circa 1920\nCity",
          Death: "May 12, 2001 (81) (cause)\nCity",
        },
      },
      other: {
        id: "12",
        path: "/people/Other/13",
        facts: { Death: "London, England", Birth: "between 1800 and 1805" },
      },
    },
  };
  writeFileSync(join(root, "input"), JSON.stringify(data));
  execFileSync(process.execPath, ["deploy/family.mjs", "input"], { cwd: root });
  const graph = JSON.parse(
    readFileSync(join(root, "services/main-site/public/family/public.json")),
  );
  assert.deepEqual(graph.people[graph.root], {
    name: "Root",
    geni: "https://www.geni.com/people/Root/10",
  });
  const parent = graph.people[graph.links[0][0]];
  assert.equal(parent.birth, "circa 1920");
  assert.equal(parent.death, "May 12, 2001");
  assert.deepEqual(
    Object.values(graph.people).find((p) => p.name === "Other"),
    { name: "Other", birth: "between 1800 and 1805", years: "" },
  );
  assert.doesNotMatch(JSON.stringify(graph), /City|private|cause|London|1990/);
});

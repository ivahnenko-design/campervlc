import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { backup } from "./backup.mjs";

function fakeStore(files, { pageSize = 1, sizes = {} } = {}) {
  const names = Object.keys(files);
  return {
    async list({ cursor }) {
      const from = Number(cursor || 0);
      const to = from + pageSize;
      return {
        blobs: names.slice(from, to).map((n) => ({
          pathname: n,
          size: sizes[n] ?? Buffer.byteLength(files[n] ?? ""),
        })),
        hasMore: to < names.length,
        cursor: String(to),
      };
    },
    async readBuffer(name) {
      return files[name] === null ? null : Buffer.from(files[name]);
    },
  };
}

async function inTemp(fn) {
  const dir = await mkdtemp(path.join(os.tmpdir(), "backup-test-"));
  try {
    return await fn(path.join(dir, "copy"));
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

test("backup: saves every page of the store", () =>
  inTemp(async (dir) => {
    const res = await backup(fakeStore({ "a/1.json": '{"n":1}', "b/2.pdf": "pdf" }), dir);
    assert.equal(res.files, 2);
    assert.deepEqual(res.counts, { a: 1, b: 1 });
    assert.equal(await readFile(path.join(dir, "a/1.json"), "utf8"), '{"n":1}');
    assert.equal(await readFile(path.join(dir, "b/2.pdf"), "utf8"), "pdf");
  }));

test("backup: a missing, cut or broken file fails the whole copy", () =>
  inTemp(async (dir) => {
    await assert.rejects(backup(fakeStore({ "a/1.json": null }), dir), /could not be read/);
    await assert.rejects(backup(fakeStore({ "a/1.pdf": "abc" }, { sizes: { "a/1.pdf": 9 } }), dir), /wrong size/);
    await assert.rejects(backup(fakeStore({ "a/1.json": "{" }), dir), /not valid JSON/);
    await assert.rejects(backup(fakeStore({}), dir), /no files/);
  }));

test("backup: never writes outside its folder", () =>
  inTemp(async (dir) => {
    await assert.rejects(backup(fakeStore({ "../out.txt": "x" }), dir), /outside/);
    await assert.rejects(readFile(path.join(dir, "..", "out.txt")), /ENOENT/);
  }));

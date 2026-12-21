// Копия всех данных сайта из Vercel Blob (брони, договоры, акты, закрытые даты,
// пользователи) в папку вне репозитория. Только читает хранилище.
//
// Запуск: npm run backup
// Ключ берётся из файла ../.blob-token.env (строка BLOB_READ_WRITE_TOKEN=...).
import { mkdir, writeFile, readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

/**
 * Downloads every blob into `dir`. `store` is { list, readBuffer }.
 * Throws when anything is missing, truncated or not readable JSON, so a half
 * copy is never reported as a good one.
 */
export async function backup(store, dir) {
  const root = path.resolve(dir);
  const counts = {};
  const problems = [];
  let files = 0;
  let bytes = 0;
  let cursor;
  await mkdir(root, { recursive: true, mode: 0o700 });
  do {
    const page = await store.list({ cursor, limit: 1000 });
    for (const blob of page.blobs) {
      const target = path.resolve(root, blob.pathname);
      if (!target.startsWith(root + path.sep)) {
        problems.push("a file name points outside the backup folder");
        continue;
      }
      const group = blob.pathname.split("/")[0];
      const body = await store.readBuffer(blob.pathname);
      if (!body) {
        problems.push(`${group}: a file could not be read`);
        continue;
      }
      if (typeof blob.size === "number" && body.length !== blob.size) {
        problems.push(`${group}: a file arrived with the wrong size`);
      }
      if (target.endsWith(".json")) {
        try {
          JSON.parse(body.toString("utf8"));
        } catch {
          problems.push(`${group}: a file is not valid JSON`);
        }
      }
      await mkdir(path.dirname(target), { recursive: true, mode: 0o700 });
      await writeFile(target, body, { mode: 0o600 });
      counts[group] = (counts[group] || 0) + 1;
      files += 1;
      bytes += body.length;
    }
    cursor = page.hasMore ? page.cursor : undefined;
  } while (cursor);
  if (!files) problems.push("the store returned no files");
  if (problems.length) throw new Error(`Backup is NOT complete:\n- ${problems.join("\n- ")}`);
  return { files, bytes, counts };
}

async function main() {
  const tokenFile = path.resolve(repo, "..", ".blob-token.env");
  const text = await readFile(tokenFile, "utf8").catch(() => "");
  const token = text.match(/^\s*BLOB_READ_WRITE_TOKEN\s*=\s*"?([^"\s]+)"?\s*$/m)?.[1];
  if (!token) throw new Error(`No BLOB_READ_WRITE_TOKEN in ${tokenFile}`);
  process.env.BLOB_READ_WRITE_TOKEN = token;

  const { blobStore, list } = await import("../api/_lib/blob.js");
  const stamp = new Date().toISOString().slice(0, 16).replace("T", "_").replace(":", "");
  const dir = path.resolve(repo, "..", "backups", stamp);
  const res = await backup({ list, readBuffer: (p) => blobStore.readBuffer(p) }, dir);
  console.log(`Copy saved: ${dir}`);
  console.log(`Files: ${res.files}, ${(res.bytes / 1e6).toFixed(1)} MB`);
  for (const [group, n] of Object.entries(res.counts).sort()) console.log(`  ${group}: ${n}`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((err) => {
    console.error(err.message);
    process.exit(1);
  });
}
// trial change

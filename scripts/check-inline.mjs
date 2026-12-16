import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFileSync } from "node:child_process";

const html = await readFile(new URL("../index.html", import.meta.url), "utf8");
const scripts = [...html.matchAll(/<script(?![^>]*\\bsrc=)[^>]*>([\\s\\S]*?)<\\/script>/gi)];

if (scripts.length !== 1) {
  throw new Error(`Expected one inline application script, found ${scripts.length}`);
}

const directory = await mkdtemp(join(tmpdir(), "brightscope-inline-"));
const scriptPath = join(directory, "dashboard-inline.js");
try {
  await writeFile(scriptPath, scripts[0][1], "utf8");
  execFileSync(process.execPath, ["--check", scriptPath], { stdio: "inherit" });
  process.stdout.write("Inline dashboard JavaScript syntax passed.\\n");
} finally {
  await rm(directory, { recursive: true, force: true });
}

// Packages the prebuilt plugin into installable zips.
//
// From v3.1.0 the plugin is developed in the OffensIA monorepo (pnpm
// workspaces) and the built `backend/index.js` and `frontend/index.js` bundles
// are committed here as the distribution. This script only validates versions
// and zips the artifacts; it does not compile sources.

import { mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import { zipSync } from "fflate";

const manifest = JSON.parse(await readFile("manifest.json", "utf8"));
const packageJson = JSON.parse(await readFile("package.json", "utf8"));
if (manifest.version !== packageJson.version) {
  throw new Error("Update package.json and manifest version together");
}

await mkdir("dist", { recursive: true });

const pluginFiles = {};
for (const path of ["manifest.json", "README.md", "backend/index.js", "frontend/index.js"]) {
  pluginFiles[path] = new Uint8Array(await readFile(path));
}
const pluginZip = `dist/offensia-scanner-v${manifest.version}.zip`;
await writeFile(pluginZip, zipSync(pluginFiles, { level: 9 }));
console.log(pluginZip);

const documentation = {};
for (const path of ["README.md", "CHANGELOG.md", "CONTRIBUTING.md", "THIRD-PARTY-NOTICES.md"]) {
  try {
    documentation[path] = new Uint8Array(await readFile(path));
  } catch {
    // optional doc file absent — skip
  }
}
async function addDirectory(path) {
  for (const entry of await readdir(path, { withFileTypes: true })) {
    const child = `${path}/${entry.name}`;
    if (entry.isDirectory()) await addDirectory(child);
    else if (entry.isFile()) documentation[child] = new Uint8Array(await readFile(child));
  }
}
await addDirectory("docs");
const docsZip = `dist/offensia-scanner-documentation-v${manifest.version}.zip`;
await writeFile(docsZip, zipSync(documentation, { level: 9 }));
console.log(docsZip);

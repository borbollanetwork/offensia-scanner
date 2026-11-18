import { build } from "esbuild";
import { zipSync } from "fflate";
import { mkdir, readFile, readdir, writeFile } from "node:fs/promises";

const source = await readFile("frontend/source.js", "utf8");
const introStart = source.indexOf("const xe = `");
const introEnd = source.indexOf(', ee = "#e6e9ef"', introStart);
if (introStart < 0 || introEnd < 0) throw new Error("Embedded About text boundary not found");
const readme = await readFile("README.md", "utf8");
const changelog = await readFile("CHANGELOG.md", "utf8");
const bundledSource = `${source.slice(0, introStart)}const xe = ${JSON.stringify(readme)}, he = ${JSON.stringify(changelog)}${source.slice(introEnd)}`;

await build({
  stdin: { contents: bundledSource, resolveDir: process.cwd(), sourcefile: "frontend/source.js", loader: "js" },
  outfile: "frontend/index.js",
  bundle: true,
  format: "esm",
  platform: "browser",
  target: "es2022",
  legalComments: "none",
});

const manifest = JSON.parse(await readFile("manifest.json", "utf8"));
const packageJson = JSON.parse(await readFile("package.json", "utf8"));
if (manifest.version !== packageJson.version) throw new Error("Update package.json and manifest version together");
const files = {};
for (const path of ["manifest.json", "README.md", "THIRD-PARTY-NOTICES.md", "backend/index.js", "frontend/index.js"]) {
  files[path] = new Uint8Array(await readFile(path));
}
await mkdir("dist", { recursive: true });
const output = `dist/offensia-scanner-v${manifest.version}.zip`;
await writeFile(output, zipSync(files, { level: 9 }));
console.log(output);

const documentation = {};
for (const path of ["README.md", "CHANGELOG.md", "CONTRIBUTING.md", "THIRD-PARTY-NOTICES.md"]) {
  documentation[path] = new Uint8Array(await readFile(path));
}
async function addDirectory(path) {
  for (const entry of await readdir(path, { withFileTypes: true })) {
    const child = `${path}/${entry.name}`;
    if (entry.isDirectory()) await addDirectory(child);
    else if (entry.isFile()) documentation[child] = new Uint8Array(await readFile(child));
  }
}
await addDirectory("docs");
const docsOutput = `dist/offensia-scanner-documentation-v${manifest.version}.zip`;
await writeFile(docsOutput, zipSync(documentation, { level: 9 }));
console.log(docsOutput);

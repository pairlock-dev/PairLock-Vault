// Copies the web dashboard into desktop/dist, the folder the desktop app embeds.
// The desktop app runs exactly the same files as the web dashboard.
import { cpSync, rmSync, mkdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const dist = join(root, "desktop", "dist");
rmSync(dist, { recursive: true, force: true });
mkdirSync(dist, { recursive: true });
cpSync(join(root, "app"), join(dist, "app"), { recursive: true, filter: (p) => !p.includes(join("app", "src")) });
for (const f of ["config.js", "tokens.css", "theme-init.js", "favicon.svg"]) cpSync(join(root, f), join(dist, f));
console.log("staged", dist);

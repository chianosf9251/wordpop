import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import type { Plugin } from "vite";

const walk = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.name.startsWith(".")
      ? []
      : e.isDirectory()
        ? walk(dir + "/" + e.name)
        : [dir + "/" + e.name],
  );

// Emits sw.js listing every file of the build, so the app opens offline.
function offline(): Plugin {
  return {
    name: "wordpop-offline",
    apply: "build",
    generateBundle(_options, bundle) {
      const hash = createHash("sha256");
      const files = Object.values(bundle).map((f) => {
        hash.update(f.fileName);
        hash.update(f.type === "chunk" ? f.code : f.source);
        return f.fileName;
      });
      for (const path of walk("public")) {
        hash.update(path);
        hash.update(readFileSync(path));
        files.push(path.slice("public/".length));
      }
      if (!files.includes("index.html")) files.push("index.html");
      this.emitFile({
        type: "asset",
        fileName: "sw.js",
        source:
          `const VERSION = "wordpop-${hash.digest("hex").slice(0, 12)}";\n` +
          `const FILES = ${JSON.stringify(files.sort())};\n` +
          readFileSync("sw.template.js", "utf8"),
      });
    },
  };
}

export default { base: "/wordpop/", plugins: [offline()] };

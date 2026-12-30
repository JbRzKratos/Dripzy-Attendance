import fs from "node:fs";
import path from "node:path";

const distDir = path.resolve("dist");
const privatePrefixes = ["/owner", "/staff", "/login"];

// 1. Delete markdown mirrors of private/login routes written by u1webcore.
for (const dirName of ["owner", "staff", "login"]) {
  const dir = path.join(distDir, dirName);
  if (fs.existsSync(dir)) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (entry.isFile() && entry.name.endsWith(".md")) {
        fs.rmSync(path.join(dir, entry.name), { force: true });
      }
    }
  }
  const topMd = path.join(distDir, `${dirName}.md`);
  if (fs.existsSync(topMd)) fs.rmSync(topMd, { force: true });
}

// 2. Strip private/login URLs from sitemap-0.xml.
const sitemapPath = path.join(distDir, "sitemap-0.xml");
if (fs.existsSync(sitemapPath)) {
  const xml = fs.readFileSync(sitemapPath, "utf8");
  const filtered = xml.replace(
    /\s*<url>[\s\S]*?<loc>([^<]+)<\/loc>[\s\S]*?<\/url>/g,
    (block, loc) => {
      try {
        const p = new URL(loc).pathname;
        return privatePrefixes.some(
          (prefix) => p === prefix || p.startsWith(prefix + "/"),
        )
          ? ""
          : block;
      } catch {
        return block;
      }
    },
  );
  fs.writeFileSync(sitemapPath, filtered);
}

// 3. Strip private/login entries from llms.txt.
const llmsPath = path.join(distDir, "llms.txt");
if (fs.existsSync(llmsPath)) {
  const lines = fs.readFileSync(llmsPath, "utf8").split(/\r?\n/);
  const kept = [];
  let skipSection = false;
  for (const line of lines) {
    if (/^##\s+(Login|Owner|Staff)\b/i.test(line)) {
      skipSection = true;
      continue;
    }
    if (/^##\s+/.test(line)) {
      skipSection = false;
    }
    if (skipSection) continue;
    if (/\/(login|owner|staff)(\.md|\/|\))/i.test(line)) continue;
    kept.push(line);
  }
  fs.writeFileSync(llmsPath, kept.join("\n").replace(/\n{3,}/g, "\n\n").trim() + "\n");
}

console.log("POSTBUILD_PRIVACY_SCRUB: OK");

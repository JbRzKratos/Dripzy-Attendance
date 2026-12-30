import { build, preview } from "vite";
import { createInterface } from "node:readline/promises";
import { spawn } from "node:child_process";
import { readFile, mkdir, writeFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
const configPath = ".local/staging-public.json";
export function validate(url, key) {
  if (!/^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/.test(url))
    throw Error("Use the Project URL from Connect, ending in .supabase.co");
  if (!/^sb_publishable_[a-zA-Z0-9_-]{10,}$/.test(key))
    throw Error(
      "Only a publishable key is accepted. Never paste a secret key.",
    );
  return { url: url.replace(/\/$/, ""), key };
}
export async function staging(config) {
  const { url, key } = validate(config.url, config.key);
  const options = {
    configFile: false,
    envDir: false,
    mode: "staging",
    build: { outDir: ".local/staging-site" },
    preview: { port: 5181, host: "127.0.0.1", strictPort: true },
    define: {
      "import.meta.env.VITE_SUPABASE_URL": JSON.stringify(url),
      "import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY": JSON.stringify(key),
    },
  };
  await build(options);
  return preview(options);
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  let config;
  try {
    config = JSON.parse(await readFile(configPath, "utf8"));
  } catch (e) {
    if (e.code !== "ENOENT") throw e;
  }
  if (!config || process.argv.includes("--change")) {
    const ui = createInterface({
      input: process.stdin,
      output: process.stdout,
    });
    try {
      console.log(
        "Supabase test workspace. Use Connect in your project dashboard. Do not paste passwords or secret keys.",
      );
      config = validate(
        (await ui.question("Project URL > ")).trim(),
        (await ui.question("Publishable key (sb_publishable_...) > ")).trim(),
      );
      await mkdir(".local", { recursive: true });
      await writeFile(configPath, JSON.stringify(config));
    } finally {
      ui.close();
    }
  }
  await staging(config);
  console.log(
    "Dripzy Supabase preview running at http://127.0.0.1:5181. Keep this window open.",
  );
  spawn("explorer.exe", ["http://127.0.0.1:5181"], {
    detached: true,
    stdio: "ignore",
    windowsHide: true,
  }).unref();
}


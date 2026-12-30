import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import { validate, staging } from "../scripts/staging.mjs";
import { readFile } from "node:fs/promises";
const local = await readFile("dist/index.html", "utf8");
const url = "https://exampletest.supabase.co";
assert.throws(() => validate(url, "sb_secret_invalid"));
assert.throws(() =>
  validate("https://example.org", "sb_publishable_exampleonly"),
);
const server = await staging({ url, key: "sb_publishable_exampleonly" });
let browser;
try {
  assert.equal(await readFile("dist/index.html", "utf8"), local);
  browser = await chromium.launch({ channel: "chrome", headless: true });
  const page = await browser.newPage();
  await page.route("https://**/*", (route) => route.abort());
  await page.goto("http://127.0.0.1:5181");
  await page.getByText("Owner & manager sign in").waitFor({ timeout: 10000 });
  assert.equal(await page.locator("input[name=password]").count(), 1);
  console.log(
    "Staging launcher uses sign-in, blocks private keys and leaves local app intact.",
  );
} finally {
  await browser?.close();
  await server.close();
}

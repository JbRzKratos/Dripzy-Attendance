import { chromium } from "playwright-core";
import { spawn } from "node:child_process";
import { once } from "node:events";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { unzipSync } from "fflate";
const server = spawn(process.execPath, ["scripts/dev.ts"], {
  env: { ...process.env, PORT: 5196, TEST_MODE: "yes" },
  stdio: ["ignore", "pipe", "inherit"],
});
let browser;
try {
  await once(server.stdout, "data");
  browser = await chromium.launch({
    channel: "chrome",
    headless: true,
    args: ["--disable-gpu"],
  });
  const page = await browser.newPage({
    viewport: { width: 1366, height: 860 },
  });
  page.setDefaultTimeout(25000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => {
    if (m.type() === "error") console.error(m.text());
  });
  const click = (name) =>
    page.getByRole("button", { name, exact: true }).first().click();
  const fill = async (obj) => {
    for (const [key, value] of Object.entries(obj))
      await page.locator('[name="' + key + '"]').fill(value);
  };
  const screenshot = async (name) => {
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({ path: ".local/" + name + ".png" });
  };
  await page.goto("http://127.0.0.1:5196");
  await page.locator("[name=headcount]").waitFor();
  assert.equal(
    await page.locator("[name=branch]").inputValue(),
    "Dripzy_Kitchen",
  );
  await screenshot("setup");
  await click("Continue");
  assert.equal(await page.locator("[name=shift]").inputValue(), "Default");
  assert.equal(await page.locator("[name=starts]").inputValue(), "14:00");
  assert.equal(await page.locator("[name=ends]").inputValue(), "22:00");
  await click("Continue");
  assert.equal(await page.locator("[name=wifi]").inputValue(), "DRIPZY");
  await fill({ wifi: "TEST ONLY" });
  await click("Continue");
  await click("Create workspace");
  await page.getByText("Build your team").waitFor();
  await screenshot("dashboard");
  await click("Add employee");
  await fill({
    name: "Test staff",
    phone: "0000000000",
    position: "Kitchen",
    employment: "Temporary",
  });
  await page.locator("[name=shiftId]").selectOption({ index: 1 });
  await click("Save changes");
  await page.getByText("Test staff").first().waitFor();
  const select = (k, value) =>
    page
      .locator('[role=dialog] [name="' + k + '"]')
      .selectOption(value || { index: 1 });
  const save = async () => {
    await click("Save changes");
    await page.getByRole("dialog").waitFor({ state: "hidden", timeout: 6000 });
  };
  const today = new Date(Date.now() + 19800000).toISOString().slice(0, 10);
  await click("Settings");
  await click("Edit staffing");
  assert.equal(await page.locator("[name=headcount]").inputValue(), "");
  await fill({ headcount: "8" });
  await save();
  await click("Edit rules");
  await fill({ break: "480", grace: "10", cutoff: "60", minimum: "3" });
  await click("Save changes");
  await page.getByText(/break must be shorter/).waitFor();
  await fill({ break: "30" });
  await save();
  await page.reload();
  await click("Settings");
  await page.getByText(/Expected staff · 8/).waitFor();
  await click("Edit rules");
  for (const [field, value] of Object.entries({
    break: "30",
    grace: "10",
    minimum: "3",
    cutoff: "60",
  }))
    assert.equal(
      await page.locator('[name="' + field + '"]').inputValue(),
      value,
    );
  await click("Close");
  console.log("Deferred setup and all five editable values persisted");
  await click("Employees");
  await click("Activate");
  await click("Generate code");
  await page.locator("pre").waitFor();
  assert.equal((await page.locator("pre").innerText()).length, 16);
  await click("Close");
  await click("Salary");
  await select("basis", "Monthly");
  await fill({ base: "15000.001", allowance: "0" });
  await click("Save changes");
  await page.getByRole("alert").waitFor();
  await fill({ base: "15000.25" });
  await save();
  await click("Salary");
  assert.ok((await page.getByRole("dialog").innerText()).includes("15,000.25"));
  await click("Close");
  await click("Requests");
  await click("Week off");
  await select("employee");
  await fill({ reason: "Rotation", until: today });
  await save();
  await click("Approve");
  await save();
  await click("Attendance");
  await page.getByRole("cell", { name: "Week off", exact: true }).waitFor();
  await click("Advances");
  await click("New advance");
  await select("employee");
  await fill({
    amount: "1250.75",
    day: today,
    preference: "Two parts",
    reason: "Test case",
  });
  await save();
  await click("Requests");
  await click("Approve");
  await fill({ installment: "500" });
  await save();
  await click("Advances");
  await click("Disburse");
  await fill({ reason: "Cash entry" });
  await save();
  await click("Repay");
  await fill({ reason: "Manual repayment", amount: "250.75" });
  await save();
  await page.getByText(/1,000.00 outstanding/).waitFor();
  await page.reload();
  await page.getByText("Test staff").first().waitFor();
  console.log(
    "Passed activation, salary validation, week off, approval, disbursement and repayment",
  );
  for (const name of [
    "Employees",
    "Attendance",
    "Roster",
    "Requests",
    "Advances",
    "Payroll",
    "Payslips",
    "Reports",
    "Notifications",
    "Audit log",
    "Settings",
  ]) {
    await click(name);
    await page.getByRole("heading", { name, exact: true, level: 1 }).waitFor();
    if (name === "Reports") {
      await page.getByText(/rows ·/).waitFor();
      for (const label of ["CSV", "Excel", "PDF"]) {
        const download = page.waitForEvent("download");
        await click(label);
        const file = await download;
        await file.saveAs(".local/" + file.suggestedFilename());
        const bytes = await readFile(".local/" + file.suggestedFilename());
        if (label === "PDF")
          assert.equal(bytes.toString("ascii", 0, 5), "%PDF-");
        if (label === "Excel")
          assert.ok(
            Buffer.from(unzipSync(bytes)["xl/worksheets/sheet1.xml"])
              .toString()
              .includes("Test staff"),
          );
        if (label === "CSV") assert.match(bytes.toString(), /Test staff/);
      }
    }
  }
  for (const width of [320, 390, 768, 1024]) {
    await page.setViewportSize({ width, height: 844 });
    for (const name of [
      "Overview",
      "Employees",
      "Attendance",
      "Roster",
      "Requests",
      "Advances",
      "Payroll",
      "Payslips",
      "Reports",
      "Notifications",
      "Audit log",
      "Settings",
    ]) {
      if (width <= 1000) await click("Menu");
      await page
        .locator("aside")
        .getByRole("button", { name, exact: true })
        .click();
      await page
        .getByRole("heading", { name, exact: true, level: 1 })
        .waitFor();
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth,
      );
      assert.equal(overflow, 0, name + " overflows at " + width + "px");
    }
  }
  console.log("48 responsive page sizes passed");
  await page.setViewportSize({ width: 390, height: 844 });
  await click("Overview");
  await screenshot("phone");
  assert.equal(
    await page.evaluate(() => document.documentElement.scrollWidth),
    390,
  );
  assert.deepEqual(errors, []);
  console.log(
    "Setup, employee, navigation, downloads and mobile width passed.",
  );
} finally {
  await browser?.close();
  server.kill();
}

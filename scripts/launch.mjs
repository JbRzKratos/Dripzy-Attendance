import { spawn } from "node:child_process";
const url = "http://127.0.0.1:5180";
function open() {
  console.log("Opening " + url);
  spawn("explorer.exe", [url], {
    detached: true,
    stdio: "ignore",
    windowsHide: true,
  }).unref();
}
let running = false;
try {
  const res = await fetch(url, { signal: AbortSignal.timeout(2000) });
  if (!(await res.text()).includes("Dripzy · Workforce"))
    throw Error("Port 5180 is already in use by another application.");
  running = true;
} catch (e) {
  if (e.cause?.code !== "ECONNREFUSED") throw e;
}
if (running) open();
else {
  const child = spawn(process.execPath, ["scripts/dev.ts"], {
    stdio: ["inherit", "pipe", "inherit"],
  });
  child.stdout.on("data", (data) => process.stdout.write(data));
  child.stdout.once("data", () => {
    console.log("Keep this window open. Press Ctrl+C to stop.");
    open();
  });
  child.on("exit", (code) => (process.exitCode = code ?? 0));
}

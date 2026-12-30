import { readFile, writeFile, mkdir } from "node:fs/promises";
import { dirname } from "node:path";
import { randomBytes } from "node:crypto";
import { digest, type Backend } from "../gateway/core.ts";
import { owner, type database } from "./db.ts";
export function localGateway({
  db,
  call,
}: Awaited<ReturnType<typeof database>>) {
  const account = async (
    g: string | null,
    action: string,
    code: string,
    hash: string | null,
    newHash: string | null,
    admin: string | null = null,
  ) =>
    (
      await db.query<{ v: any }>(
        "select public.account_action($1,$2,$3,$4,$5,$6) as v",
        [g, action, code, hash, newHash, admin],
      )
    ).rows[0].v;
  const file = (path: string) => {
    if (!/^DZ[0-9]+\/[0-9-]+\/[a-f0-9-]{36}\.jpg$/.test(path))
      throw Error("Unknown photo");
    return ".local/evidence/" + path;
  };
  const backend: Backend = {
    call,
    account,
    async store(path, bytes) {
      const target = file(path);
      await mkdir(dirname(target), { recursive: true });
      await writeFile(target, bytes, { flag: "wx" });
    },
    discard: async () => {},
  };
  return {
    backend,
    async admin(op: string, p: Record<string, any>) {
      if (op === "invite") {
        const activation = randomBytes(12).toString("base64url");
        await account(null, "invite", p.code, digest(activation), null, owner);
        return { activation };
      }
      const result = await call(op, p);
      if (op === "photo" && result?.path)
        return {
          url:
            "data:image/jpeg;base64," +
            (await readFile(file(result.path))).toString("base64"),
        };
      return result;
    },
  };
}

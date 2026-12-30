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
  const docFile = (path: string) => {
    if (!/^docs\/[a-f0-9-]{36}\/[a-f0-9-]{36}\.(jpg|png|pdf)$/.test(path))
      throw Error("Unknown document");
    return ".local/documents/" + path;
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
      if (op === "upload_document") {
        const mime = String(p.mime ?? "");
        const ext =
          mime === "image/jpeg" ? "jpg" : mime === "image/png" ? "png" : mime === "application/pdf" ? "pdf" : "";
        if (!ext) throw Error("Invalid document type");
        const path = `docs/${p.employee}/${crypto.randomUUID()}.${ext}`;
        const bytes = Buffer.from(String(p.data ?? ""), "base64");
        if (bytes.length < 16 || bytes.length > 2097152) throw Error("File exceeds 2 MB");
        const target = docFile(path);
        await mkdir(dirname(target), { recursive: true });
        await writeFile(target, bytes, { flag: "wx" });
        return await call("add_document", {
          employee: p.employee,
          kind: p.kind,
          filename: p.filename,
          mime,
          path,
          bytes: bytes.length,
        });
      }
      const result = await call(op, p);
      if (op === "photo" && result?.path)
        return {
          url:
            "data:image/jpeg;base64," +
            (await readFile(file(result.path))).toString("base64"),
        };
      if (op === "document_url" && result?.path)
        return {
          url:
            `data:${result.mime};base64,` +
            (await readFile(docFile(result.path))).toString("base64"),
          mime: result.mime,
          filename: result.filename,
        };
      return result;
    },
  };
}

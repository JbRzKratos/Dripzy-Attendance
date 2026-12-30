import { zipSync, strToU8 } from "fflate";
function escape(x: string) {
  return x
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}
export async function download(
  name: string,
  rows: Record<string, any>[],
  format: string,
) {
  if (!rows.length) throw Error("No rows in this report.");
  const keys = Object.keys(rows[0]).filter((k) => rows[0][k] !== undefined);
  const body = rows.map((r) => keys.map((k) => String(r[k] ?? "")));
  let content: Blob, ext: string;
  if (format === "PDF") {
    const { jsPDF } = await import("jspdf"),
      { autoTable } = await import("jspdf-autotable");
    const doc = new jsPDF({ orientation: "landscape" });
    doc.text("DRIPZY  /  " + name, 14, 16);
    if (name.startsWith("Payslip")) {
      autoTable(doc, {
        head: [["Item", "Value (money in INR)"]],
        body: keys.map((k, i) => [
          k,
          [
            "contract",
            "gross",
            "deduction",
            "allowance",
            "ot",
            "bonus",
            "statutory",
            "adjustment",
            "advance",
            "net",
          ].includes(k)
            ? (Number(body[0][i]) / 100).toFixed(2)
            : body[0][i],
        ]),
        startY: 22,
        styles: { fontSize: 9, cellPadding: 1.4 },
      });
    } else {
      for (let i = 0; i < keys.length; i += 8) {
        if (i) doc.addPage();
        const cols = i
          ? [0, ...keys.map((_, j) => j).slice(i, i + 8)]
          : keys.slice(0, 8).map((_, j) => j);
        autoTable(doc, {
          head: [cols.map((j) => keys[j])],
          body: body.map((r) => cols.map((j) => r[j])),
          startY: 24,
        });
      }
    }
    doc.save(name + ".pdf");
    return;
  } else if (format === "CSV") {
    const csv = [keys, ...body]
      .map((r) =>
        r
          .map(
            (s) =>
              '"' +
              (/^[\s]*[=+@-]/.test(s) ? "'" : "") +
              s.replaceAll('"', '""') +
              '"',
          )
          .join(","),
      )
      .join("\r\n");
    content = new Blob(["\ufeff" + csv], { type: "text/csv" });
    ext = "csv";
  } else {
    const schema = "http://schemas.openxmlformats.org/",
      main = schema + "spreadsheetml/2006/main",
      rel = schema + "officeDocument/2006/relationships";
    const relationships = (type: string, target: string) =>
      strToU8(
        '<Relationships xmlns="' +
          schema +
          'package/2006/relationships"><Relationship Id="rId1" Type="' +
          rel +
          "/" +
          type +
          '" Target="' +
          target +
          '"/></Relationships>',
      );
    const file = zipSync({
      "[Content_Types].xml": strToU8(
        '<Types xmlns="' +
          schema +
          'package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>',
      ),
      "_rels/.rels": relationships("officeDocument", "xl/workbook.xml"),
      "xl/workbook.xml": strToU8(
        '<workbook xmlns="' +
          main +
          '" xmlns:r="' +
          rel +
          '"><sheets><sheet name="DRIPZY" sheetId="1" r:id="rId1"/></sheets></workbook>',
      ),
      "xl/_rels/workbook.xml.rels": relationships(
        "worksheet",
        "worksheets/sheet1.xml",
      ),
      "xl/worksheets/sheet1.xml": strToU8(
        '<worksheet xmlns="' +
          main +
          '"><sheetData>' +
          [keys, ...body]
            .map(
              (r) =>
                "<row>" +
                r
                  .map(
                    (s) =>
                      '<c t="inlineStr"><is><t>' + escape(s) + "</t></is></c>",
                  )
                  .join("") +
                "</row>",
            )
            .join("") +
          "</sheetData></worksheet>",
      ),
    });
    content = new Blob([new Uint8Array(file)], {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    });
    ext = "xlsx";
  }
  const a = document.createElement("a");
  a.href = URL.createObjectURL(content);
  a.download = name + "." + ext;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

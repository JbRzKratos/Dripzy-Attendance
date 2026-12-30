import { zipSync, strToU8 } from "fflate";

function escape(x: string) {
  return x
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}

function fmtInr(paise: number | string | undefined | null): string {
  const n = Number(paise ?? 0) / 100;
  return n.toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function numberToIndianWords(amountRupees: number): string {
  const rounded = Math.max(0, Math.round(amountRupees));
  if (rounded === 0) return "Rupees Zero Only";

  const ones = [
    "",
    "One",
    "Two",
    "Three",
    "Four",
    "Five",
    "Six",
    "Seven",
    "Eight",
    "Nine",
    "Ten",
    "Eleven",
    "Twelve",
    "Thirteen",
    "Fourteen",
    "Fifteen",
    "Sixteen",
    "Seventeen",
    "Eighteen",
    "Nineteen",
  ];
  const tens = [
    "",
    "",
    "Twenty",
    "Thirty",
    "Forty",
    "Fifty",
    "Sixty",
    "Seventy",
    "Eighty",
    "Ninety",
  ];

  const twoDigits = (n: number): string =>
    n < 20
      ? ones[n]
      : `${tens[Math.floor(n / 10)]}${n % 10 ? " " + ones[n % 10] : ""}`;

  const threeDigits = (n: number): string => {
    const h = Math.floor(n / 100);
    const r = n % 100;
    return `${h ? ones[h] + " Hundred" : ""}${h && r ? " " : ""}${r ? twoDigits(r) : ""}`;
  };

  let n = rounded;
  const parts: string[] = [];
  const crore = Math.floor(n / 10000000);
  n %= 10000000;
  const lakh = Math.floor(n / 100000);
  n %= 100000;
  const thousand = Math.floor(n / 1000);
  n %= 1000;

  if (crore) parts.push(`${twoDigits(crore)} Crore`);
  if (lakh) parts.push(`${twoDigits(lakh)} Lakh`);
  if (thousand) parts.push(`${twoDigits(thousand)} Thousand`);
  if (n) parts.push(threeDigits(n));

  return `Rupees ${parts.join(" ")} Only`;
}

async function loadWordmarkDataUrl(): Promise<string | null> {
  if (typeof window === "undefined" || typeof fetch !== "function") return null;
  try {
    const res = await fetch("/wordmark.png");
    if (!res.ok) return null;
    const blob = await res.blob();
    return await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}

export interface OfficialPayslipInput {
  employee: string;
  code?: string;
  position?: string;
  department?: string;
  joined?: string;
  basis?: string;
  branch?: string;
  address?: string;
  period: string;
  periodEnd?: string;
  stage: string;
  paymentReference?: string;
  days?: number;
  scheduled?: number;
  present?: number;
  weekOff?: number;
  leave?: number;
  absent?: number;
  halfDays?: number;
  otMinutes?: number;
  contract?: number;
  gross?: number;
  allowance?: number;
  ot?: number;
  bonus?: number;
  deduction?: number;
  advance?: number;
  statutory?: number;
  adjustment?: number;
  outstandingAdvance?: number;
  net: number;
}

export async function buildOfficialPayslipPdf(
  slip: OfficialPayslipInput,
  options: { wordmarkDataUrl?: string | null } = {},
) {
  const { jsPDF } = await import("jspdf");
  const { autoTable } = await import("jspdf-autotable");

  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const pageW = 210;
  const margin = 14;
  const contentW = pageW - margin * 2;

  const espresso: [number, number, number] = [33, 30, 25];
  const gold: [number, number, number] = [237, 179, 78];
  const goldDark: [number, number, number] = [143, 87, 13];
  const goldSoft: [number, number, number] = [255, 245, 224];
  const ink: [number, number, number] = [39, 36, 31];
  const muted: [number, number, number] = [110, 103, 92];
  const line: [number, number, number] = [228, 224, 215];
  const subtle: [number, number, number] = [247, 245, 240];

  // Top Espresso Header Banner
  doc.setFillColor(...espresso);
  doc.rect(0, 0, pageW, 38, "F");
  doc.setFillColor(...gold);
  doc.rect(0, 38, pageW, 2.2, "F");

  const logo =
    options.wordmarkDataUrl !== undefined
      ? options.wordmarkDataUrl
      : await loadWordmarkDataUrl();

  if (logo) {
    try {
      doc.addImage(logo, "PNG", margin, 9, 44, 13);
    } catch {
      doc.setTextColor(...gold);
      doc.setFont("helvetica", "bold");
      doc.setFontSize(22);
      doc.text("DRIPZY", margin, 20);
    }
  } else {
    doc.setTextColor(...gold);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(22);
    doc.text("DRIPZY", margin, 20);
  }

  doc.setTextColor(220, 214, 204);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.text(slip.branch || "Dripzy_Kitchen", margin, 28);
  doc.text(
    slip.address || "Tiruvallur, Tamil Nadu, India",
    margin,
    33,
  );

  // Right side title + status pill
  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(17);
  doc.text("SALARY PAYSLIP", pageW - margin, 16, { align: "right" });

  const periodLabel = slip.periodEnd
    ? `${slip.period} to ${slip.periodEnd}`
    : slip.period;
  doc.setTextColor(...gold);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9.5);
  doc.text(`Pay Period: ${periodLabel}`, pageW - margin, 23, { align: "right" });

  const stageUpper = String(slip.stage || "DRAFT").toUpperCase();
  const badgeColor: [number, number, number] =
    stageUpper === "PAID"
      ? [19, 96, 68]
      : stageUpper === "APPROVED"
        ? [30, 79, 138]
        : [143, 87, 13];
  doc.setFillColor(...badgeColor);
  doc.roundedRect(pageW - margin - 26, 26.5, 26, 6.5, 2, 2, "F");
  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(7.5);
  doc.text(stageUpper, pageW - margin - 13, 30.8, { align: "center" });

  // Outer frame subtle border
  let y = 49;

  // Employee Details Card
  doc.setFillColor(...subtle);
  doc.setDrawColor(...line);
  doc.roundedRect(margin, y, contentW, 31, 2.5, 2.5, "FD");

  doc.setFontSize(8);
  doc.setFont("helvetica", "bold");
  doc.setTextColor(...goldDark);
  doc.text("EMPLOYEE DETAILS", margin + 5, y + 6);

  const leftInfo: Array<[string, string]> = [
    ["Employee Name", slip.employee || "—"],
    ["Employee ID", slip.code || "—"],
    ["Designation", slip.position || "—"],
  ];
  const rightInfo: Array<[string, string]> = [
    ["Date of Joining", slip.joined || "—"],
    ["Salary Basis", slip.basis || "Monthly"],
    [
      "Issued Date (IST)",
      new Date().toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata" }),
    ],
  ];

  leftInfo.forEach(([label, val], i) => {
    const ry = y + 13 + i * 6.5;
    doc.setFont("helvetica", "normal");
    doc.setTextColor(...muted);
    doc.setFontSize(8.5);
    doc.text(label, margin + 5, ry);
    doc.setFont("helvetica", "bold");
    doc.setTextColor(...ink);
    doc.text(String(val), margin + 42, ry);
  });

  rightInfo.forEach(([label, val], i) => {
    const ry = y + 13 + i * 6.5;
    doc.setFont("helvetica", "normal");
    doc.setTextColor(...muted);
    doc.setFontSize(8.5);
    doc.text(label, margin + contentW / 2 + 5, ry);
    doc.setFont("helvetica", "bold");
    doc.setTextColor(...ink);
    doc.text(String(val), margin + contentW / 2 + 39, ry);
  });

  y += 38;

  // Attendance Summary Strip
  const attItems: Array<[string, string]> = [
    ["Cycle Days", String(slip.days ?? "—")],
    ["Scheduled", String(slip.scheduled ?? "—")],
    ["Present", String(slip.present ?? "—")],
    ["Week Off", String(slip.weekOff ?? "—")],
    ["Leave", String(slip.leave ?? "—")],
    ["Absent", String(slip.absent ?? "—")],
  ];
  const boxW = contentW / attItems.length;
  doc.setDrawColor(...line);
  doc.roundedRect(margin, y, contentW, 16, 2, 2, "S");
  attItems.forEach(([label, value], i) => {
    const bx = margin + i * boxW;
    if (i > 0) doc.line(bx, y, bx, y + 16);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7);
    doc.setTextColor(...muted);
    doc.text(label.toUpperCase(), bx + boxW / 2, y + 5.5, { align: "center" });
    doc.setFont("helvetica", "bold");
    doc.setFontSize(11);
    doc.setTextColor(...ink);
    doc.text(value, bx + boxW / 2, y + 12.2, { align: "center" });
  });

  y += 24;

  // Earnings vs Deductions Two-Column Table
  const gross = Number(slip.gross ?? 0);
  const allowance = Number(slip.allowance ?? 0);
  const ot = Number(slip.ot ?? 0);
  const bonus = Number(slip.bonus ?? 0);
  const totalEarnings = gross + allowance + ot + bonus;

  const attendanceDed = Number(slip.deduction ?? 0);
  const advanceDed = Number(slip.advance ?? 0);
  const statutoryDed = Number(slip.statutory ?? 0);
  const rawAdjustment = Number(slip.adjustment ?? 0);
  const otherDed = Math.max(0, rawAdjustment);
  const totalDeductions = attendanceDed + advanceDed + statutoryDed + otherDed;

  const earnRows: Array<[string, string]> = [
    ["Earned Base Salary", fmtInr(gross)],
    ["Allowances", fmtInr(allowance)],
    ["Overtime Pay", fmtInr(ot)],
    ["Bonus / Incentives", fmtInr(bonus)],
  ];
  const dedRows: Array<[string, string]> = [
    ["Attendance / Unpaid Leave", fmtInr(attendanceDed)],
    ["Salary Advance Repayment", fmtInr(advanceDed)],
    ["Statutory Deductions", fmtInr(statutoryDed)],
    ["Other Deductions / Adjustments", fmtInr(otherDed)],
  ];

  const combinedBody = earnRows.map((e, i) => [
    e[0],
    e[1],
    dedRows[i][0],
    dedRows[i][1],
  ]);

  autoTable(doc, {
    startY: y,
    margin: { left: margin, right: margin },
    head: [["EARNINGS", "AMOUNT (INR)", "DEDUCTIONS", "AMOUNT (INR)"]],
    body: [
      ...combinedBody,
      [
        "TOTAL EARNINGS",
        fmtInr(totalEarnings),
        "TOTAL DEDUCTIONS",
        fmtInr(totalDeductions),
      ],
    ],
    theme: "grid",
    headStyles: {
      fillColor: espresso,
      textColor: [255, 255, 255],
      fontStyle: "bold",
      fontSize: 8,
      cellPadding: 3.5,
    },
    styles: {
      font: "helvetica",
      fontSize: 9,
      textColor: ink,
      lineColor: line,
      lineWidth: 0.25,
      cellPadding: 3.5,
    },
    columnStyles: {
      0: { cellWidth: contentW * 0.32 },
      1: { cellWidth: contentW * 0.18, halign: "right" },
      2: { cellWidth: contentW * 0.32 },
      3: { cellWidth: contentW * 0.18, halign: "right" },
    },
    didParseCell(hook) {
      if (hook.section === "body" && hook.row.index === combinedBody.length) {
        hook.cell.styles.fillColor = subtle;
        hook.cell.styles.fontStyle = "bold";
      }
    },
  });

  y = (doc as any).lastAutoTable.finalY + 9;

  // Highlighted Net Pay Card
  doc.setFillColor(...goldSoft);
  doc.setDrawColor(...gold);
  doc.setLineWidth(0.6);
  doc.roundedRect(margin, y, contentW, 25, 3, 3, "FD");

  doc.setTextColor(...goldDark);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(9);
  doc.text("NET SALARY PAYABLE", margin + 6, y + 8.5);

  doc.setTextColor(...espresso);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(20);
  doc.text(`INR ${fmtInr(slip.net)}`, pageW - margin - 6, y + 11.5, {
    align: "right",
  });

  doc.setTextColor(...muted);
  doc.setFont("helvetica", "italic");
  doc.setFontSize(8.5);
  doc.text(
    `Amount in words: ${numberToIndianWords(Number(slip.net ?? 0) / 100)}`,
    margin + 6,
    y + 19,
  );

  y += 33;

  // Payment & Reference Notes
  doc.setLineWidth(0.25);
  doc.setDrawColor(...line);
  doc.setFillColor(255, 255, 255);
  doc.roundedRect(margin, y, contentW, 20, 2, 2, "FD");

  doc.setFont("helvetica", "bold");
  doc.setFontSize(8);
  doc.setTextColor(...goldDark);
  doc.text("PAYMENT & BALANCE SUMMARY", margin + 5, y + 6);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.setTextColor(...ink);
  doc.text(
    `Contractual Base: INR ${fmtInr(slip.contract ?? gross)}`,
    margin + 5,
    y + 13,
  );
  doc.text(
    `Remaining Advance Balance: INR ${fmtInr(slip.outstandingAdvance ?? 0)}`,
    margin + contentW / 2 + 5,
    y + 13,
  );
  if (slip.paymentReference) {
    doc.setTextColor(...muted);
    doc.text(
      `Payment Ref: ${slip.paymentReference}`,
      margin + 5,
      y + 17.5,
    );
  }

  // Watermark notice if Draft
  if (stageUpper === "DRAFT") {
    doc.setTextColor(180, 120, 20);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8);
    doc.text(
      "PRELIMINARY DRAFT — Not confirmed for payment until approved by the Owner.",
      pageW / 2,
      y + 29,
      { align: "center" },
    );
  }

  // Signature Section
  const sigY = 248;
  doc.setDrawColor(...line);
  doc.line(margin, sigY, margin + 62, sigY);
  doc.line(pageW - margin - 62, sigY, pageW - margin, sigY);

  doc.setFont("helvetica", "bold");
  doc.setFontSize(8.5);
  doc.setTextColor(...ink);
  doc.text("Authorized Signatory", margin, sigY + 5);
  doc.text("Employee Signature", pageW - margin, sigY + 5, { align: "right" });

  doc.setFont("helvetica", "normal");
  doc.setFontSize(7.5);
  doc.setTextColor(...muted);
  doc.text("For DRIPZY · Dripzy_Kitchen", margin, sigY + 9.5);
  doc.text(slip.employee || "", pageW - margin, sigY + 9.5, { align: "right" });

  // Footer
  doc.setDrawColor(...gold);
  doc.setLineWidth(0.5);
  doc.line(margin, 276, pageW - margin, 276);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(7.5);
  doc.setTextColor(...muted);
  doc.text(
    "This is a computer-generated salary payslip issued by DRIPZY Workforce (Asia/Kolkata · INR).",
    pageW / 2,
    281.5,
    { align: "center" },
  );
  doc.text(
    "Confidential — for the named employee and authorized administrators only.",
    pageW / 2,
    286,
    { align: "center" },
  );

  return doc;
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
    if (name.startsWith("Payslip")) {
      const r = rows[0];
      const doc = await buildOfficialPayslipPdf({
        employee: String(r.employee ?? "—"),
        code: r.code ? String(r.code) : undefined,
        position: r.position ? String(r.position) : undefined,
        joined: r.joined ? String(r.joined) : undefined,
        basis: r.basis ? String(r.basis) : undefined,
        branch: r.branch ? String(r.branch) : undefined,
        address: r.address ? String(r.address) : undefined,
        period: String(r.period ?? name.replace(/^Payslip\s*/, "")),
        periodEnd: r.periodEnd ? String(r.periodEnd) : undefined,
        stage: String(r.stage ?? "Draft"),
        paymentReference: r.paymentReference
          ? String(r.paymentReference)
          : undefined,
        days: r.days !== undefined ? Number(r.days) : undefined,
        scheduled: r.scheduled !== undefined ? Number(r.scheduled) : undefined,
        present: r.present !== undefined ? Number(r.present) : undefined,
        weekOff: r.weekOff !== undefined ? Number(r.weekOff) : undefined,
        leave: r.leave !== undefined ? Number(r.leave) : undefined,
        absent: r.absent !== undefined ? Number(r.absent) : undefined,
        contract: r.contract !== undefined ? Number(r.contract) : undefined,
        gross: r.gross !== undefined ? Number(r.gross) : undefined,
        allowance: r.allowance !== undefined ? Number(r.allowance) : undefined,
        ot: r.ot !== undefined ? Number(r.ot) : undefined,
        bonus: r.bonus !== undefined ? Number(r.bonus) : undefined,
        deduction: r.deduction !== undefined ? Number(r.deduction) : undefined,
        advance: r.advance !== undefined ? Number(r.advance) : undefined,
        statutory: r.statutory !== undefined ? Number(r.statutory) : undefined,
        adjustment: r.adjustment !== undefined ? Number(r.adjustment) : undefined,
        outstandingAdvance:
          r.outstandingAdvance !== undefined
            ? Number(r.outstandingAdvance)
            : undefined,
        net: Number(r.net ?? 0),
      });
      doc.save(name + ".pdf");
      return;
    }

    const { jsPDF } = await import("jspdf"),
      { autoTable } = await import("jspdf-autotable");
    const doc = new jsPDF({ orientation: "landscape" });
    doc.text("DRIPZY  /  " + name, 14, 16);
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

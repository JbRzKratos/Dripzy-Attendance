import 'dart:typed_data';
import 'package:flutter/services.dart' show rootBundle;
import 'package:pdf/pdf.dart';
import 'package:pdf/widgets.dart' as pw;

/// Formats integer paise as Indian currency grouping (e.g. `17,065.38`).
String fmtInr(num? paise) {
  final value = (paise ?? 0) / 100.0;
  final negative = value < 0;
  final abs = value.abs();
  final parts = abs.toStringAsFixed(2).split('.');
  final intPart = parts[0];
  final decPart = parts[1];
  String grouped;
  if (intPart.length <= 3) {
    grouped = intPart;
  } else {
    final lastThree = intPart.substring(intPart.length - 3);
    var rest = intPart.substring(0, intPart.length - 3);
    final chunks = <String>[];
    while (rest.length > 2) {
      chunks.insert(0, rest.substring(rest.length - 2));
      rest = rest.substring(0, rest.length - 2);
    }
    if (rest.isNotEmpty) chunks.insert(0, rest);
    grouped = '${chunks.join(',')},$lastThree';
  }
  return '${negative ? '-' : ''}$grouped.$decPart';
}

/// Converts a rupee amount into Indian English words (Crore/Lakh/Thousand/Hundred).
String numberToIndianWords(num amountRupees) {
  final rounded = amountRupees.round();
  if (rounded <= 0) return 'Rupees Zero Only';
  const ones = [
    '',
    'One',
    'Two',
    'Three',
    'Four',
    'Five',
    'Six',
    'Seven',
    'Eight',
    'Nine',
    'Ten',
    'Eleven',
    'Twelve',
    'Thirteen',
    'Fourteen',
    'Fifteen',
    'Sixteen',
    'Seventeen',
    'Eighteen',
    'Nineteen',
  ];
  const tens = [
    '',
    '',
    'Twenty',
    'Thirty',
    'Forty',
    'Fifty',
    'Sixty',
    'Seventy',
    'Eighty',
    'Ninety',
  ];
  String twoDigits(int n) => n < 20
      ? ones[n]
      : '${tens[n ~/ 10]}${n % 10 > 0 ? ' ${ones[n % 10]}' : ''}';
  String threeDigits(int n) {
    final h = n ~/ 100;
    final r = n % 100;
    return '${h > 0 ? '${ones[h]} Hundred' : ''}${h > 0 && r > 0 ? ' ' : ''}${r > 0 ? twoDigits(r) : ''}';
  }

  var n = rounded;
  final parts = <String>[];
  final crore = n ~/ 10000000;
  n %= 10000000;
  final lakh = n ~/ 100000;
  n %= 100000;
  final thousand = n ~/ 1000;
  n %= 1000;
  if (crore > 0) parts.add('${twoDigits(crore)} Crore');
  if (lakh > 0) parts.add('${twoDigits(lakh)} Lakh');
  if (thousand > 0) parts.add('${twoDigits(thousand)} Thousand');
  if (n > 0) parts.add(threeDigits(n));
  return 'Rupees ${parts.join(' ')} Only';
}

class OfficialPayslipData {
  final String employeeName;
  final String code;
  final String position;
  final String joined;
  final String basis;
  final String branch;
  final String address;
  final String periodStart;
  final String periodEnd;
  final String stage;
  final String? paymentReference;
  final int? cycleDays;
  final int? scheduled;
  final int? present;
  final int? weekOff;
  final int? leave;
  final int? absent;
  final num contract;
  final num gross;
  final num allowance;
  final num ot;
  final num bonus;
  final num deduction;
  final num advance;
  final num statutory;
  final num adjustment;
  final num outstandingAdvance;
  final num net;

  const OfficialPayslipData({
    required this.employeeName,
    required this.code,
    required this.position,
    required this.joined,
    required this.basis,
    required this.branch,
    required this.address,
    required this.periodStart,
    required this.periodEnd,
    required this.stage,
    this.paymentReference,
    this.cycleDays,
    this.scheduled,
    this.present,
    this.weekOff,
    this.leave,
    this.absent,
    required this.contract,
    required this.gross,
    required this.allowance,
    required this.ot,
    required this.bonus,
    required this.deduction,
    required this.advance,
    required this.statutory,
    required this.adjustment,
    required this.outstandingAdvance,
    required this.net,
  });
}

Future<Uint8List> buildOfficialDripzyPayslipPdf(
  OfficialPayslipData slip, {
  Uint8List? wordmarkBytes,
}) async {
  Uint8List? logoBytes = wordmarkBytes;
  if (logoBytes == null) {
    try {
      final data = await rootBundle.load('assets/wordmark.png');
      logoBytes = data.buffer.asUint8List();
    } catch (_) {
      logoBytes = null;
    }
  }

  final doc = pw.Document(
    title: 'DRIPZY Payslip ${slip.code} ${slip.periodStart}',
    author: 'DRIPZY Workforce',
  );

  final espresso = PdfColor.fromInt(0xff211e19);
  final gold = PdfColor.fromInt(0xffedb34e);
  final goldDark = PdfColor.fromInt(0xff8f570d);
  final goldSoft = PdfColor.fromInt(0xfffff5e0);
  final ink = PdfColor.fromInt(0xff27241f);
  final muted = PdfColor.fromInt(0xff6e675c);
  final line = PdfColor.fromInt(0xffe4e0d7);
  final subtle = PdfColor.fromInt(0xfff7f5f0);

  final stageUpper = slip.stage.toUpperCase();
  final badgeColor = stageUpper == 'PAID'
      ? PdfColor.fromInt(0xff136044)
      : stageUpper == 'APPROVED'
      ? PdfColor.fromInt(0xff1e4f8a)
      : goldDark;

  final totalEarnings = slip.gross + slip.allowance + slip.ot + slip.bonus;
  final otherDed = slip.adjustment > 0 ? slip.adjustment : 0;
  final totalDeductions =
      slip.deduction + slip.advance + slip.statutory + otherDed;

  final istNow = DateTime.now().toUtc().add(const Duration(minutes: 330));
  final issuedDate =
      '${istNow.day.toString().padLeft(2, '0')}/${istNow.month.toString().padLeft(2, '0')}/${istNow.year}';

  pw.Widget infoRow(String label, String val) => pw.Padding(
    padding: const pw.EdgeInsets.symmetric(vertical: 2.5),
    child: pw.Row(
      children: [
        pw.SizedBox(
          width: 82,
          child: pw.Text(label, style: pw.TextStyle(fontSize: 8.5, color: muted)),
        ),
        pw.Expanded(
          child: pw.Text(
            val.isEmpty ? '-' : val,
            style: pw.TextStyle(
              fontSize: 8.5,
              fontWeight: pw.FontWeight.bold,
              color: ink,
            ),
          ),
        ),
      ],
    ),
  );

  pw.Widget attCell(String label, int? value) => pw.Expanded(
    child: pw.Container(
      padding: const pw.EdgeInsets.symmetric(vertical: 7),
      decoration: pw.BoxDecoration(
        border: pw.Border(left: pw.BorderSide(color: line, width: 0.6)),
      ),
      child: pw.Column(
        children: [
          pw.Text(
            label.toUpperCase(),
            style: pw.TextStyle(fontSize: 6.5, color: muted),
          ),
          pw.SizedBox(height: 3),
          pw.Text(
            value?.toString() ?? '-',
            style: pw.TextStyle(
              fontSize: 11,
              fontWeight: pw.FontWeight.bold,
              color: ink,
            ),
          ),
        ],
      ),
    ),
  );

  pw.Widget tableRow(
    String earnLabel,
    String earnVal,
    String dedLabel,
    String dedVal, {
    bool bold = false,
  }) => pw.Container(
    decoration: pw.BoxDecoration(
      color: bold ? subtle : PdfColors.white,
      border: pw.Border(bottom: pw.BorderSide(color: line, width: 0.6)),
    ),
    padding: const pw.EdgeInsets.symmetric(horizontal: 9, vertical: 7),
    child: pw.Row(
      children: [
        pw.Expanded(
          flex: 32,
          child: pw.Text(
            earnLabel,
            style: pw.TextStyle(
              fontSize: 8.5,
              fontWeight: bold ? pw.FontWeight.bold : pw.FontWeight.normal,
              color: ink,
            ),
          ),
        ),
        pw.Expanded(
          flex: 18,
          child: pw.Text(
            earnVal,
            textAlign: pw.TextAlign.right,
            style: pw.TextStyle(
              fontSize: 8.5,
              fontWeight: bold ? pw.FontWeight.bold : pw.FontWeight.normal,
              color: ink,
            ),
          ),
        ),
        pw.SizedBox(width: 14),
        pw.Expanded(
          flex: 32,
          child: pw.Text(
            dedLabel,
            style: pw.TextStyle(
              fontSize: 8.5,
              fontWeight: bold ? pw.FontWeight.bold : pw.FontWeight.normal,
              color: ink,
            ),
          ),
        ),
        pw.Expanded(
          flex: 18,
          child: pw.Text(
            dedVal,
            textAlign: pw.TextAlign.right,
            style: pw.TextStyle(
              fontSize: 8.5,
              fontWeight: bold ? pw.FontWeight.bold : pw.FontWeight.normal,
              color: ink,
            ),
          ),
        ),
      ],
    ),
  );

  doc.addPage(
    pw.Page(
      pageFormat: PdfPageFormat.a4,
      margin: pw.EdgeInsets.zero,
      build: (ctx) => pw.Column(
        crossAxisAlignment: pw.CrossAxisAlignment.stretch,
        children: [
          // Top Espresso Banner
          pw.Container(
            color: espresso,
            padding: const pw.EdgeInsets.fromLTRB(32, 24, 32, 20),
            child: pw.Row(
              crossAxisAlignment: pw.CrossAxisAlignment.start,
              mainAxisAlignment: pw.MainAxisAlignment.spaceBetween,
              children: [
                pw.Column(
                  crossAxisAlignment: pw.CrossAxisAlignment.start,
                  children: [
                    if (logoBytes != null)
                      pw.Image(
                        pw.MemoryImage(logoBytes),
                        width: 122,
                        fit: pw.BoxFit.contain,
                      )
                    else
                      pw.Text(
                        'DRIPZY',
                        style: pw.TextStyle(
                          fontSize: 22,
                          fontWeight: pw.FontWeight.bold,
                          color: gold,
                        ),
                      ),
                    pw.SizedBox(height: 6),
                    pw.Text(
                      slip.branch,
                      style: pw.TextStyle(
                        fontSize: 8.5,
                        color: PdfColor.fromInt(0xffdcd6cc),
                      ),
                    ),
                    pw.Text(
                      slip.address,
                      style: pw.TextStyle(
                        fontSize: 8.5,
                        color: PdfColor.fromInt(0xffdcd6cc),
                      ),
                    ),
                  ],
                ),
                pw.Column(
                  crossAxisAlignment: pw.CrossAxisAlignment.end,
                  children: [
                    pw.Text(
                      'SALARY PAYSLIP',
                      style: pw.TextStyle(
                        fontSize: 16,
                        fontWeight: pw.FontWeight.bold,
                        color: PdfColors.white,
                      ),
                    ),
                    pw.SizedBox(height: 4),
                    pw.Text(
                      'Pay Period: ${slip.periodStart} to ${slip.periodEnd}',
                      style: pw.TextStyle(fontSize: 8.5, color: gold),
                    ),
                    pw.SizedBox(height: 7),
                    pw.Container(
                      padding: const pw.EdgeInsets.symmetric(
                        horizontal: 10,
                        vertical: 4,
                      ),
                      decoration: pw.BoxDecoration(
                        color: badgeColor,
                        borderRadius: pw.BorderRadius.circular(5),
                      ),
                      child: pw.Text(
                        stageUpper,
                        style: pw.TextStyle(
                          fontSize: 7.5,
                          fontWeight: pw.FontWeight.bold,
                          color: PdfColors.white,
                        ),
                      ),
                    ),
                  ],
                ),
              ],
            ),
          ),
          pw.Container(height: 5, color: gold),

          // Body Content
          pw.Expanded(
            child: pw.Padding(
              padding: const pw.EdgeInsets.fromLTRB(32, 22, 32, 20),
              child: pw.Column(
                crossAxisAlignment: pw.CrossAxisAlignment.stretch,
                children: [
                  // Employee Details Card
                  pw.Container(
                    padding: const pw.EdgeInsets.all(14),
                    decoration: pw.BoxDecoration(
                      color: subtle,
                      borderRadius: pw.BorderRadius.circular(7),
                      border: pw.Border.all(color: line, width: 0.7),
                    ),
                    child: pw.Column(
                      crossAxisAlignment: pw.CrossAxisAlignment.start,
                      children: [
                        pw.Text(
                          'EMPLOYEE DETAILS',
                          style: pw.TextStyle(
                            fontSize: 7.5,
                            fontWeight: pw.FontWeight.bold,
                            color: goldDark,
                          ),
                        ),
                        pw.SizedBox(height: 7),
                        pw.Row(
                          crossAxisAlignment: pw.CrossAxisAlignment.start,
                          children: [
                            pw.Expanded(
                              child: pw.Column(
                                children: [
                                  infoRow('Employee Name', slip.employeeName),
                                  infoRow('Employee ID', slip.code),
                                  infoRow('Designation', slip.position),
                                ],
                              ),
                            ),
                            pw.SizedBox(width: 14),
                            pw.Expanded(
                              child: pw.Column(
                                children: [
                                  infoRow('Date of Joining', slip.joined),
                                  infoRow('Salary Basis', slip.basis),
                                  infoRow('Issued Date (IST)', issuedDate),
                                ],
                              ),
                            ),
                          ],
                        ),
                      ],
                    ),
                  ),
                  pw.SizedBox(height: 16),

                  // Attendance Summary Strip
                  pw.Container(
                    decoration: pw.BoxDecoration(
                      borderRadius: pw.BorderRadius.circular(6),
                      border: pw.Border.all(color: line, width: 0.7),
                    ),
                    child: pw.Row(
                      children: [
                        pw.Expanded(
                          child: pw.Padding(
                            padding: const pw.EdgeInsets.symmetric(vertical: 7),
                            child: pw.Column(
                              children: [
                                pw.Text(
                                  'CYCLE DAYS',
                                  style: pw.TextStyle(fontSize: 6.5, color: muted),
                                ),
                                pw.SizedBox(height: 3),
                                pw.Text(
                                  slip.cycleDays?.toString() ?? '-',
                                  style: pw.TextStyle(
                                    fontSize: 11,
                                    fontWeight: pw.FontWeight.bold,
                                    color: ink,
                                  ),
                                ),
                              ],
                            ),
                          ),
                        ),
                        attCell('Scheduled', slip.scheduled),
                        attCell('Present', slip.present),
                        attCell('Week Off', slip.weekOff),
                        attCell('Leave', slip.leave),
                        attCell('Absent', slip.absent),
                      ],
                    ),
                  ),
                  pw.SizedBox(height: 18),

                  // Earnings vs Deductions Table
                  pw.Container(
                    decoration: pw.BoxDecoration(
                      borderRadius: pw.BorderRadius.circular(6),
                      border: pw.Border.all(color: line, width: 0.7),
                    ),
                    child: pw.Column(
                      children: [
                        pw.Container(
                          color: espresso,
                          padding: const pw.EdgeInsets.symmetric(
                            horizontal: 9,
                            vertical: 8,
                          ),
                          child: pw.Row(
                            children: [
                              pw.Expanded(
                                flex: 32,
                                child: pw.Text(
                                  'EARNINGS',
                                  style: pw.TextStyle(
                                    fontSize: 7.5,
                                    fontWeight: pw.FontWeight.bold,
                                    color: PdfColors.white,
                                  ),
                                ),
                              ),
                              pw.Expanded(
                                flex: 18,
                                child: pw.Text(
                                  'AMOUNT (INR)',
                                  textAlign: pw.TextAlign.right,
                                  style: pw.TextStyle(
                                    fontSize: 7.5,
                                    fontWeight: pw.FontWeight.bold,
                                    color: PdfColors.white,
                                  ),
                                ),
                              ),
                              pw.SizedBox(width: 14),
                              pw.Expanded(
                                flex: 32,
                                child: pw.Text(
                                  'DEDUCTIONS',
                                  style: pw.TextStyle(
                                    fontSize: 7.5,
                                    fontWeight: pw.FontWeight.bold,
                                    color: PdfColors.white,
                                  ),
                                ),
                              ),
                              pw.Expanded(
                                flex: 18,
                                child: pw.Text(
                                  'AMOUNT (INR)',
                                  textAlign: pw.TextAlign.right,
                                  style: pw.TextStyle(
                                    fontSize: 7.5,
                                    fontWeight: pw.FontWeight.bold,
                                    color: PdfColors.white,
                                  ),
                                ),
                              ),
                            ],
                          ),
                        ),
                        tableRow(
                          'Earned Base Salary',
                          fmtInr(slip.gross),
                          'Attendance / Unpaid Leave',
                          fmtInr(slip.deduction),
                        ),
                        tableRow(
                          'Allowances',
                          fmtInr(slip.allowance),
                          'Salary Advance Repayment',
                          fmtInr(slip.advance),
                        ),
                        tableRow(
                          'Overtime Pay',
                          fmtInr(slip.ot),
                          'Statutory Deductions',
                          fmtInr(slip.statutory),
                        ),
                        tableRow(
                          'Bonus / Incentives',
                          fmtInr(slip.bonus),
                          'Other Deductions / Adjustments',
                          fmtInr(otherDed),
                        ),
                        tableRow(
                          'TOTAL EARNINGS',
                          fmtInr(totalEarnings),
                          'TOTAL DEDUCTIONS',
                          fmtInr(totalDeductions),
                          bold: true,
                        ),
                      ],
                    ),
                  ),
                  pw.SizedBox(height: 18),

                  // Net Salary Payable Box
                  pw.Container(
                    padding: const pw.EdgeInsets.symmetric(
                      horizontal: 16,
                      vertical: 14,
                    ),
                    decoration: pw.BoxDecoration(
                      color: goldSoft,
                      borderRadius: pw.BorderRadius.circular(8),
                      border: pw.Border.all(color: gold, width: 1.4),
                    ),
                    child: pw.Column(
                      crossAxisAlignment: pw.CrossAxisAlignment.stretch,
                      children: [
                        pw.Row(
                          mainAxisAlignment: pw.MainAxisAlignment.spaceBetween,
                          crossAxisAlignment: pw.CrossAxisAlignment.center,
                          children: [
                            pw.Text(
                              'NET SALARY PAYABLE',
                              style: pw.TextStyle(
                                fontSize: 9,
                                fontWeight: pw.FontWeight.bold,
                                color: goldDark,
                              ),
                            ),
                            pw.Text(
                              'INR ${fmtInr(slip.net)}',
                              style: pw.TextStyle(
                                fontSize: 19,
                                fontWeight: pw.FontWeight.bold,
                                color: espresso,
                              ),
                            ),
                          ],
                        ),
                        pw.SizedBox(height: 6),
                        pw.Text(
                          'Amount in words: ${numberToIndianWords(slip.net / 100.0)}',
                          style: pw.TextStyle(
                            fontSize: 8,
                            fontStyle: pw.FontStyle.italic,
                            color: muted,
                          ),
                        ),
                      ],
                    ),
                  ),
                  pw.SizedBox(height: 16),

                  // Payment & Advance Balance Summary
                  pw.Container(
                    padding: const pw.EdgeInsets.all(12),
                    decoration: pw.BoxDecoration(
                      borderRadius: pw.BorderRadius.circular(6),
                      border: pw.Border.all(color: line, width: 0.7),
                    ),
                    child: pw.Column(
                      crossAxisAlignment: pw.CrossAxisAlignment.start,
                      children: [
                        pw.Text(
                          'PAYMENT & BALANCE SUMMARY',
                          style: pw.TextStyle(
                            fontSize: 7.5,
                            fontWeight: pw.FontWeight.bold,
                            color: goldDark,
                          ),
                        ),
                        pw.SizedBox(height: 6),
                        pw.Row(
                          mainAxisAlignment: pw.MainAxisAlignment.spaceBetween,
                          children: [
                            pw.Text(
                              'Contractual Base: INR ${fmtInr(slip.contract)}',
                              style: pw.TextStyle(fontSize: 8.5, color: ink),
                            ),
                            pw.Text(
                              'Remaining Advance Balance: INR ${fmtInr(slip.outstandingAdvance)}',
                              style: pw.TextStyle(fontSize: 8.5, color: ink),
                            ),
                          ],
                        ),
                        if (slip.paymentReference != null &&
                            slip.paymentReference!.isNotEmpty) ...[
                          pw.SizedBox(height: 4),
                          pw.Text(
                            'Payment Ref: ${slip.paymentReference}',
                            style: pw.TextStyle(fontSize: 8, color: muted),
                          ),
                        ],
                      ],
                    ),
                  ),
                  if (stageUpper == 'DRAFT') ...[
                    pw.SizedBox(height: 14),
                    pw.Text(
                      'PRELIMINARY DRAFT - Not confirmed for payment until approved by the Owner.',
                      textAlign: pw.TextAlign.center,
                      style: pw.TextStyle(
                        fontSize: 8,
                        fontWeight: pw.FontWeight.bold,
                        color: PdfColor.fromInt(0xffb47814),
                      ),
                    ),
                  ],

                  pw.Spacer(),

                  // Signatures
                  pw.Row(
                    mainAxisAlignment: pw.MainAxisAlignment.spaceBetween,
                    children: [
                      pw.Column(
                        crossAxisAlignment: pw.CrossAxisAlignment.start,
                        children: [
                          pw.Container(width: 150, height: 0.8, color: line),
                          pw.SizedBox(height: 4),
                          pw.Text(
                            'Authorized Signatory',
                            style: pw.TextStyle(
                              fontSize: 8.5,
                              fontWeight: pw.FontWeight.bold,
                              color: ink,
                            ),
                          ),
                          pw.Text(
                            'For DRIPZY | ${slip.branch}',
                            style: pw.TextStyle(fontSize: 7.5, color: muted),
                          ),
                        ],
                      ),
                      pw.Column(
                        crossAxisAlignment: pw.CrossAxisAlignment.end,
                        children: [
                          pw.Container(width: 150, height: 0.8, color: line),
                          pw.SizedBox(height: 4),
                          pw.Text(
                            'Employee Signature',
                            style: pw.TextStyle(
                              fontSize: 8.5,
                              fontWeight: pw.FontWeight.bold,
                              color: ink,
                            ),
                          ),
                          pw.Text(
                            slip.employeeName,
                            style: pw.TextStyle(fontSize: 7.5, color: muted),
                          ),
                        ],
                      ),
                    ],
                  ),
                  pw.SizedBox(height: 16),

                  // Footer
                  pw.Container(height: 1.2, color: gold),
                  pw.SizedBox(height: 6),
                  pw.Text(
                    'This is a computer-generated salary payslip issued by DRIPZY Workforce (Asia/Kolkata | INR).',
                    textAlign: pw.TextAlign.center,
                    style: pw.TextStyle(fontSize: 7.5, color: muted),
                  ),
                  pw.SizedBox(height: 2),
                  pw.Text(
                    'Confidential - for the named employee and authorized administrators only.',
                    textAlign: pw.TextAlign.center,
                    style: pw.TextStyle(fontSize: 7.5, color: muted),
                  ),
                ],
              ),
            ),
          ),
        ],
      ),
    ),
  );

  return doc.save();
}

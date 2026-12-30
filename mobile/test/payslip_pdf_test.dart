import 'dart:convert';
import 'package:flutter_test/flutter_test.dart';
import 'package:workforce/payslip_pdf.dart';

void main() {
  test('formats Indian currency and words correctly', () {
    expect(fmtInr(1706538), '17,065.38');
    expect(fmtInr(123456789), '12,34,567.89');
    expect(numberToIndianWords(17065.38), 'Rupees Seventeen Thousand Sixty Five Only');
    expect(numberToIndianWords(0), 'Rupees Zero Only');
  });

  test('builds valid official DRIPZY A4 PDF bytes', () async {
    final bytes = await buildOfficialDripzyPayslipPdf(
      const OfficialPayslipData(
        employeeName: 'Arun Kumar',
        code: 'DZ1001',
        position: 'Kitchen Lead',
        joined: '2026-06-15',
        basis: 'Monthly',
        branch: 'Dripzy_Kitchen',
        address: 'Appaswamy Salai, Tiruvallur, TN',
        periodStart: '2026-11-01',
        periodEnd: '2026-11-30',
        stage: 'Approved',
        cycleDays: 30,
        scheduled: 26,
        present: 25,
        weekOff: 4,
        leave: 1,
        absent: 0,
        contract: 1800000,
        gross: 1800000,
        allowance: 50000,
        ot: 0,
        bonus: 100000,
        deduction: 0,
        advance: 200000,
        statutory: 0,
        adjustment: 0,
        outstandingAdvance: 100000,
        net: 1750000,
      ),
      wordmarkBytes: null,
    );
    expect(bytes.length, greaterThan(2000));
    expect(ascii.decode(bytes.sublist(0, 4)), '%PDF');
  });
}

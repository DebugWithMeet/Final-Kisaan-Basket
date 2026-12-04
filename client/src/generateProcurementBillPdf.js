import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';

/**
 * Internal Farmer Procurement & Supplier Payment Voucher PDF.
 * Visually distinct from Customer Sales Invoice (slate/amber voucher layout).
 */
export const downloadProcurementBillPdf = (bill) => {
  if (!bill) return;

  const doc = new jsPDF();
  const procDate = bill.procurementDate
    ? new Date(bill.procurementDate).toLocaleDateString('en-IN')
    : new Date().toLocaleDateString('en-IN');

  // Slate/Navy Voucher Banner with Amber Accent Strip
  doc.setFillColor(30, 41, 59);
  doc.rect(0, 0, 210, 34, 'F');
  doc.setFillColor(217, 119, 6);
  doc.rect(0, 34, 210, 2.5, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.text('KISAAN BASKET — PROCUREMENT VOUCHER', 14, 15);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.text('Internal Farmer Supply & Payout Settlement Document', 14, 23);
  doc.text(`Voucher No: ${bill.billNumber}`, 14, 29);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text('FARMER PAYOUT BILL', 196, 17, { align: 'right' });
  doc.setFontSize(9.5);
  doc.text(`Payout Status: ${bill.payoutStatus || 'PENDING'}`, 196, 25, {
    align: 'right',
  });

  // Left: Voucher Metadata | Right: Farmer & Farm Details
  doc.setTextColor(30, 41, 59);
  doc.setFontSize(10);
  doc.setFont('helvetica', 'bold');
  doc.text('Procurement & Payout Details', 14, 46);
  doc.text('Supplier / Farmer Details', 112, 46);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.text(`Bill Number: ${bill.billNumber}`, 14, 53);
  doc.text(`Procurement Date: ${procDate}`, 14, 59);
  doc.text(
    `Order Reference: ${bill.orderCode || (bill.orderId ? `KB/${String(bill.orderId).slice(-6).toUpperCase()}` : 'Direct Procurement')}`,
    14,
    65
  );
  doc.text(`Payout Status: ${bill.payoutStatus || 'PENDING'}`, 14, 71);
  if (bill.paymentDate) {
    doc.text(
      `Payment Date: ${new Date(bill.paymentDate).toLocaleDateString('en-IN')}`,
      14,
      77
    );
  }
  if (bill.paymentReference) {
    doc.text(`Payment Ref: ${bill.paymentReference}`, 14, 83);
  }

  doc.text(`Farmer: ${bill.farmerName || 'Farmer'}`, 112, 53);
  doc.text(`Farmer ID: ${String(bill.farmerId || '').slice(-8).toUpperCase()}`, 112, 59);
  doc.text(`Farm Name: ${bill.farmName || 'N/A'}`, 112, 65);
  if (bill.farmerPhone) doc.text(`Phone: ${bill.farmerPhone}`, 112, 71);
  const farmAddrLines = doc.splitTextToSize(
    `Farm Location: ${bill.farmAddress || 'N/A'}`,
    84
  );
  doc.text(farmAddrLines, 112, 77);

  // Supplied Items Table
  const rows = (bill.items || []).map((item, idx) => [
    idx + 1,
    item.name,
    item.unitLabel || '-',
    item.quantity,
    `Rs. ${Number(item.agreedRate || 0).toFixed(2)}`,
    `Rs. ${Number(item.itemTotal || 0).toFixed(2)}`,
  ]);

  autoTable(doc, {
    startY: 96,
    head: [['#', 'Supplied Product', 'Unit', 'Qty', 'Agreed Rate', 'Amount']],
    body: rows,
    headStyles: { fillColor: [30, 41, 59], textColor: 255, fontStyle: 'bold' },
    alternateRowStyles: { fillColor: [248, 250, 252] },
    styles: { fontSize: 9.5, cellPadding: 4 },
  });

  const y = doc.lastAutoTable.finalY + 12;
  doc.setFontSize(10);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(30, 41, 59);
  doc.text(
    `Gross Procurement Amount: Rs. ${Number(bill.grossAmount || 0).toFixed(2)}`,
    196,
    y,
    { align: 'right' }
  );
  doc.text(
    `Less Quality Deductions: Rs. ${Number(bill.qualityDeductions || 0).toFixed(2)}`,
    196,
    y + 6,
    { align: 'right' }
  );
  doc.text(
    `Less Other Procurement Charges: Rs. ${Number(bill.otherCharges || 0).toFixed(2)}`,
    196,
    y + 12,
    { align: 'right' }
  );

  doc.setFontSize(12);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(180, 83, 9);
  doc.text(
    `Net Payable to Farmer: Rs. ${Number(bill.netPayableAmount || 0).toFixed(2)}`,
    196,
    y + 21,
    { align: 'right' }
  );

  if (bill.notes) {
    doc.setFontSize(9);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(71, 85, 105);
    const noteLines = doc.splitTextToSize(`Notes: ${bill.notes}`, 182);
    doc.text(noteLines, 14, y + 32);
  }

  doc.save(`KisaanBasket_Procurement_${bill.billNumber}.pdf`);
};

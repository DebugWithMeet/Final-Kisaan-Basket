import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';

export const downloadStructuredInvoicePdf = (invoice) => {
  if (!invoice) return;

  const doc = new jsPDF();
  const invDate = invoice.invoiceDate
    ? new Date(invoice.invoiceDate).toLocaleString('en-IN')
    : new Date().toLocaleString('en-IN');

  const orderCode = `KB/${String(invoice.orderId?._id || invoice.orderId)
    .slice(-6)
    .toUpperCase()}`;

  // Header
  doc.setFillColor(46, 125, 50);
  doc.rect(0, 0, 210, 34, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.text(invoice.businessDetails?.name || 'Farm Basket (Kisaan Basket)', 14, 15);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.text(
    invoice.businessDetails?.tagline || 'Direct Farm-to-Home Fresh Produce Marketplace',
    14,
    22
  );
  doc.text(
    `Support: ${invoice.businessDetails?.supportEmail || 'support@kisaanbasket.com'}`,
    14,
    28
  );

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.text('CUSTOMER SALES INVOICE', 196, 18, { align: 'right' });

  // Invoice & Customer Metadata
  doc.setTextColor(31, 41, 55);
  doc.setFontSize(10);
  doc.setFont('helvetica', 'bold');
  doc.text('Invoice Details', 14, 45);
  doc.text('Billed To', 115, 45);

  doc.setFont('helvetica', 'normal');
  doc.text(`Invoice No: ${invoice.invoiceNumber}`, 14, 52);
  doc.text(`Invoice Date: ${invDate}`, 14, 58);
  doc.text(`Order ID: ${orderCode}`, 14, 64);
  doc.text(`Payment Method: ${invoice.paymentMethod || 'COD'}`, 14, 70);
  doc.text(`Payment Status: ${invoice.paymentStatus || 'PENDING'}`, 14, 76);
  if (invoice.paymentId) {
    doc.text(`Transaction ID: ${invoice.paymentId}`, 14, 82);
  }

  const cust = invoice.customerDetails || {};
  doc.text(cust.name || 'Customer', 115, 52);
  if (cust.email) doc.text(`Email: ${cust.email}`, 115, 58);
  if (cust.phone) doc.text(`Phone: ${cust.phone}`, 115, 64);
  const addrLines = doc.splitTextToSize(
    `Address: ${cust.shippingAddress || 'N/A'}`,
    80
  );
  doc.text(addrLines, 115, 70);

  // Items Table (with supplying Farm & Farmer)
  const rows = (invoice.items || []).map((item, idx) => [
    idx + 1,
    item.name,
    item.farmName
      ? `${item.farmName}${item.farmerName ? ` (${item.farmerName})` : ''}`
      : item.farmerName || 'Local Farm',
    item.unitLabel || '-',
    item.quantity,
    `Rs. ${Number(item.unitPrice || 0).toFixed(2)}`,
    `Rs. ${Number(item.itemTotal || 0).toFixed(2)}`,
  ]);

  autoTable(doc, {
    startY: 94,
    head: [['#', 'Product', 'Farm / Supplier', 'Unit', 'Qty', 'Rate', 'Total']],
    body: rows,
    headStyles: { fillColor: [46, 125, 50], textColor: 255, fontStyle: 'bold' },
    alternateRowStyles: { fillColor: [246, 251, 244] },
    styles: { fontSize: 9, cellPadding: 3.5 },
  });

  const y = doc.lastAutoTable.finalY + 12;
  doc.setFontSize(10);
  doc.setFont('helvetica', 'normal');
  doc.text(`Subtotal: Rs. ${Number(invoice.subtotal || 0).toFixed(2)}`, 196, y, {
    align: 'right',
  });
  doc.text(
    `Delivery Charges: Rs. ${Number(invoice.deliveryCharges || 0).toFixed(2)}`,
    196,
    y + 6,
    { align: 'right' }
  );
  doc.text(
    `Discount: Rs. ${Number(invoice.discountAmount || 0).toFixed(2)}`,
    196,
    y + 12,
    { align: 'right' }
  );
  doc.text(
    `Applicable GST / Taxes: Rs. ${Number(invoice.taxAmount || 0).toFixed(2)} (N/A)`,
    196,
    y + 18,
    { align: 'right' }
  );

  doc.setFontSize(12);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(27, 94, 32);
  doc.text(
    `Final Payable Amount: Rs. ${Number(invoice.finalPayableAmount || 0).toFixed(2)}`,
    196,
    y + 27,
    { align: 'right' }
  );

  doc.save(`FarmBasket_Invoice_${invoice.invoiceNumber}.pdf`);
};

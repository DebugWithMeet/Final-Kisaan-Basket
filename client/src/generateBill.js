import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';

export const downloadOrderBill = (order, customerInfo = {}) => {
  const doc = new jsPDF();
  const orderCode = `KB/${String(order._id).slice(-6).toUpperCase()}`;
  const orderDate = order.createdAt
    ? new Date(order.createdAt).toLocaleString('en-IN')
    : new Date().toLocaleString('en-IN');

  // Header Banner
  doc.setFillColor(27, 94, 32);
  doc.rect(0, 0, 210, 32, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFontSize(20);
  doc.setFont('helvetica', 'bold');
  doc.text('KISAAN BASKET', 14, 15);

  doc.setFontSize(10);
  doc.setFont('helvetica', 'normal');
  doc.text('Fresh Farm-to-Home Fruits & Vegetables', 14, 23);

  doc.setFontSize(14);
  doc.setFont('helvetica', 'bold');
  doc.text('TAX INVOICE / BILL', 196, 18, { align: 'right' });

  // Order & Customer Details
  doc.setTextColor(33, 33, 33);
  doc.setFontSize(10);
  doc.setFont('helvetica', 'bold');
  doc.text('Order Details:', 14, 44);
  doc.text('Bill To:', 120, 44);

  doc.setFont('helvetica', 'normal');
  doc.text(`Invoice No: ${orderCode}`, 14, 51);
  doc.text(`Date: ${orderDate}`, 14, 57);
  doc.text(`Payment: ${order.paymentMethod || 'COD'}`, 14, 63);
  doc.text(`Status: ${order.status || 'PENDING'}`, 14, 69);

  const customerName = customerInfo.name || order.customerId?.name || 'Customer';
  const customerPhone = customerInfo.phone || order.customerId?.phone || '';
  const customerEmail = customerInfo.email || order.customerId?.email || '';

  doc.text(customerName, 120, 51);
  if (customerPhone) doc.text(`Phone: ${customerPhone}`, 120, 57);
  if (customerEmail) doc.text(`Email: ${customerEmail}`, 120, 63);

  const addressLines = doc.splitTextToSize(
    `Address: ${order.shippingAddress || 'N/A'}`,
    76
  );
  doc.text(addressLines, 120, 69);

  // Items Table
  const tableRows = (order.items || []).map((item, idx) => [
    idx + 1,
    item.name,
    item.unitLabel || '-',
    item.quantity,
    `Rs. ${Number(item.price).toFixed(2)}`,
    `Rs. ${(Number(item.price) * Number(item.quantity)).toFixed(2)}`,
  ]);

  autoTable(doc, {
    startY: 85,
    head: [['#', 'Product', 'Unit', 'Qty', 'Price', 'Total']],
    body: tableRows,
    headStyles: { fillColor: [46, 125, 50], textColor: 255, fontStyle: 'bold' },
    alternateRowStyles: { fillColor: [244, 249, 244] },
    styles: { fontSize: 10, cellPadding: 4 },
  });

  // Grand Total
  const finalY = doc.lastAutoTable.finalY + 12;
  doc.setFontSize(12);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(27, 94, 32);
  doc.text(
    `Grand Total: Rs. ${Number(order.totalAmount || 0).toFixed(2)}`,
    196,
    finalY,
    { align: 'right' }
  );

  // Footer
  doc.setFontSize(9);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(110, 110, 110);
  doc.text(
    'Thank you for supporting local farmers with Kisaan Basket!',
    105,
    finalY + 18,
    { align: 'center' }
  );

  doc.save(`KisaanBasket_Bill_${orderCode.replace('/', '_')}.pdf`);
};
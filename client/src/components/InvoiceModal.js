import React from 'react';
import { downloadStructuredInvoicePdf } from '../generateInvoicePdf';

function InvoiceModal({ invoice, onClose }) {
  if (!invoice) return null;

  const orderCode = `KB/${String(invoice.orderId?._id || invoice.orderId)
    .slice(-6)
    .toUpperCase()}`;

  return (
    <div
      className="kb-modal-overlay"
      role="dialog"
      aria-modal="true"
      aria-label={`Invoice ${invoice.invoiceNumber}`}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="kb-modal-card kb-invoice-modal">
        <div className="kb-modal-header">
          <div>
            <h3>Invoice {invoice.invoiceNumber}</h3>
            <p className="kb-modal-sub">
              {invoice.businessDetails?.name || 'Farm Basket (Kisaan Basket)'} —{' '}
              {invoice.businessDetails?.supportEmail || 'support@kisaanbasket.com'}
            </p>
          </div>
          <button
            type="button"
            className="kb-modal-close"
            onClick={onClose}
            aria-label="Close invoice"
          >
            ×
          </button>
        </div>

        <div className="kb-invoice-meta-grid">
          <div className="kb-invoice-box">
            <h4>Invoice &amp; Order Details</h4>
            <p>
              <strong>Invoice Number:</strong> {invoice.invoiceNumber}
            </p>
            <p>
              <strong>Invoice Date:</strong>{' '}
              {new Date(invoice.invoiceDate).toLocaleString('en-IN')}
            </p>
            <p>
              <strong>Order ID:</strong> {orderCode}
            </p>
            <p>
              <strong>Payment:</strong> {invoice.paymentMethod} ({invoice.paymentStatus})
            </p>
            {invoice.paymentId && (
              <p>
                <strong>Transaction ID:</strong> {invoice.paymentId}
              </p>
            )}
          </div>

          <div className="kb-invoice-box">
            <h4>Customer Details</h4>
            <p>
              <strong>Name:</strong> {invoice.customerDetails?.name || 'Customer'}
            </p>
            {invoice.customerDetails?.email && (
              <p>
                <strong>Email:</strong> {invoice.customerDetails.email}
              </p>
            )}
            {invoice.customerDetails?.phone && (
              <p>
                <strong>Phone:</strong> {invoice.customerDetails.phone}
              </p>
            )}
            <p>
              <strong>Address:</strong>{' '}
              {invoice.customerDetails?.shippingAddress || 'N/A'}
            </p>
          </div>
        </div>

        <div className="kb-table-wrapper" style={{ marginBottom: '16px' }}>
          <table className="sfl-table">
            <thead>
              <tr>
                <th>Product</th>
                <th>Supplied By (Farm)</th>
                <th>Unit</th>
                <th>Qty</th>
                <th>Unit Price</th>
                <th>Item Total</th>
              </tr>
            </thead>
            <tbody>
              {(invoice.items || []).map((item, idx) => (
                <tr key={idx}>
                  <td>
                    <strong>{item.name}</strong>
                  </td>
                  <td>
                    <strong>{item.farmName || 'Local Farm'}</strong>
                    {(item.farmerName || item.farmAddress) && (
                      <div className="sfl-sub-cell">
                        {[item.farmerName, item.farmAddress]
                          .filter(Boolean)
                          .join(' • ')}
                      </div>
                    )}
                  </td>
                  <td>{item.unitLabel || '-'}</td>
                  <td>{item.quantity}</td>
                  <td>₹{Number(item.unitPrice || 0).toFixed(2)}</td>
                  <td>
                    <strong>₹{Number(item.itemTotal || 0).toFixed(2)}</strong>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="kb-invoice-totals">
          <div className="kb-summary-row">
            <span>Subtotal</span>
            <strong>₹{Number(invoice.subtotal || 0).toFixed(2)}</strong>
          </div>
          <div className="kb-summary-row">
            <span>Delivery Charges</span>
            <strong>₹{Number(invoice.deliveryCharges || 0).toFixed(2)}</strong>
          </div>
          {Number(invoice.discountAmount || 0) > 0 && (
            <div className="kb-summary-row">
              <span>Discount</span>
              <strong>− ₹{Number(invoice.discountAmount).toFixed(2)}</strong>
            </div>
          )}
          <div className="kb-summary-row">
            <span>Applicable GST / Taxes</span>
            <strong>
              ₹{Number(invoice.taxAmount || 0).toFixed(2)} (Not applicable)
            </strong>
          </div>
          <div className="kb-summary-total" style={{ marginBottom: '16px' }}>
            <span>Final Payable Amount</span>
            <span>₹{Number(invoice.finalPayableAmount || 0).toFixed(2)}</span>
          </div>
        </div>

        <div className="kb-invoice-actions">
          <button
            type="button"
            className="kb-download-bill-btn"
            onClick={() => downloadStructuredInvoicePdf(invoice)}
          >
            Download Invoice (PDF)
          </button>
          <button type="button" className="kb-btn-secondary" onClick={onClose}>
            Close
          </button>
        </div>
      </div>
    </div>
  );
}

export default InvoiceModal;

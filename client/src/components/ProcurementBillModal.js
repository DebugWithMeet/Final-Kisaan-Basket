import React from 'react';
import { downloadProcurementBillPdf } from '../generateProcurementBillPdf';

function ProcurementBillModal({ bill, onClose }) {
  if (!bill) return null;

  return (
    <div
      className="kb-modal-overlay"
      role="dialog"
      aria-modal="true"
      aria-label={`Procurement Bill ${bill.billNumber}`}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="kb-modal-card kb-invoice-modal">
        <div
          className="kb-modal-header"
          style={{
            borderBottom: '3px solid #d97706',
            paddingBottom: '12px',
          }}
        >
          <div>
            <span
              style={{
                display: 'inline-block',
                fontSize: '0.72rem',
                fontWeight: 700,
                letterSpacing: '0.06em',
                textTransform: 'uppercase',
                background: '#1e293b',
                color: '#fef3c7',
                padding: '3px 8px',
                borderRadius: '4px',
                marginBottom: '6px',
              }}
            >
              Internal Farmer Procurement Voucher
            </span>
            <h3 style={{ margin: 0 }}>Procurement Bill {bill.billNumber}</h3>
            <p className="kb-modal-sub">
              Payable by Kisaan Basket to Supplier / Farmer
            </p>
          </div>
          <button
            type="button"
            className="kb-modal-close"
            onClick={onClose}
            aria-label="Close procurement bill"
          >
            ×
          </button>
        </div>

        <div className="kb-invoice-meta-grid">
          <div className="kb-invoice-box">
            <h4>Voucher &amp; Payout</h4>
            <p>
              <strong>Bill Number:</strong> {bill.billNumber}
            </p>
            <p>
              <strong>Procurement Date:</strong>{' '}
              {new Date(bill.procurementDate).toLocaleDateString('en-IN')}
            </p>
            <p>
              <strong>Order Reference:</strong>{' '}
              {bill.orderCode ||
                (bill.orderId
                  ? `KB/${String(bill.orderId).slice(-6).toUpperCase()}`
                  : 'Direct Procurement')}
            </p>
            <p>
              <strong>Payout Status:</strong>{' '}
              <span
                className={`kb-order-badge ${
                  bill.payoutStatus === 'PAID'
                    ? 'kb-status-verified'
                    : 'kb-status-pending'
                }`}
              >
                {bill.payoutStatus || 'PENDING'}
              </span>
            </p>
            {bill.paymentDate && (
              <p>
                <strong>Payment Date:</strong>{' '}
                {new Date(bill.paymentDate).toLocaleDateString('en-IN')}
              </p>
            )}
            {bill.paymentReference && (
              <p>
                <strong>Payment Ref:</strong> {bill.paymentReference}
              </p>
            )}
          </div>

          <div className="kb-invoice-box">
            <h4>Farmer &amp; Farm Details</h4>
            <p>
              <strong>Farmer:</strong> {bill.farmerName || 'Farmer'}
            </p>
            <p>
              <strong>Farmer ID:</strong>{' '}
              {String(bill.farmerId || '').slice(-8).toUpperCase()}
            </p>
            <p>
              <strong>Farm Name:</strong> {bill.farmName || 'N/A'}
            </p>
            {bill.farmerPhone && (
              <p>
                <strong>Phone:</strong> {bill.farmerPhone}
              </p>
            )}
            <p>
              <strong>Farm Location:</strong> {bill.farmAddress || 'N/A'}
            </p>
          </div>
        </div>

        <div className="kb-table-wrapper" style={{ marginBottom: '16px' }}>
          <table className="sfl-table">
            <thead>
              <tr>
                <th>Supplied Product</th>
                <th>Unit</th>
                <th>Qty</th>
                <th>Agreed Rate</th>
                <th>Item Total</th>
              </tr>
            </thead>
            <tbody>
              {(bill.items || []).map((item, idx) => (
                <tr key={idx}>
                  <td>
                    <strong>{item.name}</strong>
                  </td>
                  <td>{item.unitLabel || '-'}</td>
                  <td>{item.quantity}</td>
                  <td>₹{Number(item.agreedRate || 0).toFixed(2)}</td>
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
            <span>Gross Procurement Value</span>
            <strong>₹{Number(bill.grossAmount || 0).toFixed(2)}</strong>
          </div>
          <div className="kb-summary-row">
            <span>Quality Deductions</span>
            <strong>− ₹{Number(bill.qualityDeductions || 0).toFixed(2)}</strong>
          </div>
          <div className="kb-summary-row">
            <span>Other Procurement Charges</span>
            <strong>− ₹{Number(bill.otherCharges || 0).toFixed(2)}</strong>
          </div>
          <div className="kb-summary-total" style={{ marginBottom: '16px' }}>
            <span>Net Payable Amount</span>
            <span>₹{Number(bill.netPayableAmount || 0).toFixed(2)}</span>
          </div>
        </div>

        {bill.notes && (
          <p className="kb-muted-note" style={{ marginBottom: '12px' }}>
            <strong>Notes:</strong> {bill.notes}
          </p>
        )}

        <div className="kb-invoice-actions">
          <button
            type="button"
            className="kb-download-bill-btn"
            style={{ background: '#1e293b' }}
            onClick={() => downloadProcurementBillPdf(bill)}
          >
            Download Voucher (PDF)
          </button>
          <button type="button" className="kb-btn-secondary" onClick={onClose}>
            Close
          </button>
        </div>
      </div>
    </div>
  );
}

export default ProcurementBillModal;

import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import Navbar from '../components/Navbar';
import Footer from '../components/Footer';
import ProductReviewsModal from '../components/ProductReviewsModal';
import InvoiceModal from '../components/InvoiceModal';
import { downloadOrderBill } from '../generateBill';

const parseSafeJson = async (res) => {
  const text = await res.text();
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
};

const TRACKING_STEPS = [
  { key: 'PLACED', label: 'Placed', matches: ['PENDING', 'PLACED'] },
  { key: 'CONFIRMED', label: 'Confirmed', matches: ['CONFIRMED', 'ACCEPTED'] },
  { key: 'PROCESSING', label: 'Processing', matches: ['PROCESSING'] },
  { key: 'PACKED', label: 'Packed', matches: ['PACKED'] },
  { key: 'SHIPPED', label: 'Shipped', matches: ['SHIPPED'] },
  { key: 'OUT_FOR_DELIVERY', label: 'Out for Delivery', matches: ['OUT_FOR_DELIVERY'] },
  { key: 'DELIVERED', label: 'Delivered', matches: ['DELIVERED'] },
];

const CANCELLABLE_STATUSES = [
  'PENDING',
  'PLACED',
  'CONFIRMED',
  'ACCEPTED',
  'PROCESSING',
  'PACKED',
];

const getStepIndex = (status) => {
  const normalized = (status || 'PENDING').toUpperCase();
  const idx = TRACKING_STEPS.findIndex((step) => step.matches.includes(normalized));
  return idx === -1 ? 0 : idx;
};

function MyOrders() {
  const navigate = useNavigate();
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState({ text: '', type: '' });

  // Order cancellation state
  const [cancellingOrderId, setCancellingOrderId] = useState(null);
  const [cancelReason, setCancelReason] = useState('');
  const [submittingCancel, setSubmittingCancel] = useState(false);

  // Product review modal state
  const [reviewTarget, setReviewTarget] = useState(null);

  // Invoice management state
  const [invoicesByOrderId, setInvoicesByOrderId] = useState({});
  const [activeInvoice, setActiveInvoice] = useState(null);
  const [generatingInvoiceOrderId, setGeneratingInvoiceOrderId] = useState(null);

  const token = localStorage.getItem('token');

  useEffect(() => {
    if (!token) {
      navigate('/login');
      return;
    }

    const fetchOrdersAndInvoices = async () => {
      try {
        const [ordRes, invRes] = await Promise.all([
          fetch('http://localhost:5000/api/orders/my-orders', {
            headers: { Authorization: `Bearer ${token}` },
          }),
          fetch('http://localhost:5000/api/invoices/my-invoices', {
            headers: { Authorization: `Bearer ${token}` },
          }),
        ]);
        const data = await parseSafeJson(ordRes);

        if (!ordRes.ok || !data) {
          setError(data?.message || 'Failed to load orders.');
        } else {
          setOrders(Array.isArray(data) ? data : data.orders || []);
        }

        if (invRes.ok) {
          const invList = await parseSafeJson(invRes);
          const map = {};
          (Array.isArray(invList) ? invList : []).forEach((inv) => {
            const oid = String(inv.orderId?._id || inv.orderId);
            if (oid) map[oid] = inv;
          });
          setInvoicesByOrderId(map);
        }
      } catch (err) {
        setError('Server error while fetching orders.');
      } finally {
        setLoading(false);
      }
    };

    fetchOrdersAndInvoices();
  }, [navigate, token]);

  const handleOpenOrGenerateInvoice = async (orderId) => {
    const existing = invoicesByOrderId[String(orderId)];
    if (existing) {
      setActiveInvoice(existing);
      return;
    }

    setGeneratingInvoiceOrderId(orderId);
    setFeedback({ text: '', type: '' });
    try {
      const res = await fetch(
        `http://localhost:5000/api/invoices/generate/${orderId}`,
        {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}` },
        }
      );
      const data = await parseSafeJson(res);
      if (!res.ok) {
        if (data?.invoice) {
          setInvoicesByOrderId((prev) => ({
            ...prev,
            [String(orderId)]: data.invoice,
          }));
          setActiveInvoice(data.invoice);
        } else {
          setFeedback({
            text: data?.message || 'Could not generate invoice.',
            type: 'error',
          });
        }
        return;
      }

      if (data?.invoice) {
        setInvoicesByOrderId((prev) => ({
          ...prev,
          [String(orderId)]: data.invoice,
        }));
        setActiveInvoice(data.invoice);
      }
    } catch {
      setFeedback({
        text: 'Server error while generating invoice.',
        type: 'error',
      });
    } finally {
      setGeneratingInvoiceOrderId(null);
    }
  };

  const handleDownloadBill = (order) => {
    const loggedInUser = JSON.parse(localStorage.getItem('user') || '{}');
    downloadOrderBill(order, loggedInUser);
  };

  const handleOpenCancelForm = (orderId) => {
    setCancellingOrderId(orderId);
    setCancelReason('');
    setFeedback({ text: '', type: '' });
  };

  const handleConfirmCancel = async (e, orderId) => {
    e.preventDefault();
    if (!cancelReason.trim()) {
      setFeedback({ text: 'Please enter a reason for cancellation.', type: 'error' });
      return;
    }

    setSubmittingCancel(true);
    setFeedback({ text: '', type: '' });

    try {
      const res = await fetch(`http://localhost:5000/api/orders/${orderId}/cancel`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ reason: cancelReason.trim() }),
      });

      const data = await res.json();
      if (!res.ok) {
        setFeedback({
          text: data.message || 'Could not cancel order.',
          type: 'error',
        });
        return;
      }

      setOrders((prev) =>
        prev.map((o) => (o._id === orderId ? data.order : o))
      );
      setCancellingOrderId(null);
      setCancelReason('');
      setFeedback({ text: 'Order cancelled successfully.', type: 'success' });
    } catch {
      setFeedback({
        text: 'Server error while cancelling order.',
        type: 'error',
      });
    } finally {
      setSubmittingCancel(false);
    }
  };

  return (
    <div id="marketplace-top" className="kb-orders-page">
      <Navbar />

      <main className="kb-orders-content">
        <div className="kb-orders-header">
          <div>
            <h2 className="kb-orders-title">My Orders</h2>
            <p className="kb-orders-subtitle">
              Track your farm-fresh deliveries, cancel eligible orders, and download invoices
            </p>
          </div>
          <button
            type="button"
            className="kb-btn-secondary"
            onClick={() => navigate('/marketplace')}
          >
            Browse Marketplace
          </button>
        </div>

        {error && <div className="kb-orders-error">{error}</div>}
        {feedback.text && (
          <div
            className={`kb-market-toast ${
              feedback.type === 'error' ? 'kb-toast-error' : 'kb-toast-success'
            }`}
            role="status"
          >
            <span>{feedback.text}</span>
          </div>
        )}

        {loading ? (
          <div className="kb-loading-block">
            <p className="kb-orders-status">
              <span className="kb-spinner" aria-hidden="true" />
              Loading your orders...
            </p>
            <div className="kb-skeleton-orders" aria-hidden="true">
              {[1, 2, 3].map((n) => (
                <div key={n} className="kb-skeleton-order-card">
                  <div className="kb-skeleton-line kb-sk-md" />
                  <div className="kb-skeleton-line kb-sk-lg" />
                  <div className="kb-skeleton-line kb-sk-sm" />
                </div>
              ))}
            </div>
          </div>
        ) : orders.length === 0 ? (
          <div className="kb-orders-empty">
            <h3>No orders yet</h3>
            <p>You haven&apos;t placed any orders yet.</p>
            <button className="kb-orders-btn" onClick={() => navigate('/marketplace')}>
              Start Shopping
            </button>
          </div>
        ) : (
          <div className="kb-orders-list">
            {orders.map((order) => {
              const normalizedStatus = (order.status || 'PENDING').toUpperCase();
              const isCancelledOrRejected = ['CANCELLED', 'REJECTED'].includes(
                normalizedStatus
              );
              const isCancellable = CANCELLABLE_STATUSES.includes(normalizedStatus);
              const currentStepIdx = getStepIndex(normalizedStatus);

              return (
                <div key={order._id} className="kb-order-card">
                  <div className="kb-order-header">
                    <div>
                      <span className="kb-order-id">
                        Order #{order._id.slice(-6).toUpperCase()}
                      </span>
                      <span className="kb-order-date">
                        Placed on{' '}
                        {new Date(order.createdAt).toLocaleDateString('en-IN', {
                          day: 'numeric',
                          month: 'short',
                          year: 'numeric',
                        })}
                      </span>
                    </div>
                    <span
                      className={`kb-order-badge kb-status-${normalizedStatus
                        .toLowerCase()
                        .replace(/_/g, '-')}`}
                    >
                      {normalizedStatus.replace(/_/g, ' ')}
                    </span>
                  </div>

                  {/* Order Tracking Progress */}
                  {isCancelledOrRejected ? (
                    <div className="kb-order-cancelled-box">
                      <strong>
                        Order {normalizedStatus === 'REJECTED' ? 'Rejected' : 'Cancelled'}
                      </strong>
                      {order.cancellationReason && (
                        <p>Reason: {order.cancellationReason}</p>
                      )}
                      {order.cancelledAt && (
                        <span className="kb-order-cancel-time">
                          Cancelled on{' '}
                          {new Date(order.cancelledAt).toLocaleString('en-IN')}
                        </span>
                      )}
                    </div>
                  ) : (
                    <div className="kb-order-tracker" aria-label="Order tracking progress">
                      {TRACKING_STEPS.map((step, idx) => {
                        const completed = idx <= currentStepIdx;
                        const active = idx === currentStepIdx;
                        const historyMatch = (order.statusHistory || [])
                          .slice()
                          .reverse()
                          .find((h) => step.matches.includes((h.status || '').toUpperCase()));

                        return (
                          <div
                            key={step.key}
                            className={`kb-track-step ${completed ? 'completed' : ''} ${
                              active ? 'active' : ''
                            }`}
                          >
                            <div className="kb-track-dot">{completed ? '✓' : idx + 1}</div>
                            <div className="kb-track-label">{step.label}</div>
                            {historyMatch?.timestamp && (
                              <div className="kb-track-time">
                                {new Date(historyMatch.timestamp).toLocaleDateString('en-IN', {
                                  day: 'numeric',
                                  month: 'short',
                                })}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}

                  <div className="kb-order-items">
                    {order.items?.map((item, idx) => (
                      <div key={idx} className="kb-order-item-row">
                        <span>
                          {item.name} ({item.unitLabel}) × {item.quantity}
                        </span>
                        <div className="kb-order-item-right">
                          <strong>₹{item.price * item.quantity}</strong>
                          {normalizedStatus === 'DELIVERED' && item.productId ? (
                            <button
                              type="button"
                              className="kb-btn-link"
                              onClick={() =>
                                setReviewTarget({
                                  product: { _id: item.productId, name: item.name },
                                  orderId: order._id,
                                })
                              }
                            >
                              Rate &amp; Review
                            </button>
                          ) : !isCancelledOrRejected && item.productId ? (
                            <span className="kb-muted-note" style={{ fontSize: '0.82rem' }}>
                              Review after delivery
                            </span>
                          ) : null}
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Inline Cancellation Form */}
                  {cancellingOrderId === order._id && (
                    <form
                      className="kb-cancel-form"
                      onSubmit={(e) => handleConfirmCancel(e, order._id)}
                    >
                      <label htmlFor={`cancel-reason-${order._id}`}>
                        Reason for cancelling Order #{order._id.slice(-6).toUpperCase()}
                      </label>
                      <input
                        id={`cancel-reason-${order._id}`}
                        type="text"
                        value={cancelReason}
                        onChange={(e) => setCancelReason(e.target.value)}
                        placeholder="e.g., Ordered by mistake, delivery time too long..."
                        maxLength={300}
                        required
                      />
                      <div className="kb-cancel-form-actions">
                        <button
                          type="submit"
                          className="kb-cancel-order-btn"
                          disabled={submittingCancel}
                        >
                          {submittingCancel ? 'Cancelling...' : 'Confirm Cancellation'}
                        </button>
                        <button
                          type="button"
                          className="kb-btn-secondary"
                          onClick={() => setCancellingOrderId(null)}
                        >
                          Keep Order
                        </button>
                      </div>
                    </form>
                  )}

                  <div className="kb-order-footer">
                    <div className="kb-order-meta">
                      <p>
                        <strong>Address:</strong> {order.shippingAddress}
                      </p>
                      <p>
                        <strong>Payment:</strong> {order.paymentMethod || 'COD'}
                        {order.paymentId ? ` (${order.paymentId})` : ''}
                      </p>
                    </div>
                    <div className="kb-order-summary-actions">
                      <div className="kb-order-total">
                        <span>Total:</span> ₹{order.totalAmount}
                      </div>
                      <div className="kb-order-footer-btns">
                        {isCancellable && cancellingOrderId !== order._id && (
                          <button
                            type="button"
                            className="kb-cancel-order-btn"
                            onClick={() => handleOpenCancelForm(order._id)}
                          >
                            Cancel Order
                          </button>
                        )}
                        {!isCancelledOrRejected && (
                          <button
                            type="button"
                            className="kb-btn-secondary"
                            disabled={generatingInvoiceOrderId === order._id}
                            onClick={() => handleOpenOrGenerateInvoice(order._id)}
                          >
                            {generatingInvoiceOrderId === order._id
                              ? 'Generating...'
                              : invoicesByOrderId[String(order._id)]
                              ? 'View Invoice'
                              : 'Generate Invoice'}
                          </button>
                        )}
                        <button
                          type="button"
                          className="kb-download-bill-btn"
                          onClick={() => handleDownloadBill(order)}
                        >
                          Download Bill (PDF)
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </main>

      {reviewTarget && (
        <ProductReviewsModal
          product={reviewTarget.product}
          orderId={reviewTarget.orderId}
          onClose={() => setReviewTarget(null)}
        />
      )}

      {activeInvoice && (
        <InvoiceModal
          invoice={activeInvoice}
          onClose={() => setActiveInvoice(null)}
        />
      )}

      <Footer />
    </div>
  );
}

export default MyOrders;

import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import Navbar from '../components/Navbar';
import Footer from '../components/Footer';
import { downloadOrderBill } from '../generateBill';

function MyOrders() {
  const navigate = useNavigate();
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const token = localStorage.getItem('token');

  useEffect(() => {
    if (!token) {
      navigate('/login');
      return;
    }

    const fetchOrders = async () => {
      try {
        const res = await fetch('http://localhost:5000/api/orders/my-orders', {
          headers: { Authorization: `Bearer ${token}` },
        });
        const data = await res.json();

        if (!res.ok) {
          setError(data.message || 'Failed to load orders.');
        } else {
          setOrders(Array.isArray(data) ? data : data.orders || []);
        }
      } catch (err) {
        setError('Server error while fetching orders.');
      } finally {
        setLoading(false);
      }
    };

    fetchOrders();
  }, [navigate, token]);

  const handleDownloadBill = (order) => {
    const loggedInUser = JSON.parse(localStorage.getItem('user') || '{}');
    downloadOrderBill(order, loggedInUser);
  };

  return (
    <div id="marketplace-top" className="kb-orders-page">
      <Navbar />

      <main className="kb-orders-content">
        <div className="kb-orders-header">
          <div>
            <h2 className="kb-orders-title">My Orders</h2>
            <p className="kb-orders-subtitle">Track your farm-fresh deliveries and download invoices</p>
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
            <div className="kb-empty-icon" aria-hidden="true">📦</div>
            <h3>No orders yet</h3>
            <p>You haven&apos;t placed any orders yet.</p>
            <button className="kb-orders-btn" onClick={() => navigate('/marketplace')}>
              Start Shopping
            </button>
          </div>
        ) : (
          <div className="kb-orders-list">
            {orders.map((order) => (
              <div key={order._id} className="kb-order-card">
                <div className="kb-order-header">
                  <div>
                    <span className="kb-order-id">
                      Order #{order._id.slice(-6).toUpperCase()}
                    </span>
                    <span className="kb-order-date">
                      {new Date(order.createdAt).toLocaleDateString('en-IN', {
                        day: 'numeric',
                        month: 'short',
                        year: 'numeric',
                      })}
                    </span>
                  </div>
                  <span
                    className={`kb-order-badge kb-status-${(
                      order.status || 'PENDING'
                    ).toLowerCase()}`}
                  >
                    {order.status || 'PENDING'}
                  </span>
                </div>

                <div className="kb-order-items">
                  {order.items?.map((item, idx) => (
                    <div key={idx} className="kb-order-item-row">
                      <span>
                        {item.name} ({item.unitLabel}) × {item.quantity}
                      </span>
                      <strong>₹{item.price * item.quantity}</strong>
                    </div>
                  ))}
                </div>

                <div className="kb-order-footer">
                  <div className="kb-order-meta">
                    <p>
                      <strong>Address:</strong> {order.shippingAddress}
                    </p>
                    <p>
                      <strong>Payment:</strong> {order.paymentMethod || 'COD'}
                    </p>
                  </div>
                  <div className="kb-order-summary-actions">
                    <div className="kb-order-total">
                      <span>Total:</span> ₹{order.totalAmount}
                    </div>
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
            ))}
          </div>
        )}
      </main>

      <Footer />
    </div>
  );
}

export default MyOrders;

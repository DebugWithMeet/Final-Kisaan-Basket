import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import Navbar from '../components/Navbar';
import Footer from '../components/Footer';

function Cart() {
  const navigate = useNavigate();
  const [cart, setCart] = useState([]);
  const [savedAddresses, setSavedAddresses] = useState([]);
  const [selectedAddressId, setSelectedAddressId] = useState('');
  const [shippingAddress, setShippingAddress] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('COD');
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState({ text: '', type: '' });

  const token = localStorage.getItem('token');
  const user = JSON.parse(localStorage.getItem('user') || '{}');

  const formatSavedAddress = (addr) =>
    `${addr.recipientName} (${addr.phone}), ${addr.addressLine}, ${addr.city}, ${addr.state} - ${addr.pincode}`;

  useEffect(() => {
    if (!token) {
      navigate('/login');
      return;
    }
    const savedCart = JSON.parse(localStorage.getItem('cart') || '[]');
    setCart(savedCart);

    const fetchAddresses = async () => {
      try {
        const res = await fetch('http://localhost:5000/api/customer/addresses', {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (res.ok) {
          const list = await res.json();
          if (Array.isArray(list) && list.length > 0) {
            setSavedAddresses(list);
            const defaultAddr = list.find((a) => a.isDefault) || list[0];
            setSelectedAddressId(defaultAddr._id);
            setShippingAddress((prev) =>
              prev ? prev : formatSavedAddress(defaultAddr)
            );
          }
        }
      } catch {
        // Keep manual shipping address entry working even if address fetch fails
      }
    };

    fetchAddresses();
  }, [navigate, token]);

  const updateCart = (updatedCart) => {
    setCart(updatedCart);
    localStorage.setItem('cart', JSON.stringify(updatedCart));
  };

  const handleIncrease = (index) => {
    const updated = cart.map((item, i) =>
      i === index ? { ...item, quantity: (Number(item.quantity) || 1) + 1 } : item
    );
    updateCart(updated);
  };

  const handleDecrease = (index) => {
    const currentQty = Number(cart[index].quantity) || 1;
    if (currentQty <= 1) {
      handleRemove(index);
      return;
    }
    const updated = cart.map((item, i) =>
      i === index ? { ...item, quantity: currentQty - 1 } : item
    );
    updateCart(updated);
  };

  const handleRemove = (index) => {
    const updated = cart.filter((_, i) => i !== index);
    updateCart(updated);
  };

  const totalAmount = cart.reduce(
    (sum, item) => sum + (Number(item.price) || 0) * (Number(item.quantity) || 1),
    0
  );

  // Saves the order to MongoDB (used for both COD and verified Razorpay payments)
  const submitOrderToBackend = async (method, paymentId = null) => {
    try {
      const res = await fetch('http://localhost:5000/api/orders/place', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          items: cart,
          totalAmount,
          shippingAddress,
          paymentMethod: method,
          paymentId,
        }),
      });

      const data = await res.json();

      if (!res.ok) {
        setMessage({ text: data.message || 'Failed to place order.', type: 'error' });
        setLoading(false);
        return;
      }

      updateCart([]);
      setShippingAddress('');
      setMessage({ text: 'Order placed successfully!', type: 'success' });
      setTimeout(() => navigate('/my-orders'), 1200);
    } catch (err) {
      setMessage({ text: 'Server error while placing order.', type: 'error' });
    } finally {
      setLoading(false);
    }
  };

  const handleRazorpayPayment = async () => {
    if (!window.Razorpay) {
      setMessage({
        text: 'Razorpay SDK failed to load. Check your index.html script tag.',
        type: 'error',
      });
      setLoading(false);
      return;
    }

    try {
      // 1. Create Razorpay order on backend
      const orderRes = await fetch('http://localhost:5000/api/payment/create-order', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ amount: totalAmount }),
      });

      const orderData = await orderRes.json();
      if (!orderRes.ok) {
        setMessage({
          text: orderData.message || 'Could not initiate Razorpay payment.',
          type: 'error',
        });
        setLoading(false);
        return;
      }

      // 2. Open Razorpay Checkout modal
      const options = {
        key: orderData.key,
        amount: orderData.amount,
        currency: orderData.currency,
        name: 'Kisaan Basket',
        description: 'Fresh Farm Produce Order',
        order_id: orderData.orderId,
        handler: async function (response) {
          try {
            // 3. Verify payment signature on backend
            const verifyRes = await fetch('http://localhost:5000/api/payment/verify', {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${token}`,
              },
              body: JSON.stringify({
                razorpay_order_id: response.razorpay_order_id,
                razorpay_payment_id: response.razorpay_payment_id,
                razorpay_signature: response.razorpay_signature,
              }),
            });

            const verifyData = await verifyRes.json();
            if (verifyData.success) {
              await submitOrderToBackend('ONLINE', response.razorpay_payment_id);
            } else {
              setMessage({ text: 'Payment verification failed.', type: 'error' });
              setLoading(false);
            }
          } catch (err) {
            setMessage({ text: 'Error verifying payment.', type: 'error' });
            setLoading(false);
          }
        },
        prefill: {
          name: user.name || '',
          email: user.email || '',
          contact: user.phone || '',
        },
        theme: {
          color: '#2e7d32',
        },
        modal: {
          ondismiss: function () {
            setLoading(false);
            setMessage({ text: 'Payment cancelled.', type: 'error' });
          },
        },
      };

      const rzp = new window.Razorpay(options);
      rzp.open();
    } catch (err) {
      setMessage({ text: 'Payment error. Please try again.', type: 'error' });
      setLoading(false);
    }
  };

  const handlePlaceOrder = async (e) => {
    e.preventDefault();
    if (cart.length === 0) return;

    setLoading(true);
    setMessage({ text: '', type: '' });

    if (paymentMethod === 'ONLINE') {
      await handleRazorpayPayment();
    } else {
      await submitOrderToBackend('COD');
    }
  };

  return (
    <div id="marketplace-top" className="kb-cart-page">
      <Navbar />

      <main className="kb-cart-content">
        <div className="kb-cart-header">
          <div>
            <h2 className="kb-cart-title">Your Cart</h2>
            <p className="kb-cart-subtitle">Review your farm-fresh basket before checkout</p>
          </div>
          {cart.length > 0 && (
            <button
              type="button"
              className="kb-btn-secondary"
              onClick={() => navigate('/marketplace')}
            >
              ← Continue Shopping
            </button>
          )}
        </div>

        {message.text && (
          <div
            className={`kb-cart-msg ${
              message.type === 'error' ? 'kb-msg-error' : 'kb-msg-success'
            }`}
          >
            {message.text}
          </div>
        )}

        {cart.length === 0 ? (
          <div className="kb-cart-empty">
            <h3>Your basket is empty</h3>
            <p>Your cart is empty. Explore seasonal fruits and vegetables grown by local farmers.</p>
            <button className="kb-shop-btn" onClick={() => navigate('/marketplace')}>
              Browse Marketplace
            </button>
          </div>
        ) : (
          <div className="kb-cart-layout">
            {/* Cart Items */}
            <div className="kb-cart-items">
              {cart.map((item, index) => (
                <div
                  key={`${item.productId}-${item.unitLabel}-${index}`}
                  className="kb-cart-item"
                >
                  <div className="kb-cart-item-left">
                    {item.imageUrl ? (
                      <img
                        src={item.imageUrl}
                        alt={item.name}
                        className="kb-cart-item-img"
                      />
                    ) : (
                      <div className="kb-cart-item-img kb-cart-img-fallback" aria-hidden="true">
                        KB
                      </div>
                    )}
                    <div className="kb-item-details">
                      <h4>{item.name}</h4>
                      <p className="kb-item-meta">
                        ₹{item.price} / {item.unitLabel}
                      </p>
                      {(item.farmName || item.farmerName) && (
                        <p
                          className="kb-item-meta"
                          style={{ fontSize: '0.82rem', color: '#2e7d32', marginTop: '2px' }}
                        >
                          Farm: {item.farmName || 'Local Farm'}
                          {item.farmerName ? ` (${item.farmerName})` : ''}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="kb-cart-item-actions">
                    <div className="kb-qty-controls">
                      <button
                        type="button"
                        className="kb-qty-btn"
                        onClick={() => handleDecrease(index)}
                        aria-label="Decrease quantity"
                      >
                        −
                      </button>
                      <span className="kb-qty-value">{item.quantity}</span>
                      <button
                        type="button"
                        className="kb-qty-btn"
                        onClick={() => handleIncrease(index)}
                        aria-label="Increase quantity"
                      >
                        +
                      </button>
                    </div>

                    <div className="kb-item-subtotal">
                      ₹{(Number(item.price) || 0) * (Number(item.quantity) || 1)}
                    </div>

                    <button
                      type="button"
                      className="kb-remove-btn"
                      onClick={() => handleRemove(index)}
                    >
                      Remove
                    </button>
                  </div>
                </div>
              ))}
            </div>

            {/* Order Summary & Checkout */}
            <form className="kb-cart-summary" onSubmit={handlePlaceOrder}>
              <h3>Order Summary</h3>

              <div className="kb-summary-row">
                <span>Items ({cart.length})</span>
                <strong>₹{totalAmount}</strong>
              </div>

              <div className="kb-summary-row">
                <span>Farm Delivery</span>
                <span className="kb-delivery-free">Free</span>
              </div>

              <div className="kb-summary-total">
                <span>Total Amount</span>
                <span>₹{totalAmount}</span>
              </div>

              {savedAddresses.length > 0 && (
                <div className="kb-form-group">
                  <div className="kb-address-select-head">
                    <label htmlFor="kb-saved-address-select">Saved Delivery Address</label>
                    <button
                      type="button"
                      className="kb-btn-link"
                      onClick={() => navigate('/profile')}
                    >
                      Manage
                    </button>
                  </div>
                  <select
                    id="kb-saved-address-select"
                    value={selectedAddressId}
                    onChange={(e) => {
                      const id = e.target.value;
                      setSelectedAddressId(id);
                      const chosen = savedAddresses.find((a) => a._id === id);
                      if (chosen) {
                        setShippingAddress(formatSavedAddress(chosen));
                      }
                    }}
                  >
                    {savedAddresses.map((addr) => (
                      <option key={addr._id} value={addr._id}>
                        {addr.label}
                        {addr.isDefault ? ' (Default)' : ''} — {addr.recipientName},{' '}
                        {addr.city}
                      </option>
                    ))}
                    <option value="">Enter a different address below</option>
                  </select>
                </div>
              )}

              <div className="kb-form-group">
                <label>Shipping Address</label>
                <textarea
                  rows="3"
                  placeholder="Enter your delivery address"
                  value={shippingAddress}
                  onChange={(e) => setShippingAddress(e.target.value)}
                  required
                />
              </div>

              <div className="kb-form-group">
                <label>Payment Method</label>
                <select
                  value={paymentMethod}
                  onChange={(e) => setPaymentMethod(e.target.value)}
                >
                  <option value="COD">Cash on Delivery (COD)</option>
                  <option value="ONLINE">Pay Online (Razorpay / UPI / Card)</option>
                </select>
              </div>

              <button type="submit" className="kb-checkout-btn" disabled={loading}>
                {loading
                  ? 'Processing...'
                  : paymentMethod === 'ONLINE'
                  ? `Pay Now (₹${totalAmount})`
                  : `Place Order (₹${totalAmount})`}
              </button>
            </form>
          </div>
        )}
      </main>

      <Footer />
    </div>
  );
}

export default Cart;

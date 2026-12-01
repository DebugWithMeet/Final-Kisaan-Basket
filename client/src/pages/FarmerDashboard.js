import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';

function FarmerDashboard() {
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState('dashboard');
  const [myProducts, setMyProducts] = useState([]);
  const [farmerOrders, setFarmerOrders] = useState([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [tableSearch, setTableSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState({ text: '', type: '' });

  const token = localStorage.getItem('token');
  const user = JSON.parse(localStorage.getItem('user') || '{}');
  const currentFarmerId = user._id || user.id;

  const showToast = (text, type = 'success') => {
    setToast({ text, type });
    setTimeout(() => setToast({ text: '', type: '' }), 3000);
  };

  const handleLogout = () => {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    navigate('/login');
  };

  useEffect(() => {
    if (!token) {
      navigate('/login');
      return;
    }
    fetchDashboardData();
    // eslint-disable-next-line
  }, []);

  const fetchDashboardData = async () => {
    setLoading(true);
    try {
      const [prodRes, ordRes] = await Promise.all([
        fetch('http://localhost:5000/api/products', {
          headers: { Authorization: `Bearer ${token}` },
        }),
        fetch('http://localhost:5000/api/orders/farmer-orders', {
          headers: { Authorization: `Bearer ${token}` },
        }),
      ]);

      const prodData = await prodRes.json();
      const allProducts = Array.isArray(prodData) ? prodData : prodData.products || [];
      const mine = allProducts.filter((p) => {
        const fid = p.farmerId?._id || p.farmerId;
        return String(fid) === String(currentFarmerId);
      });
      setMyProducts(mine);

      if (ordRes.ok) {
        const ordData = await ordRes.json();
        setFarmerOrders(Array.isArray(ordData) ? ordData : []);
      }
    } catch (err) {
      showToast('Failed to load dashboard data.', 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleUpdateOrderStatus = async (orderId, newStatus) => {
    try {
      const res = await fetch(`http://localhost:5000/api/orders/${orderId}/status`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ status: newStatus }),
      });

      const data = await res.json();
      if (!res.ok) {
        showToast(data.message || 'Failed to update status.', 'error');
        return;
      }

      setFarmerOrders((prev) =>
        prev.map((o) => (o._id === orderId ? { ...o, status: newStatus } : o))
      );
      showToast(`Order marked as ${newStatus}.`, 'success');
    } catch (err) {
      showToast('Server error while updating order.', 'error');
    }
  };

  const handleDeleteOrder = async (orderId) => {
    if (!window.confirm('Delete this order permanently?')) return;
    try {
      const res = await fetch(`http://localhost:5000/api/orders/${orderId}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });

      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        showToast(data.message || 'Could not delete order.', 'error');
        return;
      }

      setFarmerOrders((prev) => prev.filter((o) => o._id !== orderId));
      showToast('Order deleted.', 'success');
    } catch (err) {
      showToast('Server error while deleting order.', 'error');
    }
  };

  const handleDeleteProduct = async (productId, name) => {
    if (!window.confirm(`Delete "${name}"?`)) return;
    try {
      const res = await fetch(`http://localhost:5000/api/products/${productId}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });

      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        showToast(data.message || 'Could not delete product.', 'error');
        return;
      }

      setMyProducts((prev) => prev.filter((p) => p._id !== productId));
      showToast(`"${name}" deleted.`, 'success');
    } catch (err) {
      showToast('Server error while deleting product.', 'error');
    }
  };

  // Live metrics
  const totalRevenue = farmerOrders
    .filter((o) => (o.status || 'PENDING') !== 'REJECTED')
    .reduce((sum, o) => sum + (Number(o.totalAmount) || 0), 0);

  const pendingOrders = farmerOrders.filter(
    (o) => (o.status || 'PENDING') === 'PENDING'
  ).length;

  const deliveredOrders = farmerOrders.filter((o) => o.status === 'DELIVERED').length;

  const totalStockUnits = myProducts.reduce(
    (sum, p) =>
      sum + (p.variants?.reduce((vSum, v) => vSum + (Number(v.stock) || 0), 0) || 0),
    0
  );

  // Bar chart data (up to 6 products or fallback placeholders)
  const barItems =
    myProducts.length > 0
      ? myProducts.slice(0, 6).map((p) => {
          const stock =
            p.variants?.reduce((s, v) => s + (Number(v.stock) || 0), 0) || 0;
          return { name: p.name, value: stock };
        })
      : [
          { name: 'Tomato', value: 140 },
          { name: 'Potato', value: 225 },
          { name: 'Onion', value: 65 },
          { name: 'Spinach', value: 210 },
          { name: 'Carrot', value: 185 },
          { name: 'Peas', value: 130 },
        ];

  const maxBar = Math.max(...barItems.map((b) => b.value), 10);

  // Progress sliders (Category share or default)
  const categoryMap = {};
  myProducts.forEach((p) => {
    const cat = p.category || 'Vegetables';
    const units = p.variants?.reduce((s, v) => s + (Number(v.stock) || 0), 0) || 1;
    categoryMap[cat] = (categoryMap[cat] || 0) + units;
  });

  const shareList =
    Object.keys(categoryMap).length > 0
      ? Object.entries(categoryMap)
          .slice(0, 3)
          .map(([label, val]) => ({
            label,
            pct: Math.min(100, Math.round((val / Math.max(totalStockUnits, 1)) * 100)),
          }))
      : [
          { label: 'Vegetables', pct: 65 },
          { label: 'Fruits', pct: 85 },
          { label: 'Grains', pct: 40 },
        ];

  // Filtered Orders & Products
  const combinedQuery = (tableSearch || searchQuery).toLowerCase();

  const filteredOrders = farmerOrders.filter((o) => {
    if (!combinedQuery) return true;
    const customer = (o.customerId?.name || '').toLowerCase();
    const id = o._id.slice(-6).toLowerCase();
    const status = (o.status || 'PENDING').toLowerCase();
    return (
      customer.includes(combinedQuery) ||
      id.includes(combinedQuery) ||
      status.includes(combinedQuery)
    );
  });

  const filteredProducts = myProducts.filter((p) => {
    if (!combinedQuery) return true;
    return (
      (p.name || '').toLowerCase().includes(combinedQuery) ||
      (p.category || '').toLowerCase().includes(combinedQuery) ||
      (p.season || '').toLowerCase().includes(combinedQuery)
    );
  });

  return (
    <div className="sfl-layout">
      {/* LEFT GREEN SIDEBAR */}
      <aside className="sfl-sidebar">
        <div className="sfl-brand-box" onClick={() => setActiveTab('dashboard')}>
          <div className="sfl-brand-icon">🌿</div>
          <div>
            <div className="sfl-brand-title">Kisaan</div>
            <div className="sfl-brand-sub">Basket Farm</div>
          </div>
        </div>

        <nav className="sfl-nav">
          <button
            type="button"
            className={`sfl-nav-btn ${activeTab === 'dashboard' ? 'active' : ''}`}
            onClick={() => setActiveTab('dashboard')}
          >
            <span className="sfl-icon">▦</span> Dashboard
          </button>
          <button
            type="button"
            className={`sfl-nav-btn ${activeTab === 'orders' ? 'active' : ''}`}
            onClick={() => setActiveTab('orders')}
          >
            <span className="sfl-icon">📦</span> Orders ({farmerOrders.length})
          </button>
          <button
            type="button"
            className={`sfl-nav-btn ${activeTab === 'products' ? 'active' : ''}`}
            onClick={() => setActiveTab('products')}
          >
            <span className="sfl-icon">🌾</span> My Products ({myProducts.length})
          </button>
          <button
            type="button"
            className="sfl-nav-btn"
            onClick={() => navigate('/farmer/add-product')}
          >
            <span className="sfl-icon">＋</span> Add Product
          </button>
        </nav>

        <div className="sfl-sidebar-footer">
          <button type="button" className="sfl-nav-btn" onClick={handleLogout}>
            <span className="sfl-icon">↪</span> Log out
          </button>
        </div>
      </aside>

      {/* MAIN CONTENT AREA */}
      <div className="sfl-main">
        {/* TOP BAR */}
        <header className="sfl-topbar">
          <div className="sfl-search-wrap">
            <input
              type="text"
              placeholder="Search here"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
            <span className="sfl-search-icon">🔍</span>
          </div>

          <div className="sfl-topbar-right">
            <button
              type="button"
              className="sfl-quick-add"
              onClick={() => navigate('/farmer/add-product')}
            >
              + Add Product
            </button>
            <div className="sfl-profile">
              <div className="sfl-avatar">
                {(user.name || 'F').charAt(0).toUpperCase()}
              </div>
              <div>
                <div className="sfl-profile-name">{user.name || 'Farmer'}</div>
                <div className="sfl-profile-email">{user.email || 'farmer@kisaanbasket.com'}</div>
              </div>
            </div>
          </div>
        </header>

        {/* WORKSPACE BODY */}
        <div className="sfl-content">
          {toast.text && (
            <div className={`sfl-toast ${toast.type === 'error' ? 'error' : 'success'}`}>
              {toast.text}
            </div>
          )}

          {activeTab === 'dashboard' && (
            <div className="sfl-dashboard-grid">
              {/* LEFT 2/3 COLUMN */}
              <div className="sfl-left-col">
                {/* 1. COST & REVENUE WAVE CHART */}
                <div className="sfl-section-head">
                  <h3>Order Revenue Overview <span>(INR ₹)</span></h3>
                </div>
                <div className="sfl-card sfl-wave-card">
                  <div className="sfl-wave-top">
                    <strong className="sfl-wave-total">
                      ₹{totalRevenue.toLocaleString('en-IN')}
                    </strong>
                    <div className="sfl-legend">
                      <span><i className="box dark" /> Orders</span>
                      <span><i className="box light" /> Revenue</span>
                    </div>
                  </div>

                  <div className="sfl-chart-box">
                    <div className="sfl-y-axis">
                      <span>200</span>
                      <span>150</span>
                      <span>100</span>
                      <span>50</span>
                      <span>0</span>
                    </div>
                    <div className="sfl-wave-svg-wrap">
                      <svg viewBox="0 0 600 170" preserveAspectRatio="none" className="sfl-wave-svg">
                        <defs>
                          <linearGradient id="sflLightWave" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="0%" stopColor="#d9f99d" stopOpacity="0.9" />
                            <stop offset="100%" stopColor="#ecfccb" stopOpacity="0.2" />
                          </linearGradient>
                          <linearGradient id="sflDarkWave" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="0%" stopColor="#2e7d32" stopOpacity="0.9" />
                            <stop offset="100%" stopColor="#86efac" stopOpacity="0.65" />
                          </linearGradient>
                        </defs>
                        <path
                          d="M0,125 C50,80 90,95 140,120 C190,140 220,55 270,85 C320,115 350,45 400,75 C450,105 490,15 540,25 C570,35 585,75 600,115 L600,170 L0,170 Z"
                          fill="url(#sflLightWave)"
                        />
                        <path
                          d="M0,140 C50,105 90,125 140,140 C190,150 220,90 270,115 C320,140 350,85 400,115 C450,135 490,55 540,65 C570,75 585,105 600,135 L600,170 L0,170 Z"
                          fill="url(#sflDarkWave)"
                        />
                      </svg>
                      <div className="sfl-x-axis">
                        <span>Jan</span><span>Feb</span><span>Mar</span><span>Apr</span>
                        <span>May</span><span>Jun</span><span>Jul</span><span>Aug</span>
                        <span>Sep</span><span>Oct</span><span>Nov</span><span>Dec</span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* 2. PRODUCE IN STORE (BAR CHART + DONUT CHART) */}
                <div className="sfl-section-head">
                  <h3>Produce In Store <span>(Units)</span></h3>
                  <span className="sfl-sub-label">Stock Split</span>
                </div>
                <div className="sfl-mid-split">
                  {/* Bar Chart */}
                  <div className="sfl-card sfl-bar-card">
                    <div className="sfl-bars-wrap">
                      {barItems.map((item, i) => {
                        const heightPct = Math.max(12, Math.round((item.value / maxBar) * 100));
                        return (
                          <div key={i} className="sfl-bar-col">
                            <div className="sfl-bar-track">
                              <div
                                className="sfl-bar-fill"
                                style={{ height: `${heightPct}%` }}
                                title={`${item.name}: ${item.value}`}
                              />
                            </div>
                            <span className="sfl-bar-label">{item.name}</span>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Donut Chart */}
                  <div className="sfl-card sfl-donut-card">
                    <div className="sfl-donut-top">
                      <span className="sfl-pill-tag">This week</span>
                    </div>
                    <div className="sfl-donut-ring">
                      <div className="sfl-donut-hole">
                        <strong>{totalStockUnits}</strong>
                        <span>Units</span>
                      </div>
                    </div>
                    <div className="sfl-donut-legend">
                      <span><i className="box dark" /> Vegetables</span>
                      <span><i className="box mid" /> Fruits</span>
                      <span><i className="box deep" /> Grains</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* RIGHT 1/3 COLUMN */}
              <div className="sfl-right-col">
                {/* 2x2 KPI CARDS */}
                <div className="sfl-kpi-grid">
                  <div className="sfl-card sfl-kpi-card">
                    <div className="sfl-kpi-icon">🛒</div>
                    <div className="sfl-kpi-num">{farmerOrders.length}</div>
                    <div className="sfl-kpi-label">Total Orders</div>
                  </div>
                  <div className="sfl-card sfl-kpi-card">
                    <div className="sfl-kpi-icon">⏳</div>
                    <div className="sfl-kpi-num">{pendingOrders}</div>
                    <div className="sfl-kpi-label">Pending Orders</div>
                  </div>
                  <div className="sfl-card sfl-kpi-card">
                    <div className="sfl-kpi-icon">🌾</div>
                    <div className="sfl-kpi-num green">{myProducts.length}</div>
                    <div className="sfl-kpi-label green">Listed Products</div>
                  </div>
                  <div className="sfl-card sfl-kpi-card">
                    <div className="sfl-kpi-icon">✅</div>
                    <div className="sfl-kpi-num brown">{deliveredOrders}</div>
                    <div className="sfl-kpi-label">Delivered</div>
                  </div>
                </div>

                {/* MARKET SHARE / CATEGORY PROGRESS */}
                <div className="sfl-section-head">
                  <h3>Inventory Share</h3>
                </div>
                <div className="sfl-card sfl-share-card">
                  <div className="sfl-share-summary">
                    <div className="sfl-share-badge">
                      <strong>{myProducts.length}</strong>
                      <span>Active Produce Items</span>
                    </div>
                    <div className="sfl-share-legend">
                      <span><i className="box mid" /> In Stock</span>
                      <span><i className="box dark" /> Top Selling</span>
                    </div>
                  </div>

                  <div className="sfl-sliders">
                    {shareList.map((s, idx) => (
                      <div key={idx} className="sfl-slider-row">
                        <div className="sfl-slider-head">
                          <span>{s.label}</span>
                          <strong>{s.pct}%</strong>
                        </div>
                        <div className="sfl-slider-track">
                          <div className="sfl-slider-fill" style={{ width: `${s.pct}%` }}>
                            <span className="sfl-slider-knob" />
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* BOTTOM TABLE: ORDERS (on Dashboard & Orders tab) OR PRODUCTS (on Products tab) */}
          {activeTab === 'products' ? (
            <div className="sfl-table-section">
              <div className="sfl-table-header">
                <h3>My Listed Products</h3>
                <div className="sfl-table-search">
                  <input
                    type="text"
                    placeholder="Search products"
                    value={tableSearch}
                    onChange={(e) => setTableSearch(e.target.value)}
                  />
                </div>
              </div>

              <div className="sfl-card sfl-table-card">
                {loading ? (
                  <p className="sfl-empty">Loading products...</p>
                ) : filteredProducts.length === 0 ? (
                  <p className="sfl-empty">No products listed yet.</p>
                ) : (
                  <table className="sfl-table">
                    <thead>
                      <tr>
                        <th>Product</th>
                        <th>Category</th>
                        <th>Season</th>
                        <th>Variants &amp; Stock</th>
                        <th>Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredProducts.map((product) => (
                        <tr key={product._id}>
                          <td>
                            <strong>{product.name}</strong>
                          </td>
                          <td>{product.category || 'Produce'}</td>
                          <td>{product.season || 'All Season'}</td>
                          <td>
                            <div className="sfl-chips">
                              {product.variants?.map((v, idx) => (
                                <span key={idx} className="sfl-chip">
                                  {v.unitLabel}: ₹{v.price} ({v.stock} left)
                                </span>
                              ))}
                            </div>
                          </td>
                          <td>
                            <div className="sfl-actions">
                              <button
                                type="button"
                                className="sfl-btn-accept"
                                onClick={() => navigate(`/farmer/edit-product/${product._id}`)}
                              >
                                Edit
                              </button>
                              <button
                                type="button"
                                className="sfl-btn-danger"
                                onClick={() => handleDeleteProduct(product._id, product.name)}
                              >
                                Delete
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            </div>
          ) : (
            <div className="sfl-table-section">
              <div className="sfl-table-header">
                <h3>Transaction &amp; Order History</h3>
                <div className="sfl-table-search">
                  <input
                    type="text"
                    placeholder="Search here"
                    value={tableSearch}
                    onChange={(e) => setTableSearch(e.target.value)}
                  />
                </div>
              </div>

              <div className="sfl-card sfl-table-card">
                {loading ? (
                  <p className="sfl-empty">Loading orders...</p>
                ) : filteredOrders.length === 0 ? (
                  <p className="sfl-empty">No customer orders yet.</p>
                ) : (
                  <table className="sfl-table">
                    <thead>
                      <tr>
                        <th>Customer</th>
                        <th>Date</th>
                        <th>Amount</th>
                        <th>Items</th>
                        <th>Status</th>
                        <th>Order ID</th>
                        <th>Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredOrders.map((order) => {
                        const status = order.status || 'PENDING';
                        return (
                          <tr key={order._id}>
                            <td>
                              <strong>{order.customerId?.name || 'Customer'}</strong>
                              <div className="sfl-sub-cell">{order.shippingAddress}</div>
                            </td>
                            <td>
                              {new Date(order.createdAt).toLocaleDateString('en-IN', {
                                day: '2-digit',
                                month: 'short',
                                year: 'numeric',
                              })}
                            </td>
                            <td>
                              <strong>₹{order.totalAmount}</strong>
                            </td>
                            <td>
                              {order.items?.map((item, idx) => (
                                <div key={idx} className="sfl-sub-cell">
                                  {item.name} ({item.unitLabel}) × {item.quantity}
                                </div>
                              ))}
                            </td>
                            <td>
                              <select
                                className="sfl-status-select"
                                value={status}
                                onChange={(e) =>
                                  handleUpdateOrderStatus(order._id, e.target.value)
                                }
                              >
                                <option value="PENDING">PENDING</option>
                                <option value="ACCEPTED">ACCEPTED</option>
                                <option value="REJECTED">REJECTED</option>
                                <option value="SHIPPED">SHIPPED</option>
                                <option value="DELIVERED">DELIVERED</option>
                              </select>
                            </td>
                            <td>KB/{order._id.slice(-6).toUpperCase()}</td>
                            <td>
                              <div className="sfl-actions">
                                {status === 'PENDING' && (
                                  <>
                                    <button
                                      type="button"
                                      className="sfl-btn-accept"
                                      onClick={() =>
                                        handleUpdateOrderStatus(order._id, 'ACCEPTED')
                                      }
                                    >
                                      Accept
                                    </button>
                                    <button
                                      type="button"
                                      className="sfl-btn-danger"
                                      onClick={() =>
                                        handleUpdateOrderStatus(order._id, 'REJECTED')
                                      }
                                    >
                                      Reject
                                    </button>
                                  </>
                                )}
                                <button
                                  type="button"
                                  className="sfl-btn-danger"
                                  onClick={() => handleDeleteOrder(order._id)}
                                >
                                  Delete
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default FarmerDashboard;
import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';

function AdminDashboard() {
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState('users');
  const [users, setUsers] = useState([]);
  const [products, setProducts] = useState([]);
  const [orders, setOrders] = useState([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState({ text: '', type: '' });

  const token = localStorage.getItem('token');
  const currentUser = JSON.parse(localStorage.getItem('user') || '{}');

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
    if (!token || (currentUser.role || '').toUpperCase() !== 'ADMIN') {
      navigate('/login');
      return;
    }
    fetchOverview();
    // eslint-disable-next-line
  }, []);

  const fetchOverview = async () => {
    setLoading(true);
    try {
      const res = await fetch('http://localhost:5000/api/admin/overview', {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.message || 'Failed to load admin data.', 'error');
      } else {
        setUsers(data.users || []);
        setProducts(data.products || []);
        setOrders(data.orders || []);
      }
    } catch {
      showToast('Server error while loading admin data.', 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteUser = async (id, name) => {
    if (!window.confirm(`Delete user "${name}"?`)) return;
    try {
      const res = await fetch(`http://localhost:5000/api/admin/users/${id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        showToast(data.message || 'Could not delete user.', 'error');
        return;
      }
      setUsers((prev) => prev.filter((u) => u._id !== id));
      showToast(`User "${name}" removed.`, 'success');
    } catch {
      showToast('Server error.', 'error');
    }
  };

  const handleDeleteProduct = async (id, name) => {
    if (!window.confirm(`Delete product "${name}"?`)) return;
    try {
      const res = await fetch(`http://localhost:5000/api/products/${id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) {
        showToast('Could not delete product.', 'error');
        return;
      }
      setProducts((prev) => prev.filter((p) => p._id !== id));
      showToast(`Product "${name}" removed.`, 'success');
    } catch {
      showToast('Server error.', 'error');
    }
  };

  const totalRevenue = orders
    .filter((o) => !['REJECTED', 'CANCELLED'].includes(o.status))
    .reduce((sum, o) => sum + (Number(o.totalAmount) || 0), 0);

  const q = search.toLowerCase();

  const filteredUsers = users.filter(
    (u) =>
      (u.name || '').toLowerCase().includes(q) ||
      (u.email || '').toLowerCase().includes(q) ||
      (u.role || '').toLowerCase().includes(q)
  );

  const filteredProducts = products.filter(
    (p) =>
      (p.name || '').toLowerCase().includes(q) ||
      (p.category || '').toLowerCase().includes(q) ||
      (p.season || '').toLowerCase().includes(q)
  );

  const filteredOrders = orders.filter(
    (o) =>
      (o.customerId?.name || '').toLowerCase().includes(q) ||
      (o.status || '').toLowerCase().includes(q) ||
      o._id.slice(-6).toLowerCase().includes(q)
  );

  return (
    <div className="sfl-layout">
      {/* SIDEBAR */}
      <aside className="sfl-sidebar">
        <div className="sfl-brand-box" onClick={() => setActiveTab('users')}>
          <div className="sfl-brand-icon">🌿</div>
          <div>
            <div className="sfl-brand-title">Kisaan</div>
            <div className="sfl-brand-sub">Admin Panel</div>
          </div>
        </div>

        <nav className="sfl-nav">
          <button
            type="button"
            className={`sfl-nav-btn ${activeTab === 'users' ? 'active' : ''}`}
            onClick={() => setActiveTab('users')}
          >
            <span className="sfl-icon">👥</span> Users ({users.length})
          </button>
          <button
            type="button"
            className={`sfl-nav-btn ${activeTab === 'products' ? 'active' : ''}`}
            onClick={() => setActiveTab('products')}
          >
            <span className="sfl-icon">🌾</span> Products ({products.length})
          </button>
          <button
            type="button"
            className={`sfl-nav-btn ${activeTab === 'orders' ? 'active' : ''}`}
            onClick={() => setActiveTab('orders')}
          >
            <span className="sfl-icon">📦</span> Orders ({orders.length})
          </button>
        </nav>

        <div className="sfl-sidebar-footer">
          <button type="button" className="sfl-nav-btn" onClick={handleLogout}>
            <span className="sfl-icon">↪</span> Log out
          </button>
        </div>
      </aside>

      {/* MAIN CONTENT */}
      <div className="sfl-main">
        <header className="sfl-topbar">
          <div className="sfl-search-wrap">
            <input
              type="text"
              placeholder="Search users, products, orders..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            <span className="sfl-search-icon">🔍</span>
          </div>

          <div className="sfl-topbar-right">
            <div className="sfl-profile">
             
              <div>
                <div className="sfl-profile-name">{currentUser.name || 'Admin'}</div>
                <div className="sfl-profile-email">{currentUser.email || 'admin@kisaanbasket.com'}</div>
              </div>
            </div>
          </div>
        </header>

        <div className="sfl-content">
          {toast.text && (
            <div className={`sfl-toast ${toast.type === 'error' ? 'error' : 'success'}`}>
              {toast.text}
            </div>
          )}

          {/* TOP KPI SUMMARY */}
          <div className="sfl-kpi-grid sfl-kpi-grid-4">
            <div className="sfl-card sfl-kpi-card">
              <div className="sfl-kpi-icon">👥</div>
              <div className="sfl-kpi-num">{users.length}</div>
              <div className="sfl-kpi-label">Total Users</div>
            </div>
            <div className="sfl-card sfl-kpi-card">
              <div className="sfl-kpi-icon">🌾</div>
              <div className="sfl-kpi-num green">{products.length}</div>
              <div className="sfl-kpi-label green">Listed Products</div>
            </div>
            <div className="sfl-card sfl-kpi-card">
              <div className="sfl-kpi-icon">📦</div>
              <div className="sfl-kpi-num">{orders.length}</div>
              <div className="sfl-kpi-label">Total Orders</div>
            </div>
            <div className="sfl-card sfl-kpi-card">
              <div className="sfl-kpi-icon">💰</div>
              <div className="sfl-kpi-num brown">₹{totalRevenue.toLocaleString('en-IN')}</div>
              <div className="sfl-kpi-label">Platform Revenue</div>
            </div>
          </div>

          {/* USERS TABLE */}
          {activeTab === 'users' && (
            <div className="sfl-card sfl-table-card">
              {loading ? (
                <p className="sfl-empty">Loading users...</p>
              ) : (
                <table className="sfl-table">
                  <thead>
                    <tr>
                      <th>Name</th>
                      <th>Email</th>
                      <th>Role</th>
                      <th>Joined</th>
                      <th>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredUsers.map((u) => (
                      <tr key={u._id}>
                        <td><strong>{u.name}</strong></td>
                        <td>{u.email}</td>
                        <td><span className="sfl-chip">{u.role}</span></td>
                        <td>
                          {u.createdAt
                            ? new Date(u.createdAt).toLocaleDateString('en-IN')
                            : '—'}
                        </td>
                        <td>
                          {(u.role || '').toUpperCase() !== 'ADMIN' && (
                            <button
                              type="button"
                              className="sfl-btn-danger"
                              onClick={() => handleDeleteUser(u._id, u.name)}
                            >
                              Delete
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          )}

          {/* PRODUCTS TABLE */}
          {activeTab === 'products' && (
            <div className="sfl-card sfl-table-card">
              {loading ? (
                <p className="sfl-empty">Loading products...</p>
              ) : (
                <table className="sfl-table">
                  <thead>
                    <tr>
                      <th>Product</th>
                      <th>Farmer</th>
                      <th>Category</th>
                      <th>Season</th>
                      <th>Variants</th>
                      <th>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredProducts.map((p) => (
                      <tr key={p._id}>
                        <td><strong>{p.name}</strong></td>
                        <td>{p.farmerId?.name || 'Farmer'}</td>
                        <td>{p.category}</td>
                        <td>{p.season || 'All Season'}</td>
                        <td>
                          <div className="sfl-chips">
                            {p.variants?.map((v, i) => (
                              <span key={i} className="sfl-chip">
                                {v.unitLabel}: ₹{v.price} ({v.stock})
                              </span>
                            ))}
                          </div>
                        </td>
                        <td>
                          <button
                            type="button"
                            className="sfl-btn-danger"
                            onClick={() => handleDeleteProduct(p._id, p.name)}
                          >
                            Delete
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          )}

          {/* ORDERS TABLE */}
          {activeTab === 'orders' && (
            <div className="sfl-card sfl-table-card">
              {loading ? (
                <p className="sfl-empty">Loading orders...</p>
              ) : (
                <table className="sfl-table">
                  <thead>
                    <tr>
                      <th>Order ID</th>
                      <th>Customer</th>
                      <th>Amount</th>
                      <th>Payment</th>
                      <th>Status</th>
                      <th>Date</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredOrders.map((o) => (
                      <tr key={o._id}>
                        <td>KB/{o._id.slice(-6).toUpperCase()}</td>
                        <td>
                          <strong>{o.customerId?.name || 'Customer'}</strong>
                          <div className="sfl-sub-cell">{o.shippingAddress}</div>
                        </td>
                        <td><strong>₹{o.totalAmount}</strong></td>
                        <td>{o.paymentMethod || 'COD'}</td>
                        <td><span className="sfl-chip">{o.status || 'PENDING'}</span></td>
                        <td>{new Date(o.createdAt).toLocaleDateString('en-IN')}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default AdminDashboard;
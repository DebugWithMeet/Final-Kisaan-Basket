import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import NotificationCenter from '../components/NotificationCenter';
import ProcurementBillModal from '../components/ProcurementBillModal';

const parseSafeJson = async (res) => {
  const text = await res.text();
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
};

const getTotalProductStock = (product) =>
  (product?.variants || []).reduce(
    (sum, v) => sum + Math.max(0, Number(v.stock) || 0),
    0
  );

const deriveProductStatus = (product) => {
  if (product?.isVisible === false) return 'HIDDEN';
  if (product?.isAvailable === false || getTotalProductStock(product) <= 0) {
    return 'UNAVAILABLE';
  }
  return 'AVAILABLE';
};

function FarmerDashboard() {
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState('dashboard');
  const [myProducts, setMyProducts] = useState([]);
  const [farmerOrders, setFarmerOrders] = useState([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [tableSearch, setTableSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState({ text: '', type: '' });

  // Phase 2: Farm Profile, Verification, Inventory, Alerts & Stock Logs
  const [farmProfile, setFarmProfile] = useState(null);
  const [profileForm, setProfileForm] = useState({
    farmName: '',
    farmAddress: '',
    farmDescription: '',
    landArea: '',
    landAreaUnit: 'ACRE',
    contactPhone: '',
    contactEmail: '',
    lowStockThreshold: 5,
  });
  const [savingProfile, setSavingProfile] = useState(false);

  const [alerts, setAlerts] = useState([]);
  const [stockLogs, setStockLogs] = useState([]);
  const [lowStockThreshold, setLowStockThreshold] = useState(5);
  const [stockDrafts, setStockDrafts] = useState({});
  const [updatingKey, setUpdatingKey] = useState('');
  const [unreadNotifications, setUnreadNotifications] = useState(0);
  const [procurementBills, setProcurementBills] = useState([]);
  const [activeBill, setActiveBill] = useState(null);

  const token = localStorage.getItem('token');
  const user = JSON.parse(localStorage.getItem('user') || '{}');

  const showToast = (text, type = 'success') => {
    setToast({ text, type });
    setTimeout(() => setToast({ text: '', type: '' }), 3500);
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

  const syncDraftsFromProducts = (prods) => {
    const drafts = {};
    (prods || []).forEach((p) => {
      (p.variants || []).forEach((v) => {
        drafts[`${p._id}__${v.unitLabel}`] = v.stock ?? 0;
      });
    });
    setStockDrafts(drafts);
  };

  const fetchDashboardData = async () => {
    setLoading(true);
    try {
      const [prodRes, ordRes, profRes, invRes, notifRes, billRes] = await Promise.all([
        fetch('http://localhost:5000/api/products/my-products', {
          headers: { Authorization: `Bearer ${token}` },
        }),
        fetch('http://localhost:5000/api/orders/farmer-orders', {
          headers: { Authorization: `Bearer ${token}` },
        }),
        fetch('http://localhost:5000/api/farmer/profile', {
          headers: { Authorization: `Bearer ${token}` },
        }),
        fetch('http://localhost:5000/api/farmer/inventory', {
          headers: { Authorization: `Bearer ${token}` },
        }),
        fetch('http://localhost:5000/api/notifications/unread-count', {
          headers: { Authorization: `Bearer ${token}` },
        }),
        fetch('http://localhost:5000/api/bills/my-bills', {
          headers: { Authorization: `Bearer ${token}` },
        }).catch(() => null),
      ]);

      let loadedProducts = null;
      if (prodRes.ok) {
        const prodData = await parseSafeJson(prodRes);
        loadedProducts = Array.isArray(prodData)
          ? prodData
          : Array.isArray(prodData?.products)
          ? prodData.products
          : [];
      }

      if (ordRes.ok) {
        const ordData = await parseSafeJson(ordRes);
        setFarmerOrders(Array.isArray(ordData) ? ordData : []);
      }

      if (profRes.ok) {
        const profData = await parseSafeJson(profRes);
        if (profData?.profile) {
          setFarmProfile(profData.profile);
          setProfileForm({
            farmName: profData.profile.farmName || '',
            farmAddress: profData.profile.farmAddress || '',
            farmDescription: profData.profile.farmDescription || '',
            landArea: profData.profile.landArea || '',
            landAreaUnit: profData.profile.landAreaUnit || 'ACRE',
            contactPhone: profData.profile.contactPhone || '',
            contactEmail: profData.profile.contactEmail || '',
            lowStockThreshold: profData.profile.lowStockThreshold ?? 5,
          });
          setLowStockThreshold(profData.profile.lowStockThreshold ?? 5);
        }
      }

      if (invRes.ok) {
        const invData = await parseSafeJson(invRes);
        if (invData) {
          setAlerts(Array.isArray(invData.alerts) ? invData.alerts : []);
          setStockLogs(Array.isArray(invData.stockLogs) ? invData.stockLogs : []);
          if (invData.lowStockThreshold !== undefined) {
            setLowStockThreshold(invData.lowStockThreshold);
          }
          if (!loadedProducts && Array.isArray(invData.products)) {
            loadedProducts = invData.products;
          }
        }
      }

      if (loadedProducts) {
        setMyProducts(loadedProducts);
        syncDraftsFromProducts(loadedProducts);
      } else {
        showToast('Unable to load your products and inventory.', 'error');
      }

      if (notifRes.ok) {
        const notifData = await parseSafeJson(notifRes);
        setUnreadNotifications(Number(notifData?.unreadCount) || 0);
      }

      if (billRes && billRes.ok) {
        const billData = await parseSafeJson(billRes);
        setProcurementBills(Array.isArray(billData) ? billData : []);
      }
    } catch (err) {
      showToast('Failed to load dashboard data.', 'error');
    } finally {
      setLoading(false);
    }
  };

  const refreshInventoryOnly = async () => {
    try {
      const res = await fetch('http://localhost:5000/api/farmer/inventory', {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await parseSafeJson(res);
      if (res.ok && data) {
        const list = Array.isArray(data.products) ? data.products : [];
        setMyProducts(list);
        syncDraftsFromProducts(list);
        setAlerts(Array.isArray(data.alerts) ? data.alerts : []);
        setStockLogs(Array.isArray(data.stockLogs) ? data.stockLogs : []);
        if (data.lowStockThreshold !== undefined) {
          setLowStockThreshold(data.lowStockThreshold);
        }
      }
    } catch {
      // ignore background refresh error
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
      if (['REJECTED', 'CANCELLED'].includes(newStatus)) {
        refreshInventoryOnly();
      }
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

  const handleSaveFarmProfile = async (e) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      const res = await fetch('http://localhost:5000/api/farmer/profile', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          ...profileForm,
          landArea: Number(profileForm.landArea),
          lowStockThreshold: Number(profileForm.lowStockThreshold),
          resubmitForVerification: true,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.message || 'Failed to update farm profile.', 'error');
        return;
      }

      setFarmProfile(data.profile);
      setLowStockThreshold(data.profile.lowStockThreshold ?? 5);
      showToast('Farm profile updated successfully.', 'success');
      refreshInventoryOnly();
    } catch {
      showToast('Server error while saving farm profile.', 'error');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleUpdateVariantStock = async (productId, unitLabel, variantId = null) => {
    const key = `${productId}__${unitLabel}`;
    const rawVal = stockDrafts[key];
    const trimmedVal = rawVal === undefined || rawVal === null ? '' : String(rawVal).trim();

    if (trimmedVal === '') {
      showToast('Please enter a valid stock quantity.', 'error');
      return;
    }

    const numericStock = Number(trimmedVal);
    if (!Number.isFinite(numericStock) || !Number.isInteger(numericStock) || numericStock < 0) {
      showToast('Stock quantity must be a whole number of 0 or greater.', 'error');
      return;
    }

    setUpdatingKey(key);
    try {
      const res = await fetch(
        `http://localhost:5000/api/farmer/inventory/${productId}`,
        {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            unitLabel,
            variantId,
            stock: numericStock,
          }),
        }
      );
      const data = await parseSafeJson(res);
      if (!res.ok || !data?.product) {
        showToast(data?.message || 'Failed to update stock.', 'error');
        return;
      }

      setMyProducts((prev) => {
        const updatedList = prev.map((p) => (p._id === productId ? data.product : p));
        syncDraftsFromProducts(updatedList);
        return updatedList;
      });
      showToast(data.message || 'Stock updated successfully.', 'success');
      await refreshInventoryOnly();
    } catch {
      showToast('Server error while updating stock.', 'error');
    } finally {
      setUpdatingKey('');
    }
  };

  const handleToggleProductFlag = async (productId, updates) => {
    setUpdatingKey(`flag__${productId}`);
    try {
      const res = await fetch(
        `http://localhost:5000/api/farmer/products/${productId}/availability`,
        {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify(updates),
        }
      );
      const data = await parseSafeJson(res);
      if (!res.ok || !data?.product) {
        showToast(data?.message || 'Could not update product status.', 'error');
        return;
      }
      setMyProducts((prev) =>
        prev.map((p) => (p._id === productId ? data.product : p))
      );
      showToast(data.message || 'Product status updated.', 'success');
    } catch {
      showToast('Server error while updating product status.', 'error');
    } finally {
      setUpdatingKey('');
    }
  };

  const handleAcknowledgeAlert = async (alertId) => {
    try {
      const res = await fetch(
        `http://localhost:5000/api/farmer/alerts/${alertId}/acknowledge`,
        {
          method: 'PATCH',
          headers: { Authorization: `Bearer ${token}` },
        }
      );
      if (res.ok) {
        setAlerts((prev) =>
          prev.map((a) =>
            a._id === alertId ? { ...a, status: 'ACKNOWLEDGED' } : a
          )
        );
        showToast('Low-stock alert acknowledged.', 'success');
      }
    } catch {
      showToast('Server error while acknowledging alert.', 'error');
    }
  };

  // Live metrics (Existing Analytics — preserved)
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

  const activeAlertsCount = alerts.filter((a) => a.status === 'ACTIVE').length;
  const verificationStatus = farmProfile?.verificationStatus || 'PENDING';
  const isVerified = verificationStatus === 'VERIFIED';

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
          <div className="sfl-brand-icon">KB</div>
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
            Dashboard
          </button>
          <button
            type="button"
            className={`sfl-nav-btn ${activeTab === 'orders' ? 'active' : ''}`}
            onClick={() => setActiveTab('orders')}
          >
            Orders ({farmerOrders.length})
          </button>
          <button
            type="button"
            className={`sfl-nav-btn ${activeTab === 'products' ? 'active' : ''}`}
            onClick={() => setActiveTab('products')}
          >
            My Products ({myProducts.length})
          </button>
          <button
            type="button"
            className={`sfl-nav-btn ${activeTab === 'inventory' ? 'active' : ''}`}
            onClick={() => setActiveTab('inventory')}
          >
            Inventory &amp; Alerts
            {activeAlertsCount > 0 ? ` (${activeAlertsCount})` : ''}
          </button>
          <button
            type="button"
            className={`sfl-nav-btn ${activeTab === 'farm-profile' ? 'active' : ''}`}
            onClick={() => setActiveTab('farm-profile')}
          >
            Farm Profile
          </button>
          <button
            type="button"
            className={`sfl-nav-btn ${activeTab === 'notifications' ? 'active' : ''}`}
            onClick={() => setActiveTab('notifications')}
          >
            Notifications
            {unreadNotifications > 0 ? ` (${unreadNotifications})` : ''}
          </button>
          <button
            type="button"
            className={`sfl-nav-btn ${activeTab === 'bills' ? 'active' : ''}`}
            onClick={() => setActiveTab('bills')}
          >
            Procurement Bills ({procurementBills.length})
          </button>
          <button
            type="button"
            className="sfl-nav-btn"
            onClick={() => navigate('/farmer/add-product')}
          >
            Add Product
          </button>
        </nav>

        <div className="sfl-sidebar-footer">
          <button type="button" className="sfl-nav-btn" onClick={handleLogout}>
            Log out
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
          {farmProfile && (
            <div
              className={`kb-verify-banner kb-verify-${verificationStatus.toLowerCase()}`}
            >
              <div>
                <strong>
                  Verification Status: {verificationStatus}
                </strong>
                {verificationStatus === 'PENDING' && (
                  <span>
                    {' '}
                    — Admin approval is required before adding products, managing stock, or updating orders.
                  </span>
                )}
                {verificationStatus === 'REJECTED' && (
                  <span>
                    {' '}
                    — Reason: {farmProfile.rejectionReason || 'Verification rejected.'} Update your Farm Profile to resubmit.
                  </span>
                )}
                {verificationStatus === 'VERIFIED' && (
                  <span> — Your farm is verified and active on the marketplace.</span>
                )}
              </div>
              <button
                type="button"
                className="kb-btn-secondary"
                onClick={() => setActiveTab('farm-profile')}
              >
                View Farm Profile
              </button>
            </div>
          )}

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
                    <div className="sfl-kpi-num">{farmerOrders.length}</div>
                    <div className="sfl-kpi-label">Total Orders</div>
                  </div>
                  <div className="sfl-card sfl-kpi-card">
                    <div className="sfl-kpi-num">{pendingOrders}</div>
                    <div className="sfl-kpi-label">Pending Orders</div>
                  </div>
                  <div className="sfl-card sfl-kpi-card">
                    <div className="sfl-kpi-num green">{myProducts.length}</div>
                    <div className="sfl-kpi-label green">Listed Products</div>
                  </div>
                  <div className="sfl-card sfl-kpi-card">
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

          {/* FARM PROFILE TAB */}
          {activeTab === 'farm-profile' && (
            <div className="sfl-table-section">
              <div className="sfl-table-header">
                <h3>Farm Profile &amp; Verification</h3>
              </div>

              <div className="kb-profile-grid">
                <section className="sfl-card">
                  <div className="kb-profile-card-head">
                    <h3>Farm Information</h3>
                    <span className="kb-role-tag">{verificationStatus}</span>
                  </div>

                  <form onSubmit={handleSaveFarmProfile}>
                    <div className="kb-field">
                      <label>Farm Name</label>
                      <input
                        type="text"
                        value={profileForm.farmName}
                        onChange={(e) =>
                          setProfileForm({ ...profileForm, farmName: e.target.value })
                        }
                        required
                      />
                    </div>

                    <div className="kb-field">
                      <label>Farm Address</label>
                      <textarea
                        rows="2"
                        value={profileForm.farmAddress}
                        onChange={(e) =>
                          setProfileForm({ ...profileForm, farmAddress: e.target.value })
                        }
                        required
                      />
                    </div>

                    <div className="kb-field">
                      <label>Farm Description</label>
                      <textarea
                        rows="3"
                        value={profileForm.farmDescription}
                        onChange={(e) =>
                          setProfileForm({
                            ...profileForm,
                            farmDescription: e.target.value,
                          })
                        }
                        placeholder="Describe your farm practices, crops, and harvest quality..."
                      />
                    </div>

                    <div className="kb-profile-row-2">
                      <div className="kb-field">
                        <label>Land Area</label>
                        <input
                          type="number"
                          step="0.01"
                          min="0.01"
                          value={profileForm.landArea}
                          onChange={(e) =>
                            setProfileForm({ ...profileForm, landArea: e.target.value })
                          }
                          required
                        />
                      </div>
                      <div className="kb-field">
                        <label>Land Area Unit</label>
                        <select
                          value={profileForm.landAreaUnit}
                          onChange={(e) =>
                            setProfileForm({
                              ...profileForm,
                              landAreaUnit: e.target.value,
                            })
                          }
                        >
                          <option value="ACRE">Acre</option>
                          <option value="HECTARE">Hectare</option>
                          <option value="BIGHA">Bigha</option>
                        </select>
                      </div>
                    </div>

                    <div className="kb-profile-row-2">
                      <div className="kb-field">
                        <label>Contact Phone</label>
                        <input
                          type="text"
                          maxLength={10}
                          value={profileForm.contactPhone}
                          onChange={(e) =>
                            setProfileForm({
                              ...profileForm,
                              contactPhone: e.target.value.replace(/\D/g, ''),
                            })
                          }
                          placeholder="10-digit mobile number"
                        />
                      </div>
                      <div className="kb-field">
                        <label>Contact Email</label>
                        <input
                          type="email"
                          value={profileForm.contactEmail}
                          onChange={(e) =>
                            setProfileForm({
                              ...profileForm,
                              contactEmail: e.target.value,
                            })
                          }
                          placeholder="contact@farm.com"
                        />
                      </div>
                    </div>

                    <div className="kb-field">
                      <label>Low-Stock Alert Threshold (Units)</label>
                      <input
                        type="number"
                        min="0"
                        value={profileForm.lowStockThreshold}
                        onChange={(e) =>
                          setProfileForm({
                            ...profileForm,
                            lowStockThreshold: e.target.value,
                          })
                        }
                      />
                      <small className="kb-field-hint">
                        Alerts trigger once when variant stock falls below this number.
                      </small>
                    </div>

                    <button
                      type="submit"
                      className="kb-submit-btn"
                      disabled={savingProfile}
                    >
                      {savingProfile
                        ? 'Saving...'
                        : verificationStatus === 'REJECTED'
                        ? 'Save & Resubmit for Verification'
                        : 'Save Farm Profile'}
                    </button>
                  </form>
                </section>

                <section className="sfl-card">
                  <div className="kb-profile-card-head">
                    <h3>Verification Details</h3>
                  </div>
                  <p className="kb-muted-note">
                    <strong>Current Status:</strong> {verificationStatus}
                  </p>
                  {farmProfile?.verifiedAt && (
                    <p className="kb-muted-note">
                      <strong>Verified On:</strong>{' '}
                      {new Date(farmProfile.verifiedAt).toLocaleDateString('en-IN')}
                    </p>
                  )}
                  {farmProfile?.rejectionReason && (
                    <div className="kb-order-cancelled-box">
                      <strong>Rejection Reason</strong>
                      <p>{farmProfile.rejectionReason}</p>
                    </div>
                  )}
                  <p className="kb-muted-note">
                    Once an administrator verifies your farm profile, you can publish new products, manage variant stock levels, toggle product availability/visibility, and process customer orders.
                  </p>
                </section>
              </div>
            </div>
          )}

          {/* INVENTORY & LOW-STOCK ALERTS TAB */}
          {activeTab === 'inventory' && (
            <div className="sfl-table-section">
              <div className="sfl-table-header">
                <h3>
                  Low-Stock Alerts{' '}
                  <span className="sfl-sub-cell">
                    (Threshold: &lt; {lowStockThreshold} units)
                  </span>
                </h3>
              </div>

              <div className="sfl-card sfl-table-card" style={{ marginBottom: '22px' }}>
                {alerts.filter((a) => a.status !== 'RESOLVED').length === 0 ? (
                  <p className="sfl-empty">No active low-stock alerts.</p>
                ) : (
                  <table className="sfl-table">
                    <thead>
                      <tr>
                        <th>Product</th>
                        <th>Variant</th>
                        <th>Current Stock</th>
                        <th>Threshold</th>
                        <th>Status</th>
                        <th>Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {alerts
                        .filter((a) => a.status !== 'RESOLVED')
                        .map((alert) => (
                          <tr key={alert._id}>
                            <td>
                              <strong>{alert.productName}</strong>
                            </td>
                            <td>{alert.unitLabel}</td>
                            <td>
                              <strong className="kb-stock-out">{alert.currentStock}</strong>
                            </td>
                            <td>{alert.threshold}</td>
                            <td>
                              <span className="sfl-chip">{alert.status}</span>
                            </td>
                            <td>
                              {alert.status === 'ACTIVE' ? (
                                <button
                                  type="button"
                                  className="sfl-btn-accept"
                                  onClick={() => handleAcknowledgeAlert(alert._id)}
                                >
                                  Acknowledge
                                </button>
                              ) : (
                                <span className="sfl-sub-cell">Acknowledged</span>
                              )}
                            </td>
                          </tr>
                        ))}
                    </tbody>
                  </table>
                )}
              </div>

              <div className="sfl-table-header">
                <h3>Inventory &amp; Product Availability</h3>
              </div>

              <div className="sfl-card sfl-table-card" style={{ marginBottom: '22px' }}>
                {myProducts.length === 0 ? (
                  <p className="sfl-empty">No products found.</p>
                ) : (
                  <table className="sfl-table">
                    <thead>
                      <tr>
                        <th>Product</th>
                        <th>Status</th>
                        <th>Variant Stock Controls</th>
                      </tr>
                    </thead>
                    <tbody>
                      {myProducts.map((product) => {
                        const productStatus = deriveProductStatus(product);
                        const totalStock = getTotalProductStock(product);
                        return (
                          <tr key={product._id}>
                            <td>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                                {product.imageUrl ? (
                                  <img
                                    src={product.imageUrl}
                                    alt={product.name}
                                    style={{
                                      width: '40px',
                                      height: '40px',
                                      objectFit: 'cover',
                                      borderRadius: '8px',
                                    }}
                                  />
                                ) : (
                                  <div
                                    style={{
                                      width: '40px',
                                      height: '40px',
                                      borderRadius: '8px',
                                      background: '#e8f5e9',
                                      color: '#2e7d32',
                                      display: 'flex',
                                      alignItems: 'center',
                                      justifyContent: 'center',
                                      fontWeight: 700,
                                      fontSize: '0.8rem',
                                    }}
                                  >
                                    KB
                                  </div>
                                )}
                                <div>
                                  <strong>{product.name}</strong>
                                  <div className="sfl-sub-cell">
                                    {product.category || 'Produce'} • Total: {totalStock} units
                                  </div>
                                </div>
                              </div>
                            </td>
                            <td>
                              <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                                <select
                                  className="sfl-status-select"
                                  value={productStatus}
                                  disabled={
                                    !isVerified || updatingKey === `flag__${product._id}`
                                  }
                                  onChange={(e) =>
                                    handleToggleProductFlag(product._id, {
                                      status: e.target.value,
                                    })
                                  }
                                >
                                  <option value="AVAILABLE">Available</option>
                                  <option value="UNAVAILABLE">Unavailable</option>
                                  <option value="HIDDEN">Hidden</option>
                                </select>
                                {totalStock <= 0 && (
                                  <span className="kb-low-tag">Out of Stock</span>
                                )}
                              </div>
                            </td>
                            <td>
                              <div className="kb-inv-variants">
                                {(product.variants || []).map((v) => {
                                  const draftKey = `${product._id}__${v.unitLabel}`;
                                  const qty = Number(v.stock) || 0;
                                  const isOut = qty <= 0;
                                  const isLow = qty > 0 && qty < lowStockThreshold;
                                  return (
                                    <div key={v.unitLabel} className="kb-inv-variant-row">
                                      <span className="kb-inv-unit">
                                        {v.unitLabel} (₹{v.price}) • Stock: {qty}
                                        {isOut ? (
                                          <span className="kb-low-tag">Out of Stock</span>
                                        ) : isLow ? (
                                          <span className="kb-low-tag">Low</span>
                                        ) : null}
                                      </span>
                                      <input
                                        type="number"
                                        min="0"
                                        step="1"
                                        className="kb-inv-input"
                                        value={stockDrafts[draftKey] ?? v.stock}
                                        disabled={!isVerified}
                                        onChange={(e) =>
                                          setStockDrafts((prev) => ({
                                            ...prev,
                                            [draftKey]: e.target.value,
                                          }))
                                        }
                                        onKeyDown={(e) => {
                                          if (e.key === 'Enter' && isVerified && updatingKey !== draftKey) {
                                            e.preventDefault();
                                            handleUpdateVariantStock(
                                              product._id,
                                              v.unitLabel,
                                              v._id
                                            );
                                          }
                                        }}
                                      />
                                      <button
                                        type="button"
                                        className="sfl-btn-accept"
                                        disabled={!isVerified || updatingKey === draftKey}
                                        onClick={() =>
                                          handleUpdateVariantStock(
                                            product._id,
                                            v.unitLabel,
                                            v._id
                                          )
                                        }
                                      >
                                        {updatingKey === draftKey ? 'Saving...' : 'Update'}
                                      </button>
                                    </div>
                                  );
                                })}
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                )}
              </div>

              <div className="sfl-table-header">
                <h3>Recent Stock Changes</h3>
              </div>

              <div className="sfl-card sfl-table-card">
                {stockLogs.length === 0 ? (
                  <p className="sfl-empty">No stock changes recorded yet.</p>
                ) : (
                  <table className="sfl-table">
                    <thead>
                      <tr>
                        <th>Date</th>
                        <th>Product</th>
                        <th>Variant</th>
                        <th>Previous</th>
                        <th>New</th>
                        <th>Change</th>
                        <th>Reason</th>
                      </tr>
                    </thead>
                    <tbody>
                      {stockLogs.map((log) => (
                        <tr key={log._id}>
                          <td>
                            {new Date(log.createdAt).toLocaleString('en-IN', {
                              day: '2-digit',
                              month: 'short',
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </td>
                          <td>
                            <strong>{log.productName}</strong>
                          </td>
                          <td>{log.unitLabel}</td>
                          <td>{log.previousStock}</td>
                          <td>{log.newStock}</td>
                          <td>
                            <strong
                              className={
                                log.changeAmount < 0 ? 'kb-stock-out' : 'kb-stock-ok'
                              }
                            >
                              {log.changeAmount > 0
                                ? `+${log.changeAmount}`
                                : log.changeAmount}
                            </strong>
                          </td>
                          <td>
                            <span className="sfl-chip">{log.reason}</span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            </div>
          )}

          {/* FARMER PROCUREMENT BILLS TAB */}
          {activeTab === 'bills' && (
            <div className="sfl-table-section">
              <div className="sfl-table-header">
                <h3>My Procurement &amp; Payout Bills ({procurementBills.length})</h3>
              </div>
              <div className="sfl-card sfl-table-card">
                {procurementBills.length === 0 ? (
                  <p className="sfl-empty">No procurement bills issued yet.</p>
                ) : (
                  <table className="sfl-table">
                    <thead>
                      <tr>
                        <th>Bill No</th>
                        <th>Date</th>
                        <th>Order Ref</th>
                        <th>Supplied Items</th>
                        <th>Net Payable</th>
                        <th>Payout Status</th>
                        <th>Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {procurementBills.map((bill) => (
                        <tr key={bill._id}>
                          <td>
                            <strong>{bill.billNumber}</strong>
                          </td>
                          <td>
                            {new Date(bill.procurementDate).toLocaleDateString('en-IN')}
                          </td>
                          <td>{bill.orderCode || 'Direct Procurement'}</td>
                          <td>
                            {(bill.items || []).map((it, idx) => (
                              <div key={idx} className="sfl-sub-cell">
                                {it.name} ({it.unitLabel}) × {it.quantity} @ ₹
                                {it.agreedRate}
                              </div>
                            ))}
                          </td>
                          <td>
                            <strong>
                              ₹{Number(bill.netPayableAmount || 0).toFixed(2)}
                            </strong>
                          </td>
                          <td>
                            <span
                              className={`kb-order-badge ${
                                bill.payoutStatus === 'PAID'
                                  ? 'kb-status-verified'
                                  : 'kb-status-pending'
                              }`}
                            >
                              {bill.payoutStatus}
                            </span>
                          </td>
                          <td>
                            <button
                              type="button"
                              className="sfl-btn-accept"
                              onClick={() => setActiveBill(bill)}
                            >
                              View / PDF
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            </div>
          )}

          {/* NOTIFICATIONS TAB */}
          {activeTab === 'notifications' && (
            <div className="sfl-table-section">
              <div className="sfl-table-header">
                <h3>Notifications</h3>
              </div>
              <NotificationCenter
                mode="panel"
                onUnreadChange={(count) => setUnreadNotifications(count)}
              />
            </div>
          )}

          {/* BOTTOM TABLE: ORDERS (on Dashboard & Orders tab) OR PRODUCTS (on Products tab) */}
          {activeTab === 'products' && (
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
                        <th>Price, Unit &amp; Stock</th>
                        <th>Status</th>
                        <th>Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredProducts.map((product) => {
                        const productStatus = deriveProductStatus(product);
                        const totalStock = getTotalProductStock(product);
                        return (
                          <tr key={product._id}>
                            <td>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                                {product.imageUrl ? (
                                  <img
                                    src={product.imageUrl}
                                    alt={product.name}
                                    style={{
                                      width: '44px',
                                      height: '44px',
                                      objectFit: 'cover',
                                      borderRadius: '8px',
                                    }}
                                  />
                                ) : (
                                  <div
                                    style={{
                                      width: '44px',
                                      height: '44px',
                                      borderRadius: '8px',
                                      background: '#e8f5e9',
                                      color: '#2e7d32',
                                      display: 'flex',
                                      alignItems: 'center',
                                      justifyContent: 'center',
                                      fontWeight: 700,
                                      fontSize: '0.8rem',
                                    }}
                                  >
                                    KB
                                  </div>
                                )}
                                <div>
                                  <strong>{product.name}</strong>
                                  <div className="sfl-sub-cell">
                                    {product.season || 'All Season'} • Total Stock: {totalStock}
                                  </div>
                                </div>
                              </div>
                            </td>
                            <td>{product.category || 'Produce'}</td>
                            <td>
                              <div className="sfl-chips">
                                {product.variants?.map((v, idx) => {
                                  const qty = Number(v.stock) || 0;
                                  return (
                                    <span key={idx} className="sfl-chip">
                                      {v.unitLabel}: ₹{v.price} • {qty} left
                                      {qty <= 0
                                        ? ' (Out of Stock)'
                                        : qty < lowStockThreshold
                                        ? ' (Low)'
                                        : ''}
                                    </span>
                                  );
                                })}
                              </div>
                            </td>
                            <td>
                              <select
                                className="sfl-status-select"
                                value={productStatus}
                                disabled={
                                  !isVerified || updatingKey === `flag__${product._id}`
                                }
                                onChange={(e) =>
                                  handleToggleProductFlag(product._id, {
                                    status: e.target.value,
                                  })
                                }
                              >
                                <option value="AVAILABLE">Available</option>
                                <option value="UNAVAILABLE">Unavailable</option>
                                <option value="HIDDEN">Hidden</option>
                              </select>
                            </td>
                            <td>
                              <div className="sfl-actions">
                                <button
                                  type="button"
                                  className="sfl-btn-accept"
                                  onClick={() =>
                                    navigate(`/farmer/edit-product/${product._id}`)
                                  }
                                >
                                  Edit
                                </button>
                                <button
                                  type="button"
                                  className="sfl-btn-danger"
                                  onClick={() =>
                                    handleDeleteProduct(product._id, product.name)
                                  }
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

          {(activeTab === 'dashboard' || activeTab === 'orders') && (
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
                                <option value="PROCESSING">PROCESSING</option>
                                <option value="PACKED">PACKED</option>
                                <option value="REJECTED">REJECTED</option>
                                <option value="SHIPPED">SHIPPED</option>
                                <option value="OUT_FOR_DELIVERY">OUT FOR DELIVERY</option>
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

      {activeBill && (
        <ProcurementBillModal
          bill={activeBill}
          onClose={() => setActiveBill(null)}
        />
      )}
    </div>
  );
}

export default FarmerDashboard;

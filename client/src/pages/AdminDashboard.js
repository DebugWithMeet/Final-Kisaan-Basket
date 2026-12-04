import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import InvoiceModal from '../components/InvoiceModal';
import ProcurementBillModal from '../components/ProcurementBillModal';
import NotificationCenter from '../components/NotificationCenter';

function AdminDashboard() {
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState('users');
  const [users, setUsers] = useState([]);
  const [products, setProducts] = useState([]);
  const [orders, setOrders] = useState([]);
  const [farmProfiles, setFarmProfiles] = useState([]);
  const [categories, setCategories] = useState([]);
  const [payments, setPayments] = useState([]);
  const [reviews, setReviews] = useState([]);
  const [procurementBills, setProcurementBills] = useState([]);
  const [activeBill, setActiveBill] = useState(null);
  const [billFarmerId, setBillFarmerId] = useState('');
  const [billOrderId, setBillOrderId] = useState('');
  const [billItems, setBillItems] = useState([
    { productId: '', name: '', unitLabel: '1 kg', quantity: 1, agreedRate: '' },
  ]);
  const [billDeductions, setBillDeductions] = useState(0);
  const [billOtherCharges, setBillOtherCharges] = useState(0);
  const [billPayoutStatus, setBillPayoutStatus] = useState('PENDING');
  const [billPaymentRef, setBillPaymentRef] = useState('');
  const [billNotes, setBillNotes] = useState('');
  const [creatingBill, setCreatingBill] = useState(false);
  const [stats, setStats] = useState({
    totalCustomers: 0,
    totalFarmers: 0,
    pendingVerifications: 0,
    totalProducts: 0,
    totalOrders: 0,
    verifiedRevenue: 0,
    successfulPayments: 0,
    pendingPayments: 0,
    failedPayments: 0,
  });

  // Verification filters & rejection
  const [verificationFilter, setVerificationFilter] = useState('ALL');
  const [rejectingProfileId, setRejectingProfileId] = useState(null);
  const [rejectionReason, setRejectionReason] = useState('');

  // Category form state
  const [catName, setCatName] = useState('');
  const [catDesc, setCatDesc] = useState('');
  const [catVisible, setCatVisible] = useState(true);
  const [editingCatId, setEditingCatId] = useState(null);

  // Product filters
  const [productCatFilter, setProductCatFilter] = useState('ALL');
  const [productFarmerFilter, setProductFarmerFilter] = useState('ALL');

  // Payment, Review & Delivery filters
  const [paymentFilter, setPaymentFilter] = useState('ALL');
  const [reviewFilter, setReviewFilter] = useState('ALL');
  const [deliveryFilter, setDeliveryFilter] = useState('ALL');
  const [deliveryDrafts, setDeliveryDrafts] = useState({});

  // Invoices
  const [invoices, setInvoices] = useState([]);
  const [activeInvoice, setActiveInvoice] = useState(null);

  const [search, setSearch] = useState('');
  const [userRoleFilter, setUserRoleFilter] = useState('ALL');
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [toast, setToast] = useState({ text: '', type: '' });

  const token = localStorage.getItem('token');
  const currentUser = JSON.parse(localStorage.getItem('user') || '{}');

  const parseJsonSafe = async (res) => {
    const text = await res.text();
    try {
      return JSON.parse(text);
    } catch {
      return { message: `Server returned status ${res.status}` };
    }
  };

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
    if (!token || (currentUser.role || '').toUpperCase() !== 'ADMIN') {
      navigate('/login');
      return;
    }
    fetchOverview();
    // eslint-disable-next-line
  }, []);

  const syncDeliveryDrafts = (orderList) => {
    const drafts = {};
    (orderList || []).forEach((o) => {
      drafts[o._id] = {
        deliveryAssignedTo: o.deliveryAssignedTo || '',
        deliveryNotes: o.deliveryNotes || '',
        status: o.status || 'PENDING',
      };
    });
    setDeliveryDrafts(drafts);
  };

  const fetchOverview = async () => {
    setLoading(true);
    setLoadError('');
    try {
      const [res, invRes, billRes] = await Promise.all([
        fetch('http://localhost:5000/api/admin/overview', {
          headers: { Authorization: `Bearer ${token}` },
        }),
        fetch('http://localhost:5000/api/invoices/admin/all', {
          headers: { Authorization: `Bearer ${token}` },
        }),
        fetch('http://localhost:5000/api/bills/admin/all', {
          headers: { Authorization: `Bearer ${token}` },
        }).catch(() => null),
      ]);

      if (res.status === 401 || res.status === 403) {
        localStorage.removeItem('token');
        localStorage.removeItem('user');
        navigate('/login');
        return;
      }

      const data = await parseJsonSafe(res);
      if (!res.ok) {
        const msg = data.message || 'Failed to load admin data.';
        setLoadError(msg);
        showToast(msg, 'error');
      } else {
        const loadedUsers = (data.users || []).filter(
          (u) => (u.role || '').toUpperCase() !== 'ADMIN'
        );
        const loadedProducts = data.products || [];
        const loadedOrders = data.orders || [];
        const loadedFarms = data.farmProfiles || [];
        const loadedPayments = data.payments || [];

        let loadedCategories = Array.isArray(data.categories) ? data.categories : [];
        if (loadedCategories.length === 0) {
          const catRes = await fetch('http://localhost:5000/api/admin/categories', {
            headers: { Authorization: `Bearer ${token}` },
          }).catch(() => null);
          if (catRes && catRes.ok) {
            const catData = await parseJsonSafe(catRes);
            if (Array.isArray(catData)) loadedCategories = catData;
            else if (Array.isArray(catData.categories)) loadedCategories = catData.categories;
          }
        }

        setUsers(loadedUsers);
        setProducts(loadedProducts);
        setOrders(loadedOrders);
        setFarmProfiles(loadedFarms);
        setCategories(loadedCategories);
        setPayments(loadedPayments);
        setReviews(data.reviews || []);

        if (data.stats) {
          setStats(data.stats);
        } else {
          setStats({
            totalCustomers: loadedUsers.filter((u) => u.role === 'CUSTOMER').length,
            totalFarmers: loadedUsers.filter((u) => u.role === 'FARMER').length,
            pendingVerifications: loadedFarms.filter(
              (fp) => fp.verificationStatus === 'PENDING'
            ).length,
            totalProducts: loadedProducts.length,
            totalOrders: loadedOrders.length,
            verifiedRevenue: loadedPayments
              .filter((p) => p.paymentStatus === 'SUCCESS')
              .reduce((sum, p) => sum + (Number(p.amount) || 0), 0),
            successfulPayments: loadedPayments.filter((p) => p.paymentStatus === 'SUCCESS')
              .length,
            pendingPayments: loadedPayments.filter((p) => p.paymentStatus === 'PENDING')
              .length,
            failedPayments: loadedPayments.filter((p) => p.paymentStatus === 'FAILED')
              .length,
          });
        }
        syncDeliveryDrafts(loadedOrders);
      }

      if (invRes.ok) {
        const invData = await parseJsonSafe(invRes);
        setInvoices(Array.isArray(invData) ? invData : []);
      }

      if (billRes && billRes.ok) {
        const billData = await parseJsonSafe(billRes);
        setProcurementBills(Array.isArray(billData) ? billData : []);
      }
    } catch {
      setLoadError('Unable to reach backend server on port 5000.');
      showToast('Server error while loading admin data.', 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleGenerateInvoiceAdmin = async (orderId) => {
    try {
      const res = await fetch(
        `http://localhost:5000/api/invoices/generate/${orderId}`,
        {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}` },
        }
      );
      const data = await res.json();
      if (!res.ok) {
        showToast(data.message || 'Could not generate invoice.', 'error');
        return;
      }
      setInvoices((prev) => [data.invoice, ...prev]);
      setActiveInvoice(data.invoice);
      showToast('Invoice generated successfully.', 'success');
    } catch {
      showToast('Server error while generating invoice.', 'error');
    }
  };

  const handleBillOrderOrFarmerSelect = (nextFarmerId, nextOrderId) => {
    setBillFarmerId(nextFarmerId);
    setBillOrderId(nextOrderId);
    if (nextFarmerId && nextOrderId) {
      const ord = orders.find((o) => String(o._id) === String(nextOrderId));
      const supplied = (ord?.items || []).filter(
        (i) => String(i.farmerId) === String(nextFarmerId)
      );
      if (supplied.length > 0) {
        setBillItems(
          supplied.map((i) => ({
            productId: i.productId || '',
            name: i.name,
            unitLabel: i.unitLabel || '',
            quantity: i.quantity || 1,
            agreedRate: '',
          }))
        );
      }
    }
  };

  const handleCreateProcurementBill = async (e) => {
    e.preventDefault();
    if (!billFarmerId) {
      showToast('Please select a farmer.', 'error');
      return;
    }
    setCreatingBill(true);
    try {
      const res = await fetch('http://localhost:5000/api/bills', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          farmerId: billFarmerId,
          orderId: billOrderId || null,
          items: billItems.map((it) => ({
            productId: it.productId || null,
            name: it.name,
            unitLabel: it.unitLabel,
            quantity: Number(it.quantity),
            agreedRate: it.agreedRate === '' ? '' : Number(it.agreedRate),
          })),
          qualityDeductions: Number(billDeductions) || 0,
          otherCharges: Number(billOtherCharges) || 0,
          payoutStatus: billPayoutStatus,
          paymentReference: billPaymentRef,
          notes: billNotes,
        }),
      });
      const data = await parseJsonSafe(res);
      if (!res.ok || !data?.bill) {
        showToast(data?.message || 'Could not create procurement bill.', 'error');
        return;
      }
      setProcurementBills((prev) => [data.bill, ...prev]);
      setActiveBill(data.bill);
      setBillOrderId('');
      setBillItems([
        { productId: '', name: '', unitLabel: '1 kg', quantity: 1, agreedRate: '' },
      ]);
      setBillDeductions(0);
      setBillOtherCharges(0);
      setBillPaymentRef('');
      setBillNotes('');
      showToast('Procurement bill created.', 'success');
    } catch {
      showToast('Server error while creating procurement bill.', 'error');
    } finally {
      setCreatingBill(false);
    }
  };

  const handleMarkBillPaid = async (billId) => {
    const ref = window.prompt('Enter payout transaction reference (optional):', '') ?? '';
    try {
      const res = await fetch(`http://localhost:5000/api/bills/${billId}/payout`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          payoutStatus: 'PAID',
          paymentReference: ref.trim(),
        }),
      });
      const data = await parseJsonSafe(res);
      if (!res.ok || !data?.bill) {
        showToast(data?.message || 'Could not update payout status.', 'error');
        return;
      }
      setProcurementBills((prev) =>
        prev.map((b) => (b._id === billId ? data.bill : b))
      );
      showToast('Procurement bill marked as PAID.', 'success');
    } catch {
      showToast('Server error while updating payout.', 'error');
    }
  };

  // 1. FARMER VERIFICATION
  const handleVerifyFarm = async (profileId, status, reason = '') => {
    if (status === 'REJECTED' && !reason.trim()) {
      showToast('Please provide a rejection reason.', 'error');
      return;
    }

    try {
      const res = await fetch(
        `http://localhost:5000/api/admin/farm-profiles/${profileId}/verify`,
        {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            status,
            rejectionReason: status === 'REJECTED' ? reason.trim() : '',
          }),
        }
      );

      const data = await res.json();
      if (!res.ok) {
        showToast(data.message || 'Could not update verification.', 'error');
        return;
      }

      const updatedFarms = farmProfiles.map((fp) =>
        fp._id === profileId ? data.profile : fp
      );
      setFarmProfiles(updatedFarms);
      setStats((prev) => ({
        ...prev,
        pendingVerifications: updatedFarms.filter(
          (fp) => fp.verificationStatus === 'PENDING'
        ).length,
      }));
      setRejectingProfileId(null);
      setRejectionReason('');
      showToast(`Farmer verification updated to ${status}.`, 'success');
    } catch {
      showToast('Server error while updating verification.', 'error');
    }
  };

  // 2. CATEGORY MANAGEMENT
  const resetCategoryForm = () => {
    setEditingCatId(null);
    setCatName('');
    setCatDesc('');
    setCatVisible(true);
  };

  const handleSaveCategory = async (e) => {
    e.preventDefault();
    if (!catName.trim()) {
      showToast('Category name is required.', 'error');
      return;
    }

    try {
      const url = editingCatId
        ? `http://localhost:5000/api/admin/categories/${editingCatId}`
        : 'http://localhost:5000/api/admin/categories';
      const method = editingCatId ? 'PUT' : 'POST';

      const res = await fetch(url, {
        method,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          name: catName.trim(),
          description: catDesc.trim(),
          isVisible: catVisible,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.message || 'Failed to save category.', 'error');
        return;
      }

      setCategories(data.categories || []);
      resetCategoryForm();
      showToast(data.message || 'Category saved.', 'success');
    } catch {
      showToast('Server error while saving category.', 'error');
    }
  };

  const handleToggleCategoryVisibility = async (cat) => {
    try {
      const res = await fetch(
        `http://localhost:5000/api/admin/categories/${cat._id}/visibility`,
        {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ isVisible: !cat.isVisible }),
        }
      );
      const data = await res.json();
      if (!res.ok) {
        showToast(data.message || 'Could not update visibility.', 'error');
        return;
      }
      setCategories(data.categories || []);
      showToast('Category visibility updated.', 'success');
    } catch {
      showToast('Server error.', 'error');
    }
  };

  const handleDeleteCategory = async (cat) => {
    if (!window.confirm(`Delete category "${cat.name}"?`)) return;
    try {
      const res = await fetch(
        `http://localhost:5000/api/admin/categories/${cat._id}`,
        {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${token}` },
        }
      );
      const data = await res.json();
      if (!res.ok) {
        showToast(data.message || 'Could not delete category.', 'error');
        return;
      }
      setCategories(data.categories || []);
      if (editingCatId === cat._id) resetCategoryForm();
      showToast('Category deleted.', 'success');
    } catch {
      showToast('Server error while deleting category.', 'error');
    }
  };

  // 3. PRODUCT REMOVAL & USER REMOVAL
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
    if (!window.confirm(`Remove product "${name}"?`)) return;
    try {
      const res = await fetch(`http://localhost:5000/api/admin/products/${id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        showToast(data.message || 'Could not remove product.', 'error');
        return;
      }
      setProducts((prev) => prev.filter((p) => p._id !== id));
      setStats((prev) => ({
        ...prev,
        totalProducts: Math.max(0, prev.totalProducts - 1),
      }));
      showToast(`Product "${name}" removed.`, 'success');
    } catch {
      showToast('Server error.', 'error');
    }
  };

  // 5. REVIEW MODERATION
  const handleModerateReview = async (reviewId, updates) => {
    try {
      const res = await fetch(
        `http://localhost:5000/api/admin/reviews/${reviewId}/moderate`,
        {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify(updates),
        }
      );
      const raw = await res.text();
      let data = {};
      try {
        data = JSON.parse(raw);
      } catch {
        data = {};
      }
      if (!res.ok) {
        showToast(data.message || 'Could not update review.', 'error');
        return;
      }
      if (data.review) {
        setReviews((prev) =>
          prev.map((r) => (r._id === reviewId ? data.review : r))
        );
      }
      showToast('Review updated.', 'success');
    } catch {
      showToast('Server error.', 'error');
    }
  };

  const handleDeleteReview = async (reviewId) => {
    if (!window.confirm('Permanently delete this review?')) return;
    try {
      const res = await fetch(
        `http://localhost:5000/api/admin/reviews/${reviewId}`,
        {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${token}` },
        }
      );
      const raw = await res.text();
      let data = {};
      try {
        data = JSON.parse(raw);
      } catch {
        data = {};
      }
      if (!res.ok) {
        showToast(data.message || 'Could not delete review.', 'error');
        return;
      }
      setReviews((prev) => prev.filter((r) => r._id !== reviewId));
      showToast('Review removed permanently.', 'success');
    } catch {
      showToast('Server error.', 'error');
    }
  };

  // 6. DELIVERY MANAGEMENT
  const handleSaveDelivery = async (orderId) => {
    const draft = deliveryDrafts[orderId];
    if (!draft) return;

    try {
      const res = await fetch(
        `http://localhost:5000/api/admin/deliveries/${orderId}`,
        {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify(draft),
        }
      );
      const data = await res.json();
      if (!res.ok) {
        showToast(data.message || 'Could not update delivery.', 'error');
        return;
      }
      setOrders((prev) =>
        prev.map((o) => (o._id === orderId ? data.order : o))
      );
      showToast('Delivery details updated.', 'success');
    } catch {
      showToast('Server error while updating delivery.', 'error');
    }
  };

  const q = search.toLowerCase();

  const filteredUsers = users.filter((u) => {
    const role = (u.role || '').toUpperCase();
    if (role === 'ADMIN') return false;
    const matchesRole = userRoleFilter === 'ALL' || role === userRoleFilter;
    const matchesQuery =
      !q ||
      (u.name || '').toLowerCase().includes(q) ||
      (u.email || '').toLowerCase().includes(q) ||
      role.toLowerCase().includes(q);
    return matchesRole && matchesQuery;
  });

  const filteredFarms = farmProfiles.filter((fp) => {
    const matchesStatus =
      verificationFilter === 'ALL' || fp.verificationStatus === verificationFilter;
    const matchesQuery =
      !q ||
      (fp.farmName || '').toLowerCase().includes(q) ||
      (fp.farmAddress || '').toLowerCase().includes(q) ||
      (fp.ownerUserId?.name || '').toLowerCase().includes(q) ||
      (fp.ownerUserId?.email || '').toLowerCase().includes(q) ||
      (fp.verificationStatus || '').toLowerCase().includes(q);
    return matchesStatus && matchesQuery;
  });

  const farmerOptions = Array.from(
    new Map(
      products
        .filter((p) => p.farmerId?._id)
        .map((p) => [p.farmerId._id, p.farmerId.name || p.farmerId.email])
    ).entries()
  );

  const productCategoryOptions = Array.from(
    new Set([
      ...categories.map((c) => c.name),
      ...products.map((p) => p.category).filter(Boolean),
    ])
  );

  const filteredProducts = products.filter((p) => {
    const matchesCat =
      productCatFilter === 'ALL' ||
      (p.category || '').toLowerCase() === productCatFilter.toLowerCase();
    const matchesFarmer =
      productFarmerFilter === 'ALL' ||
      String(p.farmerId?._id || p.farmerId) === productFarmerFilter;
    const matchesQuery =
      !q ||
      (p.name || '').toLowerCase().includes(q) ||
      (p.category || '').toLowerCase().includes(q) ||
      (p.farmerId?.name || '').toLowerCase().includes(q) ||
      (p.season || '').toLowerCase().includes(q);
    return matchesCat && matchesFarmer && matchesQuery;
  });

  const filteredOrders = orders.filter(
    (o) =>
      (o.customerId?.name || '').toLowerCase().includes(q) ||
      (o.status || '').toLowerCase().includes(q) ||
      o._id.slice(-6).toLowerCase().includes(q)
  );

  const filteredPayments = payments.filter((p) => {
    const matchesStatus =
      paymentFilter === 'ALL' || p.paymentStatus === paymentFilter;
    const matchesQuery =
      !q ||
      p.orderCode.toLowerCase().includes(q) ||
      (p.paymentId || '').toLowerCase().includes(q) ||
      (p.customer?.name || '').toLowerCase().includes(q) ||
      (p.paymentMethod || '').toLowerCase().includes(q);
    return matchesStatus && matchesQuery;
  });

  const filteredReviews = reviews.filter((r) => {
    const revStatus = (
      r.status || (r.isHidden ? 'REJECTED' : 'APPROVED')
    ).toUpperCase();
    const matchesFilter =
      reviewFilter === 'ALL' ||
      revStatus === reviewFilter ||
      (reviewFilter === 'FLAGGED' && (r.isFlagged || r.potentialIssue)) ||
      (reviewFilter === 'HIDDEN' && r.isHidden) ||
      (reviewFilter === 'VISIBLE' && !r.isHidden);
    const matchesQuery =
      !q ||
      (r.productId?.name || '').toLowerCase().includes(q) ||
      (r.customerId?.name || '').toLowerCase().includes(q) ||
      (r.comment || '').toLowerCase().includes(q);
    return matchesFilter && matchesQuery;
  });

  const filteredDeliveries = orders.filter((o) => {
    const st = (o.status || 'PENDING').toUpperCase();
    const matchesStatus =
      deliveryFilter === 'ALL' ||
      (deliveryFilter === 'PENDING_DISPATCH' &&
        ['PENDING', 'PLACED', 'CONFIRMED', 'ACCEPTED', 'PROCESSING', 'PACKED'].includes(st)) ||
      st === deliveryFilter;
    const matchesQuery =
      !q ||
      o._id.slice(-6).toLowerCase().includes(q) ||
      (o.customerId?.name || '').toLowerCase().includes(q) ||
      (o.shippingAddress || '').toLowerCase().includes(q) ||
      (o.deliveryAssignedTo || '').toLowerCase().includes(q);
    return matchesStatus && matchesQuery;
  });

  return (
    <div className="sfl-layout">
      {/* SIDEBAR */}
      <aside className="sfl-sidebar">
        <div className="sfl-brand-box" onClick={() => setActiveTab('users')}>
          <div>
            <div className="sfl-brand-title">Farm Basket</div>
            <div className="sfl-brand-sub">Admin Panel</div>
          </div>
        </div>

        <nav className="sfl-nav">
          <button
            type="button"
            className={`sfl-nav-btn ${activeTab === 'users' ? 'active' : ''}`}
            onClick={() => setActiveTab('users')}
          >
            Users
          </button>
          <button
            type="button"
            className={`sfl-nav-btn ${activeTab === 'verifications' ? 'active' : ''}`}
            onClick={() => setActiveTab('verifications')}
          >
            Verifications
          </button>
          <button
            type="button"
            className={`sfl-nav-btn ${activeTab === 'categories' ? 'active' : ''}`}
            onClick={() => setActiveTab('categories')}
          >
            Categories
          </button>
          <button
            type="button"
            className={`sfl-nav-btn ${activeTab === 'products' ? 'active' : ''}`}
            onClick={() => setActiveTab('products')}
          >
            Products
          </button>
          <button
            type="button"
            className={`sfl-nav-btn ${activeTab === 'payments' ? 'active' : ''}`}
            onClick={() => setActiveTab('payments')}
          >
            Payments
          </button>
          <button
            type="button"
            className={`sfl-nav-btn ${activeTab === 'deliveries' ? 'active' : ''}`}
            onClick={() => setActiveTab('deliveries')}
          >
            Deliveries
          </button>
          <button
            type="button"
            className={`sfl-nav-btn ${activeTab === 'reviews' ? 'active' : ''}`}
            onClick={() => setActiveTab('reviews')}
          >
            Reviews
          </button>
          <button
            type="button"
            className={`sfl-nav-btn ${activeTab === 'orders' ? 'active' : ''}`}
            onClick={() => setActiveTab('orders')}
          >
            Orders
          </button>
          <button
            type="button"
            className={`sfl-nav-btn ${activeTab === 'invoices' ? 'active' : ''}`}
            onClick={() => setActiveTab('invoices')}
          >
            Invoices
          </button>
          <button
            type="button"
            className={`sfl-nav-btn ${activeTab === 'bills' ? 'active' : ''}`}
            onClick={() => setActiveTab('bills')}
          >
            Procurement Bills
          </button>
          <button
            type="button"
            className={`sfl-nav-btn ${activeTab === 'notifications' ? 'active' : ''}`}
            onClick={() => setActiveTab('notifications')}
          >
            Notifications
          </button>
        </nav>

        <div className="sfl-sidebar-footer">
          <button type="button" className="sfl-nav-btn" onClick={handleLogout}>
            Log out
          </button>
        </div>
      </aside>

      {/* MAIN CONTENT */}
      <div className="sfl-main">
        <header className="sfl-topbar">
          <div className="sfl-search-wrap">
            <input
              type="text"
              placeholder="Search users, farms, products, orders, reviews..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>

          <div className="sfl-topbar-right">
            <div className="sfl-profile">
              <div>
                <div className="sfl-profile-name">{currentUser.name || 'Admin'}</div>
                <div className="sfl-profile-email">
                  {currentUser.email || 'admin@kisaanbasket.com'}
                </div>
              </div>
            </div>
          </div>
        </header>

        <div className="sfl-content">
          {loadError && <div className="sfl-toast error">{loadError}</div>}
          {toast.text && (
            <div className={`sfl-toast ${toast.type === 'error' ? 'error' : 'success'}`}>
              {toast.text}
            </div>
          )}

          {/* REAL DATABASE KPI SUMMARY (Feature 7) */}
          <div className="sfl-kpi-grid sfl-kpi-grid-6">
            <div className="sfl-card sfl-kpi-card">
              <div className="sfl-kpi-num">{stats.totalCustomers}</div>
              <div className="sfl-kpi-label">Total Customers</div>
            </div>
            <div className="sfl-card sfl-kpi-card">
              <div className="sfl-kpi-num green">{stats.totalFarmers}</div>
              <div className="sfl-kpi-label green">Total Farmers</div>
            </div>
            <div className="sfl-card sfl-kpi-card">
              <div className="sfl-kpi-num brown">{stats.pendingVerifications}</div>
              <div className="sfl-kpi-label">Pending Verifications</div>
            </div>
            <div className="sfl-card sfl-kpi-card">
              <div className="sfl-kpi-num green">{stats.totalProducts}</div>
              <div className="sfl-kpi-label">Total Products</div>
            </div>
            <div className="sfl-card sfl-kpi-card">
              <div className="sfl-kpi-num">{stats.totalOrders}</div>
              <div className="sfl-kpi-label">Total Orders</div>
            </div>
            <div className="sfl-card sfl-kpi-card">
              <div className="sfl-kpi-num green">
                ₹{Number(stats.verifiedRevenue || 0).toLocaleString('en-IN')}
              </div>
              <div className="sfl-kpi-label">Verified Revenue</div>
            </div>
          </div>

          {/* USERS TABLE */}
          {activeTab === 'users' && (
            <div>
              <div className="kb-admin-filter-row">
                {[
                  { key: 'ALL', label: 'All Users' },
                  { key: 'CUSTOMER', label: 'Customers' },
                  { key: 'FARMER', label: 'Farmers' },
                ].map((rf) => (
                  <button
                    key={rf.key}
                    type="button"
                    className={`kb-pill ${
                      userRoleFilter === rf.key ? 'kb-pill-active' : ''
                    }`}
                    onClick={() => setUserRoleFilter(rf.key)}
                  >
                    {rf.label}
                  </button>
                ))}
              </div>

              <div className="sfl-card sfl-table-card">
                {loading ? (
                  <p className="sfl-empty">Loading users...</p>
                ) : filteredUsers.length === 0 ? (
                  <p className="sfl-empty">No customers or farmers found.</p>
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
                          <td>
                            <strong>{u.name}</strong>
                          </td>
                          <td>{u.email}</td>
                          <td>
                            <span className="sfl-chip">{u.role}</span>
                          </td>
                          <td>
                            {u.createdAt
                              ? new Date(u.createdAt).toLocaleDateString('en-IN')
                              : '—'}
                          </td>
                          <td>
                            <button
                              type="button"
                              className="sfl-btn-danger"
                              onClick={() => handleDeleteUser(u._id, u.name)}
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
            </div>
          )}

          {/* FARMER VERIFICATION WORKFLOW */}
          {activeTab === 'verifications' && (
            <div>
              <div className="kb-admin-filter-row">
                {['ALL', 'PENDING', 'VERIFIED', 'REJECTED'].map((st) => (
                  <button
                    key={st}
                    type="button"
                    className={`kb-pill ${
                      verificationFilter === st ? 'kb-pill-active' : ''
                    }`}
                    onClick={() => setVerificationFilter(st)}
                  >
                    {st === 'VERIFIED' ? 'APPROVED' : st}
                  </button>
                ))}
              </div>

              <div className="sfl-card sfl-table-card">
                {loading ? (
                  <p className="sfl-empty">Loading farm profiles...</p>
                ) : filteredFarms.length === 0 ? (
                  <p className="sfl-empty">No matching farmer profiles.</p>
                ) : (
                  <table className="sfl-table">
                    <thead>
                      <tr>
                        <th>Registered Farmer</th>
                        <th>Farm Information</th>
                        <th>Land Area</th>
                        <th>Status</th>
                        <th>Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredFarms.map((fp) => (
                        <tr key={fp._id}>
                          <td>
                            <strong>{fp.ownerUserId?.name || 'Farmer'}</strong>
                            <div className="sfl-sub-cell">
                              {fp.contactEmail || fp.ownerUserId?.email}
                            </div>
                            <div className="sfl-sub-cell">
                              {fp.contactPhone || fp.ownerUserId?.phone}
                            </div>
                          </td>
                          <td>
                            <strong>{fp.farmName}</strong>
                            <div className="sfl-sub-cell">{fp.farmAddress}</div>
                            {fp.farmDescription && (
                              <div className="sfl-sub-cell">{fp.farmDescription}</div>
                            )}
                          </td>
                          <td>
                            {fp.landArea} {fp.landAreaUnit}
                          </td>
                          <td>
                            <span
                              className={`kb-order-badge kb-status-${(
                                fp.verificationStatus || 'PENDING'
                              ).toLowerCase()}`}
                            >
                              {fp.verificationStatus}
                            </span>
                            {fp.rejectionReason && (
                              <div className="sfl-sub-cell" style={{ marginTop: '4px' }}>
                                Reason: {fp.rejectionReason}
                              </div>
                            )}
                          </td>
                          <td>
                            <div className="sfl-actions">
                              {fp.verificationStatus !== 'VERIFIED' && (
                                <button
                                  type="button"
                                  className="sfl-btn-accept"
                                  onClick={() => handleVerifyFarm(fp._id, 'VERIFIED')}
                                >
                                  Approve
                                </button>
                              )}
                              {rejectingProfileId !== fp._id ? (
                                <button
                                  type="button"
                                  className="sfl-btn-danger"
                                  onClick={() => {
                                    setRejectingProfileId(fp._id);
                                    setRejectionReason(fp.rejectionReason || '');
                                  }}
                                >
                                  Reject
                                </button>
                              ) : (
                                <div className="kb-reject-inline">
                                  <input
                                    type="text"
                                    placeholder="Rejection reason..."
                                    value={rejectionReason}
                                    onChange={(e) => setRejectionReason(e.target.value)}
                                  />
                                  <button
                                    type="button"
                                    className="sfl-btn-danger"
                                    onClick={() =>
                                      handleVerifyFarm(
                                        fp._id,
                                        'REJECTED',
                                        rejectionReason
                                      )
                                    }
                                  >
                                    Confirm
                                  </button>
                                  <button
                                    type="button"
                                    className="kb-btn-link"
                                    onClick={() => setRejectingProfileId(null)}
                                  >
                                    Cancel
                                  </button>
                                </div>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            </div>
          )}

          {/* CATEGORY MANAGEMENT */}
          {activeTab === 'categories' && (
            <div className="kb-profile-grid">
              <div className="sfl-card sfl-table-card">
                {loading ? (
                  <p className="sfl-empty">Loading categories...</p>
                ) : categories.length === 0 ? (
                  <p className="sfl-empty">No categories yet.</p>
                ) : (
                  <table className="sfl-table">
                    <thead>
                      <tr>
                        <th>Category</th>
                        <th>Products</th>
                        <th>Visibility</th>
                        <th>Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {categories.map((cat) => (
                        <tr key={cat._id}>
                          <td>
                            <strong>{cat.name}</strong>
                            {cat.description && (
                              <div className="sfl-sub-cell">{cat.description}</div>
                            )}
                          </td>
                          <td>{cat.productCount || 0}</td>
                          <td>
                            <button
                              type="button"
                              className={
                                cat.isVisible ? 'sfl-btn-accept' : 'sfl-btn-danger'
                              }
                              onClick={() => handleToggleCategoryVisibility(cat)}
                            >
                              {cat.isVisible ? 'Visible' : 'Hidden'}
                            </button>
                          </td>
                          <td>
                            <div className="sfl-actions">
                              <button
                                type="button"
                                className="sfl-btn-accept"
                                onClick={() => {
                                  setEditingCatId(cat._id);
                                  setCatName(cat.name);
                                  setCatDesc(cat.description || '');
                                  setCatVisible(cat.isVisible !== false);
                                }}
                              >
                                Edit
                              </button>
                              <button
                                type="button"
                                className="sfl-btn-danger"
                                onClick={() => handleDeleteCategory(cat)}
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

              <div className="sfl-card">
                <div className="kb-profile-card-head">
                  <h3>{editingCatId ? 'Edit Category' : 'Add Category'}</h3>
                  {editingCatId && (
                    <button
                      type="button"
                      className="kb-btn-link"
                      onClick={resetCategoryForm}
                    >
                      Cancel Edit
                    </button>
                  )}
                </div>

                <form onSubmit={handleSaveCategory}>
                  <div className="kb-field">
                    <label>Category Name</label>
                    <input
                      type="text"
                      value={catName}
                      onChange={(e) => setCatName(e.target.value)}
                      placeholder="e.g., Leafy Greens"
                      required
                    />
                  </div>
                  <div className="kb-field">
                    <label>Description (Optional)</label>
                    <textarea
                      rows="2"
                      value={catDesc}
                      onChange={(e) => setCatDesc(e.target.value)}
                      placeholder="Short category description"
                    />
                  </div>
                  <label className="kb-checkbox-row">
                    <input
                      type="checkbox"
                      checked={catVisible}
                      onChange={(e) => setCatVisible(e.target.checked)}
                    />
                    <span>Visible in public marketplace</span>
                  </label>
                  <button type="submit" className="kb-submit-btn">
                    {editingCatId ? 'Update Category' : 'Add Category'}
                  </button>
                </form>
              </div>
            </div>
          )}

          {/* PRODUCT MANAGEMENT (Search, Filter by Category/Farmer, Availability, Remove) */}
          {activeTab === 'products' && (
            <div>
              <div className="kb-admin-filter-row">
                <select
                  className="kb-admin-select"
                  value={productCatFilter}
                  onChange={(e) => setProductCatFilter(e.target.value)}
                >
                  <option value="ALL">All Categories</option>
                  {productCategoryOptions.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>

                <select
                  className="kb-admin-select"
                  value={productFarmerFilter}
                  onChange={(e) => setProductFarmerFilter(e.target.value)}
                >
                  <option value="ALL">All Farmers</option>
                  {farmerOptions.map(([id, label]) => (
                    <option key={id} value={id}>
                      {label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="sfl-card sfl-table-card">
                {loading ? (
                  <p className="sfl-empty">Loading products...</p>
                ) : filteredProducts.length === 0 ? (
                  <p className="sfl-empty">No matching products found.</p>
                ) : (
                  <table className="sfl-table">
                    <thead>
                      <tr>
                        <th>Product</th>
                        <th>Farmer</th>
                        <th>Category</th>
                        <th>Availability</th>
                        <th>Variants</th>
                        <th>Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredProducts.map((p) => {
                        const isAvail = p.isAvailable !== false;
                        const isVis = p.isVisible !== false;
                        return (
                          <tr key={p._id}>
                            <td>
                              <strong>{p.name}</strong>
                              <div className="sfl-sub-cell">{p.season || 'All Season'}</div>
                            </td>
                            <td>
                              <strong>{p.farmerId?.name || 'Farmer'}</strong>
                              <div className="sfl-sub-cell">{p.farmerId?.email}</div>
                            </td>
                            <td>{p.category}</td>
                            <td>
                              <span
                                className={`kb-order-badge ${
                                  isAvail ? 'kb-status-delivered' : 'kb-status-rejected'
                                }`}
                              >
                                {isAvail ? 'Available' : 'Unavailable'}
                              </span>
                              <div className="sfl-sub-cell" style={{ marginTop: '4px' }}>
                                {isVis ? 'Visible' : 'Hidden'}
                              </div>
                            </td>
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
                                Remove
                              </button>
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

          {/* PAYMENT MONITORING (Strictly Read-Only) */}
          {activeTab === 'payments' && (
            <div>
              <div className="kb-admin-filter-row">
                {[
                  { key: 'ALL', label: `All (${payments.length})` },
                  { key: 'SUCCESS', label: `Successful (${stats.successfulPayments})` },
                  { key: 'PENDING', label: `Pending (${stats.pendingPayments})` },
                  { key: 'FAILED', label: `Failed (${stats.failedPayments})` },
                ].map((tab) => (
                  <button
                    key={tab.key}
                    type="button"
                    className={`kb-pill ${
                      paymentFilter === tab.key ? 'kb-pill-active' : ''
                    }`}
                    onClick={() => setPaymentFilter(tab.key)}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              <div className="sfl-card sfl-table-card">
                {loading ? (
                  <p className="sfl-empty">Loading payment transactions...</p>
                ) : filteredPayments.length === 0 ? (
                  <p className="sfl-empty">No matching payments found.</p>
                ) : (
                  <table className="sfl-table">
                    <thead>
                      <tr>
                        <th>Order</th>
                        <th>Customer</th>
                        <th>Method</th>
                        <th>Transaction ID</th>
                        <th>Amount</th>
                        <th>Payment Status</th>
                        <th>Order Status</th>
                        <th>Date</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredPayments.map((pay) => (
                        <tr key={pay._id}>
                          <td>
                            <strong>{pay.orderCode}</strong>
                          </td>
                          <td>
                            <strong>{pay.customer?.name || 'Customer'}</strong>
                            <div className="sfl-sub-cell">{pay.customer?.email}</div>
                          </td>
                          <td>{pay.paymentMethod}</td>
                          <td>{pay.paymentId || '—'}</td>
                          <td>
                            <strong>₹{pay.amount}</strong>
                          </td>
                          <td>
                            <span
                              className={`kb-order-badge ${
                                pay.paymentStatus === 'SUCCESS'
                                  ? 'kb-status-delivered'
                                  : pay.paymentStatus === 'FAILED'
                                  ? 'kb-status-rejected'
                                  : 'kb-status-pending'
                              }`}
                            >
                              {pay.paymentStatus}
                            </span>
                          </td>
                          <td>{pay.orderStatus}</td>
                          <td>
                            {pay.createdAt
                              ? new Date(pay.createdAt).toLocaleString('en-IN', {
                                  day: '2-digit',
                                  month: 'short',
                                  year: 'numeric',
                                  hour: '2-digit',
                                  minute: '2-digit',
                                })
                              : '—'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            </div>
          )}

          {/* DELIVERY MANAGEMENT */}
          {activeTab === 'deliveries' && (
            <div>
              <div className="kb-admin-filter-row">
                {[
                  { key: 'ALL', label: 'All' },
                  { key: 'PENDING_DISPATCH', label: 'Pending Dispatch' },
                  { key: 'SHIPPED', label: 'Shipped' },
                  { key: 'OUT_FOR_DELIVERY', label: 'Out for Delivery' },
                  { key: 'DELIVERED', label: 'Delivered' },
                  { key: 'CANCELLED', label: 'Cancelled' },
                ].map((st) => (
                  <button
                    key={st.key}
                    type="button"
                    className={`kb-pill ${
                      deliveryFilter === st.key ? 'kb-pill-active' : ''
                    }`}
                    onClick={() => setDeliveryFilter(st.key)}
                  >
                    {st.label}
                  </button>
                ))}
              </div>

              <div className="sfl-card sfl-table-card">
                {loading ? (
                  <p className="sfl-empty">Loading deliveries...</p>
                ) : filteredDeliveries.length === 0 ? (
                  <p className="sfl-empty">No matching deliveries.</p>
                ) : (
                  <table className="sfl-table">
                    <thead>
                      <tr>
                        <th>Order</th>
                        <th>Customer &amp; Delivery Address</th>
                        <th>Status</th>
                        <th>Assigned Handler &amp; Notes</th>
                        <th>Save</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredDeliveries.map((o) => {
                        const draft = deliveryDrafts[o._id] || {
                          deliveryAssignedTo: o.deliveryAssignedTo || '',
                          deliveryNotes: o.deliveryNotes || '',
                          status: o.status || 'PENDING',
                        };
                        const isCancelled = ['CANCELLED', 'REJECTED'].includes(
                          (o.status || '').toUpperCase()
                        );
                        return (
                          <tr key={o._id}>
                            <td>
                              <strong>KB/{o._id.slice(-6).toUpperCase()}</strong>
                              <div className="sfl-sub-cell">
                                {new Date(o.createdAt).toLocaleDateString('en-IN')}
                              </div>
                            </td>
                            <td>
                              <strong>{o.customerId?.name || 'Customer'}</strong>
                              <div className="sfl-sub-cell">{o.customerId?.phone}</div>
                              <div className="sfl-sub-cell">{o.shippingAddress}</div>
                            </td>
                            <td>
                              {isCancelled ? (
                                <span className="kb-order-badge kb-status-rejected">
                                  {o.status}
                                </span>
                              ) : (
                                <select
                                  className="sfl-status-select"
                                  value={draft.status}
                                  onChange={(e) =>
                                    setDeliveryDrafts((prev) => ({
                                      ...prev,
                                      [o._id]: { ...draft, status: e.target.value },
                                    }))
                                  }
                                >
                                  <option value="PENDING">PENDING</option>
                                  <option value="CONFIRMED">CONFIRMED</option>
                                  <option value="PROCESSING">PROCESSING</option>
                                  <option value="PACKED">PACKED</option>
                                  <option value="SHIPPED">SHIPPED</option>
                                  <option value="OUT_FOR_DELIVERY">
                                    OUT FOR DELIVERY
                                  </option>
                                  <option value="DELIVERED">DELIVERED</option>
                                </select>
                              )}
                            </td>
                            <td>
                              <div className="kb-delivery-inputs">
                                <input
                                  type="text"
                                  placeholder="Assigned courier / van..."
                                  value={draft.deliveryAssignedTo}
                                  onChange={(e) =>
                                    setDeliveryDrafts((prev) => ({
                                      ...prev,
                                      [o._id]: {
                                        ...draft,
                                        deliveryAssignedTo: e.target.value,
                                      },
                                    }))
                                  }
                                />
                                <input
                                  type="text"
                                  placeholder="Delivery notes..."
                                  value={draft.deliveryNotes}
                                  onChange={(e) =>
                                    setDeliveryDrafts((prev) => ({
                                      ...prev,
                                      [o._id]: {
                                        ...draft,
                                        deliveryNotes: e.target.value,
                                      },
                                    }))
                                  }
                                />
                              </div>
                            </td>
                            <td>
                              <button
                                type="button"
                                className="sfl-btn-accept"
                                onClick={() => handleSaveDelivery(o._id)}
                              >
                                Save
                              </button>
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

          {/* REVIEW MANAGEMENT */}
          {activeTab === 'reviews' && (
            <div>
              <div className="kb-admin-filter-row">
                {['ALL', 'APPROVED', 'PENDING', 'REJECTED', 'FLAGGED'].map((rf) => (
                  <button
                    key={rf}
                    type="button"
                    className={`kb-pill ${
                      reviewFilter === rf ? 'kb-pill-active' : ''
                    }`}
                    onClick={() => setReviewFilter(rf)}
                  >
                    {rf}
                  </button>
                ))}
              </div>

              <div className="sfl-card sfl-table-card">
                {loading ? (
                  <p className="sfl-empty">Loading reviews...</p>
                ) : filteredReviews.length === 0 ? (
                  <p className="sfl-empty">No matching reviews found.</p>
                ) : (
                  <table className="sfl-table">
                    <thead>
                      <tr>
                        <th>Product</th>
                        <th>Customer</th>
                        <th>Rating &amp; Review</th>
                        <th>Submitted</th>
                        <th>Status</th>
                        <th>Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredReviews.map((rev) => {
                        const revStatus = (
                          rev.status || (rev.isHidden ? 'REJECTED' : 'APPROVED')
                        ).toUpperCase();
                        return (
                          <tr key={rev._id}>
                            <td>
                              <strong>{rev.productId?.name || 'Product'}</strong>
                              <div className="sfl-sub-cell">{rev.productId?.category}</div>
                            </td>
                            <td>
                              <strong>{rev.customerId?.name || 'Customer'}</strong>
                              <div className="sfl-sub-cell">{rev.customerId?.email}</div>
                            </td>
                            <td>
                              <div>
                                <strong>{rev.rating} / 5</strong>
                                {rev.isVerifiedPurchase && (
                                  <span className="kb-verified-badge">Verified</span>
                                )}
                              </div>
                              {rev.title && <div><strong>{rev.title}</strong></div>}
                              <div className="sfl-sub-cell">{rev.comment}</div>
                            </td>
                            <td>
                              {rev.createdAt
                                ? new Date(rev.createdAt).toLocaleString('en-IN', {
                                    day: '2-digit',
                                    month: 'short',
                                    year: 'numeric',
                                    hour: '2-digit',
                                    minute: '2-digit',
                                  })
                                : '—'}
                            </td>
                            <td>
                              <div className="sfl-chips">
                                <span
                                  className={`kb-order-badge ${
                                    revStatus === 'APPROVED'
                                      ? 'kb-status-verified'
                                      : revStatus === 'REJECTED'
                                      ? 'kb-status-rejected'
                                      : 'kb-status-pending'
                                  }`}
                                >
                                  {revStatus}
                                </span>
                                {(rev.isFlagged || rev.potentialIssue) && (
                                  <span className="kb-low-tag">
                                    {rev.isFlagged ? 'Flagged' : 'Potential Issue'}
                                  </span>
                                )}
                              </div>
                            </td>
                            <td>
                              <div className="sfl-actions">
                                {revStatus !== 'APPROVED' && (
                                  <button
                                    type="button"
                                    className="sfl-btn-accept"
                                    onClick={() =>
                                      handleModerateReview(rev._id, {
                                        status: 'APPROVED',
                                        isHidden: false,
                                        isFlagged: false,
                                      })
                                    }
                                  >
                                    Approve
                                  </button>
                                )}
                                {revStatus !== 'REJECTED' && (
                                  <button
                                    type="button"
                                    className="sfl-btn-danger"
                                    onClick={() =>
                                      handleModerateReview(rev._id, {
                                        status: 'REJECTED',
                                        isHidden: true,
                                      })
                                    }
                                  >
                                    Reject
                                  </button>
                                )}
                                <button
                                  type="button"
                                  className="sfl-btn-accept"
                                  onClick={() =>
                                    handleModerateReview(rev._id, {
                                      isFlagged: !rev.isFlagged,
                                    })
                                  }
                                >
                                  {rev.isFlagged ? 'Unflag' : 'Flag'}
                                </button>
                                <button
                                  type="button"
                                  className="sfl-btn-danger"
                                  onClick={() => handleDeleteReview(rev._id)}
                                >
                                  Remove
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

          {/* INVOICES MANAGEMENT TAB */}
          {activeTab === 'invoices' && (
            <div className="sfl-table-section">
              <div className="sfl-table-header">
                <h3>Generated Invoices ({invoices.length})</h3>
              </div>

              <div className="sfl-card sfl-table-card" style={{ marginBottom: '22px' }}>
                {invoices.length === 0 ? (
                  <p className="sfl-empty">No invoices generated yet.</p>
                ) : (
                  <table className="sfl-table">
                    <thead>
                      <tr>
                        <th>Invoice No</th>
                        <th>Order ID</th>
                        <th>Customer</th>
                        <th>Date</th>
                        <th>Amount</th>
                        <th>Payment</th>
                        <th>Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {invoices
                        .filter(
                          (inv) =>
                            !q ||
                            (inv.invoiceNumber || '').toLowerCase().includes(q) ||
                            (inv.customerDetails?.name || '').toLowerCase().includes(q)
                        )
                        .map((inv) => (
                          <tr key={inv._id}>
                            <td>
                              <strong>{inv.invoiceNumber}</strong>
                            </td>
                            <td>KB/{String(inv.orderId).slice(-6).toUpperCase()}</td>
                            <td>
                              <strong>{inv.customerDetails?.name || 'Customer'}</strong>
                              <div className="sfl-sub-cell">
                                {inv.customerDetails?.email}
                              </div>
                            </td>
                            <td>
                              {new Date(inv.invoiceDate).toLocaleDateString('en-IN')}
                            </td>
                            <td>
                              <strong>₹{inv.finalPayableAmount}</strong>
                            </td>
                            <td>
                              {inv.paymentMethod} ({inv.paymentStatus})
                            </td>
                            <td>
                              <button
                                type="button"
                                className="sfl-btn-accept"
                                onClick={() => setActiveInvoice(inv)}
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

              <div className="sfl-table-header">
                <h3>Eligible Orders Pending Invoice</h3>
              </div>
              <div className="sfl-card sfl-table-card">
                {(() => {
                  const invoicedSet = new Set(
                    invoices.map((inv) => String(inv.orderId))
                  );
                  const pendingInvOrders = orders.filter(
                    (o) =>
                      !invoicedSet.has(String(o._id)) &&
                      !['CANCELLED', 'REJECTED'].includes(
                        (o.status || 'PENDING').toUpperCase()
                      )
                  );
                  if (pendingInvOrders.length === 0) {
                    return (
                      <p className="sfl-empty">
                        All eligible orders already have invoices.
                      </p>
                    );
                  }
                  return (
                    <table className="sfl-table">
                      <thead>
                        <tr>
                          <th>Order ID</th>
                          <th>Customer</th>
                          <th>Amount</th>
                          <th>Status</th>
                          <th>Action</th>
                        </tr>
                      </thead>
                      <tbody>
                        {pendingInvOrders.map((o) => (
                          <tr key={o._id}>
                            <td>KB/{o._id.slice(-6).toUpperCase()}</td>
                            <td>{o.customerId?.name || 'Customer'}</td>
                            <td>
                              <strong>₹{o.totalAmount}</strong>
                            </td>
                            <td>{o.status}</td>
                            <td>
                              <button
                                type="button"
                                className="sfl-btn-accept"
                                onClick={() => handleGenerateInvoiceAdmin(o._id)}
                              >
                                Generate Invoice
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  );
                })()}
              </div>
            </div>
          )}

          {/* PROCUREMENT BILLS TAB (Internal Farmer Payout Vouchers) */}
          {activeTab === 'bills' && (
            <div className="sfl-table-section">
              <div className="sfl-table-header">
                <h3>Farmer Procurement Bills ({procurementBills.length})</h3>
              </div>

              <form
                className="sfl-card"
                style={{ marginBottom: '22px' }}
                onSubmit={handleCreateProcurementBill}
              >
                <h4 style={{ marginTop: 0 }}>Create Procurement &amp; Payout Voucher</h4>
                <div className="kb-profile-row-2">
                  <div className="kb-field">
                    <label>Farmer / Supplier</label>
                    <select
                      value={billFarmerId}
                      onChange={(e) =>
                        handleBillOrderOrFarmerSelect(e.target.value, billOrderId)
                      }
                      required
                    >
                      <option value="">Select Farmer</option>
                      {users
                        .filter((u) => (u.role || '').toUpperCase() === 'FARMER')
                        .map((f) => (
                          <option key={f._id} value={f._id}>
                            {f.name} ({f.farmName || f.email})
                          </option>
                        ))}
                    </select>
                  </div>
                  <div className="kb-field">
                    <label>Related Order (Optional)</label>
                    <select
                      value={billOrderId}
                      onChange={(e) =>
                        handleBillOrderOrFarmerSelect(billFarmerId, e.target.value)
                      }
                    >
                      <option value="">Direct Procurement (No Order)</option>
                      {orders
                        .filter(
                          (o) =>
                            !billFarmerId ||
                            (o.items || []).some(
                              (i) => String(i.farmerId) === String(billFarmerId)
                            )
                        )
                        .map((o) => (
                          <option key={o._id} value={o._id}>
                            KB/{o._id.slice(-6).toUpperCase()} — {o.status}
                          </option>
                        ))}
                    </select>
                  </div>
                </div>

                {billItems.map((it, idx) => (
                  <div
                    key={idx}
                    className="kb-profile-row-2"
                    style={{ alignItems: 'end', marginBottom: '8px' }}
                  >
                    <div className="kb-field">
                      <label>Supplied Product</label>
                      <input
                        type="text"
                        value={it.name}
                        onChange={(e) =>
                          setBillItems((prev) =>
                            prev.map((row, rIdx) =>
                              rIdx === idx ? { ...row, name: e.target.value } : row
                            )
                          )
                        }
                        placeholder="Product name"
                        required
                      />
                    </div>
                    <div style={{ display: 'flex', gap: '8px' }}>
                      <div className="kb-field" style={{ flex: 1 }}>
                        <label>Unit</label>
                        <input
                          type="text"
                          value={it.unitLabel}
                          onChange={(e) =>
                            setBillItems((prev) =>
                              prev.map((row, rIdx) =>
                                rIdx === idx
                                  ? { ...row, unitLabel: e.target.value }
                                  : row
                              )
                            )
                          }
                        />
                      </div>
                      <div className="kb-field" style={{ flex: 1 }}>
                        <label>Qty</label>
                        <input
                          type="number"
                          min="1"
                          value={it.quantity}
                          onChange={(e) =>
                            setBillItems((prev) =>
                              prev.map((row, rIdx) =>
                                rIdx === idx
                                  ? { ...row, quantity: e.target.value }
                                  : row
                              )
                            )
                          }
                          required
                        />
                      </div>
                      <div className="kb-field" style={{ flex: 1 }}>
                        <label>Agreed Rate (₹)</label>
                        <input
                          type="number"
                          min="0"
                          step="0.01"
                          value={it.agreedRate}
                          onChange={(e) =>
                            setBillItems((prev) =>
                              prev.map((row, rIdx) =>
                                rIdx === idx
                                  ? { ...row, agreedRate: e.target.value }
                                  : row
                              )
                            )
                          }
                          placeholder="Agreed rate"
                          required
                        />
                      </div>
                    </div>
                  </div>
                ))}

                <div className="kb-profile-row-2">
                  <div className="kb-field">
                    <label>Quality Deductions (₹)</label>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={billDeductions}
                      onChange={(e) => setBillDeductions(e.target.value)}
                    />
                  </div>
                  <div className="kb-field">
                    <label>Other Procurement Charges (₹)</label>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={billOtherCharges}
                      onChange={(e) => setBillOtherCharges(e.target.value)}
                    />
                  </div>
                </div>

                <div className="kb-profile-row-2">
                  <div className="kb-field">
                    <label>Payout Status</label>
                    <select
                      value={billPayoutStatus}
                      onChange={(e) => setBillPayoutStatus(e.target.value)}
                    >
                      <option value="PENDING">PENDING</option>
                      <option value="PAID">PAID</option>
                    </select>
                  </div>
                  <div className="kb-field">
                    <label>Payment Reference (if Paid)</label>
                    <input
                      type="text"
                      value={billPaymentRef}
                      onChange={(e) => setBillPaymentRef(e.target.value)}
                      placeholder="UTR / Bank Ref"
                    />
                  </div>
                </div>

                <div className="kb-field">
                  <label>Notes (Optional)</label>
                  <input
                    type="text"
                    value={billNotes}
                    onChange={(e) => setBillNotes(e.target.value)}
                    placeholder="Quality inspection or settlement notes"
                  />
                </div>

                <button
                  type="submit"
                  className="sfl-btn-accept"
                  disabled={creatingBill}
                >
                  {creatingBill ? 'Creating...' : 'Generate Procurement Bill'}
                </button>
              </form>

              <div className="sfl-card sfl-table-card">
                {procurementBills.length === 0 ? (
                  <p className="sfl-empty">No procurement bills generated yet.</p>
                ) : (
                  <table className="sfl-table">
                    <thead>
                      <tr>
                        <th>Bill No</th>
                        <th>Farmer &amp; Farm</th>
                        <th>Order Ref</th>
                        <th>Gross</th>
                        <th>Deductions</th>
                        <th>Net Payable</th>
                        <th>Payout</th>
                        <th>Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {procurementBills.map((bill) => (
                        <tr key={bill._id}>
                          <td>
                            <strong>{bill.billNumber}</strong>
                            <div className="sfl-sub-cell">
                              {new Date(bill.procurementDate).toLocaleDateString('en-IN')}
                            </div>
                          </td>
                          <td>
                            <strong>{bill.farmerName}</strong>
                            <div className="sfl-sub-cell">{bill.farmName}</div>
                          </td>
                          <td>{bill.orderCode || 'Direct'}</td>
                          <td>₹{Number(bill.grossAmount || 0).toFixed(2)}</td>
                          <td>
                            ₹
                            {(
                              Number(bill.qualityDeductions || 0) +
                              Number(bill.otherCharges || 0)
                            ).toFixed(2)}
                          </td>
                          <td>
                            <strong>₹{Number(bill.netPayableAmount || 0).toFixed(2)}</strong>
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
                            <div className="sfl-actions">
                              <button
                                type="button"
                                className="sfl-btn-accept"
                                onClick={() => setActiveBill(bill)}
                              >
                                View / PDF
                              </button>
                              {bill.payoutStatus !== 'PAID' && (
                                <button
                                  type="button"
                                  className="sfl-btn-accept"
                                  onClick={() => handleMarkBillPaid(bill._id)}
                                >
                                  Mark Paid
                                </button>
                              )}
                            </div>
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
              <NotificationCenter mode="panel" />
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
                        <td>
                          <strong>₹{o.totalAmount}</strong>
                        </td>
                        <td>{o.paymentMethod || 'COD'}</td>
                        <td>
                          <span className="sfl-chip">{o.status || 'PENDING'}</span>
                        </td>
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

      {activeInvoice && (
        <InvoiceModal
          invoice={activeInvoice}
          onClose={() => setActiveInvoice(null)}
        />
      )}

      {activeBill && (
        <ProcurementBillModal
          bill={activeBill}
          onClose={() => setActiveBill(null)}
        />
      )}
    </div>
  );
}

export default AdminDashboard;

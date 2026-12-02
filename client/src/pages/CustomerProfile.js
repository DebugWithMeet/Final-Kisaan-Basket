import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import Navbar from '../components/Navbar';
import Footer from '../components/Footer';

const EMPTY_ADDRESS = {
  label: 'Home',
  recipientName: '',
  phone: '',
  addressLine: '',
  city: '',
  state: '',
  pincode: '',
  isDefault: false,
};

function CustomerProfile() {
  const navigate = useNavigate();
  const token = localStorage.getItem('token');

  const [activeTab, setActiveTab] = useState('profile');
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState({ text: '', type: '' });

  // Profile state
  const [email, setEmail] = useState('');
  const [role, setRole] = useState('CUSTOMER');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [alternatePhone, setAlternatePhone] = useState('');
  const [city, setCity] = useState('');
  const [bio, setBio] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);

  // Password state
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);

  // Delivery Addresses state
  const [addresses, setAddresses] = useState([]);
  const [addressForm, setAddressForm] = useState(EMPTY_ADDRESS);
  const [editingAddressId, setEditingAddressId] = useState(null);
  const [savingAddress, setSavingAddress] = useState(false);

  const showToast = (text, type = 'success') => {
    setToast({ text, type });
    setTimeout(() => setToast({ text: '', type: '' }), 3500);
  };

  useEffect(() => {
    if (!token) {
      navigate('/login');
      return;
    }
    loadProfileAndAddresses();
    // eslint-disable-next-line
  }, []);

  const loadProfileAndAddresses = async () => {
    setLoading(true);
    try {
      const [profRes, addrRes] = await Promise.all([
        fetch('http://localhost:5000/api/customer/profile', {
          headers: { Authorization: `Bearer ${token}` },
        }),
        fetch('http://localhost:5000/api/customer/addresses', {
          headers: { Authorization: `Bearer ${token}` },
        }),
      ]);

      const profData = await profRes.json();
      if (profRes.ok && profData.user) {
        setEmail(profData.user.email || '');
        setRole(profData.user.role || 'CUSTOMER');
        setName(profData.user.name || '');
        setPhone(profData.user.phone || '');
        setAlternatePhone(profData.user.alternatePhone || '');
        setCity(profData.user.city || '');
        setBio(profData.user.bio || '');
      } else {
        showToast(profData.message || 'Failed to load profile.', 'error');
      }

      if (addrRes.ok) {
        const addrData = await addrRes.json();
        setAddresses(Array.isArray(addrData) ? addrData : []);
      }
    } catch {
      showToast('Unable to connect to server.', 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleProfileSubmit = async (e) => {
    e.preventDefault();
    if (!name.trim()) {
      showToast('Full name is required.', 'error');
      return;
    }
    if (!/^[0-9]{10}$/.test(phone.trim())) {
      showToast('Phone number must be exactly 10 digits.', 'error');
      return;
    }
    if (alternatePhone.trim() && !/^[0-9]{10}$/.test(alternatePhone.trim())) {
      showToast('Alternate phone number must be 10 digits.', 'error');
      return;
    }

    setSavingProfile(true);
    try {
      const res = await fetch('http://localhost:5000/api/customer/profile', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          name: name.trim(),
          phone: phone.trim(),
          alternatePhone: alternatePhone.trim(),
          city: city.trim(),
          bio: bio.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.message || 'Failed to update profile.', 'error');
        return;
      }

      const storedUser = JSON.parse(localStorage.getItem('user') || '{}');
      localStorage.setItem(
        'user',
        JSON.stringify({
          ...storedUser,
          name: data.user.name,
          phone: data.user.phone,
        })
      );
      showToast('Profile updated successfully.', 'success');
    } catch {
      showToast('Server error while updating profile.', 'error');
    } finally {
      setSavingProfile(false);
    }
  };

  const handlePasswordSubmit = async (e) => {
    e.preventDefault();
    if (!currentPassword || !newPassword || !confirmPassword) {
      showToast('Please fill in all password fields.', 'error');
      return;
    }
    if (newPassword.length < 6) {
      showToast('New password must be at least 6 characters.', 'error');
      return;
    }
    if (newPassword !== confirmPassword) {
      showToast('New passwords do not match.', 'error');
      return;
    }

    setSavingPassword(true);
    try {
      const res = await fetch('http://localhost:5000/api/customer/change-password', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.message || 'Failed to change password.', 'error');
        return;
      }

      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      showToast('Password updated successfully.', 'success');
    } catch {
      showToast('Server error while changing password.', 'error');
    } finally {
      setSavingPassword(false);
    }
  };

  const handleAddressFormChange = (field, value) => {
    setAddressForm((prev) => ({ ...prev, [field]: value }));
  };

  const handleEditAddress = (addr) => {
    setEditingAddressId(addr._id);
    setAddressForm({
      label: addr.label || 'Home',
      recipientName: addr.recipientName || '',
      phone: addr.phone || '',
      addressLine: addr.addressLine || '',
      city: addr.city || '',
      state: addr.state || '',
      pincode: addr.pincode || '',
      isDefault: Boolean(addr.isDefault),
    });
  };

  const resetAddressForm = () => {
    setEditingAddressId(null);
    setAddressForm(EMPTY_ADDRESS);
  };

  const handleAddressSubmit = async (e) => {
    e.preventDefault();
    if (!/^[0-9]{10}$/.test(addressForm.phone.trim())) {
      showToast('Recipient phone must be 10 digits.', 'error');
      return;
    }
    if (!/^[0-9]{6}$/.test(addressForm.pincode.trim())) {
      showToast('Pincode must be 6 digits.', 'error');
      return;
    }

    setSavingAddress(true);
    try {
      const url = editingAddressId
        ? `http://localhost:5000/api/customer/addresses/${editingAddressId}`
        : 'http://localhost:5000/api/customer/addresses';
      const method = editingAddressId ? 'PUT' : 'POST';

      const res = await fetch(url, {
        method,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(addressForm),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.message || 'Could not save address.', 'error');
        return;
      }

      showToast(
        editingAddressId ? 'Address updated.' : 'Address added.',
        'success'
      );
      resetAddressForm();
      await loadAddressesOnly();
    } catch {
      showToast('Server error while saving address.', 'error');
    } finally {
      setSavingAddress(false);
    }
  };

  const loadAddressesOnly = async () => {
    const res = await fetch('http://localhost:5000/api/customer/addresses', {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.ok) {
      const data = await res.json();
      setAddresses(Array.isArray(data) ? data : []);
    }
  };

  const handleSetDefault = async (addressId) => {
    try {
      const res = await fetch(
        `http://localhost:5000/api/customer/addresses/${addressId}/default`,
        {
          method: 'PATCH',
          headers: { Authorization: `Bearer ${token}` },
        }
      );
      const data = await res.json();
      if (!res.ok) {
        showToast(data.message || 'Could not set default address.', 'error');
        return;
      }
      await loadAddressesOnly();
      showToast('Default delivery address updated.', 'success');
    } catch {
      showToast('Server error while updating default address.', 'error');
    }
  };

  const handleDeleteAddress = async (addressId) => {
    if (!window.confirm('Delete this delivery address?')) return;
    try {
      const res = await fetch(
        `http://localhost:5000/api/customer/addresses/${addressId}`,
        {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${token}` },
        }
      );
      const data = await res.json();
      if (!res.ok) {
        showToast(data.message || 'Could not delete address.', 'error');
        return;
      }
      if (editingAddressId === addressId) {
        resetAddressForm();
      }
      await loadAddressesOnly();
      showToast('Delivery address deleted.', 'success');
    } catch {
      showToast('Server error while deleting address.', 'error');
    }
  };

  return (
    <div id="marketplace-top" className="kb-profile-page">
      <Navbar />

      <main className="kb-profile-content">
        <div className="kb-orders-header">
          <div>
            <h2 className="kb-orders-title">Customer Account</h2>
            <p className="kb-orders-subtitle">
              Manage your profile details, security settings, and delivery addresses
            </p>
          </div>
          <button
            type="button"
            className="kb-btn-secondary"
            onClick={() => navigate('/marketplace')}
          >
            Back to Marketplace
          </button>
        </div>

        {toast.text && (
          <div
            className={`kb-market-toast ${
              toast.type === 'error' ? 'kb-toast-error' : 'kb-toast-success'
            }`}
            role="status"
          >
            <span>{toast.text}</span>
          </div>
        )}

        <div className="kb-profile-tabs">
          <button
            type="button"
            className={`kb-pill ${activeTab === 'profile' ? 'kb-pill-active' : ''}`}
            onClick={() => setActiveTab('profile')}
          >
            Profile &amp; Password
          </button>
          <button
            type="button"
            className={`kb-pill ${activeTab === 'addresses' ? 'kb-pill-active' : ''}`}
            onClick={() => setActiveTab('addresses')}
          >
            Delivery Addresses ({addresses.length})
          </button>
        </div>

        {loading ? (
          <p className="kb-orders-status">
            <span className="kb-spinner" aria-hidden="true" />
            Loading your account details...
          </p>
        ) : activeTab === 'profile' ? (
          <div className="kb-profile-grid">
            <section className="kb-profile-card">
              <div className="kb-profile-card-head">
                <h3>Personal Details</h3>
                <span className="kb-role-tag">{role}</span>
              </div>

              <form onSubmit={handleProfileSubmit}>
                <div className="kb-field">
                  <label>Registered Email</label>
                  <input
                    type="email"
                    value={email}
                    disabled
                    readOnly
                    className="kb-input-readonly"
                  />
                  <small className="kb-field-hint">
                    Your registered email and role cannot be changed.
                  </small>
                </div>

                <div className="kb-field">
                  <label>Full Name</label>
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Enter your full name"
                    required
                  />
                </div>

                <div className="kb-profile-row-2">
                  <div className="kb-field">
                    <label>Mobile Number</label>
                    <input
                      type="text"
                      maxLength={10}
                      value={phone}
                      onChange={(e) => setPhone(e.target.value.replace(/\D/g, ''))}
                      placeholder="10-digit mobile number"
                      required
                    />
                  </div>

                  <div className="kb-field">
                    <label>Alternate Phone (Optional)</label>
                    <input
                      type="text"
                      maxLength={10}
                      value={alternatePhone}
                      onChange={(e) =>
                        setAlternatePhone(e.target.value.replace(/\D/g, ''))
                      }
                      placeholder="10-digit alternate number"
                    />
                  </div>
                </div>

                <div className="kb-field">
                  <label>City / Town (Optional)</label>
                  <input
                    type="text"
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    placeholder="e.g., Ahmedabad"
                  />
                </div>

                <div className="kb-field">
                  <label>Delivery Preferences / Note (Optional)</label>
                  <textarea
                    rows="2"
                    value={bio}
                    onChange={(e) => setBio(e.target.value)}
                    placeholder="Any general delivery instructions or preferences"
                  />
                </div>

                <button
                  type="submit"
                  className="kb-submit-btn"
                  disabled={savingProfile}
                >
                  {savingProfile ? 'Saving Profile...' : 'Save Profile Changes'}
                </button>
              </form>
            </section>

            <section className="kb-profile-card">
              <div className="kb-profile-card-head">
                <h3>Change Password</h3>
              </div>

              <form onSubmit={handlePasswordSubmit}>
                <div className="kb-field">
                  <label>Current Password</label>
                  <input
                    type="password"
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    placeholder="Enter current password"
                    required
                  />
                </div>

                <div className="kb-field">
                  <label>New Password</label>
                  <input
                    type="password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Minimum 6 characters"
                    required
                  />
                </div>

                <div className="kb-field">
                  <label>Confirm New Password</label>
                  <input
                    type="password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Re-enter new password"
                    required
                  />
                </div>

                <button
                  type="submit"
                  className="kb-submit-btn"
                  disabled={savingPassword}
                >
                  {savingPassword ? 'Updating Password...' : 'Update Password'}
                </button>
              </form>
            </section>
          </div>
        ) : (
          <div className="kb-profile-grid">
            <section className="kb-profile-card">
              <div className="kb-profile-card-head">
                <h3>Saved Delivery Addresses</h3>
              </div>

              {addresses.length === 0 ? (
                <p className="kb-muted-note">
                  No saved addresses yet. Add your first delivery address using the form.
                </p>
              ) : (
                <div className="kb-address-list">
                  {addresses.map((addr) => {
                    const deleteBlocked = addr.isDefault && addresses.length > 1;
                    return (
                      <div
                        key={addr._id}
                        className={`kb-address-card ${
                          addr.isDefault ? 'kb-address-default' : ''
                        }`}
                      >
                        <div className="kb-address-card-top">
                          <div className="kb-address-badges">
                            <span className="kb-address-label">{addr.label}</span>
                            {addr.isDefault && (
                              <span className="kb-address-default-badge">Default</span>
                            )}
                          </div>
                          <div className="kb-address-actions">
                            {!addr.isDefault && (
                              <button
                                type="button"
                                className="kb-btn-link"
                                onClick={() => handleSetDefault(addr._id)}
                              >
                                Set Default
                              </button>
                            )}
                            <button
                              type="button"
                              className="kb-btn-link"
                              onClick={() => handleEditAddress(addr)}
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              className="kb-btn-link kb-btn-link-danger"
                              disabled={deleteBlocked}
                              title={
                                deleteBlocked
                                  ? 'Set another address as default before deleting this one'
                                  : 'Delete address'
                              }
                              onClick={() => handleDeleteAddress(addr._id)}
                            >
                              Delete
                            </button>
                          </div>
                        </div>

                        <p className="kb-address-recipient">
                          <strong>{addr.recipientName}</strong> — {addr.phone}
                        </p>
                        <p className="kb-address-text">
                          {addr.addressLine}, {addr.city}, {addr.state} - {addr.pincode}
                        </p>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            <section className="kb-profile-card">
              <div className="kb-profile-card-head">
                <h3>{editingAddressId ? 'Edit Address' : 'Add New Address'}</h3>
                {editingAddressId && (
                  <button
                    type="button"
                    className="kb-btn-link"
                    onClick={resetAddressForm}
                  >
                    Cancel Edit
                  </button>
                )}
              </div>

              <form onSubmit={handleAddressSubmit}>
                <div className="kb-profile-row-2">
                  <div className="kb-field">
                    <label>Address Type</label>
                    <select
                      value={addressForm.label}
                      onChange={(e) =>
                        handleAddressFormChange('label', e.target.value)
                      }
                    >
                      <option value="Home">Home</option>
                      <option value="Work">Work</option>
                      <option value="Other">Other</option>
                    </select>
                  </div>

                  <div className="kb-field">
                    <label>Recipient Name</label>
                    <input
                      type="text"
                      value={addressForm.recipientName}
                      onChange={(e) =>
                        handleAddressFormChange('recipientName', e.target.value)
                      }
                      placeholder="Full name"
                      required
                    />
                  </div>
                </div>

                <div className="kb-field">
                  <label>Phone Number</label>
                  <input
                    type="text"
                    maxLength={10}
                    value={addressForm.phone}
                    onChange={(e) =>
                      handleAddressFormChange(
                        'phone',
                        e.target.value.replace(/\D/g, '')
                      )
                    }
                    placeholder="10-digit mobile number"
                    required
                  />
                </div>

                <div className="kb-field">
                  <label>Street / House / Landmark</label>
                  <textarea
                    rows="2"
                    value={addressForm.addressLine}
                    onChange={(e) =>
                      handleAddressFormChange('addressLine', e.target.value)
                    }
                    placeholder="House no., street name, area"
                    required
                  />
                </div>

                <div className="kb-profile-row-3">
                  <div className="kb-field">
                    <label>City</label>
                    <input
                      type="text"
                      value={addressForm.city}
                      onChange={(e) =>
                        handleAddressFormChange('city', e.target.value)
                      }
                      placeholder="City"
                      required
                    />
                  </div>

                  <div className="kb-field">
                    <label>State</label>
                    <input
                      type="text"
                      value={addressForm.state}
                      onChange={(e) =>
                        handleAddressFormChange('state', e.target.value)
                      }
                      placeholder="State"
                      required
                    />
                  </div>

                  <div className="kb-field">
                    <label>Pincode</label>
                    <input
                      type="text"
                      maxLength={6}
                      value={addressForm.pincode}
                      onChange={(e) =>
                        handleAddressFormChange(
                          'pincode',
                          e.target.value.replace(/\D/g, '')
                        )
                      }
                      placeholder="6-digit pincode"
                      required
                    />
                  </div>
                </div>

                <label className="kb-checkbox-row">
                  <input
                    type="checkbox"
                    checked={addressForm.isDefault}
                    onChange={(e) =>
                      handleAddressFormChange('isDefault', e.target.checked)
                    }
                  />
                  <span>Set as default delivery address</span>
                </label>

                <button
                  type="submit"
                  className="kb-submit-btn"
                  disabled={savingAddress}
                >
                  {savingAddress
                    ? 'Saving Address...'
                    : editingAddressId
                    ? 'Update Address'
                    : 'Save Delivery Address'}
                </button>
              </form>
            </section>
          </div>
        )}
      </main>

      <Footer />
    </div>
  );
}

export default CustomerProfile;

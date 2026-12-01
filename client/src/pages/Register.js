import { Link } from 'react-router-dom';
import React, { useState } from 'react';
import './Register.css';

function Register() {
  const [roleName, setRoleName] = useState('CUSTOMER');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');

  // Farmer fields
  const [farmName, setFarmName] = useState('');
  const [farmAddress, setFarmAddress] = useState('');
  const [landArea, setLandArea] = useState('');
  const [landAreaUnit, setLandAreaUnit] = useState('ACRE');

  const [message, setMessage] = useState('');
  const [isError, setIsError] = useState(false);

  // Clear all fields when switching between Customer and Farmer
  const handleRoleChange = (newRole) => {
    setRoleName(newRole);
    setName('');
    setEmail('');
    setPhone('');
    setPassword('');
    setFarmName('');
    setFarmAddress('');
    setLandArea('');
    setLandAreaUnit('ACRE');
    setMessage('');
    setIsError(false);
  };

  const validateForm = () => {
    if (!name.trim()) return 'Full Name is compulsory.';
    if (!email.trim()) return 'Email is compulsory.';

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email.trim())) return 'Please enter a valid email address.';

    if (!phone.trim()) return 'Mobile number is compulsory.';
    const phoneRegex = /^[0-9]{10}$/;
    if (!phoneRegex.test(phone.trim())) return 'Mobile number must be exactly 10 digits.';

    if (!password) return 'Password is compulsory.';
    if (password.length < 6) return 'Password must be at least 6 characters.';

    if (roleName === 'FARMER') {
      if (!farmName.trim()) return 'Farm Name is compulsory.';
      if (!farmAddress.trim()) return 'Farm Address is compulsory.';
      if (!landArea || Number(landArea) <= 0) return 'Land Area must be greater than 0.';
    }

    return null;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setMessage('');

    const validationError = validateForm();
    if (validationError) {
      setIsError(true);
      setMessage(validationError);
      return;
    }

    const bodyData = {
      roleName,
      name,
      email,
      phone,
      password,
      farmName,
      farmAddress,
      landArea,
      landAreaUnit,
    };

    try {
      const response = await fetch('http://localhost:5000/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(bodyData),
      });

      const data = await response.json();

      if (!response.ok) {
        setIsError(true);
        setMessage(data.message || 'Registration failed');
        return;
      }

      setIsError(false);
      setMessage(data.message);
      setName('');
      setEmail('');
      setPhone('');
      setPassword('');
      setFarmName('');
      setFarmAddress('');
      setLandArea('');
    } catch (error) {
      setIsError(true);
      setMessage('Cannot connect to server.');
    }
  };

  return (
    <div className="container">
      <div className="card">
        <div className="kb-auth-brand">🌿 Fresh Organic Harvest</div>
        <h2>Kisaan Basket</h2>
        <p className="subtitle">Fresh Fruits & Vegetables Marketplace</p>

        <div className="role-buttons">
          <button
            type="button"
            className={roleName === 'CUSTOMER' ? 'active' : ''}
            onClick={() => handleRoleChange('CUSTOMER')}
          >
            Customer
          </button>
          <button
            type="button"
            className={roleName === 'FARMER' ? 'active' : ''}
            onClick={() => handleRoleChange('FARMER')}
          >
            Farmer
          </button>
        </div>

        {message && (
          <div className={isError ? 'msg error' : 'msg success'}>{message}</div>
        )}

        <form onSubmit={handleSubmit} noValidate>
          <input
            type="text"
            placeholder="Full Name *"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          <input
            type="email"
            placeholder="Email *"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
          <input
            type="text"
            placeholder="10-Digit Mobile Number *"
            maxLength={10}
            value={phone}
            onChange={(e) => setPhone(e.target.value.replace(/\D/g, ''))}
          />
          <input
            type="password"
            placeholder="Password (min 6 chars) *"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />

          {roleName === 'FARMER' && (
            <div className="farm-section">
              <h4>Farm Details</h4>
              <input
                type="text"
                placeholder="Farm Name *"
                value={farmName}
                onChange={(e) => setFarmName(e.target.value)}
              />
              <input
                type="text"
                placeholder="Farm Address *"
                value={farmAddress}
                onChange={(e) => setFarmAddress(e.target.value)}
              />
              <div className="row">
                <input
                  type="number"
                  step="0.01"
                  placeholder="Land Area *"
                  value={landArea}
                  onChange={(e) => setLandArea(e.target.value)}
                />
                <select
                  value={landAreaUnit}
                  onChange={(e) => setLandAreaUnit(e.target.value)}
                >
                  <option value="ACRE">Acre</option>
                  <option value="HECTARE">Hectare</option>
                  <option value="BIGHA">Bigha</option>
                </select>
              </div>
            </div>
          )}

          <button type="submit" className="submit-btn">
            Register
          </button>
        </form>
        <p className="auth-footer">
          Already have an account? <Link to="/login">Login here</Link>
        </p>
        <p className="auth-footer auth-footer-back">
          <Link to="/marketplace">← Back to Marketplace</Link>
        </p>
      </div>
    </div>
  );
}

export default Register;
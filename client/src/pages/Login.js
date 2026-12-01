import React, { useState } from 'react';
import { useNavigate, useLocation, Link } from 'react-router-dom';
import './Register.css';

function Login() {
  const navigate = useNavigate();
  const location = useLocation();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const infoMessage = location.state?.message || '';
  const redirectFrom = location.state?.from || '';

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (!email.trim() || !password) {
      setError('Email and password are required.');
      return;
    }

    setLoading(true);
    try {
      const res = await fetch('http://localhost:5000/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: email.trim(),
          password,
        }),
      });

      const data = await res.json();

      if (!res.ok) {
        setError(data.message || 'Invalid email or password.');
        setLoading(false);
        return;
      }

      // Save auth data
      localStorage.setItem('token', data.token);
      localStorage.setItem('user', JSON.stringify(data.user));

      // Redirect based on role
      const role = (data.user?.role || data.user?.roleName || '').toUpperCase();

      if (role === 'ADMIN') {
        navigate('/admin', { replace: true });
      } else if (role === 'FARMER') {
        navigate('/farmer-dashboard', { replace: true });
      } else {
        navigate(redirectFrom || '/marketplace', { replace: true });
      }
    } catch (err) {
      setError('Cannot connect to server. Make sure the backend is running.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth-container">
      <div className="auth-card">
        <div className="kb-auth-brand">🌿 Farm-to-Home Marketplace</div>
        <h2>Login — Kisaan Basket</h2>

        {infoMessage && <p className="msg success">{infoMessage}</p>}
        {error && <p className="error-msg">{error}</p>}

        <form onSubmit={handleSubmit}>
          <div className="form-group">
            <label>Email</label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Enter your email"
              required
            />
          </div>

          <div className="form-group">
            <label>Password</label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter your password"
              required
            />
          </div>

          <p className="auth-forgot-row">
            <Link to="/forgot-password">Forgot Password?</Link>
          </p>

          <button type="submit" disabled={loading}>
            {loading ? 'Logging in...' : 'Login'}
          </button>
        </form>

        <p className="auth-footer">
          Don&apos;t have an account? <Link to="/register">Register here</Link>
        </p>
        <p className="auth-footer auth-footer-back">
          <Link to="/marketplace">← Back to Marketplace</Link>
        </p>
      </div>
    </div>
  );
}

export default Login;
import React from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useLanguage } from '../context/LanguageContext';
import NotificationCenter from './NotificationCenter';

function Navbar() {
  const navigate = useNavigate();
  const location = useLocation();
  const token = localStorage.getItem('token');
  const user = JSON.parse(localStorage.getItem('user') || '{}');
  const role = (user.role || '').toUpperCase();
  const { lang, changeLanguage, t } = useLanguage();

  const savedCart = JSON.parse(localStorage.getItem('cart') || '[]');
  const cartBadgeCount = savedCart.reduce(
    (sum, item) => sum + (Number(item.quantity) || 1),
    0
  );

  const isActive = (path) =>
    location.pathname === path ? 'kb-nav-btn kb-nav-active' : 'kb-nav-btn';

  const handleLogout = () => {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    navigate('/login');
  };

  const handleBrandClick = () => {
    if (role === 'ADMIN') navigate('/admin');
    else if (role === 'FARMER') navigate('/farmer-dashboard');
    else navigate('/marketplace');
  };

  return (
    <header className="kb-navbar">
      <div className="kb-navbar-inner">
        <div className="kb-brand" onClick={handleBrandClick} role="button" tabIndex={0} onKeyDown={(e) => e.key === 'Enter' && handleBrandClick()}>
          <span className="kb-brand-emblem" aria-hidden="true">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
              <path
                d="M17 8C8 10 5.9 16.17 3.82 21.34L5.71 22l1-2.3A4.49 4.49 0 0 0 8 20C19 20 22 3 22 3c-1 2-8 2.25-13 3.25S2 11.5 2 13.5s1.75 3.75 1.75 3.75"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </span>
          <span className="kb-brand-text">{t('brand')}</span>
        </div>

        <nav className="kb-nav-actions">
          {role === 'ADMIN' ? (
            <button
              type="button"
              className={isActive('/admin')}
              onClick={() => navigate('/admin')}
            >
              {t('adminPanel')}
            </button>
          ) : role === 'FARMER' ? (
            <>
              <button
                type="button"
                className={isActive('/farmer-dashboard')}
                onClick={() => navigate('/farmer-dashboard')}
              >
                {t('farmerDashboard')}
              </button>
              <button
                type="button"
                className={isActive('/farmer/add-product')}
                onClick={() => navigate('/farmer/add-product')}
              >
                {t('addProduct')}
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                className={isActive('/marketplace')}
                onClick={() => navigate('/marketplace')}
              >
                {t('marketplace')}
              </button>
              <button
                type="button"
                className={`${isActive('/cart')} kb-nav-cart-btn`}
                onClick={() => navigate('/cart')}
              >
                <svg
                  className="kb-cart-svg"
                  width="16"
                  height="16"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <circle cx="9" cy="21" r="1" />
                  <circle cx="20" cy="21" r="1" />
                  <path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6" />
                </svg>
                <span>{t('cart')}</span>
                <span className="kb-cart-badge">{cartBadgeCount}</span>
              </button>
              <button
                type="button"
                className={isActive('/my-orders')}
                onClick={() => navigate('/my-orders')}
              >
                {t('myOrders')}
              </button>
              {token && (
                <>
                  <button
                    type="button"
                    className={isActive('/profile')}
                    onClick={() => navigate('/profile')}
                  >
                    Profile
                  </button>
                  <NotificationCenter mode="dropdown" />
                </>
              )}
            </>
          )}

          <select
            value={lang}
            onChange={(e) => changeLanguage(e.target.value)}
            aria-label="Select Language"
            className="kb-lang-select"
          >
            <option value="en">English</option>
            <option value="hi">हिंदी</option>
            <option value="gu">ગુજરાતી</option>
          </select>

          <div className="kb-nav-user">
            {token ? (
              <>
                <span className="kb-user-pill">
                  <span className="kb-user-avatar" aria-hidden="true">
                    {(user.name || 'U').charAt(0).toUpperCase()}
                  </span>
                  <span className="kb-user-name">{user.name || 'User'}</span>
                </span>
                <button
                  type="button"
                  className="kb-logout-btn"
                  onClick={handleLogout}
                >
                  {t('logout')}
                </button>
              </>
            ) : (
              <button
                type="button"
                className="kb-login-nav-btn"
                onClick={() => navigate('/login')}
              >
                {t('login')}
              </button>
            )}
          </div>
        </nav>
      </div>
    </header>
  );
}

export default Navbar;

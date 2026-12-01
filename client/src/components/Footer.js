import React from 'react';
import { Link } from 'react-router-dom';

function Footer() {
  return (
    <footer className="kb-footer">
      <div className="kb-footer-inner">
        <div className="kb-footer-col kb-footer-brand-col">
          <div className="kb-footer-brand">
            <span className="kb-footer-logo-mark" aria-hidden="true">
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
                <path
                  d="M12 3C7.5 3 4 6.5 4 11C4 16 8.5 20 12 21C15.5 20 20 16 20 11C20 6.5 16.5 3 12 3Z"
                  fill="#FFC107"
                  fillOpacity="0.22"
                  stroke="#FFC107"
                  strokeWidth="1.8"
                />
                <path
                  d="M12 7V17M12 11C14.5 9.5 16 8 16 8M12 13C9.5 11.5 8 10 8 10"
                  stroke="#A5D6A7"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                />
              </svg>
            </span>
            <span>Kisaan Basket</span>
          </div>
          <p className="kb-footer-desc">
            Fresh fruits, crisp vegetables, and seasonal farm produce harvested
            and delivered directly from local farmers to your home.
          </p>
          <div className="kb-footer-socials" aria-label="Social Media Links">
            <a href="#marketplace-top" className="kb-social-link" aria-label="Instagram" title="Instagram">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <rect x="2" y="2" width="20" height="20" rx="5" ry="5" />
                <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
                <line x1="17.5" y1="6.5" x2="17.51" y2="6.5" />
              </svg>
            </a>
            <a href="#marketplace-top" className="kb-social-link" aria-label="Facebook" title="Facebook">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M18 2h-3a5 5 0 0 0-5 5v3H7v4h3v8h4v-8h3l1-4h-4V7a1 1 0 0 1 1-1h3z" />
              </svg>
            </a>
            <a href="#marketplace-top" className="kb-social-link" aria-label="Twitter" title="Twitter">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M22 4s-.7 2.1-2 3.4c1.6 10-9.4 17.3-18 11.6 2.2.1 4.4-.6 6-2C3 15.5.5 9.6 3 5c2.2 2.6 5.6 4.1 9 4-.9-4.2 4-6.6 7-3.8 1.1 0 3-1.2 3-1.2z" />
              </svg>
            </a>
            <a href="mailto:support@kisaanbasket.com" className="kb-social-link" aria-label="Email Support" title="Email Support">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z" />
                <polyline points="22,6 12,13 2,6" />
              </svg>
            </a>
          </div>
        </div>

        <div className="kb-footer-col">
          <h4>Explore</h4>
          <ul>
            <li><Link to="/marketplace">Marketplace</Link></li>
            <li><Link to="/cart">Your Cart</Link></li>
            <li><Link to="/my-orders">My Orders</Link></li>
            <li><Link to="/login">Customer &amp; Farmer Login</Link></li>
          </ul>
        </div>

        <div className="kb-footer-col">
          <h4>Our Promise</h4>
          <ul className="kb-footer-list-plain">
            <li>Direct Farm-to-Home Harvest</li>
            <li>Fair Prices for Local Farmers</li>
            <li>Handpicked Seasonal Produce</li>
            <li>Fast &amp; Hygienic Delivery</li>
          </ul>
        </div>

        <div className="kb-footer-col">
          <h4>Support</h4>
          <ul className="kb-footer-list-plain">
            <li>support@kisaanbasket.com</li>
            <li>Mon – Sat: 7:00 AM – 9:00 PM</li>
            <li>100% Freshness Guarantee</li>
          </ul>
        </div>
      </div>

      <div className="kb-footer-bottom">
        <p>© {new Date().getFullYear()} Kisaan Basket. All rights reserved. Grown with care by local farmers.</p>
      </div>
    </footer>
  );
}

export default Footer;

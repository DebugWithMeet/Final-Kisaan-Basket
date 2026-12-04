import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import Navbar from '../components/Navbar';
import Footer from '../components/Footer';
import ProductReviewsModal from '../components/ProductReviewsModal';
import { useLanguage } from '../context/LanguageContext';

function Marketplace() {
  const navigate = useNavigate();
  const { lang, t, translateProduct } = useLanguage();

  const [products, setProducts] = useState([]);
  const [selectedVariants, setSelectedVariants] = useState({});
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('All');
  const [seasonFilter, setSeasonFilter] = useState('All');
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState({ text: '', type: '' });
  const [cartCount, setCartCount] = useState(0);
  const [wishlist, setWishlist] = useState(() =>
    JSON.parse(localStorage.getItem('wishlist') || '[]')
  );
  const [showWishlistOnly, setShowWishlistOnly] = useState(false);
  const [reviewProduct, setReviewProduct] = useState(null);
  const [detailProduct, setDetailProduct] = useState(null);
  const [reviewSummaries, setReviewSummaries] = useState({});

  const token = localStorage.getItem('token');
  const user = JSON.parse(localStorage.getItem('user') || '{}');

  const showToast = (text, type = 'success') => {
    setToast({ text, type });
    setTimeout(() => setToast({ text: '', type: '' }), 2500);
  };

  const syncCartCount = () => {
    const cart = JSON.parse(localStorage.getItem('cart') || '[]');
    const totalQty = cart.reduce((sum, item) => sum + (item.quantity || 1), 0);
    setCartCount(totalQty);
  };

  useEffect(() => {
    syncCartCount();
    fetchProducts();
    // eslint-disable-next-line
  }, []);

  const fetchProducts = async () => {
    try {
      const headers = token ? { Authorization: `Bearer ${token}` } : {};
      const [res, summaryRes] = await Promise.all([
        fetch('http://localhost:5000/api/products', { headers }),
        fetch('http://localhost:5000/api/reviews/summary').catch(() => null),
      ]);
      const data = await res.json();
      const list = Array.isArray(data) ? data : data.products || [];
      setProducts(list);

      if (summaryRes && summaryRes.ok) {
        const summaryData = await summaryRes.json().catch(() => ({}));
        setReviewSummaries(
          summaryData && typeof summaryData.summaries === 'object'
            ? summaryData.summaries
            : {}
        );
      }

      // Clean up any wishlisted product IDs that no longer exist
      const validIds = new Set(list.map((p) => p._id));
      const savedWishlist = JSON.parse(localStorage.getItem('wishlist') || '[]');
      const cleanedWishlist = savedWishlist.filter((id) => validIds.has(id));
      if (cleanedWishlist.length !== savedWishlist.length) {
        setWishlist(cleanedWishlist);
        localStorage.setItem('wishlist', JSON.stringify(cleanedWishlist));
      }

      const defaults = {};
      list.forEach((p) => {
        if (p.variants && p.variants.length > 0) {
          defaults[p._id] = p.variants[0];
        }
      });
      setSelectedVariants(defaults);
    } catch (err) {
      showToast('Failed to load products.', 'error');
    } finally {
      setLoading(false);
    }
  };

  const getProductName = (product) => {
    if (lang === 'hi') return product.nameHi || translateProduct(product.name);
    if (lang === 'gu') return product.nameGu || translateProduct(product.name);
    return product.name;
  };

  const handleSelectVariant = (productId, variant) => {
    setSelectedVariants((prev) => ({ ...prev, [productId]: variant }));
  };

  const handleToggleWishlist = (product) => {
    const exists = wishlist.includes(product._id);
    const updated = exists
      ? wishlist.filter((id) => id !== product._id)
      : [...wishlist, product._id];

    setWishlist(updated);
    localStorage.setItem('wishlist', JSON.stringify(updated));
    showToast(
      exists
        ? `Removed ${getProductName(product)} from wishlist.`
        : `Saved ${getProductName(product)} to wishlist!`,
      'success'
    );
  };

  const handleAddToCart = (product) => {
    const chosen = selectedVariants[product._id] || product.variants?.[0];
    if (!chosen) {
      showToast('No variant available for this product.', 'error');
      return;
    }

    if ((chosen.stock || 0) <= 0) {
      showToast(
        `${getProductName(product)} (${chosen.unitLabel}) is out of stock.`,
        'error'
      );
      return;
    }

    const cart = JSON.parse(localStorage.getItem('cart') || '[]');
    const existingIndex = cart.findIndex(
      (item) =>
        item.productId === product._id && item.unitLabel === chosen.unitLabel
    );

    if (existingIndex > -1) {
      if (cart[existingIndex].quantity >= chosen.stock) {
        showToast(`Only ${chosen.stock} available in stock.`, 'error');
        return;
      }
      cart[existingIndex].quantity += 1;
    } else {
      cart.push({
        productId: product._id,
        farmerId: product.farmerId?._id || product.farmerId || null,
        farmerName:
          product.farmDetails?.farmerName || product.farmerId?.name || '',
        farmName:
          product.farmDetails?.farmName || product.farmerId?.farmName || '',
        farmAddress:
          product.farmDetails?.farmAddress || product.farmerId?.farmAddress || '',
        name: product.name,
        unitLabel: chosen.unitLabel,
        price: chosen.price,
        quantity: 1,
        imageUrl: product.imageUrl || '',
      });
    }

    localStorage.setItem('cart', JSON.stringify(cart));
    syncCartCount();
    showToast(
      `Added ${getProductName(product)} (${chosen.unitLabel}) to cart!`,
      'success'
    );
  };

  const categories = [
    { key: 'All', label: t('all') },
    { key: 'Vegetables', label: t('vegetables') },
    { key: 'Fruits', label: t('fruits') },
  ];

  const filteredProducts = products.filter((p) => {
    if (showWishlistOnly && !wishlist.includes(p._id)) return false;

    const matchesCategory =
      category === 'All' ||
      (p.category || '').toLowerCase() === category.toLowerCase();
    const matchesSeason =
      seasonFilter === 'All' ||
      (p.season || 'All Season').toLowerCase() === seasonFilter.toLowerCase();
    const q = search.toLowerCase();
    const matchesSearch =
      !q ||
      (p.name || '').toLowerCase().includes(q) ||
      (p.nameHi || '').toLowerCase().includes(q) ||
      (p.nameGu || '').toLowerCase().includes(q) ||
      (p.category || '').toLowerCase().includes(q) ||
      (p.description || '').toLowerCase().includes(q);
    return matchesCategory && matchesSeason && matchesSearch;
  });

  return (
    <div id="marketplace-top" className="kb-market-page">
      <Navbar />

      <main className="kb-market-content">
        <section className="kb-market-banner">
          <div className="kb-hero-copy">
            <span className="kb-hero-eyebrow">Farm-to-Home Harvest</span>
            <h2>
              {t('welcome')}, {user.name || 'Customer'}
            </h2>
            <p className="kb-market-subtitle">{t('subtitle')}</p>
            <div className="kb-hero-cta-row">
              <a href="#kb-products-section" className="kb-hero-cta">
                Shop Fresh Produce
                <span aria-hidden="true">→</span>
              </a>
              <span className="kb-hero-trust">✓ Handpicked Daily • Zero Middlemen</span>
            </div>
          </div>

          <div className="kb-market-stats">
            <div className="kb-stat-box" onClick={() => navigate('/cart')}>
              <span className="kb-stat-num">{cartCount}</span>
              <span className="kb-stat-label">{t('itemsInCart')}</span>
            </div>
            <div
              className={`kb-stat-box ${showWishlistOnly ? 'kb-stat-wishlist-active' : ''}`}
              onClick={() => setShowWishlistOnly((prev) => !prev)}
            >
              <span className="kb-stat-num">{wishlist.length}</span>
              <span className="kb-stat-label">
                {showWishlistOnly ? t('showingWishlist') : t('wishlist')}
              </span>
            </div>
            <div
              className="kb-stat-box"
              role="button"
              tabIndex={0}
              onClick={() => {
                setShowWishlistOnly(false);
                setCategory('All');
                setSeasonFilter('All');
                setSearch('');
                document
                  .getElementById('kb-products-section')
                  ?.scrollIntoView({ behavior: 'smooth' });
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  setShowWishlistOnly(false);
                  setCategory('All');
                  setSeasonFilter('All');
                  setSearch('');
                  document
                    .getElementById('kb-products-section')
                    ?.scrollIntoView({ behavior: 'smooth' });
                }
              }}
            >
              <span className="kb-stat-num">{products.length}</span>
              <span className="kb-stat-label">{t('freshItems')}</span>
            </div>
          </div>
        </section>

        {toast.text && (
          <div
            className={`kb-market-toast ${
              toast.type === 'error' ? 'kb-toast-error' : 'kb-toast-success'
            }`}
            role="status"
          >
            <span className="kb-toast-dot" aria-hidden="true">
              {toast.type === 'error' ? '!' : '✓'}
            </span>
            <span>{toast.text}</span>
          </div>
        )}

        <section id="kb-products-section" className="kb-market-controls">
          <div className="kb-controls-inputs">
            <div className="kb-search-wrap">
              <svg
                className="kb-search-svg"
                width="17"
                height="17"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <circle cx="11" cy="11" r="8" />
                <line x1="21" y1="21" x2="16.65" y2="16.65" />
              </svg>
              <input
                type="text"
                className="kb-market-search"
                placeholder={t('searchPlaceholder')}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>

            <select
              className="kb-market-search kb-season-select"
              value={seasonFilter}
              onChange={(e) => setSeasonFilter(e.target.value)}
            >
              <option value="All">{t('allSeasons')}</option>
              <option value="Winter">{t('winter')}</option>
              <option value="Summer">{t('summer')}</option>
              <option value="Monsoon">{t('monsoon')}</option>
              <option value="All Season">{t('yearRound')}</option>
            </select>
          </div>

          <div className="kb-category-pills">
            {categories.map((cat) => (
              <button
                key={cat.key}
                type="button"
                className={`kb-pill ${category === cat.key ? 'kb-pill-active' : ''}`}
                onClick={() => setCategory(cat.key)}
              >
                <span>{cat.label}</span>
              </button>
            ))}
            <button
              type="button"
              className={`kb-pill kb-pill-wishlist ${showWishlistOnly ? 'kb-pill-active' : ''}`}
              onClick={() => setShowWishlistOnly((prev) => !prev)}
            >
              <span className="kb-pill-icon" aria-hidden="true">♥</span>
              <span>{t('wishlist')} ({wishlist.length})</span>
            </button>
          </div>
        </section>

        {loading ? (
          <div className="kb-loading-block">
            <p className="kb-market-status">
              <span className="kb-spinner" aria-hidden="true" />
              {t('loadingProduce')}
            </p>
            <div className="kb-skeleton-grid" aria-hidden="true">
              {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
                <div key={n} className="kb-skeleton-card">
                  <div className="kb-skeleton-img" />
                  <div className="kb-skeleton-line kb-sk-lg" />
                  <div className="kb-skeleton-line kb-sk-sm" />
                  <div className="kb-skeleton-line kb-sk-md" />
                  <div className="kb-skeleton-btn" />
                </div>
              ))}
            </div>
          </div>
        ) : filteredProducts.length === 0 ? (
          <div className="kb-empty-state">
            <p className="kb-market-status">
              {showWishlistOnly ? t('emptyWishlist') : t('noProducts')}
            </p>
          </div>
        ) : (
          <section className="kb-market-grid">
            {filteredProducts.map((product) => {
              const activeVariant =
                selectedVariants[product._id] || product.variants?.[0];
              const stock = activeVariant?.stock ?? 0;
              const isOutOfStock =
                stock <= 0 ||
                product.isAvailable === false ||
                product.isVisible === false;
              const isWishlisted = wishlist.includes(product._id);
              const ratingSummary = reviewSummaries[product._id] || {
                averageRating: 0,
                totalReviews: 0,
              };

              return (
                <div
                  key={product._id}
                  className="kb-market-card"
                >
                  <span className="kb-fresh-badge">
                    {translateProduct(product.season || 'All Season')}
                  </span>

                  {/* Wishlist Heart Button */}
                  <button
                    type="button"
                    className={`kb-wishlist-btn ${isWishlisted ? 'kb-wishlisted' : ''}`}
                    onClick={() => handleToggleWishlist(product)}
                    title={
                      isWishlisted ? 'Remove from Wishlist' : 'Add to Wishlist'
                    }
                    aria-label={
                      isWishlisted ? 'Remove from Wishlist' : 'Add to Wishlist'
                    }
                  >
                    {isWishlisted ? '♥' : '♡'}
                  </button>

                  <div className="kb-market-card-body">
                    <div className="kb-market-img-wrap">
                      {product.imageUrl ? (
                        <img
                          src={product.imageUrl}
                          alt={getProductName(product)}
                          className="kb-market-img"
                        />
                      ) : (
                        <div className="kb-market-img-placeholder">
                          <span>No Image</span>
                        </div>
                      )}
                    </div>

                    <h3>{getProductName(product)}</h3>
                    <p className="kb-market-category">
                      {translateProduct(product.category || 'Produce')} •{' '}
                      {translateProduct(product.season || 'All Season')}
                    </p>
                    <p
                      style={{
                        fontSize: '0.83rem',
                        color: '#1b5e20',
                        margin: '0.15rem 0 0.3rem',
                        fontWeight: 600,
                      }}
                    >
                      {product.farmDetails?.farmName ||
                        product.farmerId?.farmName ||
                        `${product.farmerId?.name || 'Local Farmer'}'s Farm`}
                      {product.farmDetails?.farmAddress
                        ? ` • ${product.farmDetails.farmAddress}`
                        : ''}
                    </p>
                    <p
                      className="kb-market-rating-row"
                      style={{
                        fontSize: '0.85rem',
                        color: '#374151',
                        margin: '0.25rem 0 0.45rem',
                        fontWeight: 500,
                      }}
                    >
                      {ratingSummary.totalReviews > 0
                        ? `★ ${ratingSummary.averageRating} / 5 (${ratingSummary.totalReviews} ${
                            ratingSummary.totalReviews === 1 ? 'review' : 'reviews'
                          })`
                        : 'No reviews yet'}
                    </p>
                    {product.description && (
                      <p className="kb-market-desc">{product.description}</p>
                    )}

                    {product.variants && product.variants.length > 0 && (
                      <div className="kb-variant-group">
                        {product.variants.map((v, idx) => (
                          <button
                            key={idx}
                            type="button"
                            className={`kb-variant-btn ${
                              activeVariant?.unitLabel === v.unitLabel
                                ? 'kb-variant-active'
                                : ''
                            }`}
                            onClick={() => handleSelectVariant(product._id, v)}
                          >
                            {v.unitLabel}
                          </button>
                        ))}
                      </div>
                    )}

                    {activeVariant && (
                      <div className="kb-price-stock-row">
                        <p className="kb-market-price">
                          ₹{activeVariant.price}{' '}
                          <span>/ {activeVariant.unitLabel}</span>
                        </p>

                        {/* Available Stock Indicator */}
                        <p
                          className={`kb-stock-indicator ${
                            isOutOfStock
                              ? 'kb-stock-out'
                              : stock <= 5
                              ? 'kb-stock-low'
                              : 'kb-stock-ok'
                          }`}
                        >
                          {isOutOfStock
                            ? t('outOfStock')
                            : stock <= 5
                            ? t('onlyLeft', { count: stock })
                            : `${t('inStock')} (${stock} ${t('available')})`}
                        </p>
                      </div>
                    )}
                  </div>

                  <div className="kb-card-footer-actions">
                    <button
                      type="button"
                      className="kb-reviews-trigger"
                      onClick={() => setDetailProduct(product)}
                    >
                      Details
                    </button>
                    <button
                      type="button"
                      className="kb-reviews-trigger"
                      onClick={() =>
                        setReviewProduct({
                          _id: product._id,
                          name: getProductName(product),
                        })
                      }
                    >
                      Reviews
                    </button>
                    <button
                      type="button"
                      className="kb-market-add-btn"
                      disabled={isOutOfStock}
                      onClick={() => handleAddToCart(product)}
                    >
                      {isOutOfStock ? t('outOfStock') : `+ ${t('addToCart')}`}
                    </button>
                  </div>
                </div>
              );
            })}
          </section>
        )}
      </main>

      {detailProduct && (
        <div
          className="kb-modal-overlay"
          role="dialog"
          aria-modal="true"
          aria-label={`Details for ${getProductName(detailProduct)}`}
          onClick={(e) => {
            if (e.target === e.currentTarget) setDetailProduct(null);
          }}
        >
          <div className="kb-modal-card">
            <div className="kb-modal-header">
              <div>
                <h3>{getProductName(detailProduct)}</h3>
                <p className="kb-modal-sub">
                  {translateProduct(detailProduct.category || 'Produce')} •{' '}
                  {translateProduct(detailProduct.season || 'All Season')}
                </p>
              </div>
              <button
                type="button"
                className="kb-modal-close"
                onClick={() => setDetailProduct(null)}
                aria-label="Close product details"
              >
                ×
              </button>
            </div>

            {detailProduct.imageUrl && (
              <div style={{ marginBottom: '14px' }}>
                <img
                  src={detailProduct.imageUrl}
                  alt={getProductName(detailProduct)}
                  style={{
                    width: '100%',
                    maxHeight: '220px',
                    objectFit: 'cover',
                    borderRadius: '10px',
                  }}
                />
              </div>
            )}

            {detailProduct.description && (
              <p style={{ marginBottom: '14px', color: '#374151' }}>
                {detailProduct.description}
              </p>
            )}

            <div className="kb-invoice-box" style={{ marginBottom: '14px' }}>
              <h4>Supplied By (Farm &amp; Farmer)</h4>
              <p>
                <strong>Farm Name:</strong>{' '}
                {detailProduct.farmDetails?.farmName ||
                  detailProduct.farmerId?.farmName ||
                  'Local Farm'}
              </p>
              <p>
                <strong>Farmer Name:</strong>{' '}
                {detailProduct.farmDetails?.farmerName ||
                  detailProduct.farmerId?.name ||
                  'Local Farmer'}
              </p>
              <p>
                <strong>Farm Location:</strong>{' '}
                {detailProduct.farmDetails?.farmAddress ||
                  detailProduct.farmerId?.farmAddress ||
                  'Not specified'}
              </p>
              {detailProduct.farmDetails?.landArea > 0 && (
                <p>
                  <strong>Farm Size:</strong>{' '}
                  {detailProduct.farmDetails.landArea}{' '}
                  {detailProduct.farmDetails.landAreaUnit || 'ACRE'}
                </p>
              )}
              {detailProduct.farmDetails?.farmDescription && (
                <p>
                  <strong>About Farm:</strong>{' '}
                  {detailProduct.farmDetails.farmDescription}
                </p>
              )}
            </div>

            <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
              <button
                type="button"
                className="kb-market-add-btn"
                disabled={
                  detailProduct.isAvailable === false ||
                  detailProduct.isVisible === false ||
                  ((selectedVariants[detailProduct._id] ||
                    detailProduct.variants?.[0])?.stock ?? 0) <= 0
                }
                onClick={() => {
                  handleAddToCart(detailProduct);
                  setDetailProduct(null);
                }}
              >
                + {t('addToCart')}
              </button>
              <button
                type="button"
                className="kb-btn-secondary"
                onClick={() => setDetailProduct(null)}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {reviewProduct && (
        <ProductReviewsModal
          product={reviewProduct}
          onClose={() => setReviewProduct(null)}
          onReviewsChanged={(pid, summary) =>
            setReviewSummaries((prev) => ({
              ...prev,
              [pid]: summary,
            }))
          }
        />
      )}

      <Footer />
    </div>
  );
}

export default Marketplace;

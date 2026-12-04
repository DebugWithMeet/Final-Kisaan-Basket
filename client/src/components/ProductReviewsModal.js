import React, { useEffect, useState } from 'react';

const parseSafeJson = async (res) => {
  const text = await res.text();
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
};

function ProductReviewsModal({
  product,
  orderId = null,
  onClose,
  onReviewsChanged,
}) {
  const token = localStorage.getItem('token');
  const user = JSON.parse(localStorage.getItem('user') || '{}');
  const role = (user.role || '').toUpperCase();
  const currentUserId = user.id || user._id || '';

  const [reviews, setReviews] = useState([]);
  const [averageRating, setAverageRating] = useState(0);
  const [totalReviews, setTotalReviews] = useState(0);
  const [loading, setLoading] = useState(true);

  const [rating, setRating] = useState(5);
  const [title, setTitle] = useState('');
  const [comment, setComment] = useState('');
  const [editingReviewId, setEditingReviewId] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState({ text: '', type: '' });
  const [showWriteForm, setShowWriteForm] = useState(Boolean(orderId));
  const [eligibility, setEligibility] = useState({
    loading: Boolean(token && role === 'CUSTOMER'),
    eligible: false,
    reason: '',
    message: '',
    eligibleOrderId: null,
  });

  useEffect(() => {
    if (!product?._id) return;
    fetchReviews();
    if (token && role === 'CUSTOMER') {
      fetchEligibility();
    } else {
      setEligibility({
        loading: false,
        eligible: false,
        reason: 'NOT_LOGGED_IN',
        message: 'Please log in as a customer to submit a rating and review.',
        eligibleOrderId: null,
      });
    }
    // eslint-disable-next-line
  }, [product?._id, orderId]);

  const fetchEligibility = async () => {
    setEligibility((prev) => ({ ...prev, loading: true }));
    try {
      const query = orderId ? `?orderId=${encodeURIComponent(orderId)}` : '';
      const res = await fetch(
        `http://localhost:5000/api/reviews/eligibility/${product._id}${query}`,
        {
          headers: { Authorization: `Bearer ${token}` },
        }
      );
      const data = await parseSafeJson(res);
      if (res.ok && data) {
        setEligibility({
          loading: false,
          eligible: Boolean(data.eligible),
          reason: data.reason || '',
          message: data.message || '',
          eligibleOrderId: data.eligibleOrderId || null,
        });
      } else {
        setEligibility({
          loading: false,
          eligible: false,
          reason: 'ERROR',
          message: data?.message || 'Unable to verify review eligibility.',
          eligibleOrderId: null,
        });
      }
    } catch {
      setEligibility({
        loading: false,
        eligible: false,
        reason: 'ERROR',
        message: 'Unable to verify review eligibility.',
        eligibleOrderId: null,
      });
    }
  };

  const fetchReviews = async () => {
    setLoading(true);
    try {
      const res = await fetch(
        `http://localhost:5000/api/reviews/product/${product._id}`
      );
      const data = await parseSafeJson(res);
      if (res.ok && data) {
        setReviews(Array.isArray(data.reviews) ? data.reviews : []);
        setAverageRating(data.averageRating || 0);
        setTotalReviews(data.totalReviews || 0);
      } else {
        setFeedback({
          text: data?.message || 'Failed to load reviews.',
          type: 'error',
        });
      }
    } catch {
      setFeedback({ text: 'Failed to load reviews.', type: 'error' });
    } finally {
      setLoading(false);
    }
  };

  const resetForm = () => {
    setEditingReviewId(null);
    setRating(5);
    setTitle('');
    setComment('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!comment.trim()) {
      setFeedback({ text: 'Please enter a review comment.', type: 'error' });
      return;
    }

    setSubmitting(true);
    setFeedback({ text: '', type: '' });

    try {
      const url = editingReviewId
        ? `http://localhost:5000/api/reviews/${editingReviewId}`
        : 'http://localhost:5000/api/reviews';
      const method = editingReviewId ? 'PUT' : 'POST';

      const payload = editingReviewId
        ? { rating, title: title.trim(), comment: comment.trim() }
        : {
            productId: product._id,
            orderId: orderId || eligibility.eligibleOrderId || undefined,
            rating,
            title: title.trim(),
            comment: comment.trim(),
          };

      const res = await fetch(url, {
        method,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
      });

      const data = await parseSafeJson(res);
      if (!res.ok || !data) {
        setFeedback({
          text: data?.message || 'Could not submit review.',
          type: 'error',
        });
        return;
      }

      setReviews(Array.isArray(data.reviews) ? data.reviews : []);
      setAverageRating(data.averageRating || 0);
      setTotalReviews(data.totalReviews || 0);
      if (typeof onReviewsChanged === 'function') {
        onReviewsChanged(product._id, {
          averageRating: data.averageRating || 0,
          totalReviews: data.totalReviews || 0,
        });
      }
      resetForm();
      setShowWriteForm(false);
      if (token && role === 'CUSTOMER') {
        fetchEligibility();
      }
      setFeedback({
        text: data.message || 'Review saved successfully.',
        type: 'success',
      });
    } catch {
      setFeedback({ text: 'Server error while saving review.', type: 'error' });
    } finally {
      setSubmitting(false);
    }
  };

  const handleStartEdit = (rev) => {
    setEditingReviewId(rev._id);
    setShowWriteForm(true);
    setRating(rev.rating || 5);
    setTitle(rev.title || '');
    setComment(rev.comment || '');
    setFeedback({ text: '', type: '' });
  };

  const handleDelete = async (reviewId) => {
    if (!window.confirm('Delete this review?')) return;
    try {
      const res = await fetch(`http://localhost:5000/api/reviews/${reviewId}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await parseSafeJson(res);
      if (!res.ok || !data) {
        setFeedback({
          text: data?.message || 'Could not delete review.',
          type: 'error',
        });
        return;
      }

      if (editingReviewId === reviewId) {
        resetForm();
      }
      setReviews(Array.isArray(data.reviews) ? data.reviews : []);
      setAverageRating(data.averageRating || 0);
      setTotalReviews(data.totalReviews || 0);
      if (typeof onReviewsChanged === 'function') {
        onReviewsChanged(product._id, {
          averageRating: data.averageRating || 0,
          totalReviews: data.totalReviews || 0,
        });
      }
      if (token && role === 'CUSTOMER') {
        fetchEligibility();
      }
      setFeedback({ text: 'Review deleted.', type: 'success' });
    } catch {
      setFeedback({ text: 'Server error while deleting review.', type: 'error' });
    }
  };

  if (!product) return null;

  return (
    <div
      className="kb-modal-overlay"
      role="dialog"
      aria-modal="true"
      aria-label={`Reviews for ${product.name}`}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="kb-modal-card">
        <div className="kb-modal-header">
          <div>
            <h3>{product.name} — Customer Reviews</h3>
            <p className="kb-modal-sub">
              {totalReviews > 0
                ? `Average Rating: ${averageRating} / 5 (${totalReviews} ${
                    totalReviews === 1 ? 'review' : 'reviews'
                  })`
                : 'No ratings yet'}
            </p>
          </div>
          <button
            type="button"
            className="kb-modal-close"
            onClick={onClose}
            aria-label="Close reviews"
          >
            ×
          </button>
        </div>

        {feedback.text && (
          <div
            className={`kb-add-msg ${
              feedback.type === 'error' ? 'kb-msg-error' : 'kb-msg-success'
            }`}
          >
            {feedback.text}
          </div>
        )}

        {token && role === 'CUSTOMER' ? (
          eligibility.loading ? (
            <p className="kb-muted-note">Checking review eligibility...</p>
          ) : editingReviewId || (eligibility.eligible && showWriteForm) ? (
            <form className="kb-review-form" onSubmit={handleSubmit}>
              <div className="kb-review-form-head">
                <strong>
                  {editingReviewId ? 'Edit Your Review' : 'Write a Review'}
                </strong>
                {(editingReviewId || showWriteForm) && (
                  <button
                    type="button"
                    className="kb-btn-link"
                    onClick={() => {
                      resetForm();
                      setShowWriteForm(false);
                    }}
                  >
                    {editingReviewId ? 'Cancel Edit' : 'Cancel'}
                  </button>
                )}
              </div>

              <div className="kb-rating-row">
                <span>Rating:</span>
                <div className="kb-star-buttons" role="group" aria-label="Select rating">
                  {[1, 2, 3, 4, 5].map((star) => (
                    <button
                      key={star}
                      type="button"
                      className={`kb-star-btn ${rating >= star ? 'active' : ''}`}
                      onClick={() => setRating(star)}
                      aria-label={`${star} star${star > 1 ? 's' : ''}`}
                    >
                      ★
                    </button>
                  ))}
                </div>
                <span className="kb-rating-label">{rating} / 5</span>
              </div>

              <div className="kb-field">
                <label>Review Title (Optional)</label>
                <input
                  type="text"
                  maxLength={120}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g., Fresh quality and timely delivery"
                />
              </div>

              <div className="kb-field">
                <label>Review Comment</label>
                <textarea
                  rows="3"
                  maxLength={1000}
                  value={comment}
                  onChange={(e) => setComment(e.target.value)}
                  placeholder="Share your experience with this produce..."
                  required
                />
              </div>

              <button
                type="submit"
                className="kb-submit-btn"
                disabled={submitting}
              >
                {submitting
                  ? 'Saving...'
                  : editingReviewId
                  ? 'Update Review'
                  : 'Submit Review'}
              </button>
            </form>
          ) : eligibility.eligible ? (
            <div style={{ marginBottom: '12px' }}>
              <button
                type="button"
                className="kb-submit-btn"
                onClick={() => setShowWriteForm(true)}
              >
                Write a Review
              </button>
            </div>
          ) : (
            <p className="kb-muted-note">
              {eligibility.message || 'Purchase this product to write a review.'}
            </p>
          )
        ) : (
          <p className="kb-muted-note">
            Please log in as a customer to submit a rating and review.
          </p>
        )}

        <div className="kb-reviews-list">
          {loading ? (
            <p className="kb-muted-note">Loading reviews...</p>
          ) : reviews.length === 0 ? (
            <p className="kb-muted-note">
              No reviews yet. Be the first to review this product.
            </p>
          ) : (
            reviews.map((rev) => {
              const authorId = rev.customerId?._id || rev.customerId;
              const isOwnReview =
                currentUserId && String(authorId) === String(currentUserId);

              return (
                <div key={rev._id} className="kb-review-item">
                  <div className="kb-review-item-top">
                    <div>
                      <strong>{rev.customerId?.name || 'Customer'}</strong>
                      {rev.isVerifiedPurchase && (
                        <span className="kb-verified-badge">
                          Verified Purchase
                        </span>
                      )}
                    </div>
                    <span className="kb-review-date">
                      {new Date(rev.createdAt).toLocaleDateString('en-IN', {
                        day: 'numeric',
                        month: 'short',
                        year: 'numeric',
                      })}
                    </span>
                  </div>

                  <div className="kb-review-stars">
                    {'★'.repeat(rev.rating)}
                    {'☆'.repeat(5 - rev.rating)}
                    <span className="kb-review-score">{rev.rating}/5</span>
                  </div>

                  {rev.title && <div className="kb-review-title">{rev.title}</div>}
                  <p className="kb-review-comment">{rev.comment}</p>

                  {isOwnReview && (
                    <div className="kb-review-actions">
                      <button
                        type="button"
                        className="kb-btn-link"
                        onClick={() => handleStartEdit(rev)}
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        className="kb-btn-link kb-btn-link-danger"
                        onClick={() => handleDelete(rev._id)}
                      >
                        Delete
                      </button>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}

export default ProductReviewsModal;

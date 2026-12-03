import React, { useState, useEffect } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import Navbar from '../components/Navbar';

const SEASONS = ['All Season', 'Winter', 'Summer', 'Monsoon'];

function EditProduct() {
  const { id } = useParams();
  const navigate = useNavigate();
  const token = localStorage.getItem('token');

  const [name, setName] = useState('');
  const [category, setCategory] = useState('Vegetables');
  const [season, setSeason] = useState('All Season');
  const [description, setDescription] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [variants, setVariants] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState({ text: '', type: '' });

  useEffect(() => {
    if (!token) {
      navigate('/login');
      return;
    }
    fetchProduct();
    // eslint-disable-next-line
  }, [id]);

  const fetchProduct = async () => {
    try {
      const res = await fetch(`http://localhost:5000/api/products/${id}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (!res.ok) {
        setMessage({ text: data.message || 'Product not found.', type: 'error' });
      } else {
        setName(data.name || '');
        setCategory(data.category || 'Vegetables');
        setSeason(data.season || 'All Season');
        setDescription(data.description || '');
        setImageUrl(data.imageUrl || '');
        setVariants(
          data.variants?.length
            ? data.variants
            : [{ unitLabel: '500g', price: '', stock: '' }]
        );
      }
    } catch {
      setMessage({ text: 'Failed to load product.', type: 'error' });
    } finally {
      setLoading(false);
    }
  };

  const handlePhotoChange = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      setMessage({ text: 'Please select an image smaller than 2MB.', type: 'error' });
      return;
    }
    const reader = new FileReader();
    reader.onloadend = () => setImageUrl(reader.result);
    reader.readAsDataURL(file);
  };

  const handleVariantChange = (index, field, value) => {
    setVariants(variants.map((v, i) => (i === index ? { ...v, [field]: value } : v)));
  };

  const addVariantRow = () => {
    setVariants([...variants, { unitLabel: '', price: '', stock: '' }]);
  };

  const removeVariantRow = (index) => {
    if (variants.length === 1) return;
    setVariants(variants.filter((_, i) => i !== index));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    setMessage({ text: '', type: '' });

    const activeVariants = variants.filter((v) => v.unitLabel.trim() && v.price !== '');
    if (activeVariants.length === 0) {
      setMessage({ text: 'Please keep at least one valid variant.', type: 'error' });
      setSaving(false);
      return;
    }

    for (const v of activeVariants) {
      const priceNum = Number(v.price);
      const rawStock = v.stock === '' || v.stock === null || v.stock === undefined ? '' : String(v.stock).trim();
      const stockNum = Number(rawStock);
      if (!Number.isFinite(priceNum) || priceNum < 0) {
        setMessage({ text: `Invalid price for ${v.unitLabel.trim()}.`, type: 'error' });
        setSaving(false);
        return;
      }
      if (
        rawStock === '' ||
        !Number.isFinite(stockNum) ||
        !Number.isInteger(stockNum) ||
        stockNum < 0
      ) {
        setMessage({
          text: `Stock for ${v.unitLabel.trim()} must be a whole number of 0 or greater.`,
          type: 'error',
        });
        setSaving(false);
        return;
      }
    }

    const formattedVariants = activeVariants.map((v) => ({
      unitLabel: v.unitLabel.trim(),
      price: Number(v.price),
      stock: Number(v.stock),
    }));

    try {
      const res = await fetch(`http://localhost:5000/api/products/${id}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          name: name.trim(),
          category,
          season,
          description: description.trim(),
          imageUrl,
          variants: formattedVariants,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setMessage({ text: data.message || 'Update failed.', type: 'error' });
      } else {
        setMessage({ text: 'Product updated successfully!', type: 'success' });
        setTimeout(() => navigate('/farmer-dashboard'), 1000);
      }
    } catch {
      setMessage({ text: 'Server error while updating.', type: 'error' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="kb-add-page">
      <Navbar />

      <main className="kb-add-content">
        <div className="kb-add-card">
          <h2>Edit Product</h2>

          {message.text && (
            <div
              className={`kb-add-msg ${
                message.type === 'error' ? 'kb-msg-error' : 'kb-msg-success'
              }`}
            >
              {message.text}
            </div>
          )}

          {loading ? (
            <p className="kb-loading-inline">
              <span className="kb-spinner" aria-hidden="true" />
              Loading product...
            </p>
          ) : (
            <form onSubmit={handleSubmit}>
              <div className="kb-field">
                <label>Product Name</label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                />
              </div>

              <div className="kb-field">
                <label>Category</label>
                <select value={category} onChange={(e) => setCategory(e.target.value)}>
                  <option value="Vegetables">Vegetables</option>
                  <option value="Fruits">Fruits</option>
                  <option value="Grains">Grains</option>
                  <option value="Dairy">Dairy</option>
                  <option value="Spices">Spices</option>
                </select>
              </div>

              <div className="kb-field">
                <label>Seasonal Selection</label>
                <div className="kb-season-group">
                  {SEASONS.map((item) => (
                    <button
                      key={item}
                      type="button"
                      className={`kb-season-btn ${
                        season === item ? 'kb-season-active' : ''
                      }`}
                      onClick={() => setSeason(item)}
                    >
                      {item}
                    </button>
                  ))}
                </div>
              </div>

              <div className="kb-field">
                <label>Product Photo</label>
                <input type="file" accept="image/*" onChange={handlePhotoChange} />
                {imageUrl && (
                  <div className="kb-photo-preview">
                    <img
                      src={imageUrl}
                      alt="Preview"
                      className="kb-photo-preview-img"
                    />
                  </div>
                )}
              </div>

              <div className="kb-field">
                <label>Description</label>
                <textarea
                  rows="3"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                />
              </div>

              <div className="kb-variants-section">
                <div className="kb-variants-header">
                  <label>Weight Variants &amp; Pricing</label>
                  <button
                    type="button"
                    className="kb-add-row-btn"
                    onClick={addVariantRow}
                  >
                    + Add Variant
                  </button>
                </div>

                {variants.map((v, idx) => (
                  <div key={idx} className="kb-variant-row">
                    <input
                      type="text"
                      placeholder="Weight"
                      value={v.unitLabel}
                      onChange={(e) =>
                        handleVariantChange(idx, 'unitLabel', e.target.value)
                      }
                      required
                    />
                    <input
                      type="number"
                      placeholder="Price (₹)"
                      min="1"
                      value={v.price}
                      onChange={(e) =>
                        handleVariantChange(idx, 'price', e.target.value)
                      }
                      required
                    />
                    <input
                      type="number"
                      placeholder="Stock"
                      min="0"
                      value={v.stock}
                      onChange={(e) =>
                        handleVariantChange(idx, 'stock', e.target.value)
                      }
                      required
                    />
                    {variants.length > 1 && (
                      <button
                        type="button"
                        className="kb-del-row-btn"
                        onClick={() => removeVariantRow(idx)}
                      >
                        ×
                      </button>
                    )}
                  </div>
                ))}
              </div>

              <button type="submit" className="kb-submit-btn" disabled={saving}>
                {saving ? 'Saving Changes...' : 'Save Changes'}
              </button>
            </form>
          )}
        </div>
      </main>
    </div>
  );
}

export default EditProduct;
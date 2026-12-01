import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import Navbar from '../components/Navbar';

const SEASONS = ['All Season', 'Winter', 'Summer', 'Monsoon'];

function AddProduct() {
  const navigate = useNavigate();
  const token = localStorage.getItem('token');

  const [name, setName] = useState('');
  const [category, setCategory] = useState('Vegetables');
  const [season, setSeason] = useState('All Season');
  const [description, setDescription] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [variants, setVariants] = useState([
    { unitLabel: '500g', price: '', stock: '' },
    { unitLabel: '1kg', price: '', stock: '' },
  ]);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState({ text: '', type: '' });

  useEffect(() => {
    if (!token) navigate('/login');
  }, [navigate, token]);

  const handlePhotoChange = (e) => {
    const file = e.target.files[0];
    if (!file) return;

    if (file.size > 2 * 1024 * 1024) {
      setMessage({ text: 'Please select an image smaller than 2MB.', type: 'error' });
      return;
    }

    const reader = new FileReader();
    reader.onloadend = () => {
      setImageUrl(reader.result);
    };
    reader.readAsDataURL(file);
  };

  const handleVariantChange = (index, field, value) => {
    const updated = variants.map((v, i) =>
      i === index ? { ...v, [field]: value } : v
    );
    setVariants(updated);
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
    setLoading(true);
    setMessage({ text: '', type: '' });

    const formattedVariants = variants
      .filter((v) => v.unitLabel.trim() && v.price !== '')
      .map((v) => ({
        unitLabel: v.unitLabel.trim(),
        price: Number(v.price),
        stock: Number(v.stock) || 0,
      }));

    if (formattedVariants.length === 0) {
      setMessage({ text: 'Please add at least one valid variant.', type: 'error' });
      setLoading(false);
      return;
    }

    try {
      const res = await fetch('http://localhost:5000/api/products/add', {
        method: 'POST',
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

      const rawText = await res.text();
      let data = {};
      try {
        data = JSON.parse(rawText);
      } catch {
        data = { message: `Server returned status ${res.status}` };
      }

      if (!res.ok) {
        setMessage({
          text: data.message || 'Failed to add product.',
          type: 'error',
        });
      } else {
        setMessage({ text: 'Product added successfully!', type: 'success' });
        setName('');
        setSeason('All Season');
        setDescription('');
        setImageUrl('');
        setVariants([
          { unitLabel: '500g', price: '', stock: '' },
          { unitLabel: '1kg', price: '', stock: '' },
        ]);
      }
    } catch (err) {
      setMessage({
        text: 'Cannot reach server. Make sure your backend is running on port 5000.',
        type: 'error',
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="kb-add-page">
      <Navbar />

      <main className="kb-add-content">
        <div className="kb-add-card">
          <h2>Add New Product</h2>

          {message.text && (
            <div
              className={`kb-add-msg ${
                message.type === 'error' ? 'kb-msg-error' : 'kb-msg-success'
              }`}
            >
              {message.text}
            </div>
          )}

          <form onSubmit={handleSubmit}>
            <div className="kb-field">
              <label>Product Name</label>
              <input
                type="text"
                placeholder="e.g., Fresh Tomato"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
              />
            </div>

            <div className="kb-field">
              <label>Category</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
              >
                <option value="Vegetables">Vegetables</option>
                <option value="Fruits">Fruits</option>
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
              <input
                type="file"
                accept="image/*"
                onChange={handlePhotoChange}
              />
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
                placeholder="Short description of the produce..."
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
                    placeholder="Weight (e.g. 500g)"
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

            <button type="submit" className="kb-submit-btn" disabled={loading}>
              {loading ? 'Adding Product...' : 'Publish Product'}
            </button>
          </form>
        </div>
      </main>
    </div>
  );
}

export default AddProduct;
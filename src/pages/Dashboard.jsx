import { useEffect, useState } from 'react';
import axiosClient from '../api/axiosClient';
import Navbar from '../components/Navbar';

const FALLBACK_IMG =
  'https://images.unsplash.com/photo-1490645935967-10de6ba17061?auto=format&fit=crop&w=600&q=80';

export default function Dashboard() {
  const [user, setUser] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem('user') || 'null');
    } catch {
      return null;
    }
  });

  const [activeTab, setActiveTab] = useState('catalog'); // catalog | cart | myOrders | allOrders
  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [myOrders, setMyOrders] = useState([]);
  const [allOrders, setAllOrders] = useState([]);

  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('');
  const [loading, setLoading] = useState(true);
  const [ordersLoading, setOrdersLoading] = useState(false);

  // Carrito
  const [cart, setCart] = useState([]);
  const [orderLoading, setOrderLoading] = useState(false);
  const [orderMessage, setOrderMessage] = useState('');
  const [orderError, setOrderError] = useState('');

  // Formulario nuevo producto (Admin)
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({
    sku: '',
    name: '',
    description: '',
    category: '',
    price: '',
    stock: '',
    imageUrl: '',
  });
  const [uploadingImg, setUploadingImg] = useState(false);
  const [updatingPhotoId, setUpdatingPhotoId] = useState(null);
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  const isAdmin = user?.role === 'admin';

  const loadProducts = () => {
    setLoading(true);
    axiosClient
      .get('/products?page=1&limit=50')
      .then((res) => setProducts(res.data.data || []))
      .catch((err) => console.error('Error cargando productos:', err))
      .finally(() => setLoading(false));
  };

  const loadOrders = async (adminFlag) => {
    setOrdersLoading(true);
    try {
      const mineRes = await axiosClient.get('/orders/mine');
      const mineList = Array.isArray(mineRes.data)
        ? mineRes.data
        : mineRes.data.data || mineRes.data.orders || [];
      setMyOrders(mineList);

      if (adminFlag) {
        const allRes = await axiosClient.get('/orders');
        const allList = Array.isArray(allRes.data)
          ? allRes.data
          : allRes.data.data || allRes.data.orders || [];
        setAllOrders(allList);
      }
    } catch (err) {
      console.error('Error cargando pedidos:', err);
    } finally {
      setOrdersLoading(false);
    }
  };

  useEffect(() => {
    loadProducts();
    axiosClient
      .get('/categories')
      .then((res) => {
        const list = Array.isArray(res.data) ? res.data : res.data.data || [];
        setCategories(list);
      })
      .catch((err) => console.error('Error cargando categorías:', err));

    axiosClient
      .get('/auth/me')
      .then((res) => {
        const me = res.data.user || res.data.data || res.data;
        if (me) {
          setUser(me);
          localStorage.setItem('user', JSON.stringify(me));
          loadOrders(me.role === 'admin');
        }
      })
      .catch(() => {
        loadOrders(user?.role === 'admin');
      });
  }, []);

  // --- Cloudinary ---
  const uploadToCloudinary = async (file) => {
    const cloudName = import.meta.env.VITE_CLOUDINARY_CLOUD_NAME;
    const uploadPreset = import.meta.env.VITE_CLOUDINARY_UPLOAD_PRESET || 'nutrimarket_unsigned';
    if (!cloudName) throw new Error('Falta VITE_CLOUDINARY_CLOUD_NAME en .env');

    const formData = new FormData();
    formData.append('file', file);
    formData.append('upload_preset', uploadPreset);

    const res = await fetch(`https://api.cloudinary.com/v1_1/${cloudName}/image/upload`, {
      method: 'POST',
      body: formData,
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error?.message || 'Error subiendo imagen a Cloudinary');
    return data.secure_url;
  };

  const handleImageUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingImg(true);
    setFormError('');
    try {
      const url = await uploadToCloudinary(file);
      setForm((prev) => ({ ...prev, imageUrl: url }));
    } catch (err) {
      setFormError(`Error al subir imagen: ${err.message}`);
    } finally {
      setUploadingImg(false);
    }
  };

  const handleUpdateCardPhoto = async (productId, e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUpdatingPhotoId(productId);
    try {
      const imageUrl = await uploadToCloudinary(file);
      try {
        await axiosClient.patch(`/products/${productId}`, { imageUrl });
      } catch (err) {
        if (err.response?.status === 404) {
          await axiosClient.put(`/products/${productId}`, { imageUrl });
        } else {
          throw err;
        }
      }
      setProducts((prev) =>
        prev.map((p) => (p._id === productId ? { ...p, imageUrl } : p))
      );
    } catch (err) {
      alert(err.response?.data?.error?.message || err.message || 'No se pudo actualizar la foto');
    } finally {
      setUpdatingPhotoId(null);
    }
  };

  // --- CRUD Productos (Admin) ---
  const handleCreate = async (e) => {
    e.preventDefault();
    setFormError('');
    setSaving(true);
    try {
      const payload = {
        sku: form.sku,
        name: form.name,
        description: form.description,
        category: form.category,
        price: Number(form.price),
        stock: Number(form.stock),
      };
      if (form.imageUrl) payload.imageUrl = form.imageUrl;

      await axiosClient.post('/products', payload);
      setForm({ sku: '', name: '', description: '', category: '', price: '', stock: '', imageUrl: '' });
      setShowForm(false);
      loadProducts();
    } catch (err) {
      const details = err.response?.data?.error?.details;
      setFormError(
        details?.length
          ? details.map((d) => `${d.field}: ${d.message}`).join(' | ')
          : err.response?.data?.error?.message || 'No se pudo crear el producto.'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDeactivateProduct = async (productId, productName) => {
    if (!window.confirm(`¿Desactivar "${productName}" del catálogo?`)) return;
    try {
      await axiosClient.patch(`/products/${productId}/deactivate`);
      setProducts((prev) => prev.filter((p) => p._id !== productId));
      setCart((prev) => prev.filter((item) => item.product._id !== productId));
    } catch (err) {
      alert(err.response?.data?.error?.message || 'No se pudo desactivar el producto');
    }
  };

  // --- Carrito y Pedidos ---
  const addToCart = (product) => {
    setOrderMessage('');
    setOrderError('');
    setCart((prev) => {
      const existing = prev.find((i) => i.product._id === product._id);
      if (existing) {
        if (existing.quantity >= product.stock) return prev;
        return prev.map((i) =>
          i.product._id === product._id ? { ...i, quantity: i.quantity + 1 } : i
        );
      }
      return [...prev, { product, quantity: 1 }];
    });
  };

  const updateCartQty = (productId, delta) => {
    setCart((prev) =>
      prev
        .map((i) => {
          if (i.product._id !== productId) return i;
          const nextQty = i.quantity + delta;
          if (nextQty <= 0) return null;
          if (nextQty > i.product.stock) return i;
          return { ...i, quantity: nextQty };
        })
        .filter(Boolean)
    );
  };

  const handlePlaceOrder = async () => {
    if (cart.length === 0) return;
    setOrderLoading(true);
    setOrderError('');
    setOrderMessage('');
    try {
      const items = cart.map((i) => ({
        productId: i.product._id,
        quantity: i.quantity,
      }));
      await axiosClient.post('/orders', { items });
      setCart([]);
      setOrderMessage('¡Pedido creado con éxito! Stock actualizado.');
      loadProducts();
      await loadOrders(isAdmin);
      setActiveTab('myOrders');
    } catch (err) {
      const details = err.response?.data?.error?.details;
      setOrderError(
        details?.length
          ? details.map((d) => `${d.field}: ${d.message}`).join(' | ')
          : err.response?.data?.error?.message || 'No se pudo procesar el pedido.'
      );
    } finally {
      setOrderLoading(false);
    }
  };

  const cartCount = cart.reduce((acc, i) => acc + i.quantity, 0);
  const cartTotal = cart.reduce((acc, i) => acc + i.product.price * i.quantity, 0);

  const getCategoryId = (cat) => (typeof cat === 'object' && cat ? cat._id : cat);
  const getCategoryLabel = (cat) => {
    if (!cat) return 'Saludable';
    if (typeof cat === 'object') return cat.name || 'Saludable';
    const found = categories.find((c) => c._id === cat);
    return found ? found.name : 'Saludable';
  };

  const filteredProducts = products.filter((p) => {
    const matchesSearch = p.name?.toLowerCase().includes(search.toLowerCase());
    const matchesCategory = !selectedCategory || getCategoryId(p.category) === selectedCategory;
    return matchesSearch && matchesCategory;
  });

  const tabBtnStyle = (tab) => ({
    padding: '0.55rem 1rem',
    borderRadius: '8px',
    border: '1px solid #d1d5db',
    cursor: 'pointer',
    fontWeight: 600,
    fontSize: '0.9rem',
    background: activeTab === tab ? '#10b981' : '#ffffff',
    color: activeTab === tab ? '#ffffff' : '#374151',
  });

  const renderOrdersList = (orders, showCustomer = false) => {
    if (ordersLoading) return <div className="empty-state">Cargando pedidos...</div>;
    if (orders.length === 0) return <div className="empty-state">No hay pedidos registrados todavía.</div>;

    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
        {orders.map((order) => (
          <div key={order._id} className="product-card" style={{ gap: '0.6rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.5rem' }}>
              <div>
                <strong>Pedido #{order._id?.slice(-6).toUpperCase()}</strong>
                {showCustomer && order.user && (
                  <span style={{ marginLeft: '0.75rem', fontSize: '0.85rem', color: 'var(--text-muted)' }}>
                    Cliente: {order.user.name || order.user.email || order.user}
                  </span>
                )}
              </div>
              <span className="product-category">
                {order.status || 'CONFIRMADO'}
              </span>
            </div>

            <div style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>
              Fecha: {order.createdAt ? new Date(order.createdAt).toLocaleString() : 'Reciente'}
            </div>

            <ul style={{ margin: '0.25rem 0', paddingLeft: '1.2rem', fontSize: '0.9rem' }}>
              {(order.items || []).map((item, idx) => (
                <li key={idx}>
                  {item.name || item.product?.name || 'Producto'} × {item.quantity}{' '}
                  {item.unitPrice != null && `— $${Number(item.unitPrice).toLocaleString()} c/u`}
                </li>
              ))}
            </ul>

            <div className="product-footer">
              <span style={{ fontSize: '0.9rem', color: 'var(--text-muted)' }}>Total del pedido</span>
              <span className="product-price">
                ${Number(order.total ?? order.totalAmount ?? 0).toLocaleString()}
              </span>
            </div>
          </div>
        ))}
      </div>
    );
  };

  return (
    <div>
      <Navbar />
      <main className="container">
        {/* Barra de navegación de pestañas */}
        <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap', marginBottom: '1.5rem' }}>
          <button style={tabBtnStyle('catalog')} onClick={() => setActiveTab('catalog')}>
            Catálogo
          </button>
          <button style={tabBtnStyle('cart')} onClick={() => setActiveTab('cart')}>
            Carrito ({cartCount})
          </button>
          <button
            style={tabBtnStyle('myOrders')}
            onClick={() => {
              setActiveTab('myOrders');
              loadOrders(isAdmin);
            }}
          >
            Mis Pedidos ({myOrders.length})
          </button>
          {isAdmin && (
            <button
              style={tabBtnStyle('allOrders')}
              onClick={() => {
                setActiveTab('allOrders');
                loadOrders(true);
              }}
            >
              Todos los Pedidos ({allOrders.length})
            </button>
          )}
        </div>

        {orderMessage && (
          <div
            style={{
              background: '#ecfdf5',
              color: '#065f46',
              border: '1px solid #a7f3d0',
              padding: '0.75rem 1rem',
              borderRadius: '8px',
              marginBottom: '1rem',
              fontSize: '0.9rem',
            }}
          >
            {orderMessage}
          </div>
        )}

        {/* PESTAÑA 1: CATÁLOGO */}
        {activeTab === 'catalog' && (
          <>
            <div className="dashboard-header">
              <div>
                <h2>Catálogo de Productos</h2>
                <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem' }}>
                  Inventario sincronizado con NutriMarket API y Cloudinary{' '}
                  {user?.role ? `• Rol: ${user.role}` : ''}
                </p>
              </div>
              <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
                <input
                  type="text"
                  className="search-input"
                  placeholder="Buscar producto por nombre..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
                <select
                  className="form-control"
                  style={{ width: 'auto', minWidth: '180px' }}
                  value={selectedCategory}
                  onChange={(e) => setSelectedCategory(e.target.value)}
                >
                  <option value="">Todas las categorías</option>
                  {categories.map((cat) => (
                    <option key={cat._id} value={cat._id}>
                      {cat.name}
                    </option>
                  ))}
                </select>
                {isAdmin && (
                  <button
                    className="btn btn-primary"
                    style={{ width: 'auto' }}
                    onClick={() => setShowForm(!showForm)}
                  >
                    {showForm ? 'Cancelar' : '+ Nuevo producto'}
                  </button>
                )}
              </div>
            </div>

            {isAdmin && showForm && (
              <form
                onSubmit={handleCreate}
                className="product-card"
                style={{ marginBottom: '1.8rem', gap: '0.9rem' }}
              >
                <h3>Agregar producto al inventario</h3>
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
                    gap: '0.9rem',
                  }}
                >
                  <input
                    className="form-control"
                    placeholder="SKU (ej. NUTRI-009)"
                    value={form.sku}
                    onChange={(e) => setForm({ ...form, sku: e.target.value })}
                    minLength={3}
                    maxLength={40}
                    required
                  />
                  <input
                    className="form-control"
                    placeholder="Nombre del producto"
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    required
                  />
                  <select
                    className="form-control"
                    value={form.category}
                    onChange={(e) => setForm({ ...form, category: e.target.value })}
                    required
                  >
                    <option value="">Selecciona categoría...</option>
                    {categories.map((cat) => (
                      <option key={cat._id} value={cat._id}>
                        {cat.name}
                      </option>
                    ))}
                  </select>
                  <input
                    className="form-control"
                    type="number"
                    min="1"
                    step="0.01"
                    placeholder="Precio"
                    value={form.price}
                    onChange={(e) => setForm({ ...form, price: e.target.value })}
                    required
                  />
                  <input
                    className="form-control"
                    type="number"
                    min="0"
                    placeholder="Stock"
                    value={form.stock}
                    onChange={(e) => setForm({ ...form, stock: e.target.value })}
                    required
                  />
                </div>
                <input
                  className="form-control"
                  placeholder="Descripción breve"
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                />
                <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', flexWrap: 'wrap' }}>
                  <label style={{ fontSize: '0.9rem', fontWeight: 500 }}>
                    Imagen del producto (Cloudinary):{' '}
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleImageUpload}
                      disabled={uploadingImg}
                    />
                  </label>
                  {uploadingImg && (
                    <span style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>
                      Subiendo imagen...
                    </span>
                  )}
                  {form.imageUrl && (
                    <img
                      src={form.imageUrl}
                      alt="Vista previa"
                      style={{
                        width: '56px',
                        height: '56px',
                        objectFit: 'cover',
                        borderRadius: '8px',
                        border: '1px solid #ddd',
                      }}
                    />
                  )}
                </div>
                {formError && (
                  <div className="alert-error" style={{ marginTop: 0 }}>
                    {formError}
                  </div>
                )}
                <button
                  type="submit"
                  className="btn btn-primary"
                  style={{ width: 'fit-content' }}
                  disabled={saving || uploadingImg}
                >
                  {saving ? 'Guardando...' : 'Guardar producto'}
                </button>
              </form>
            )}

            {loading ? (
              <div className="empty-state">Cargando catálogo desde Render...</div>
            ) : filteredProducts.length === 0 ? (
              <div className="empty-state">No se encontraron productos disponibles.</div>
            ) : (
              <div className="products-grid">
                {filteredProducts.map((prod) => (
                  <article key={prod._id} className="product-card">
                    <div style={{ position: 'relative', marginBottom: '0.75rem' }}>
                      <img
                        src={prod.imageUrl || FALLBACK_IMG}
                        alt={prod.name}
                        style={{
                          width: '100%',
                          height: '170px',
                          objectFit: 'cover',
                          borderRadius: '10px',
                          display: 'block',
                        }}
                      />
                      {isAdmin && (
                        <label
                          style={{
                            position: 'absolute',
                            right: '8px',
                            bottom: '8px',
                            background: 'rgba(0, 0, 0, 0.72)',
                            color: '#fff',
                            fontSize: '0.75rem',
                            padding: '4px 10px',
                            borderRadius: '999px',
                            cursor: updatingPhotoId === prod._id ? 'wait' : 'pointer',
                          }}
                        >
                          {updatingPhotoId === prod._id ? 'Subiendo...' : 'Cambiar foto'}
                          <input
                            type="file"
                            accept="image/*"
                            style={{ display: 'none' }}
                            disabled={updatingPhotoId === prod._id}
                            onChange={(e) => handleUpdateCardPhoto(prod._id, e)}
                          />
                        </label>
                      )}
                    </div>
                    <div>
                      <span className="product-category">{getCategoryLabel(prod.category)}</span>
                      <h3 className="product-title">{prod.name}</h3>
                      <p className="product-desc">
                        {prod.description || 'Producto nutricional certificado de NutriMarket.'}
                      </p>
                    </div>
                    <div className="product-footer">
                      <span className="product-price">${Number(prod.price).toLocaleString()}</span>
                      <span className="product-stock">Stock: {prod.stock} uds.</span>
                    </div>
                    <div style={{ display: 'flex', gap: '0.5rem', marginTop: '0.75rem' }}>
                      <button
                        className="btn btn-primary"
                        style={{ flex: 1, padding: '0.5rem', fontSize: '0.85rem' }}
                        disabled={prod.stock <= 0}
                        onClick={() => addToCart(prod)}
                      >
                        {prod.stock > 0 ? '+ Al carrito' : 'Sin stock'}
                      </button>
                      {isAdmin && (
                        <button
                          type="button"
                          onClick={() => handleDeactivateProduct(prod._id, prod.name)}
                          style={{
                            padding: '0.5rem 0.75rem',
                            borderRadius: '8px',
                            border: '1px solid #fecaca',
                            background: '#fef2f2',
                            color: '#b91c1c',
                            fontSize: '0.82rem',
                            cursor: 'pointer',
                            fontWeight: 600,
                          }}
                        >
                          Desactivar
                        </button>
                      )}
                    </div>
                  </article>
                ))}
              </div>
            )}
          </>
        )}

        {/* PESTAÑA 2: CARRITO */}
        {activeTab === 'cart' && (
          <div>
            <h2 style={{ marginBottom: '1rem' }}>Carrito de Compras</h2>
            {cart.length === 0 ? (
              <div className="empty-state">
                Tu carrito está vacío. Agrega productos desde el Catálogo.
              </div>
            ) : (
              <div className="product-card" style={{ gap: '1rem' }}>
                {cart.map(({ product, quantity }) => (
                  <div
                    key={product._id}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      borderBottom: '1px solid #e5e7eb',
                      paddingBottom: '0.75rem',
                      flexWrap: 'wrap',
                      gap: '0.75rem',
                    }}
                  >
                    <div>
                      <strong>{product.name}</strong>
                      <div style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>
                        ${Number(product.price).toLocaleString()} c/u • Stock disponible: {product.stock}
                      </div>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                      <button
                        type="button"
                        className="form-control"
                        style={{ width: '34px', padding: '0.25rem', textAlign: 'center', cursor: 'pointer' }}
                        onClick={() => updateCartQty(product._id, -1)}
                      >
                        -
                      </button>
                      <span style={{ minWidth: '24px', textAlign: 'center', fontWeight: 600 }}>
                        {quantity}
                      </span>
                      <button
                        type="button"
                        className="form-control"
                        style={{ width: '34px', padding: '0.25rem', textAlign: 'center', cursor: 'pointer' }}
                        onClick={() => updateCartQty(product._id, 1)}
                      >
                        +
                      </button>
                      <strong style={{ minWidth: '90px', textAlign: 'right' }}>
                        ${Number(product.price * quantity).toLocaleString()}
                      </strong>
                    </div>
                  </div>
                ))}

                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <h3>Total</h3>
                  <span className="product-price" style={{ fontSize: '1.3rem' }}>
                    ${Number(cartTotal).toLocaleString()}
                  </span>
                </div>

                {orderError && <div className="alert-error">{orderError}</div>}

                <button
                  className="btn btn-primary"
                  style={{ width: 'fit-content' }}
                  disabled={orderLoading}
                  onClick={handlePlaceOrder}
                >
                  {orderLoading ? 'Procesando pedido...' : 'Confirmar pedido'}
                </button>
              </div>
            )}
          </div>
        )}

        {/* PESTAÑA 3: MIS PEDIDOS */}
        {activeTab === 'myOrders' && (
          <div>
            <h2 style={{ marginBottom: '1rem' }}>Mis Pedidos</h2>
            {renderOrdersList(myOrders, false)}
          </div>
        )}

        {/* PESTAÑA 4: TODOS LOS PEDIDOS (ADMIN) */}
        {activeTab === 'allOrders' && isAdmin && (
          <div>
            <h2 style={{ marginBottom: '1rem' }}>Gestión de Pedidos (Todos los clientes)</h2>
            {renderOrdersList(allOrders, true)}
          </div>
        )}
      </main>
    </div>
  );
}
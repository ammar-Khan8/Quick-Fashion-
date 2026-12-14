import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import emptyBagImg from '../assets/empty-bag-hanger.jpg';
import { fetchCart, getCart, removeFromCart, updateCartQty } from '../utils/cart';
import './Cart.css';

const EMPTY_AISLES = [
  {
    label: 'Women',
    to: '/browse?gender=women',
    image: 'https://xnnawoqefrzduoegoycv.supabase.co/storage/v1/object/public/product_images/1116-image-1.jpg',
  },
  {
    label: 'Men',
    to: '/browse?gender=men',
    image: 'https://xnnawoqefrzduoegoycv.supabase.co/storage/v1/object/public/product_images/1836-image-1.jpg',
  },
  {
    label: 'Kids',
    to: '/browse?gender=kids',
    image: 'https://xnnawoqefrzduoegoycv.supabase.co/storage/v1/object/public/product_images/1193-image-1.jpg',
  },
];

const FREE_SHIPPING_THRESHOLD = 999;
const STANDARD_SHIPPING_FEE = 99;

const money = (n) =>
  '₹' + Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 });

const Cart = () => {
  const [items, setItems] = useState(() => getCart());
  const [loading, setLoading] = useState(() => Boolean(localStorage.getItem('token')));
  const [cartError, setCartError] = useState('');

  useEffect(() => {
    let active = true;

    const loadCart = async () => {
      if (localStorage.getItem('token')) {
        setLoading(true);
      }
      setCartError('');
      try {
        const loaded = await fetchCart();
        if (active) setItems(loaded);
      } catch {
        if (active) setCartError('Could not load your bag. Please try again.');
      } finally {
        if (active) setLoading(false);
      }
    };

    const syncLocal = () => setItems(getCart());

    loadCart();
    window.addEventListener('cartChange', syncLocal);
    window.addEventListener('authChange', loadCart);
    window.addEventListener('storage', syncLocal);
    return () => {
      active = false;
      window.removeEventListener('cartChange', syncLocal);
      window.removeEventListener('authChange', loadCart);
      window.removeEventListener('storage', syncLocal);
    };
  }, []);

  const updateQty = async (item, delta) => {
    setCartError('');
    try {
      const updated = await updateCartQty(item, delta);
      setItems(updated);
    } catch {
      setCartError('Could not update item quantity.');
    }
  };

  const removeItem = async (item) => {
    setCartError('');
    try {
      const updated = await removeFromCart(item);
      setItems(updated);
    } catch {
      setCartError('Could not remove item.');
    }
  };

  const subtotal = items.reduce(
    (sum, item) => sum + (Number(item.price) || 0) * (item.qty || 1),
    0
  );
  const shipping = subtotal >= FREE_SHIPPING_THRESHOLD ? 0 : STANDARD_SHIPPING_FEE;
  const total = subtotal + shipping;
  const progress = Math.min(100, (subtotal / FREE_SHIPPING_THRESHOLD) * 100);

  return (
    <>
      <div className="cart-breadcrumb">
        <Link to="/">Home</Link>
        <span className="sep">/</span>
        <span className="current">Bag</span>
      </div>

      <main className="cart-page">
        {items.length > 0 && (
          <h1>
            Your <em>Bag</em>
          </h1>
        )}

        {cartError && (
          <p className="cart-muted" style={{ color: '#b71c1c', marginBottom: '16px' }}>
            {cartError}
          </p>
        )}

        {loading ? (
          <p className="cart-muted">Loading your bag...</p>
        ) : items.length > 0 ? (
          <div className="cart-split">
            <section>
              {items.map((item) => (
                <article className="cart-item cart-line" key={`${item.id}-${item.size}`}>
                  <Link
                    to={`/product/${item.id}`}
                    className="cart-pic"
                    aria-label={item.name}
                  >
                    {item.image && (
                      <img src={item.image} alt={item.name} className="cart-pic-img" />
                    )}
                  </Link>
                  <div>
                    <div className="cart-product-name">{item.name}</div>
                    <div className="cart-product-detail">Size {item.size}</div>
                    <div className="cart-qty">
                      <button
                        type="button"
                        onClick={() => updateQty(item, -1)}
                        disabled={item.qty <= 1}
                        aria-label="Decrease quantity"
                      >
                        −
                      </button>
                      <span>{item.qty}</span>
                      <button
                        type="button"
                        onClick={() => updateQty(item, 1)}
                        disabled={item.maxStock != null && item.qty >= item.maxStock}
                        aria-label="Increase quantity"
                      >
                        +
                      </button>
                    </div>
                    {item.maxStock != null && item.qty >= item.maxStock && (
                      <div className="cart-muted" style={{ marginTop: '6px' }}>
                        Only {item.maxStock} in stock
                      </div>
                    )}
                  </div>
                  <div className="cart-end">
                    <div className="cart-product-price">{money(item.price * item.qty)}</div>
                    <button
                      type="button"
                      className="cart-text-btn"
                      onClick={() => removeItem(item)}
                    >
                      Remove
                    </button>
                  </div>
                </article>
              ))}

              <div className="cart-line" style={{ paddingTop: '24px' }}>
                <Link className="cart-text-btn" to="/browse">
                  Continue shopping
                </Link>
              </div>
            </section>

            <aside className="cart-summary">
              <h2>Order Summary</h2>
              <p className="cart-muted">
                {shipping
                  ? `Add ${money(FREE_SHIPPING_THRESHOLD - subtotal)} for free delivery`
                  : 'You have free standard delivery'}
              </p>
              <div className="cart-bar">
                <i style={{ width: `${progress}%` }} />
              </div>
              <div className="cart-row">
                <span>Subtotal</span>
                <span>{money(subtotal)}</span>
              </div>
              <div className="cart-row">
                <span>Standard delivery</span>
                <span>{shipping ? money(shipping) : 'Free'}</span>
              </div>
              <div className="cart-row cart-line cart-total">
                <span>Total</span>
                <span>{money(total)}</span>
              </div>
              <button type="button" className="cart-btn-add">
                Checkout
              </button>
              <p className="cart-muted">Free returns within 30 days of purchase.</p>
            </aside>
          </div>
        ) : (
          <div className="cart-empty">
            <div className="cart-empty-hero">
              <img
                src={emptyBagImg}
                alt="Empty bag hanger"
                className="cart-empty-hanger-img"
              />
              <h2>Your bag is empty</h2>
              <p className="cart-muted">
                Find something you love and it will be waiting here. Standard delivery is free from ₹999.
              </p>
              <Link className="cart-btn-add" to="/browse">
                Shop new arrivals
              </Link>
            </div>
            <div className="cart-aisles">
              {EMPTY_AISLES.map((aisle) => (
                <Link className="cart-aisle" key={aisle.label} to={aisle.to}>
                  <img src={aisle.image} alt={aisle.label} className="cart-aisle-img" />
                  <span className="cart-product-name">{aisle.label}</span>
                </Link>
              ))}
            </div>
          </div>
        )}
      </main>
    </>
  );
};

export default Cart;

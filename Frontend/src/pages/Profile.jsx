import { useParams, Link, useNavigate } from 'react-router-dom';
import { useEffect, useState } from 'react';
import { API_URL } from '../config/api';
import { clearAuthCartCache } from '../utils/cart';
import './Profile.css';

let refreshPromise = null;

async function tryRefreshAccessToken() {
  if (refreshPromise) {
    return refreshPromise;
  }

  refreshPromise = (async () => {
    try {
      const expiredToken = localStorage.getItem('token');
      const res = await fetch(`${API_URL}/api/auth/refresh`, {
        method: 'POST',
        credentials: 'include',
        headers: expiredToken
          ? { Authorization: `Bearer ${expiredToken}` }
          : {},
      });
      if (!res.ok) return null;
      const data = await res.json();
      return data.accessToken || null;
    } catch (err) {
      console.error('Refresh failed:', err);
      return null;
    } finally {
      refreshPromise = null;
    }
  })();

  return refreshPromise;
}

function getInitials(name) {
  return (name || 'G')
    .trim()
    .split(/\s+/)
    .map((w) => w[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();
}

const EMPTY_ADDRESS_FORM = {
  label: '',
  full_name: '',
  phone: '',
  address_line1: '',
  address_line2: '',
  city: '',
  state: '',
  postal_code: '',
  country: 'India',
  is_default: false,
};

const Profile = () => {
  const { username } = useParams();
  const navigate = useNavigate();

  const [displayName, setDisplayName] = useState(
    username || localStorage.getItem('username') || 'Guest'
  );
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [loading, setLoading] = useState(true);
  const [logoutError, setLogoutError] = useState('');

  // Edit profile state
  const [editing, setEditing] = useState(false);
  const [editName, setEditName] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileFeedback, setProfileFeedback] = useState({ type: '', text: '' });

  // Saved addresses state
  const [addresses, setAddresses] = useState([]);
  const [addressesLoading, setAddressesLoading] = useState(true);
  const [addressFormOpen, setAddressFormOpen] = useState(false);
  const [editingAddressId, setEditingAddressId] = useState(null);
  const [addressForm, setAddressForm] = useState(EMPTY_ADDRESS_FORM);
  const [savingAddress, setSavingAddress] = useState(false);
  const [addressFeedback, setAddressFeedback] = useState({ type: '', text: '' });

  // Delete account confirmation state
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [deleteWord, setDeleteWord] = useState('');
  const [deleteMessage, setDeleteMessage] = useState('');

  async function authFetch(path, options = {}) {
    let token = localStorage.getItem('token');
    if (!token) return null;

    const makeRequest = (bearer) =>
      fetch(`${API_URL}${path}`, {
        ...options,
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          ...(options.headers || {}),
          Authorization: `Bearer ${bearer}`,
        },
      });

    let res = await makeRequest(token);
    if (res.status === 401) {
      const newAccessToken = await tryRefreshAccessToken();
      if (!newAccessToken) {
        localStorage.removeItem('token');
        localStorage.removeItem('username');
        window.dispatchEvent(new Event('authChange'));
        return null;
      }
      localStorage.setItem('token', newAccessToken);
      res = await makeRequest(newAccessToken);
    }

    return res;
  }

  useEffect(() => {
    const token = localStorage.getItem('token');
    if (!token) {
      setLoading(false);
      setAddressesLoading(false);
      navigate('/login');
      return;
    }

    (async () => {
      try {
        const res = await authFetch('/api/auth/profile');
        if (!res || !res.ok) {
          localStorage.removeItem('token');
          localStorage.removeItem('username');
          window.dispatchEvent(new Event('authChange'));
          setDisplayName('Guest');
          setLoading(false);
          setAddressesLoading(false);
          return;
        }

        const data = await res.json();
        const name = data?.user?.name || localStorage.getItem('username') || 'Guest';
        setDisplayName(name);
        setEmail(data?.user?.email || '');
        setPhone(data?.user?.phone || '');
        localStorage.setItem('username', name);

        const addrRes = await authFetch('/api/addresses');
        if (addrRes && addrRes.ok) {
          const addrData = await addrRes.json();
          setAddresses(Array.isArray(addrData.addresses) ? addrData.addresses : []);
        } else {
          setAddressFeedback({ type: 'error', text: 'Could not load saved addresses.' });
        }
      } catch (err) {
        console.error('Profile fetch error', err);
        localStorage.removeItem('token');
        localStorage.removeItem('username');
        window.dispatchEvent(new Event('authChange'));
      } finally {
        setLoading(false);
        setAddressesLoading(false);
      }
    })();
  }, [username, navigate]);

  const handleLogout = async () => {
    setLogoutError('');
    try {
      const token = localStorage.getItem('token');
      await fetch(`${API_URL}/api/auth/logout`, {
        method: 'POST',
        credentials: 'include',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
      });
    } catch (err) {
      console.error('Logout error:', err);
    }

    localStorage.removeItem('token');
    localStorage.removeItem('username');
    clearAuthCartCache();
    window.dispatchEvent(new Event('authChange'));
    navigate('/login');
  };

  const startEditing = () => {
    setEditName(displayName);
    setEditPhone(phone);
    setProfileFeedback({ type: '', text: '' });
    setEditing(true);
  };

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    setProfileFeedback({ type: '', text: '' });
    setSavingProfile(true);

    try {
      const res = await authFetch('/api/auth/profile', {
        method: 'PUT',
        body: JSON.stringify({
          name: editName.trim(),
          phone: editPhone.trim(),
        }),
      });

      if (!res) {
        navigate('/login');
        return;
      }

      const data = await res.json();
      if (!res.ok) {
        setProfileFeedback({ type: 'error', text: data.error || 'Failed to update profile.' });
        return;
      }

      const updatedName = data.user?.name || editName.trim();
      setDisplayName(updatedName);
      setPhone(data.user?.phone || '');
      localStorage.setItem('username', updatedName);
      window.dispatchEvent(new Event('authChange'));
      setEditing(false);
      setProfileFeedback({ type: 'success', text: 'Profile updated.' });
    } catch {
      setProfileFeedback({ type: 'error', text: 'Unable to update profile. Please try again.' });
    } finally {
      setSavingProfile(false);
    }
  };

  const openAddAddress = () => {
    setEditingAddressId(null);
    setAddressForm({
      ...EMPTY_ADDRESS_FORM,
      full_name: displayName !== 'Guest' ? displayName : '',
      phone: phone || '',
      is_default: addresses.length === 0,
    });
    setAddressFeedback({ type: '', text: '' });
    setAddressFormOpen(true);
  };

  const openEditAddress = (addr) => {
    setEditingAddressId(addr.id);
    setAddressForm({
      label: addr.label || '',
      full_name: addr.full_name || '',
      phone: addr.phone || '',
      address_line1: addr.address_line1 || '',
      address_line2: addr.address_line2 || '',
      city: addr.city || '',
      state: addr.state || '',
      postal_code: addr.postal_code || '',
      country: addr.country || 'India',
      is_default: Boolean(addr.is_default),
    });
    setAddressFeedback({ type: '', text: '' });
    setAddressFormOpen(true);
  };

  const handleSaveAddress = async (e) => {
    e.preventDefault();
    setAddressFeedback({ type: '', text: '' });
    setSavingAddress(true);

    try {
      const path = editingAddressId ? `/api/addresses/${editingAddressId}` : '/api/addresses';
      const method = editingAddressId ? 'PUT' : 'POST';

      const res = await authFetch(path, {
        method,
        body: JSON.stringify(addressForm),
      });

      if (!res) {
        navigate('/login');
        return;
      }

      const data = await res.json();
      if (!res.ok) {
        setAddressFeedback({ type: 'error', text: data.error || 'Could not save address.' });
        return;
      }

      setAddresses(Array.isArray(data.addresses) ? data.addresses : []);
      setAddressFormOpen(false);
      setEditingAddressId(null);
      setAddressFeedback({
        type: 'success',
        text: editingAddressId ? 'Address updated.' : 'Address added.',
      });
    } catch {
      setAddressFeedback({ type: 'error', text: 'Unable to save address. Please try again.' });
    } finally {
      setSavingAddress(false);
    }
  };

  const handleSetDefaultAddress = async (id) => {
    setAddressFeedback({ type: '', text: '' });
    try {
      const res = await authFetch(`/api/addresses/${id}/default`, { method: 'PATCH' });
      if (!res) {
        navigate('/login');
        return;
      }
      const data = await res.json();
      if (!res.ok) {
        setAddressFeedback({ type: 'error', text: data.error || 'Could not update default address.' });
        return;
      }
      setAddresses(Array.isArray(data.addresses) ? data.addresses : []);
      setAddressFeedback({ type: 'success', text: 'Default address updated.' });
    } catch {
      setAddressFeedback({ type: 'error', text: 'Unable to update default address.' });
    }
  };

  const handleDeleteAddress = async (id) => {
    setAddressFeedback({ type: '', text: '' });
    try {
      const res = await authFetch(`/api/addresses/${id}`, { method: 'DELETE' });
      if (!res) {
        navigate('/login');
        return;
      }
      const data = await res.json();
      if (!res.ok) {
        setAddressFeedback({ type: 'error', text: data.error || 'Could not delete address.' });
        return;
      }
      setAddresses(Array.isArray(data.addresses) ? data.addresses : []);
      if (editingAddressId === id) {
        setAddressFormOpen(false);
        setEditingAddressId(null);
      }
      setAddressFeedback({ type: 'success', text: 'Address removed.' });
    } catch {
      setAddressFeedback({ type: 'error', text: 'Unable to delete address.' });
    }
  };

  const defaultAddress = addresses.find((a) => a.is_default) || null;

  if (loading) {
    return (
      <main className="profile-page">
        <div className="profile-me">
          <p className="profile-muted">Loading account...</p>
        </div>
      </main>
    );
  }

  const token = localStorage.getItem('token');
  if (!token) {
    return (
      <main className="profile-page">
        <div className="profile-me">
          <h1>
            My <em>Account</em>
          </h1>
          <p className="profile-muted">You must be signed in to view this page.</p>
          <Link to="/login" className="profile-outline" style={{ display: 'inline-block' }}>
            Go to Sign In
          </Link>
        </div>
      </main>
    );
  }

  return (
    <>
      <div className="profile-breadcrumb">
        <Link to="/">Home</Link>
        <span className="sep">/</span>
        <span className="current">Account</span>
      </div>

      <main className="profile-page">
        <div className="profile-me">
          <h1>
            My <em>Account</em>
          </h1>

          {!editing ? (
            <div className="profile-who">
              <div className="profile-avatar">{getInitials(displayName)}</div>
              <h2>{displayName}</h2>
              {email && <p className="profile-muted">{email}</p>}
              {phone && <p className="profile-muted">{phone}</p>}
              {defaultAddress && (
                <p className="profile-muted" style={{ marginTop: '6px' }}>
                  Default address ({defaultAddress.label}): {defaultAddress.address_line1}
                  {defaultAddress.address_line2 ? `, ${defaultAddress.address_line2}` : ''},{' '}
                  {defaultAddress.city}, {defaultAddress.state} {defaultAddress.postal_code}
                </p>
              )}
              {profileFeedback.text && (
                <p className={`profile-feedback ${profileFeedback.type}`}>
                  {profileFeedback.text}
                </p>
              )}
              <button type="button" className="profile-outline" onClick={startEditing}>
                Edit profile
              </button>
            </div>
          ) : (
            <form className="profile-form" onSubmit={handleSaveProfile}>
              <label>
                Name
                <input
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  required
                />
              </label>
              <label>
                Email (cannot be changed)
                <input type="email" value={email} disabled style={{ opacity: 0.6 }} />
              </label>
              <label>
                Phone (optional)
                <input
                  type="tel"
                  placeholder="Add phone number"
                  value={editPhone}
                  onChange={(e) => setEditPhone(e.target.value)}
                />
              </label>
              {profileFeedback.text && (
                <p className={`profile-feedback ${profileFeedback.type}`}>
                  {profileFeedback.text}
                </p>
              )}
              <button type="submit" className="profile-btn-add" disabled={savingProfile}>
                {savingProfile ? 'Saving...' : 'Save changes'}
              </button>
              <button
                type="button"
                className="profile-text-btn"
                onClick={() => {
                  setEditing(false);
                  setProfileFeedback({ type: '', text: '' });
                }}
              >
                Cancel
              </button>
            </form>
          )}

          <h3>Account settings</h3>

          <details className="profile-details profile-line" name="set">
            <summary>
              Saved addresses<span aria-hidden="true">+</span>
            </summary>
            <div className="profile-in">
              {addressesLoading ? (
                <p className="profile-muted">Loading addresses...</p>
              ) : addresses.length === 0 ? (
                <p className="profile-muted">No saved addresses yet.</p>
              ) : (
                addresses.map((addr) => (
                  <div className="profile-row" key={addr.id}>
                    <span>
                      <b>
                        {addr.label}
                        {addr.is_default ? ' (default)' : ''}
                      </b>
                      <br />
                      {addr.full_name} · {addr.phone}
                      <br />
                      {addr.address_line1}
                      {addr.address_line2 ? `, ${addr.address_line2}` : ''}, {addr.city},{' '}
                      {addr.state} {addr.postal_code}, {addr.country}
                    </span>
                    <div className="profile-addr-actions">
                      {!addr.is_default && (
                        <button
                          type="button"
                          className="profile-text-btn"
                          onClick={() => handleSetDefaultAddress(addr.id)}
                        >
                          Set default
                        </button>
                      )}
                      <button
                        type="button"
                        className="profile-text-btn"
                        onClick={() => openEditAddress(addr)}
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        className="profile-text-btn danger"
                        onClick={() => handleDeleteAddress(addr.id)}
                      >
                        Remove
                      </button>
                    </div>
                  </div>
                ))
              )}

              {addressFeedback.text && (
                <p className={`profile-feedback ${addressFeedback.type}`}>
                  {addressFeedback.text}
                </p>
              )}

              {!addressFormOpen ? (
                <div className="profile-row">
                  <span />
                  <button
                    type="button"
                    className="profile-text-btn"
                    onClick={openAddAddress}
                  >
                    Add address
                  </button>
                </div>
              ) : (
                <form className="profile-form" onSubmit={handleSaveAddress}>
                  <label>
                    Label (e.g. Home, Work)
                    <input
                      value={addressForm.label}
                      onChange={(e) => setAddressForm({ ...addressForm, label: e.target.value })}
                      required
                    />
                  </label>
                  <label>
                    Full name
                    <input
                      value={addressForm.full_name}
                      onChange={(e) =>
                        setAddressForm({ ...addressForm, full_name: e.target.value })
                      }
                      required
                    />
                  </label>
                  <label>
                    Phone
                    <input
                      type="tel"
                      value={addressForm.phone}
                      onChange={(e) => setAddressForm({ ...addressForm, phone: e.target.value })}
                      required
                    />
                  </label>
                  <label>
                    Address line 1
                    <input
                      value={addressForm.address_line1}
                      onChange={(e) =>
                        setAddressForm({ ...addressForm, address_line1: e.target.value })
                      }
                      required
                    />
                  </label>
                  <label>
                    Address line 2 (optional)
                    <input
                      value={addressForm.address_line2}
                      onChange={(e) =>
                        setAddressForm({ ...addressForm, address_line2: e.target.value })
                      }
                    />
                  </label>
                  <label>
                    City
                    <input
                      value={addressForm.city}
                      onChange={(e) => setAddressForm({ ...addressForm, city: e.target.value })}
                      required
                    />
                  </label>
                  <label>
                    State
                    <input
                      value={addressForm.state}
                      onChange={(e) => setAddressForm({ ...addressForm, state: e.target.value })}
                      required
                    />
                  </label>
                  <label>
                    Postal code
                    <input
                      value={addressForm.postal_code}
                      onChange={(e) =>
                        setAddressForm({ ...addressForm, postal_code: e.target.value })
                      }
                      required
                    />
                  </label>
                  <label>
                    Country
                    <input
                      value={addressForm.country}
                      onChange={(e) =>
                        setAddressForm({ ...addressForm, country: e.target.value })
                      }
                      required
                    />
                  </label>
                  <label className="profile-checkbox-row">
                    <input
                      type="checkbox"
                      checked={addressForm.is_default}
                      onChange={(e) =>
                        setAddressForm({ ...addressForm, is_default: e.target.checked })
                      }
                    />
                    Set as default address
                  </label>
                  <button type="submit" className="profile-btn-add" disabled={savingAddress}>
                    {savingAddress
                      ? 'Saving...'
                      : editingAddressId
                      ? 'Save address'
                      : 'Add address'}
                  </button>
                  <button
                    type="button"
                    className="profile-text-btn"
                    onClick={() => {
                      setAddressFormOpen(false);
                      setEditingAddressId(null);
                    }}
                  >
                    Cancel
                  </button>
                </form>
              )}
            </div>
          </details>

          <details className="profile-details profile-line" name="set">
            <summary>
              Payment methods<span aria-hidden="true">+</span>
            </summary>
            <div className="profile-in">
              <div className="profile-row">
                <span>Visa ending 4242, expires 08/28</span>
                <button type="button" className="profile-text-btn">
                  Remove
                </button>
              </div>
              <div className="profile-row">
                <span />
                <button type="button" className="profile-text-btn">
                  Add card
                </button>
              </div>
            </div>
          </details>

          <details className="profile-details profile-line" name="set">
            <summary>
              Manage notifications<span aria-hidden="true">+</span>
            </summary>
            <div className="profile-in">
              <label className="profile-row">
                Order and delivery updates
                <input type="checkbox" defaultChecked />
              </label>
              <label className="profile-row">
                New arrivals
                <input type="checkbox" defaultChecked />
              </label>
              <label className="profile-row">
                Sale alerts
                <input type="checkbox" defaultChecked />
              </label>
              <label className="profile-row">
                Text messages
                <input type="checkbox" />
              </label>
            </div>
          </details>

          <details className="profile-details profile-line" name="set">
            <summary>
              Privacy and security<span aria-hidden="true">+</span>
            </summary>
            <div className="profile-in">
              <div className="profile-row">
                <span>Password</span>
                <button type="button" className="profile-text-btn">
                  Change
                </button>
              </div>
              <div className="profile-row">
                <span>Two-step verification</span>
                <button type="button" className="profile-text-btn">
                  Set up
                </button>
              </div>
              <div className="profile-row">
                <span>Your personal data</span>
                <button type="button" className="profile-text-btn">
                  Download
                </button>
              </div>
              <div className="profile-row">
                <span className="profile-muted">Permanently remove your account</span>
                <button
                  type="button"
                  className="profile-text-btn danger"
                  onClick={() => setShowDeleteConfirm(true)}
                >
                  Delete account
                </button>
              </div>

              {showDeleteConfirm && (
                <div className="profile-confirm">
                  {deleteMessage ? (
                    <p className="profile-muted">{deleteMessage}</p>
                  ) : (
                    <>
                      <p className="profile-muted">
                        This deletes your profile, saved details and order history. It cannot be
                        undone. Type DELETE to confirm.
                      </p>
                      <input
                        aria-label="Type DELETE to confirm"
                        value={deleteWord}
                        onChange={(e) => setDeleteWord(e.target.value)}
                      />
                      <button
                        type="button"
                        className="profile-btn-add red"
                        disabled={deleteWord !== 'DELETE'}
                        onClick={() =>
                          setDeleteMessage(
                            'Demo only: connect this button to your server to delete the account.'
                          )
                        }
                      >
                        Delete my account
                      </button>
                      <button
                        type="button"
                        className="profile-text-btn"
                        onClick={() => {
                          setShowDeleteConfirm(false);
                          setDeleteWord('');
                        }}
                      >
                        Keep my account
                      </button>
                    </>
                  )}
                </div>
              )}
            </div>
          </details>

          <details className="profile-details profile-line" name="set">
            <summary>
              Help and support<span aria-hidden="true">+</span>
            </summary>
            <div className="profile-in">
              <div className="profile-row">
                <span>Frequently asked questions</span>
                <button type="button" className="profile-text-btn">
                  Read
                </button>
              </div>
              <div className="profile-row">
                <span>Returns and delivery</span>
                <button type="button" className="profile-text-btn">
                  View
                </button>
              </div>
              <div className="profile-row">
                <span>Contact us</span>
                <button type="button" className="profile-text-btn">
                  Message
                </button>
              </div>
            </div>
          </details>

          {logoutError && <p className="profile-muted">{logoutError}</p>}

          <button type="button" className="profile-outline profile-out" onClick={handleLogout}>
            Log out
          </button>
        </div>
      </main>
    </>
  );
};

export default Profile;

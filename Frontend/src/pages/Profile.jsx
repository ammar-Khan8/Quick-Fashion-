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

const Profile = () => {
  const { username } = useParams();
  const navigate = useNavigate();

  const [displayName, setDisplayName] = useState(
    username || localStorage.getItem('username') || 'Guest'
  );
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('+44 7700 900123');
  const [loading, setLoading] = useState(true);
  const [logoutError, setLogoutError] = useState('');

  // Edit profile state
  const [editing, setEditing] = useState(false);
  const [editName, setEditName] = useState('');
  const [editEmail, setEditEmail] = useState('');
  const [editPhone, setEditPhone] = useState('');

  // Delete account confirmation state
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [deleteWord, setDeleteWord] = useState('');
  const [deleteMessage, setDeleteMessage] = useState('');

  useEffect(() => {
    const token = localStorage.getItem('token');
    if (!token) {
      setLoading(false);
      navigate('/login');
      return;
    }

    (async () => {
      try {
        let res = await fetch(`${API_URL}/api/auth/profile`, {
          headers: { Authorization: `Bearer ${token}` },
        });

        if (res.status === 401) {
          const newAccessToken = await tryRefreshAccessToken();

          if (!newAccessToken) {
            localStorage.removeItem('token');
            localStorage.removeItem('username');
            window.dispatchEvent(new Event('authChange'));
            setDisplayName('Guest');
            setLoading(false);
            return;
          }

          localStorage.setItem('token', newAccessToken);
          res = await fetch(`${API_URL}/api/auth/profile`, {
            headers: { Authorization: `Bearer ${newAccessToken}` },
          });
        }

        if (!res.ok) {
          localStorage.removeItem('token');
          localStorage.removeItem('username');
          window.dispatchEvent(new Event('authChange'));
          setDisplayName('Guest');
          setLoading(false);
          return;
        }

        const data = await res.json();
        const name = data?.user?.name || localStorage.getItem('username') || 'Guest';
        setDisplayName(name);
        if (data?.user?.email) {
          setEmail(data.user.email);
        }
        localStorage.setItem('username', name);
      } catch (err) {
        console.error('Profile fetch error', err);
        localStorage.removeItem('token');
        localStorage.removeItem('username');
        window.dispatchEvent(new Event('authChange'));
      } finally {
        setLoading(false);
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
    setEditEmail(email);
    setEditPhone(phone);
    setEditing(true);
  };

  const handleSaveProfile = (e) => {
    e.preventDefault();
    const trimmedName = editName.trim();
    if (trimmedName) {
      setDisplayName(trimmedName);
      localStorage.setItem('username', trimmedName);
      window.dispatchEvent(new Event('authChange'));
    }
    setEmail(editEmail.trim());
    setPhone(editPhone.trim());
    setEditing(false);
  };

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
              <p className="profile-muted">{phone}</p>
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
                Email
                <input
                  type="email"
                  value={editEmail}
                  onChange={(e) => setEditEmail(e.target.value)}
                  required
                />
              </label>
              <label>
                Phone
                <input
                  type="tel"
                  value={editPhone}
                  onChange={(e) => setEditPhone(e.target.value)}
                  required
                />
              </label>
              <button type="submit" className="profile-btn-add">
                Save changes
              </button>
              <button
                type="button"
                className="profile-text-btn"
                onClick={() => setEditing(false)}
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
              <div className="profile-row">
                <span>
                  <b>Home (default)</b>
                  <br />
                  12 Alder Street, London E1 6AN
                </span>
                <button type="button" className="profile-text-btn">
                  Edit
                </button>
              </div>
              <div className="profile-row">
                <span>
                  <b>Work</b>
                  <br />
                  40 Mercer Row, London EC2V 8AA
                </span>
                <button type="button" className="profile-text-btn">
                  Edit
                </button>
              </div>
              <div className="profile-row">
                <span />
                <button type="button" className="profile-text-btn">
                  Add address
                </button>
              </div>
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

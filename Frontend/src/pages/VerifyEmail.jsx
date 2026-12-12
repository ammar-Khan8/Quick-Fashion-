import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { API_URL } from '../config/api';

export default function VerifyEmail() {
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token');
  const [status, setStatus] = useState('loading');
  const [message, setMessage] = useState('Verifying your email address...');

  useEffect(() => {
    if (!token) {
      setStatus('error');
      setMessage('Missing verification token.');
      return;
    }

    let cancelled = false;

    fetch(`${API_URL}/api/auth/verify-email?token=${encodeURIComponent(token)}`)
      .then(async (res) => {
        const data = await res.json();
        if (cancelled) return;
        if (!res.ok) {
          setStatus('error');
          setMessage(data.error || 'Verification failed. The link may be invalid or expired.');
        } else {
          setStatus('success');
          setMessage(data.message || 'Email verified successfully! You can now sign in.');
        }
      })
      .catch(() => {
        if (!cancelled) {
          setStatus('error');
          setMessage('Unable to reach the server. Please try again later.');
        }
      });

    return () => {
      cancelled = true;
    };
  }, [token]);

  return (
    <div style={{ maxWidth: '480px', margin: '80px auto', padding: '32px', textAlign: 'center' }}>
      <h1 style={{ marginBottom: '16px', fontSize: '1.75rem' }}>
        {status === 'loading' && 'Verifying Email...'}
        {status === 'success' && 'Email Verified'}
        {status === 'error' && 'Verification Failed'}
      </h1>
      <p style={{ marginBottom: '24px', color: status === 'error' ? '#b71c1c' : '#333', lineHeight: 1.5 }}>
        {message}
      </p>
      {status !== 'loading' && (
        <Link
          to="/login"
          style={{
            display: 'inline-block',
            padding: '12px 28px',
            backgroundColor: '#111',
            color: '#fff',
            textDecoration: 'none',
            borderRadius: '4px',
          }}
        >
          Go to Sign In
        </Link>
      )}
    </div>
  );
}

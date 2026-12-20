import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { ArrowRight, Eye, EyeOff, LockKeyhole, Mail } from 'lucide-react';
import AuthLayout from '../layouts/AuthLayout';
import PrimaryButton from '../components/PrimaryButton';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { getApiErrorMessage } from '../utils/apiError';

export default function LoginPage() {
  const [form, setForm] = useState({ email: '', password: '' });
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const { signIn, sessionExpired } = useAuth();
  const { notify } = useToast();
  const navigate = useNavigate();
  const location = useLocation();

  async function handleSubmit(event) {
    event.preventDefault();
    setError('');
    setLoading(true);
    try {
      await signIn(form);
      notify('Welcome back.');
      navigate(location.state?.from?.pathname || '/', { replace: true });
    } catch (requestError) {
      setError(getApiErrorMessage(requestError, 'Email or password is incorrect.'));
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthLayout
      caption="WELCOME BACK"
      title="Sign in to HookGuard"
      footer={<>New to HookGuard? <Link to="/register">Create an account <ArrowRight size={14} /></Link></>}
    >
      {sessionExpired && (
        <div className="inline-alert" role="alert">
          Your session expired. Sign in again to continue.
        </div>
      )}
      {new URLSearchParams(location.search).get('created') === '1' && (
        <div className="inline-alert inline-alert-success" role="status">
          Account created. Sign in to open your workspace.
        </div>
      )}
      {error && <div className="inline-alert" role="alert">{error}</div>}
      <form className="auth-form" onSubmit={handleSubmit}>
        <label className="form-field">
          <span>Email address</span>
          <div className="input-with-icon">
            <Mail size={17} />
            <input
              autoComplete="email"
              type="email"
              required
              value={form.email}
              onChange={(event) => setForm({ ...form, email: event.target.value })}
              placeholder="you@company.com"
            />
          </div>
        </label>
        <label className="form-field">
          <span>Password</span>
          <div className="input-with-icon">
            <LockKeyhole size={17} />
            <input
              autoComplete="current-password"
              type={showPassword ? 'text' : 'password'}
              required
              value={form.password}
              onChange={(event) => setForm({ ...form, password: event.target.value })}
              placeholder="Enter your password"
            />
            <button
              type="button"
              className="password-toggle"
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              onClick={() => setShowPassword((visible) => !visible)}
            >
              {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
            </button>
          </div>
        </label>
        <PrimaryButton type="submit" className="auth-submit" loading={loading}>
          Sign in <ArrowRight size={17} />
        </PrimaryButton>
      </form>
      <p className="auth-security"><LockKeyhole size={14} /> Your connection is protected with secure authentication.</p>
    </AuthLayout>
  );
}

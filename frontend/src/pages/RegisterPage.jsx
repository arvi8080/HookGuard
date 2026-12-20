import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, LockKeyhole, Mail, UserRound } from 'lucide-react';
import AuthLayout from '../layouts/AuthLayout';
import PrimaryButton from '../components/PrimaryButton';
import { useToast } from '../context/ToastContext';
import { register } from '../services/authService';
import { getApiErrorMessage } from '../utils/apiError';

export default function RegisterPage() {
  const [form, setForm] = useState({ name: '', email: '', password: '' });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const navigate = useNavigate();
  const { notify } = useToast();

  async function handleSubmit(event) {
    event.preventDefault();
    setError('');
    if (new TextEncoder().encode(form.password).length > 72) {
      setError('Password must be 72 UTF-8 bytes or fewer.');
      return;
    }
    setLoading(true);
    try {
      await register(form);
      notify('Your account is ready. Sign in to continue.');
      navigate('/login?created=1', { replace: true });
    } catch (requestError) {
      setError(getApiErrorMessage(requestError));
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthLayout
      caption="GET STARTED"
      title="Create your account"
      footer={<>Already have an account? <Link to="/login">Sign in <ArrowRight size={14} /></Link></>}
    >
      {error && <div className="inline-alert" role="alert">{error}</div>}
      <form className="auth-form" onSubmit={handleSubmit}>
        <label className="form-field">
          <span>Your name</span>
          <div className="input-with-icon">
            <UserRound size={17} />
            <input
              autoComplete="name"
              type="text"
              required
              maxLength={100}
              value={form.name}
              onChange={(event) => setForm({ ...form, name: event.target.value })}
              placeholder="Alex Morgan"
            />
          </div>
        </label>
        <label className="form-field">
          <span>Work email</span>
          <div className="input-with-icon">
            <Mail size={17} />
            <input
              autoComplete="email"
              type="email"
              required
              maxLength={254}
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
              autoComplete="new-password"
              type="password"
              minLength={8}
              maxLength={72}
              required
              value={form.password}
              onChange={(event) => setForm({ ...form, password: event.target.value })}
              placeholder="At least 8 characters"
            />
          </div>
          <small className="field-hint">Use at least 8 characters and no more than 72 UTF-8 bytes.</small>
        </label>
        <PrimaryButton type="submit" className="auth-submit" loading={loading}>
          Create account <ArrowRight size={17} />
        </PrimaryButton>
      </form>
      <p className="auth-security"><LockKeyhole size={14} /> Your credentials are protected with secure authentication.</p>
    </AuthLayout>
  );
}

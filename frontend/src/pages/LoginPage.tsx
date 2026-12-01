import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ShieldCheck } from 'lucide-react';
import { useAuth } from '../AuthContext';
import { Button, Input } from '../components/ui';

const DEMO_USERS = [
  { label: 'Contractor · RoadCo', email: 'contractor1@roadco.in', pass: 'Road@123' },
  { label: 'Contractor · BuildFast', email: 'contractor2@buildfast.in', pass: 'Build@123' },
  { label: 'Officer L1 · PKG1', email: 'l1a@rodic.in', pass: 'Officer@123' },
  { label: 'Officer L2 · Project Dir', email: 'l2@rodic.in', pass: 'Officer@123' },
  { label: 'Officer L3 · Chief Eng', email: 'l3@rodic.in', pass: 'Officer@123' },
  { label: 'Administrator', email: 'admin@rodic.in', pass: 'Admin@123' },
];

export const LoginPage: React.FC = () => {
  const { login, clockState } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState('contractor1@roadco.in');
  const [password, setPassword] = useState('Road@123');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await login(email, password);
      navigate('/dashboard');
    } catch (err: any) {
      setError(err.message || 'Sign in failed. Check email and password.');
    } finally {
      setLoading(false);
    }
  };

  const autofill = (u: (typeof DEMO_USERS)[0]) => {
    setEmail(u.email);
    setPassword(u.pass);
    setError('');
  };

  const showDemoChips =
    import.meta.env.DEV ||
    clockState?.test_clock_enabled === true ||
    import.meta.env.VITE_DEMO_LOGIN_SHORTCUTS === 'true';

  return (
    <div className="min-h-screen grid md:grid-cols-2 bg-[var(--color-road)]">
      {/* Left: Asphalt highway panel */}
      <div className="bg-[var(--color-asphalt)] text-white p-8 md:p-12 flex flex-col justify-between relative overflow-hidden">
        <div className="relative z-10 space-y-6 max-w-md">
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-[var(--radius-control)] bg-[var(--color-sign-green)] text-white text-xs font-medium">
            <ShieldCheck className="w-4 h-4" /> NH-66 Highway corridor
          </div>

          <div className="space-y-3">
            <h1 className="font-display text-[36px] md:text-[40px] font-bold leading-tight text-white">
              Contractor grievance redressal
            </h1>
            <p className="text-base text-white/75 leading-relaxed">
              Track unpaid bills, RFIs, drawings, and site hindrances against Indian working-day SLAs with automatic escalation.
            </p>
          </div>
        </div>

        {/* Highway Road Motif */}
        <div className="relative z-10 my-10 space-y-3">
          <div className="h-12 bg-[#1A1F23] border-y border-white/15 rounded-[var(--radius-control)] flex items-center px-4 relative overflow-hidden">
            <div className="w-full h-[3px] highway-lane-dashes opacity-80" />
            <div className="absolute left-6 w-3 h-3 rounded-full bg-[var(--color-sign-green)] border-2 border-white" />
            <div className="absolute left-1/2 -translate-x-1/2 w-3.5 h-3.5 rounded-full bg-[var(--color-lane-yellow)] border-2 border-[var(--color-asphalt)]" />
            <div className="absolute right-6 w-3 h-3 rounded-full bg-white/40 border border-white/70" />
          </div>
          <div className="flex justify-between text-xs text-white/60 tabular-nums px-2">
            <span>L1 · Package engineer (7d)</span>
            <span>L2 · Project director (5d)</span>
            <span>L3 · Chief engineer (5d)</span>
          </div>
        </div>

        <div className="relative z-10 text-xs text-white/55">
          All timestamps stored in UTC and evaluated in IST (Asia/Kolkata).
        </div>
      </div>

      {/* Right: Clean sign-in form */}
      <div className="flex items-center justify-center p-6 md:p-12 bg-[var(--color-paper)]">
        <div className="w-full max-w-md space-y-6">
          <div>
            <h2 className="font-display text-[28px] font-bold text-[var(--color-asphalt)]">Sign in</h2>
            <p className="text-sm text-[var(--color-muted)] mt-1">
              Use your portal email and password to continue.
            </p>
          </div>

          {error && (
            <div
              role="alert"
              className="p-3.5 rounded-[var(--radius-control)] bg-[var(--color-signal-red-soft)] border border-[#E9B5B2] text-sm text-[var(--color-signal-red)]"
            >
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <Input
              label="Email address"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />

            <Input
              label="Password"
              type="password"
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />

            <Button type="submit" variant="primary" size="lg" loading={loading} className="w-full">
              Sign in to portal
            </Button>
          </form>

          {showDemoChips && (
            <div className="pt-5 border-t border-[var(--color-border)] space-y-2.5">
              <div className="text-xs font-medium text-[var(--color-muted)]">
                Development mode · Click a role to autofill credentials
              </div>
              <div className="flex flex-wrap gap-2">
                {DEMO_USERS.map((u) => (
                  <button
                    key={u.email}
                    type="button"
                    onClick={() => autofill(u)}
                    className={`px-2.5 py-1.5 rounded-[var(--radius-control)] text-xs font-medium border transition-colors ${
                      email === u.email
                        ? 'bg-[var(--color-sign-green-soft)] border-[var(--color-sign-green)] text-[var(--color-sign-green)]'
                        : 'bg-[var(--color-road)] border-[var(--color-border)] text-[var(--color-asphalt)] hover:bg-[#E7EBEE]'
                    }`}
                  >
                    {u.label}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

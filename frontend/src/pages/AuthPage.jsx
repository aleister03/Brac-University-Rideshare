import { useState } from 'react';
import api from '../api/axios';
import { useAuth } from '../context/AuthContext';

export default function AuthPage() {
  const [tab, setTab] = useState('login');
  const [loginRole, setLoginRole] = useState('student');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [loading, setLoading] = useState(false);
  const { login } = useAuth();
  const [step, setStep] = useState(null); // second factor: { pendingToken, setup }
  const [code, setCode] = useState('');

  const handleOtp = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const { data } = await api.post('/auth/verify-otp', { pendingToken: step.pendingToken, code });
      if (data.user) return login(data.user);
      setStep(null);
      setTab('login');
      setSuccess(data.message);
    } catch (err) {
      setError(err.response?.data?.message || err.message);
      if (err.response?.status !== 400) setStep(null); // expired: start again
    } finally {
      setCode('');
      setLoading(false);
    }
  };

  const handleLogin = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    const fd = new FormData(e.target);
    try {
      const { data } = await api.post('/auth/login', {
        email: fd.get('email'),
        password: fd.get('password'),
        userType: loginRole,
      });
      setSuccess('');
      setStep(data);
    } catch (err) {
      setError(err.response?.data?.message || err.message || 'Login failed. Please check credentials.');
    } finally {
      setLoading(false);
    }
  };

  const handleRegister = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    setLoading(true);
    const fd = new FormData(e.target);
    try {
      const { data } = await api.post('/auth/register', {
        name: fd.get('name'),
        email: fd.get('email'),
        phone: fd.get('phone'),
        password: fd.get('password'),
        studentId: fd.get('student_id'),
        role: fd.get('role'),
      });
      setStep(data);
    } catch (err) {
      setError(err.response?.data?.message || err.message || 'Registration failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex bg-gradient-to-br from-slate-950 via-slate-900 to-indigo-950 text-white selection:bg-indigo-500 selection:text-white">
      {/* Left Panel: Brand Showcase with Cinematic Background */}
      <div
        className="hidden lg:flex flex-1 flex-col justify-between p-16 relative overflow-hidden bg-cover bg-center"
        style={{
          backgroundImage:
            "linear-gradient(to right, rgba(2, 6, 23, 0.94), rgba(15, 23, 42, 0.78)), url('/campus_hero.jpg')",
        }}
      >
        {/* Glow ambient background elements */}
        <div className="absolute -top-24 -left-24 w-96 h-96 bg-indigo-600/20 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute bottom-0 right-0 w-96 h-96 bg-purple-600/20 rounded-full blur-3xl pointer-events-none" />

        {/* Brand Header */}
        <div className="relative z-10 flex items-center gap-4">
          <img
            src="/bracu_logo.png"
            alt="BRAC University Rideshare"
            className="w-14 h-14 rounded-2xl object-cover ring-2 ring-indigo-400/40 shadow-2xl shadow-indigo-500/30"
          />
          <div>
            <div className="font-heading font-black text-xl tracking-tight text-white">BRAC University</div>
            <div className="text-xs uppercase tracking-widest text-indigo-400 font-bold">Campus Rideshare Network</div>
          </div>
        </div>

        {/* Hero Pitch */}
        <div className="relative z-10 max-w-lg my-auto">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-indigo-500/20 border border-indigo-400/30 text-indigo-300 text-xs font-bold mb-6 backdrop-blur-md">
            <span>🎓</span> Verified BRACU Students Only (@g.bracu.ac.bd)
          </div>
          <h1 className="text-5xl font-black leading-tight tracking-tight font-heading mb-6 text-white">
            Dhaka traffic solved. <br />
            <span className="bg-gradient-to-r from-indigo-400 via-purple-300 to-pink-400 bg-clip-text text-transparent">
              Every campus commute,
            </span>{' '}
            simplified.
          </h1>
          <p className="text-slate-300 text-base leading-relaxed mb-8">
            Commute effortlessly between Merul Badda, Mohakhali, Banani, Mirpur, Dhanmondi, and Uttara with verified fellow students.
          </p>

          {/* Vehicle previews */}
          <div className="grid grid-cols-2 gap-4">
            <div className="p-4 rounded-3xl bg-slate-900/70 border border-white/10 backdrop-blur-xl flex items-center gap-3.5 shadow-lg">
              <img
                src="/bike_vehicle.jpg"
                alt="Campus Bike"
                className="w-16 h-12 rounded-xl object-cover ring-1 ring-white/20 shrink-0"
              />
              <div>
                <div className="font-bold text-sm text-white">Campus Bike</div>
                <div className="text-[11px] text-slate-400">Fast solo ride · ৳ 25 base</div>
              </div>
            </div>

            <div className="p-4 rounded-3xl bg-slate-900/70 border border-white/10 backdrop-blur-xl flex items-center gap-3.5 shadow-lg">
              <img
                src="/car_vehicle.jpg"
                alt="Student Carpool"
                className="w-16 h-12 rounded-xl object-cover ring-1 ring-white/20 shrink-0"
              />
              <div>
                <div className="font-bold text-sm text-white">Student Carpool</div>
                <div className="text-[11px] text-slate-400">AC comfort · 1-4 seats</div>
              </div>
            </div>
          </div>
        </div>

        {/* Footer info */}
        <div className="relative z-10 flex items-center justify-between text-xs text-slate-400 pt-6 border-t border-white/10">
          <span>BRAC University • Merul Badda, Dhaka</span>
          <span>100% Student Verified Platform</span>
        </div>
      </div>

      {/* Right Panel: Interactive Form */}
      <div className="flex-1 flex items-center justify-center p-6 sm:p-12 relative z-10">
        <div className="w-full max-w-md">
          {/* Mobile Brand Header */}
          <div className="lg:hidden flex flex-col items-center text-center mb-6">
            <img
              src="/bracu_logo.png"
              alt="BRAC University Rideshare"
              className="w-16 h-16 rounded-2xl object-cover ring-2 ring-indigo-400/40 shadow-xl mb-3"
            />
            <h2 className="text-xl font-black font-heading">BRACU Rideshare</h2>
            <p className="text-xs text-slate-400">Student Campus Mobility Platform</p>
          </div>

          {/* Main Card */}
          <div className="bg-slate-900/80 backdrop-blur-2xl rounded-3xl shadow-2xl border border-white/15 overflow-hidden p-6 sm:p-7">
            {/* Tabs */}
            <div className="flex p-1.5 bg-black/40 rounded-2xl gap-1 mb-6 border border-white/10">
              <button
                onClick={() => {
                  setTab('login');
                  setError('');
                  setSuccess('');
                }}
                className={`flex-1 py-2.5 rounded-xl text-sm font-bold transition-all cursor-pointer ${
                  tab === 'login' ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-600/30' : 'text-slate-400 hover:text-white'
                }`}
              >
                Sign In
              </button>
              <button
                onClick={() => {
                  setTab('register');
                  setError('');
                  setSuccess('');
                }}
                className={`flex-1 py-2.5 rounded-xl text-sm font-bold transition-all cursor-pointer ${
                  tab === 'register' ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-600/30' : 'text-slate-400 hover:text-white'
                }`}
              >
                Create Account
              </button>
            </div>

            {error && (
              <div className="mb-4 p-3.5 bg-rose-500/20 border border-rose-500/40 text-rose-200 rounded-2xl text-xs font-semibold flex items-center gap-2">
                <span>⚠️</span>
                <span>{error}</span>
              </div>
            )}

            {success && (
              <div className="mb-4 p-3.5 bg-emerald-500/20 border border-emerald-500/40 text-emerald-200 rounded-2xl text-xs font-semibold flex items-center gap-2">
                <span>✅</span>
                <span>{success}</span>
              </div>
            )}

            {/* Second factor */}
            {step && (
              <form onSubmit={handleOtp} className="space-y-4 text-center">
                {step.setup && (
                  <>
                    <p className="text-sm text-slate-300">Scan this with Google Authenticator or a similar app.</p>
                    <img src={step.setup.qr} alt="Authenticator setup QR code" className="mx-auto rounded-xl" />
                    <p className="text-xs text-slate-400 break-all">Or enter this key: {step.setup.secret}</p>
                  </>
                )}
                <input
                  value={code}
                  onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={6}
                  required
                  autoFocus
                  placeholder="6-digit code"
                  className="w-full px-4 py-3 rounded-xl bg-slate-800 border border-white/15 text-center text-xl tracking-widest"
                />
                <button disabled={loading || code.length !== 6} className="w-full py-3 rounded-xl bg-indigo-600 font-bold disabled:opacity-50">
                  {loading ? 'Checking...' : 'Verify'}
                </button>
                <button type="button" onClick={() => setStep(null)} className="text-xs text-slate-400 underline">Back to sign in</button>
              </form>
            )}

            {/* Login Tab */}
            {!step && tab === 'login' && (
              <form onSubmit={handleLogin} className="space-y-4">
                {/* Role Switcher (Student vs Admin) */}
                <div className="flex gap-2 p-1 bg-black/30 rounded-xl border border-white/5">
                  {[
                    { val: 'student', label: '🎓 Student' },
                    { val: 'admin', label: '🛡️ Admin' },
                  ].map((r) => (
                    <button
                      key={r.val}
                      type="button"
                      onClick={() => setLoginRole(r.val)}
                      className={`flex-1 py-2 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                        loginRole === r.val
                          ? 'bg-white/20 text-white shadow'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      {r.label}
                    </button>
                  ))}
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-300 mb-1.5 uppercase tracking-wider">
                    Email Address
                  </label>
                  <input
                    name="email"
                    type="email"
                    required
                    placeholder={loginRole === 'student' ? 'you@g.bracu.ac.bd' : 'admin@gmail.com'}
                    className="w-full px-4 py-3 bg-slate-800/90 border border-white/15 rounded-xl text-white placeholder-slate-500 text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent transition-all"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-300 mb-1.5 uppercase tracking-wider">
                    Password
                  </label>
                  <input
                    name="password"
                    type="password"
                    required
                    placeholder="••••••••"
                    className="w-full px-4 py-3 bg-slate-800/90 border border-white/15 rounded-xl text-white placeholder-slate-500 text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent transition-all"
                  />
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-3.5 bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-700 hover:to-purple-700 text-white rounded-xl font-bold text-sm transition-all shadow-lg shadow-indigo-500/30 disabled:opacity-50 cursor-pointer"
                >
                  {loading ? 'Signing in...' : 'Sign In →'}
                </button>

                <p className="text-center text-slate-400 text-xs pt-2">
                  New to BRACU Rideshare?{' '}
                  <button
                    type="button"
                    onClick={() => setTab('register')}
                    className="text-indigo-400 hover:text-indigo-300 font-bold underline cursor-pointer"
                  >
                    Register here
                  </button>
                </p>
              </form>
            )}

            {/* Register Tab */}
            {!step && tab === 'register' && (
              <form onSubmit={handleRegister} className="space-y-3.5">
                <fieldset>
                  <legend className="text-xs font-bold text-slate-300 mb-1.5">I am registering as a</legend>
                  <div className="grid grid-cols-2 gap-2">
                    {[['rider', '🏍️ Rider'], ['passenger', '🧍 Passenger']].map(([value, label]) => (
                      <label key={value} className="flex items-center gap-2 px-3 py-2.5 rounded-xl border border-white/15 text-sm font-bold cursor-pointer has-[:checked]:bg-indigo-600 has-[:checked]:border-indigo-500">
                        <input type="radio" name="role" value={value} required /> {label}
                      </label>
                    ))}
                  </div>
                </fieldset>
                <div className="p-3 bg-indigo-500/15 border border-indigo-400/30 rounded-xl text-indigo-300 text-xs font-medium">
                  🔒 Requires your official <span className="font-bold text-white">@g.bracu.ac.bd</span> student email
                </div>

                <div>
                  <input
                    name="name"
                    type="text"
                    required
                    placeholder="Full Name (e.g. Tanvir Ahmed)"
                    className="w-full px-4 py-3 bg-slate-800/90 border border-white/15 rounded-xl text-white placeholder-slate-500 text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>

                <div>
                  <input
                    name="student_id"
                    type="text"
                    required
                    placeholder="Student ID (e.g. 21101234)"
                    className="w-full px-4 py-3 bg-slate-800/90 border border-white/15 rounded-xl text-white placeholder-slate-500 text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>

                <div>
                  <input
                    name="email"
                    type="email"
                    required
                    placeholder="student.name@g.bracu.ac.bd"
                    className="w-full px-4 py-3 bg-slate-800/90 border border-white/15 rounded-xl text-white placeholder-slate-500 text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>

                <div>
                  <input
                    name="phone"
                    type="tel"
                    required
                    placeholder="Phone (01XXXXXXXXX)"
                    className="w-full px-4 py-3 bg-slate-800/90 border border-white/15 rounded-xl text-white placeholder-slate-500 text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>

                <div>
                  <input
                    name="password"
                    type="password"
                    required
                    placeholder="Create a Password"
                    className="w-full px-4 py-3 bg-slate-800/90 border border-white/15 rounded-xl text-white placeholder-slate-500 text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-3.5 bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-700 hover:to-purple-700 text-white rounded-xl font-bold text-sm transition-all shadow-lg shadow-indigo-500/30 disabled:opacity-50 cursor-pointer"
                >
                  {loading ? 'Creating Account...' : 'Register as Student →'}
                </button>

                <p className="text-center text-slate-400 text-xs pt-1">
                  Already have an account?{' '}
                  <button
                    type="button"
                    onClick={() => setTab('login')}
                    className="text-indigo-400 hover:text-indigo-300 font-bold underline cursor-pointer"
                  >
                    Sign in
                  </button>
                </p>
              </form>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

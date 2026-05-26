import React, { useState } from 'react';
import { useAuth } from './context/AuthContext';
import { useCanvas } from './context/CanvasContext';
import Dashboard from './components/Dashboard';
import Editor from './components/Editor';
import { LogIn, UserPlus, Layers, Cloud, Users, ShieldCheck } from 'lucide-react';

function AuthPage() {
  const { login, register, error, setError } = useAuth();
  const [isRegister, setIsRegister] = useState(false);
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      if (isRegister) {
        await register(username, email, password, fullName);
      } else {
        await login(email, password);
      }
    } catch (err) {
      console.error('[AuthPage] Submit error:', err);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex-center" style={{ minHeight: '100vh', padding: '20px', background: 'radial-gradient(circle at 10% 20%, #0d0f19 0%, #05060a 100%)' }}>
      
      {/* Visual background shapes */}
      <div style={{ position: 'absolute', top: '10%', left: '15%', width: '350px', height: '350px', background: 'radial-gradient(circle, rgba(99, 102, 241, 0.08) 0%, transparent 70%)', pointerEvents: 'none' }} />
      <div style={{ position: 'absolute', bottom: '15%', right: '10%', width: '400px', height: '400px', background: 'radial-gradient(circle, rgba(20, 184, 166, 0.06) 0%, transparent 70%)', pointerEvents: 'none' }} />

      <div style={{ display: 'flex', width: '100%', maxWidth: '980px', borderRadius: 'var(--radius-lg)', overflow: 'hidden', boxShadow: 'var(--shadow-lg)', border: '1px solid rgba(255, 255, 255, 0.04)' }}>
        
        {/* Left Side: Brand presentation */}
        <div className="glass-panel" style={{ flex: '1', display: 'flex', flexDirection: 'column', justifyContent: 'center', padding: '48px', borderRight: '1px solid rgba(255, 255, 255, 0.04)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '40px' }}>
            <div className="flex-center" style={{ width: '40px', height: '40px', background: 'linear-gradient(135deg, #6366f1, #3b82f6)', borderRadius: '10px', boxShadow: '0 4px 12px rgba(99, 102, 241, 0.3)' }}>
              <Layers size={22} color="white" />
            </div>
            <span style={{ fontFamily: 'var(--font-display)', fontSize: '24px', fontWeight: '700', letterSpacing: '-0.5px' }}>
              VOID <span style={{ color: 'hsl(var(--accent-purple))', fontSize: '14px', fontWeight: '500', verticalAlign: 'super' }}>CAD</span>
            </span>
          </div>

          <h2 style={{ fontSize: '32px', fontWeight: '600', fontFamily: 'var(--font-display)', marginBottom: '16px', lineHeight: '1.2' }}>
            Cloud-based AI Fashion CAD Workspace
          </h2>
          <p style={{ color: 'hsl(var(--text-secondary))', fontSize: '15px', lineHeight: '1.6', marginBottom: '32px' }}>
            Design precision vectors, manage clothing tech packs, and generate smart fabric swatches concurrently with team members in real-time.
          </p>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
              <div className="flex-center" style={{ width: '36px', height: '36px', background: 'rgba(255,255,255,0.03)', borderRadius: '8px', border: '1px solid rgba(255, 255, 255, 0.05)' }}>
                <Cloud size={16} color="#6366f1" />
              </div>
              <div>
                <h4 style={{ fontSize: '14px', fontWeight: '500' }}>Account-Based Storage</h4>
                <p style={{ fontSize: '12px', color: 'hsl(var(--text-muted))' }}>Every project is saved securely in MongoDB and cached offline.</p>
              </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
              <div className="flex-center" style={{ width: '36px', height: '36px', background: 'rgba(255,255,255,0.03)', borderRadius: '8px', border: '1px solid rgba(255, 255, 255, 0.05)' }}>
                <Users size={16} color="#14b8a6" />
              </div>
              <div>
                <h4 style={{ fontSize: '14px', fontWeight: '500' }}>Multiplayer Live Collaboration</h4>
                <p style={{ fontSize: '12px', color: 'hsl(var(--text-muted))' }}>Edit layers, drop comment pins, and see active teammate cursors.</p>
              </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
              <div className="flex-center" style={{ width: '36px', height: '36px', background: 'rgba(255,255,255,0.03)', borderRadius: '8px', border: '1px solid rgba(255, 255, 255, 0.05)' }}>
                <ShieldCheck size={16} color="#fda4af" />
              </div>
              <div>
                <h4 style={{ fontSize: '14px', fontWeight: '500' }}>Robust Version Control</h4>
                <p style={{ fontSize: '12px', color: 'hsl(var(--text-muted))' }}>Revert changes, compare timelines, and name key snapshots.</p>
              </div>
            </div>
          </div>
        </div>

        {/* Right Side: Auth Inputs form */}
        <div style={{ flex: '1', background: 'hsl(var(--bg-surface))', padding: '48px', display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
          <div style={{ marginBottom: '28px' }}>
            <h3 style={{ fontSize: '22px', fontWeight: '600', fontFamily: 'var(--font-display)', marginBottom: '6px' }}>
              {isRegister ? 'Create your account' : 'Welcome back'}
            </h3>
            <p style={{ color: 'hsl(var(--text-secondary))', fontSize: '14px' }}>
              {isRegister ? 'Join VOID and start designing clothing' : 'Sign in to access your secure fashion cloud'}
            </p>
          </div>

          {error && (
            <div style={{ background: 'rgba(244, 63, 94, 0.1)', border: '1px solid rgba(244, 63, 94, 0.25)', color: '#ff6b84', padding: '12px 14px', borderRadius: 'var(--radius-md)', fontSize: '13px', marginBottom: '20px' }}>
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            {isRegister && (
              <>
                <div className="form-group">
                  <label className="form-label">Full Name</label>
                  <input type="text" className="form-input" placeholder="e.g. John Doe" value={fullName} onChange={e => setFullName(e.target.value)} required />
                </div>
                <div className="form-group">
                  <label className="form-label">Username</label>
                  <input type="text" className="form-input" placeholder="e.g. johndoe" value={username} onChange={e => setUsername(e.target.value)} required />
                </div>
              </>
            )}

            <div className="form-group">
              <label className="form-label">Email Address</label>
              <input type="email" className="form-input" placeholder="name@domain.com" value={email} onChange={e => setEmail(e.target.value)} required />
            </div>

            <div className="form-group">
              <label className="form-label">Password</label>
              <input type="password" className="form-input" placeholder="••••••••" value={password} onChange={e => setPassword(e.target.value)} required />
            </div>

            <button type="submit" className="btn btn-primary" style={{ width: '100%', padding: '12px', marginTop: '8px' }} disabled={loading}>
              {loading ? (
                <div style={{ width: '20px', height: '20px', border: '2px solid white', borderTopColor: 'transparent', borderRadius: '50%', animation: 'spin 0.6s linear infinite' }} />
              ) : isRegister ? (
                <>
                  <UserPlus size={16} />
                  <span>Create Account</span>
                </>
              ) : (
                <>
                  <LogIn size={16} />
                  <span>Sign In</span>
                </>
              )}
            </button>
          </form>

          <div style={{ textAlign: 'center', marginTop: '24px', fontSize: '13px', color: 'hsl(var(--text-secondary))' }}>
            {isRegister ? 'Already have an account?' : 'New to VOID CAD?'} {' '}
            <button onClick={() => { setIsRegister(!isRegister); setError(null); }} style={{ background: 'none', border: 'none', color: 'hsl(var(--accent-purple))', fontWeight: '500', cursor: 'pointer', outline: 'none' }}>
              {isRegister ? 'Sign In' : 'Create Account'}
            </button>
          </div>
        </div>

      </div>
    </div>
  );
}

class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, errorInfo) {
    console.error("ErrorBoundary caught an error", error, errorInfo);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div style={{ padding: '40px', background: '#090a0f', color: '#ff5272', fontFamily: 'sans-serif', minHeight: '100vh', display: 'flex', flexDirection: 'column', gap: '20px', justifyContent: 'center', alignItems: 'center' }}>
          <div style={{ background: '#121520', border: '1px solid rgba(255,255,255,0.05)', padding: '32px', borderRadius: '16px', maxWidth: '800px', width: '100%', boxShadow: '0 16px 48px rgba(0,0,0,0.5)' }}>
            <h2 style={{ fontSize: '20px', fontWeight: '600', marginBottom: '16px', color: '#ff5272', display: 'flex', alignItems: 'center', gap: '10px' }}>
              ⚠️ Visual Workspace Rendering Error
            </h2>
            <p style={{ fontSize: '14px', color: '#b0b4c8', marginBottom: '16px', lineHeight: '1.5' }}>
              An exception occurred during React DOM rendering. Copy the error traceback below and paste it in the chat, and I will resolve it immediately:
            </p>
            <pre style={{ background: '#06070a', padding: '16px', borderRadius: '8px', color: '#f5f5f5', overflowX: 'auto', fontSize: '13px', border: '1px solid rgba(255,255,255,0.03)', fontFamily: 'monospace', whiteSpace: 'pre-wrap', wordBreak: 'break-all' }}>
              {this.state.error?.toString()}
            </pre>
            <pre style={{ background: '#06070a', padding: '16px', borderRadius: '8px', color: '#6e7285', overflowX: 'auto', fontSize: '11px', border: '1px solid rgba(255,255,255,0.03)', marginTop: '12px', fontFamily: 'monospace', whiteSpace: 'pre-wrap', wordBreak: 'break-all', maxHeight: '180px' }}>
              {this.state.error?.stack}
            </pre>
            <button onClick={() => { localStorage.clear(); window.location.reload(); }} style={{ padding: '10px 20px', background: '#6366f1', color: 'white', border: 'none', borderRadius: '8px', cursor: 'pointer', marginTop: '20px', fontWeight: '500', transition: '0.2s' }}>
              Reset Session & Reload
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

function MainApp() {
  const { projectId } = useCanvas();

  if (!projectId) {
    return <Dashboard className="animate-fade-in" />;
  }

  return <Editor className="animate-fade-in" />;
}

export default function App() {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="flex-center" style={{ height: '100vh', background: 'hsl(var(--bg-deep))', flexDirection: 'column', gap: '20px' }}>
        <div style={{ width: '48px', height: '48px', border: '3px solid hsl(var(--border-light))', borderTopColor: 'hsl(var(--accent-purple))', borderRadius: '50%', animation: 'spin 1s cubic-bezier(0.55, 0.085, 0.68, 0.53) infinite' }} />
        <span style={{ fontSize: '14px', color: 'hsl(var(--text-muted))', letterSpacing: '1px', fontWeight: '500', textTransform: 'uppercase' }}>
          Initializing Fashion Cloud...
        </span>
      </div>
    );
  }

  return (
    <ErrorBoundary>
      {user ? <MainApp /> : <AuthPage />}
    </ErrorBoundary>
  );
}

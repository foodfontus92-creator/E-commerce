import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { AlertCircle, LogIn, UserPlus } from 'lucide-react';
import { useAuthStore } from '../store/useAuthStore';
import { extractErrorMessage } from '../lib/api';
import { RM_COMMUNES, isValidChileanWhatsapp } from '../lib/format';

export function AuthPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const login = useAuthStore((s) => s.login);
  const register = useAuthStore((s) => s.register);

  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [phoneWhatsapp, setPhoneWhatsapp] = useState('+569');
  const [address, setAddress] = useState('');
  const [commune, setCommune] = useState('Providencia');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      if (mode === 'login') {
        const user = await login(email, password);
        const redirectTarget = searchParams.get('redirect');
        if (redirectTarget && redirectTarget.startsWith('/')) {
          navigate(redirectTarget);
        } else if (user.role === 'ROLE_SUPER_ADMIN') {
          navigate('/superadmin');
        } else if (user.role === 'ROLE_ADMIN') {
          navigate('/admin');
        } else {
          navigate('/account');
        }
      } else {
        if (!isValidChileanWhatsapp(phoneWhatsapp)) {
          setError('El WhatsApp debe tener formato +569XXXXXXXX.');
          setLoading(false);
          return;
        }
        await register({
          fullName,
          email,
          password,
          phoneWhatsapp,
          address: address.trim() || undefined,
          commune,
        });
        navigate('/account');
      }
    } catch (err) {
      setError(extractErrorMessage(err, 'No pudimos autenticar tu cuenta.'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="mx-auto max-w-md px-4 py-12">
      <div className="rounded-3xl border border-sage-200 bg-white p-6 shadow-sm sm:p-8">
        <div className="grid grid-cols-2 gap-2 rounded-2xl bg-oat p-1">
          <button
            type="button"
            onClick={() => {
              setMode('login');
              setError(null);
            }}
            className={`rounded-xl py-2.5 text-xs font-extrabold transition ${
              mode === 'login' ? 'bg-sage-500 text-white shadow-xs' : 'text-ink/70'
            }`}
          >
            Iniciar Sesión
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('register');
              setError(null);
            }}
            className={`rounded-xl py-2.5 text-xs font-extrabold transition ${
              mode === 'register' ? 'bg-sage-500 text-white shadow-xs' : 'text-ink/70'
            }`}
          >
            Crear Cuenta
          </button>
        </div>

        {error && (
          <div className="mt-4 flex items-center gap-2 rounded-2xl border border-red-200 bg-red-50 p-3 text-xs font-semibold text-red-700">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          {mode === 'register' && (
            <>
              <div>
                <label className="block text-xs font-bold text-ink/75">Nombre completo</label>
                <input
                  required
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-sage-200 bg-oat px-3.5 py-2.5 text-sm focus:border-sage-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-ink/75">
                  WhatsApp (+569XXXXXXXX)
                </label>
                <input
                  required
                  type="tel"
                  value={phoneWhatsapp}
                  onChange={(e) => setPhoneWhatsapp(e.target.value)}
                  placeholder="+56912345678"
                  className="mt-1 w-full rounded-xl border border-sage-200 bg-oat px-3.5 py-2.5 text-sm focus:border-sage-500 focus:outline-none"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-ink/75">Comuna</label>
                  <select
                    value={commune}
                    onChange={(e) => setCommune(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-sage-200 bg-oat px-3 py-2.5 text-xs font-semibold focus:border-sage-500 focus:outline-none"
                  >
                    {RM_COMMUNES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-ink/75">Dirección</label>
                  <input
                    type="text"
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-sage-200 bg-oat px-3 py-2.5 text-xs focus:border-sage-500 focus:outline-none"
                  />
                </div>
              </div>
            </>
          )}

          <div>
            <label className="block text-xs font-bold text-ink/75">Correo electrónico</label>
            <input
              required
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="mt-1 w-full rounded-xl border border-sage-200 bg-oat px-3.5 py-2.5 text-sm focus:border-sage-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-ink/75">Contraseña</label>
            <input
              required
              type="password"
              minLength={mode === 'register' ? 10 : undefined}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="mt-1 w-full rounded-xl border border-sage-200 bg-oat px-3.5 py-2.5 text-sm focus:border-sage-500 focus:outline-none"
            />
            {mode === 'register' && (
              <p className="mt-1 text-[11px] text-ink/60">
                Mínimo 10 caracteres, incluyendo mayúscula, minúscula, número y símbolo.
              </p>
            )}
          </div>

          <button
            type="submit"
            disabled={loading}
            className="flex w-full items-center justify-center gap-2 rounded-2xl bg-sage-500 py-3.5 text-sm font-extrabold text-white transition hover:bg-sage-600 disabled:opacity-60"
          >
            {mode === 'login' ? <LogIn className="h-4 w-4" /> : <UserPlus className="h-4 w-4" />}
            <span>
              {loading
                ? 'Ingresando...'
                : mode === 'login'
                ? 'Ingresar a mi cuenta'
                : 'Registrarme'}
            </span>
          </button>
        </form>

        <div className="mt-6 rounded-2xl border border-sage-100 bg-oat p-3.5 text-[11px] text-ink/70">
          <p className="font-bold text-ink">Cuentas de prueba (Seed):</p>
          <p className="mt-1">Cliente: cliente@patitascl.cl / ClientePatitas2026!</p>
          <p>Admin tienda: admin@patitascl.cl / AdminPatitas2026!</p>
          <p>SuperAdmin SaaS: superadmin@fodtech.cl / SuperAdminFodtech2026!</p>
        </div>
      </div>
    </div>
  );
}

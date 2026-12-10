import { useEffect, useState } from 'react';
import { api } from '../api';
import { useAuth } from '../auth';
import { useStore } from '../store';
import { ROLE_LABELS, isEmployee } from '../roles';

export default function SettingsPage() {
  const { user } = useAuth();
  if (isEmployee(user)) {
    return (
      <div className="h-full overflow-auto p-4 sm:p-6">
        <h1 className="mb-4 text-2xl">Configuración</h1>
        <PasswordForm first />
      </div>
    );
  }
  return <StoreSettings />;
}

function StoreSettings() {
  const { settings, reload } = useStore();
  const [form, setForm] = useState(null);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState('');

  const current = form || settings;
  if (!current) return <div className="p-6">Cargando…</div>;

  return (
    <div className="h-full overflow-auto p-4 sm:p-6">
      <h1 className="mb-4 text-2xl">Configuración</h1>
      <form
        className="max-w-xl space-y-4"
        onSubmit={async (ev) => {
          ev.preventDefault();
          setError('');
          try {
            await api.saveSettings({
              name: current.name,
              timezone: current.timezone,
              currency: current.currency,
              taxRate: Number(current.tax_rate || 0),
            });
            await reload();
            setSaved(true);
            setTimeout(() => setSaved(false), 1500);
          } catch (err) {
            setError(err.message);
          }
        }}
      >
        {error && <div className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>}
        <label className="field">
          <span>Nombre del comercio</span>
          <input value={current.name} onChange={(e) => setForm({ ...current, name: e.target.value })} />
        </label>
        <label className="field">
          <span>Zona horaria</span>
          <input value={current.timezone} onChange={(e) => setForm({ ...current, timezone: e.target.value })} />
        </label>
        <div className="grid grid-cols-2 gap-3">
          <label className="field">
            <span>Moneda</span>
            <input value={current.currency} onChange={(e) => setForm({ ...current, currency: e.target.value })} />
          </label>
          <label className="field">
            <span>IVA / impuesto (%)</span>
            <input
              type="number"
              min="0"
              step="0.01"
              value={current.tax_rate}
              onChange={(e) => setForm({ ...current, tax_rate: e.target.value })}
            />
          </label>
        </div>
        <button className="pill-btn primary" type="submit">
          {saved ? 'Guardado' : 'Guardar'}
        </button>
      </form>
      <PasswordForm />
      <EmployeeUsers />
      <SupportUsers />
    </div>
  );
}

function SupportUsers() {
  const { user } = useAuth();
  const [users, setUsers] = useState([]);
  const [drafts, setDrafts] = useState({});
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (user?.role === 'support') api.users().then((res) => setUsers(res.data)).catch((err) => setError(err.message));
  }, [user?.role]);

  if (user?.role !== 'support') return null;

  return (
    <section className="mt-10 max-w-xl space-y-4 border-t border-[#dadce0] pt-6">
      <div>
        <h2 className="text-lg font-medium">Usuarios (solo soporte)</h2>
        <p className="text-sm text-[#70757a]">Si el comercio olvidó su contraseña, poné una nueva y pasásela. Se cierran sus sesiones abiertas.</p>
      </div>
      {error && <div className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>}
      {notice && <div className="rounded-lg bg-[#e6f4ea] px-3 py-2 text-sm text-[#137333]">{notice}</div>}
      {users
        .filter((u) => u.id !== user.id)
        .map((u) => (
          <form
            key={u.id}
            className="flex flex-wrap items-end gap-3"
            onSubmit={async (ev) => {
              ev.preventDefault();
              setError('');
              setNotice('');
              try {
                await api.resetUserPassword(u.id, drafts[u.id] || '');
                setDrafts({ ...drafts, [u.id]: '' });
                setNotice(`Contraseña de ${u.username} restablecida.`);
              } catch (err) {
                setError(err.message);
              }
            }}
          >
            <label className="field min-w-0 flex-1">
              <span>
                Nueva contraseña para <b>{u.username}</b> ({ROLE_LABELS[u.role] || u.role})
              </span>
              <input
                id={`reset-${u.id}`}
                type="text"
                autoComplete="off"
                minLength={6}
                value={drafts[u.id] || ''}
                onChange={(e) => setDrafts({ ...drafts, [u.id]: e.target.value })}
                required
              />
            </label>
            <button className="pill-btn primary" type="submit">
              Restablecer
            </button>
          </form>
        ))}
    </section>
  );
}

// El dueño crea usuarios para los empleados: ven productos (sin costo), clientes y ventas.
// No ven Inicio, compras, proveedores, cuentas corrientes, pagos, gastos, precios ni configuración.
function EmployeeUsers() {
  const { user } = useAuth();
  const emptyForm = { name: '', username: '', password: '' };
  const [users, setUsers] = useState([]);
  const [form, setForm] = useState(emptyForm);
  const [drafts, setDrafts] = useState({});
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const allowed = user?.role === 'admin';

  async function load() {
    const res = await api.users();
    setUsers(res.data.filter((u) => u.role === 'employee'));
  }

  useEffect(() => {
    if (allowed) load().catch((err) => setError(err.message));
  }, [allowed]);

  if (!allowed) return null;

  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value });

  return (
    <section className="mt-10 max-w-xl space-y-4 border-t border-[#dadce0] pt-6">
      <div>
        <h2 className="text-lg font-medium">Usuarios de empleados</h2>
        <p className="text-sm text-[#70757a]">
          Los empleados pueden cargar y cobrar ventas, consultar productos y clientes. No ven el inicio con los totales,
          costos, compras, proveedores, cuentas corrientes, pagos, gastos fijos, precios ni la configuración.
        </p>
      </div>
      {error && <div className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>}
      {notice && <div className="rounded-lg bg-[#e6f4ea] px-3 py-2 text-sm text-[#137333]">{notice}</div>}
      <form
        className="space-y-3 rounded-xl border border-[#dadce0] p-4"
        onSubmit={async (ev) => {
          ev.preventDefault();
          setError('');
          setNotice('');
          setBusy(true);
          try {
            const res = await api.createUser(form);
            setForm(emptyForm);
            setNotice(`Usuario ${res.data.username} creado. Ya puede entrar con esa contraseña.`);
            await load();
          } catch (err) {
            setError(err.message);
          } finally {
            setBusy(false);
          }
        }}
      >
        <div className="font-medium">Nuevo empleado</div>
        <label className="field">
          <span>Nombre</span>
          <input id="emp-name" value={form.name} onChange={set('name')} placeholder="Ej.: Juan" />
        </label>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="field">
            <span>Usuario</span>
            <input
              id="emp-username"
              autoComplete="off"
              autoCapitalize="none"
              value={form.username}
              onChange={set('username')}
              placeholder="Ej.: empleado"
              required
            />
          </label>
          <label className="field">
            <span>Contraseña</span>
            <input
              id="emp-password"
              type="text"
              autoComplete="off"
              minLength={6}
              value={form.password}
              onChange={set('password')}
              required
            />
          </label>
        </div>
        <button className="pill-btn primary" type="submit" disabled={busy}>
          Crear usuario
        </button>
      </form>
      {users.map((u) => (
        <form
          key={u.id}
          className="flex flex-wrap items-end gap-3 rounded-xl border border-[#dadce0] p-4"
          onSubmit={async (ev) => {
            ev.preventDefault();
            setError('');
            setNotice('');
            try {
              await api.resetUserPassword(u.id, drafts[u.id] || '');
              setDrafts({ ...drafts, [u.id]: '' });
              setNotice(`Contraseña de ${u.username} cambiada.`);
            } catch (err) {
              setError(err.message);
            }
          }}
        >
          <div className="w-full">
            <b>{u.name || u.username}</b> <span className="text-sm text-[#70757a]">· usuario {u.username}</span>
          </div>
          <label className="field min-w-0 flex-1">
            <span>Nueva contraseña</span>
            <input
              type="text"
              autoComplete="off"
              minLength={6}
              value={drafts[u.id] || ''}
              onChange={(e) => setDrafts({ ...drafts, [u.id]: e.target.value })}
              required
            />
          </label>
          <button className="pill-btn" type="submit">
            Cambiar
          </button>
          <button
            className="pill-btn danger"
            type="button"
            onClick={async () => {
              if (!confirm(`¿Borrar el usuario ${u.username}? Ya no va a poder entrar. Las ventas que cargó no se borran.`)) return;
              setError('');
              setNotice('');
              try {
                await api.deleteUser(u.id);
                setNotice(`Usuario ${u.username} borrado.`);
                await load();
              } catch (err) {
                setError(err.message);
              }
            }}
          >
            Borrar
          </button>
        </form>
      ))}
    </section>
  );
}

function PasswordForm({ first = false }) {
  const empty = { currentPassword: '', newPassword: '', repeat: '' };
  const [state, setState] = useState(empty);
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);
  const set = (key) => (e) => setState({ ...state, [key]: e.target.value });

  return (
    <form
      className={first ? 'max-w-xl space-y-4' : 'mt-10 max-w-xl space-y-4 border-t border-[#dadce0] pt-6'}
      onSubmit={async (ev) => {
        ev.preventDefault();
        setError('');
        setDone(false);
        if (state.newPassword !== state.repeat) {
          setError('Las dos contraseñas nuevas no coinciden');
          return;
        }
        setBusy(true);
        try {
          await api.changePassword({ currentPassword: state.currentPassword, newPassword: state.newPassword });
          setState(empty);
          setDone(true);
        } catch (err) {
          setError(err.message);
        } finally {
          setBusy(false);
        }
      }}
    >
      <div>
        <h2 className="text-lg font-medium">Cambiar contraseña</h2>
        <p className="text-sm text-[#70757a]">Elegí una contraseña de al menos 6 caracteres. Se cierra la sesión en los otros dispositivos.</p>
      </div>
      {error && <div className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>}
      {done && <div className="rounded-lg bg-[#e6f4ea] px-3 py-2 text-sm text-[#137333]">Listo, la contraseña se cambió.</div>}
      <label className="field">
        <span>Contraseña actual</span>
        <input id="pw-current" type="password" autoComplete="current-password" value={state.currentPassword} onChange={set('currentPassword')} required />
      </label>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="field">
          <span>Contraseña nueva</span>
          <input id="pw-new" type="password" autoComplete="new-password" minLength={6} value={state.newPassword} onChange={set('newPassword')} required />
        </label>
        <label className="field">
          <span>Repetir contraseña nueva</span>
          <input id="pw-repeat" type="password" autoComplete="new-password" minLength={6} value={state.repeat} onChange={set('repeat')} required />
        </label>
      </div>
      <button className="pill-btn primary" type="submit" disabled={busy}>
        Cambiar contraseña
      </button>
    </form>
  );
}

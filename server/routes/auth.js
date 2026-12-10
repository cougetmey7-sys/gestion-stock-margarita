import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { query } from '../db/pool.js';
import { login, logout, readToken } from '../middleware/auth.js';

const router = Router();

router.post('/login', async (req, res, next) => {
  try {
    const { username, password } = req.body || {};
    if (!username || !password) {
      return res.status(400).json({ error: 'Usuario y contraseña requeridos' });
    }
    const data = await login(username, password);
    res.json(data);
  } catch (err) {
    next(err);
  }
});

router.get('/me', async (req, res) => {
  if (!req.user) return res.status(401).json({ error: 'No autorizado' });
  res.json({ user: req.user });
});

router.post('/logout', async (req, res, next) => {
  try {
    await logout(readToken(req) || req.token);
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

// Cambia la contraseña del usuario actual y cierra sus otras sesiones abiertas.
router.post('/password', async (req, res, next) => {
  try {
    if (!req.user) return res.status(401).json({ error: 'No autorizado' });
    const { currentPassword, newPassword } = req.body || {};
    const next_ = String(newPassword || '');
    if (next_.length < 6) {
      return res.status(400).json({ error: 'La contraseña nueva tiene que tener al menos 6 caracteres' });
    }
    const found = await query('SELECT password_hash FROM users WHERE id = $1', [req.user.id]);
    const ok = found.rowCount && (await bcrypt.compare(String(currentPassword || ''), found.rows[0].password_hash));
    if (!ok) return res.status(400).json({ error: 'La contraseña actual no es correcta' });
    const hash = await bcrypt.hash(next_, 10);
    await query('UPDATE users SET password_hash = $1 WHERE id = $2', [hash, req.user.id]);
    await query('DELETE FROM sessions WHERE user_id = $1 AND token <> $2', [req.user.id, readToken(req) || '']);
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

// Usuarios.
// - Soporte ve a todos y puede restablecer cualquier contraseña (por ejemplo, si el comercio la olvidó).
// - El dueño (admin) ve y maneja solo a los empleados: crearlos, cambiarles la contraseña y borrarlos.
// - Los empleados no ven esta sección.
function canManageUsers(user) {
  return user?.role === 'support' || user?.role === 'admin';
}

function canManage(actor, target) {
  if (actor?.role === 'support') return true;
  return actor?.role === 'admin' && target?.role === 'employee';
}

router.get('/users', async (req, res, next) => {
  try {
    if (!canManageUsers(req.user)) return res.status(403).json({ error: 'No tenés permiso para ver los usuarios' });
    const result =
      req.user.role === 'support'
        ? await query('SELECT id, username, name, role FROM users ORDER BY id')
        : await query(`SELECT id, username, name, role FROM users WHERE role = 'employee' ORDER BY id`);
    res.json({ data: result.rows });
  } catch (err) {
    next(err);
  }
});

// Crea un usuario de empleado (ve productos, clientes y ventas; no ve gastos, compras ni reportes).
router.post('/users', async (req, res, next) => {
  try {
    if (!canManageUsers(req.user)) return res.status(403).json({ error: 'No tenés permiso para crear usuarios' });
    const username = String(req.body?.username || '').trim().toLowerCase();
    const name = String(req.body?.name || '').trim() || username;
    const password = String(req.body?.password || '');
    if (!/^[a-z0-9._-]{3,30}$/.test(username)) {
      return res.status(400).json({ error: 'El usuario tiene que tener entre 3 y 30 letras o números, sin espacios' });
    }
    if (password.length < 6) {
      return res.status(400).json({ error: 'La contraseña tiene que tener al menos 6 caracteres' });
    }
    const taken = await query('SELECT id FROM users WHERE lower(username) = $1', [username]);
    if (taken.rowCount) return res.status(409).json({ error: 'Ya existe un usuario con ese nombre' });
    const hash = await bcrypt.hash(password, 10);
    const result = await query(
      `INSERT INTO users (username, password_hash, name, role) VALUES ($1, $2, $3, 'employee')
       RETURNING id, username, name, role`,
      [username, hash, name]
    );
    res.status(201).json({ data: result.rows[0] });
  } catch (err) {
    next(err);
  }
});

async function findManaged(req, res) {
  if (!canManageUsers(req.user)) {
    res.status(403).json({ error: 'No tenés permiso para manejar usuarios' });
    return null;
  }
  const found = await query('SELECT id, username, role FROM users WHERE id = $1', [req.params.id]);
  const target = found.rows[0];
  if (!target || !canManage(req.user, target)) {
    res.status(404).json({ error: 'Usuario no encontrado' });
    return null;
  }
  return target;
}

router.post('/users/:id/password', async (req, res, next) => {
  try {
    const target = await findManaged(req, res);
    if (!target) return;
    const password = String(req.body?.newPassword || '');
    if (password.length < 6) {
      return res.status(400).json({ error: 'La contraseña nueva tiene que tener al menos 6 caracteres' });
    }
    const hash = await bcrypt.hash(password, 10);
    await query('UPDATE users SET password_hash = $1 WHERE id = $2', [hash, target.id]);
    await query('DELETE FROM sessions WHERE user_id = $1', [target.id]);
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

// Solo se borran empleados. Las ventas que cargó quedan, sin el usuario asociado.
router.delete('/users/:id', async (req, res, next) => {
  try {
    const target = await findManaged(req, res);
    if (!target) return;
    if (target.role !== 'employee') return res.status(400).json({ error: 'Solo se pueden borrar usuarios de empleados' });
    await query('DELETE FROM users WHERE id = $1', [target.id]);
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

export default router;

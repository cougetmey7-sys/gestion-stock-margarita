import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import { query } from '../db/pool.js';

const SESSION_DAYS = 14;

export async function login(username, password) {
  const result = await query(
    'SELECT * FROM users WHERE lower(username) = lower($1) ORDER BY (username = $1) DESC LIMIT 1',
    [String(username).trim()]
  );
  const user = result.rows[0];
  if (!user) {
    const err = new Error('Usuario o contraseña inválidos');
    err.status = 401;
    throw err;
  }
  const ok = await bcrypt.compare(password, user.password_hash);
  if (!ok) {
    const err = new Error('Usuario o contraseña inválidos');
    err.status = 401;
    throw err;
  }
  const token = crypto.randomBytes(32).toString('hex');
  const expires = new Date(Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000);
  await query('INSERT INTO sessions (user_id, token, expires_at) VALUES ($1, $2, $3)', [
    user.id,
    token,
    expires,
  ]);
  return { token, user: publicUser(user), expiresAt: expires.toISOString() };
}

export async function logout(token) {
  if (token) {
    await query('DELETE FROM sessions WHERE token = $1', [token]);
  }
}

export async function userFromToken(token) {
  if (!token) return null;
  const result = await query(
    `
      SELECT u.*
      FROM sessions s
      JOIN users u ON u.id = s.user_id
      WHERE s.token = $1 AND s.expires_at > now()
    `,
    [token]
  );
  return result.rows[0] ? publicUser(result.rows[0]) : null;
}

export function publicUser(user) {
  return {
    id: user.id,
    username: user.username,
    name: user.name,
    role: user.role || 'admin',
  };
}

export async function requireAuth(req, res, next) {
  try {
    const header = req.headers.authorization || '';
    const token = header.startsWith('Bearer ') ? header.slice(7) : null;
    const user = await userFromToken(token);
    if (!user) {
      return res.status(401).json({ error: 'No autorizado' });
    }
    req.user = user;
    req.token = token;
    next();
  } catch (err) {
    next(err);
  }
}

export function isEmployee(user) {
  return user?.role === 'employee';
}

// Bloquea a los empleados: solo el dueño (y soporte) ve gastos, compras, cuentas, reportes, etc.
export function requireAdmin(req, res, next) {
  if (isEmployee(req.user)) {
    return res.status(403).json({ error: 'No tenés permiso para esta sección' });
  }
  next();
}

// Empleados: solo pueden consultar (GET). Lo demás queda para el dueño.
export function readOnlyForEmployees(req, res, next) {
  if (req.method === 'GET') return next();
  return requireAdmin(req, res, next);
}

// Solo para el dueño cuando se cumple la condición (por ejemplo, borrar).
export function adminFor(test) {
  return (req, res, next) => (test(req) ? requireAdmin(req, res, next) : next());
}

export function readToken(req) {
  const header = req.headers.authorization || '';
  return header.startsWith('Bearer ') ? header.slice(7) : null;
}

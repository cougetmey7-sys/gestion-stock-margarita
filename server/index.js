import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import express from 'express';
import cors from 'cors';
import { assertRuntimeConfig, config } from './config.js';
import { adminFor, readOnlyForEmployees, requireAdmin, requireAuth, userFromToken, readToken } from './middleware/auth.js';
import authRouter from './routes/auth.js';
import settingsRouter from './routes/settings.js';
import dashboardRouter from './routes/dashboard.js';
import productsRouter from './routes/products.js';
import { partyRouter } from './routes/parties.js';
import salesRouter from './routes/sales.js';
import purchasesRouter from './routes/purchases.js';
import paymentsRouter from './routes/payments.js';
import pricesRouter from './routes/prices.js';
import ioRouter from './routes/io.js';
import attachmentsRouter from './routes/attachments.js';
import movementsRouter from './routes/movements.js';
import licenseRouter from './routes/license.js';
import { accountRouter } from './routes/accounts.js';
import expensesRouter from './routes/expenses.js';
import { requireLicense } from './lib/license.js';
import { ensureUploadDir } from './lib/storage.js';

assertRuntimeConfig();
await ensureUploadDir();

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const publicDir = path.join(__dirname, 'public');
const hasFrontendBuild = fs.existsSync(path.join(publicDir, 'index.html'));

const app = express();
app.set('trust proxy', 1);
app.use(
  cors({
    origin: config.corsOrigin === '*' ? true : config.corsOrigin.split(',').map((s) => s.trim()),
  })
);
app.use(express.json({ limit: '4mb' }));

app.get('/health', (_req, res) => {
  res.json({
    ok: true,
    service: 'gestion-stock',
    frontend: hasFrontendBuild,
  });
});

app.use('/api/license', licenseRouter);
app.use('/api', requireLicense);

app.use('/api/auth', async (req, res, next) => {
  if (req.path === '/login') return next();
  const user = await userFromToken(readToken(req));
  if (user) req.user = user;
  next();
}, authRouter);
app.use('/api/settings', requireAuth, readOnlyForEmployees, settingsRouter);
app.use('/api/dashboard', requireAuth, requireAdmin, dashboardRouter);
app.use('/api/products', requireAuth, readOnlyForEmployees, productsRouter);
app.use('/api/customers', requireAuth, adminFor((req) => req.method === 'DELETE'), partyRouter('customers'));
app.use('/api/suppliers', requireAuth, requireAdmin, partyRouter('suppliers'));
app.use('/api/accounts/customers', requireAuth, requireAdmin, accountRouter('customers'));
app.use('/api/accounts/suppliers', requireAuth, requireAdmin, accountRouter('suppliers'));
app.use('/api/expenses', requireAuth, requireAdmin, expensesRouter);
// Empleados: cargan, confirman, cobran e imprimen ventas, pero no las anulan ni las borran.
app.use(
  '/api/sales',
  requireAuth,
  adminFor((req) => req.method === 'DELETE' || /\/cancel\/?$/.test(req.path)),
  salesRouter
);
app.use('/api/purchases', requireAuth, requireAdmin, purchasesRouter);
app.use('/api/payments', requireAuth, requireAdmin, paymentsRouter);
app.use('/api/prices', requireAuth, requireAdmin, pricesRouter);
app.use('/api/movements', requireAuth, requireAdmin, movementsRouter);
app.use('/api/io', requireAuth, requireAdmin, ioRouter);
app.use('/api/attachments', (req, res, next) => {
  if (req.method === 'GET') return next();
  return requireAuth(req, res, (err) => (err ? next(err) : requireAdmin(req, res, next)));
}, attachmentsRouter);

app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'Not found' });
});

if (hasFrontendBuild) {
  app.use(express.static(publicDir, { extensions: ['html'] }));
  app.get(/^(?!\/api(?:\/|$)|\/health(?:\/|$)).*/, (_req, res) => {
    res.sendFile(path.join(publicDir, 'index.html'));
  });
}

app.use((err, _req, res, _next) => {
  console.error(err);
  let status = err.status || 500;
  let message = err.message || 'Error interno';
  if (err.code === '23505') {
    status = 409;
    message = 'Ya existe un registro con esos datos';
  }
  if (err.code === '23503') {
    status = 409;
    message = 'No se puede eliminar porque tiene movimientos asociados';
  }
  if (err.code === 'LIMIT_FILE_SIZE') {
    status = 400;
    message = 'El archivo supera los 12 MB';
  }
  res.status(status).json({ error: message });
});

app.listen(config.port, () => {
  console.log(`Gestión de stock listening on :${config.port}`);
  if (hasFrontendBuild) {
    console.log(`Serving UI from ${publicDir}`);
  }
});

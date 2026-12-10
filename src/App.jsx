import { Navigate, Route, Routes } from 'react-router-dom';
import { useAuth } from './auth';
import { StoreProvider } from './store';
import Layout from './components/Layout';
import LoginPage from './pages/LoginPage';
import DashboardPage from './pages/DashboardPage';
import ProductsPage from './pages/ProductsPage';
import ProductDetailPage from './pages/ProductDetailPage';
import PartiesPage from './pages/PartiesPage';
import PartyDetailPage from './pages/PartyDetailPage';
import DocumentsPage from './pages/DocumentsPage';
import DocumentEditorPage from './pages/DocumentEditorPage';
import PaymentsPage from './pages/PaymentsPage';
import PricesPage from './pages/PricesPage';
import ImportExportPage from './pages/ImportExportPage';
import MovementsPage from './pages/MovementsPage';
import SettingsPage from './pages/SettingsPage';
import AccountsPage from './pages/AccountsPage';
import AccountStatementPage from './pages/AccountStatementPage';
import ExpensesPage from './pages/ExpensesPage';
import { isEmployee } from './roles';

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route
        path="/*"
        element={
          <RequireAuth>
            <StoreProvider>
              <Layout />
            </StoreProvider>
          </RequireAuth>
        }
      >
        <Route index element={<AdminOnly><DashboardPage /></AdminOnly>} />
        <Route path="productos" element={<ProductsPage />} />
        <Route path="productos/:id" element={<ProductDetailPage />} />
        <Route path="movimientos" element={<AdminOnly><MovementsPage /></AdminOnly>} />
        <Route path="clientes" element={<PartiesPage kind="customers" />} />
        <Route path="clientes/:id" element={<PartyDetailPage kind="customers" />} />
        <Route path="proveedores" element={<AdminOnly><PartiesPage kind="suppliers" /></AdminOnly>} />
        <Route path="proveedores/:id" element={<AdminOnly><PartyDetailPage kind="suppliers" /></AdminOnly>} />
        <Route path="cuenta-clientes" element={<AdminOnly><AccountsPage kind="customers" /></AdminOnly>} />
        <Route path="cuenta-clientes/:id" element={<AdminOnly><AccountStatementPage kind="customers" /></AdminOnly>} />
        <Route path="cuenta-proveedores" element={<AdminOnly><AccountsPage kind="suppliers" /></AdminOnly>} />
        <Route path="cuenta-proveedores/:id" element={<AdminOnly><AccountStatementPage kind="suppliers" /></AdminOnly>} />
        <Route path="ventas" element={<DocumentsPage kind="sales" />} />
        <Route path="ventas/nueva" element={<DocumentEditorPage kind="sales" />} />
        <Route path="ventas/:id" element={<DocumentEditorPage kind="sales" />} />
        <Route path="compras" element={<AdminOnly><DocumentsPage kind="purchases" /></AdminOnly>} />
        <Route path="compras/nueva" element={<AdminOnly><DocumentEditorPage kind="purchases" /></AdminOnly>} />
        <Route path="compras/:id" element={<AdminOnly><DocumentEditorPage kind="purchases" /></AdminOnly>} />
        <Route path="gastos-fijos" element={<AdminOnly><ExpensesPage /></AdminOnly>} />
        <Route path="pagos" element={<AdminOnly><PaymentsPage /></AdminOnly>} />
        <Route path="precios" element={<AdminOnly><PricesPage /></AdminOnly>} />
        <Route path="importar" element={<AdminOnly><ImportExportPage /></AdminOnly>} />
        <Route path="configuracion" element={<SettingsPage />} />
      </Route>
    </Routes>
  );
}

// Pantallas solo para el dueño. Un empleado que entra (o tiene un link guardado) va a Ventas.
function AdminOnly({ children }) {
  const { user } = useAuth();
  if (isEmployee(user)) return <Navigate to="/ventas" replace />;
  return children;
}

function RequireAuth({ children }) {
  const { isAuthenticated, loading } = useAuth();
  if (loading) {
    return <div className="grid min-h-full place-items-center text-[#70757a]">Cargando…</div>;
  }
  if (!isAuthenticated) return <Navigate to="/login" replace />;
  return children;
}

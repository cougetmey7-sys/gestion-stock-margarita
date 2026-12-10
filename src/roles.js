// Empleado: carga ventas, consulta productos y clientes. No ve gastos, compras, costos ni reportes.
export function isEmployee(user) {
  return user?.role === 'employee';
}

export const ROLE_LABELS = {
  admin: 'Dueño',
  employee: 'Empleado',
  support: 'Soporte',
};

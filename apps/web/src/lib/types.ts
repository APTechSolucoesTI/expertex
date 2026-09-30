export type User = {
  id: string;
  name: string;
  email: string;
  roles: string[];
  permissions: string[];
};
export type OrderItem = {
  id: string;
  quantity: number;
  unitValue: number;
  billedQuantity: number;
  status: string;
  dueDate: string;
  productionStart?: string;
  productionEnd?: string;
  outsourced: boolean;
  deadlineStatus: string;
  billingStatus: string;
  product: { id: string; sku: string; description: string; category: string };
  materials: Array<{
    quantity: number;
    unit: string;
    material: { id: string; code: string; description: string };
  }>;
  events?: Array<{
    id: string;
    previousStatus?: string;
    newStatus: string;
    note?: string;
    occurredAt: string;
    user?: { name: string };
  }>;
  billingEntries?: Array<{
    id: string;
    quantity: string;
    amount?: string;
    billedAt: string;
    note?: string;
  }>;
};
export type Order = {
  id: string;
  number: string;
  releaseDate: string;
  dueDate: string;
  notes?: string;
  operationalStatus: string;
  totalValue: number;
  totalQuantity: number;
  billedQuantity: number;
  customer: { id: string; name: string };
  items: OrderItem[];
};
export type ListResult<T> = {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
};
export type DashboardData = {
  cards: {
    orders: number;
    quantity: number;
    pendingQuantity: number;
    overdue: number;
    dueSoon: number;
    onTimeRate: number;
    productionValue: number;
    billedValue: number;
    pendingValue: number;
    averageTicket: number;
    outsourced: number;
  };
  productionByMonth: Array<{
    month: string;
    produced: number;
    billed: number;
    pending: number;
  }>;
  status: Array<{ name: string; value: number }>;
  category: Array<{ name: string; value: number }>;
  topProducts: Array<{ label: string; quantity: number; value: number }>;
  topCustomers: Array<{
    label: string;
    quantity: number;
    value: number;
    orders: number;
  }>;
  topMaterials: Array<{ label: string; quantity: number; orders: number }>;
  capacities: Array<{
    category: string;
    date: string;
    capacity: number;
    unit: string;
  }>;
};

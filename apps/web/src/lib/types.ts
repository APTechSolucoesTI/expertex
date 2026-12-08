export type User = {
  id: string;
  name: string;
  email: string;
  roles: string[];
  permissions: string[];
};
export type OrderItem = {
  id: string;
  parentItemId?: string | null;
  unit?: string | null;
  notes?: string | null;
  quantity: number;
  unitValue: number | null;
  lineTotal: number | null;
  billedQuantity: number | null;
  status: string;
  boardStage: string;
  dueDate: string;
  productionStart?: string;
  productionEnd?: string;
  outsourced: boolean;
  deadlineStatus: string;
  delayBusinessDays: number;
  billingStatus: string | null;
  product: {
    id: string;
    sku: string;
    description: string;
    category: string;
    unit?: string;
  };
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
  outsourcing?: {
    id: string;
    stage?: "CUTTING" | "SENT";
    thirdPartyId?: string | null;
    thirdParty?: { id: string; code: string; name: string } | null;
    supplier?: string | null;
    sentAt?: string | null;
    expectedReturn?: string | null;
    returnedAt?: string | null;
    notes?: string | null;
  } | null;
};
export type Order = {
  id: string;
  categoryScope?: string;
  partialCategoryView?: boolean;
  overallStatus?: string;
  materialHoldReason?: string | null;
  materialHoldAt?: string | null;
  number: string;
  releaseDate: string;
  dueDate: string;
  notes?: string;
  completedAt?: string | null;
  source?: string | null;
  createdAt?: string;
  updatedAt?: string;
  archivedAt?: string | null;
  operationalStatus: string;
  boardStage: string;
  outsourced: boolean;
  outsourcingStage: "CUTTING" | "SENT" | "RECEIVED" | "BILLED";
  financialAccess: boolean;
  pricingMode: "ITEMS" | "ORDER_TOTAL";
  totalValue: number | null;
  totalQuantity: number;
  billedQuantity: number | null;
  customer: { id: string; code: string; name: string };
  items: OrderItem[];
};
export type ListResult<T> = {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
};
export type DashboardData = {
  financialAccess?: boolean;
  productionCapacity: ProductionCapacityData | null;
  period: { from: string; to: string; generatedAt: string };
  cards: {
    orders: number;
    quantity: number;
    deliveredQuantity: number;
    pendingDelivery: number;
    billedQuantity: number;
    pendingQuantity: number;
    overdue: number;
    overdueQuantity: number;
    dueSoon: number;
    onTimeRate: number;
    lateRate: number;
    averageDelayDays: number;
    productionValue: number;
    unallocatedValue: number;
    billedValue: number;
    pendingValue: number;
    atRiskValue: number;
    averageTicket: number;
    outsourced: number;
  };
  monthly: Array<{
    month: string;
    scheduled: number;
    delivered: number;
    billed: number;
    pending: number;
    overdue: number;
    onTime: number;
    late: number;
    orders: number;
    productionValue: number;
    billedValue: number;
    lateRate: number;
  }>;
  status: Array<{ name: string; value: number }>;
  category: Array<{ name: string; value: number }>;
  topProducts: Array<{
    id: string;
    label: string;
    quantity: number;
    value: number;
    delayedQuantity: number;
    delayedItems: number;
    delayDays: number;
  }>;
  delayedProducts: Array<{
    id: string;
    label: string;
    quantity: number;
    value: number;
    delayedQuantity: number;
    delayedItems: number;
    delayDays: number;
    averageDelayDays: number;
  }>;
  topCustomers: Array<{
    id: string;
    label: string;
    quantity: number;
    value: number;
    orders: number;
    delayedItems: number;
    delayDays: number;
  }>;
  delayedCustomers: Array<{
    id: string;
    label: string;
    quantity: number;
    value: number;
    orders: number;
    delayedItems: number;
    delayDays: number;
    averageDelayDays: number;
  }>;
  topMaterials: Array<{ label: string; quantity: number; orders: number }>;
  aging: Array<{
    label: string;
    items: number;
    quantity: number;
    value: number;
  }>;
  attention: DashboardDrilldownRow[];
  capacities: Array<{
    category: string;
    date: string;
    capacity: number;
    unit: string;
  }>;
};

export type CapacityPlan = {
  capacity: number;
  unit: string;
  workingDays: number[];
  updatedAt: string;
};
export type CapacityException = {
  id: string;
  date: string;
  capacity: number;
  note: string | null;
};
export type CapacityConfig = {
  plan: CapacityPlan | null;
  exceptions: CapacityException[];
  legacy: Array<CapacityException & { category: string; unit: string }>;
};
export type CapacityPoint = {
  date: string;
  endDate: string;
  capacity: number;
  planned: number;
  produced: number;
  excess: number;
  exception: boolean;
};
export type ProductionCapacityData = {
  unit: string;
  dailyCapacity: number;
  workingDays: number[];
  grouping: "day" | "week" | "month";
  points: CapacityPoint[];
  daily: CapacityPoint[];
  summary: {
    capacity: number;
    planned: number;
    produced: number;
    overloadedDays: number;
    excess: number;
    exceptionDays: number;
  };
  excludedUnitItems: number;
  missingCompletionDateItems: number;
  utilization: number | null;
};

export type DashboardFilterOptions = {
  customers: Array<{
    id: string;
    name: string;
    tradeName?: string | null;
    code?: string | null;
  }>;
  products: Array<{
    id: string;
    sku: string;
    description: string;
    category: string;
  }>;
};

export type DashboardDrilldownRow = {
  id: string;
  orderId: string;
  orderNumber: string;
  customerId: string;
  customer: string;
  productId: string;
  product: string;
  category: string;
  quantity: number;
  billedQuantity: number;
  pendingQuantity: number;
  unitValue: number;
  totalValue: number;
  valueScope: "ITEM" | "ORDER_TOTAL";
  orderTotalValue: number | null;
  billedValue: number;
  releaseDate: string;
  dueDate: string;
  completedAt: string | null;
  orderCompletedAt: string | null;
  month: string;
  status: string;
  outsourced: boolean;
  deadlineStatus: string;
  billingStatus: string;
  delayDays: number;
  isLate: boolean;
  isOverdue: boolean;
};

export type DashboardDrilldownData = {
  financialAccess?: boolean;
  items: DashboardDrilldownRow[];
  total: number;
  page: number;
  pageSize: number;
  summary: {
    quantity: number;
    billedQuantity: number;
    value: number;
    atRiskValue: number;
    overdue: number;
  };
};

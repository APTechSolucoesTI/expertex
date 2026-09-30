const API_URL =
  process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3001/api/v1";
export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
    public details?: unknown,
  ) {
    super(message);
  }
}
export async function api<T>(
  path: string,
  init: RequestInit = {},
  retry = true,
): Promise<T> {
  const response = await fetch(`${API_URL}${path}`, {
    ...init,
    credentials: "include",
    headers: {
      ...(init.body instanceof FormData
        ? {}
        : { "Content-Type": "application/json" }),
      ...init.headers,
    },
  });
  if (response.status === 401 && retry && !path.startsWith("/auth/")) {
    const refreshed = await fetch(`${API_URL}/auth/refresh`, {
      method: "POST",
      credentials: "include",
    });
    if (refreshed.ok) return api<T>(path, init, false);
  }
  if (!response.ok) {
    const body = await response
      .json()
      .catch(() => ({ message: "Não foi possível concluir a solicitação." }));
    throw new ApiError(
      response.status,
      Array.isArray(body.message)
        ? body.message.join(". ")
        : (body.message ?? "Erro inesperado."),
      body,
    );
  }
  if (response.status === 204) return undefined as T;
  const type = response.headers.get("content-type") ?? "";
  return (
    type.includes("json") ? response.json() : response.text()
  ) as Promise<T>;
}
export const formatCurrency = (value: number) =>
  new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(
    Number.isFinite(Number(value)) ? Number(value) : 0,
  );
export const formatDate = (value: string | Date) => {
  const dateOnly =
    typeof value === "string" &&
    /^\d{4}-\d{2}-\d{2}(?:T00:00:00(?:\.000)?Z)?$/.test(value);
  return new Intl.DateTimeFormat(
    "pt-BR",
    dateOnly ? { timeZone: "UTC" } : undefined,
  ).format(new Date(value));
};
export const formatNumber = (value: number, maximumFractionDigits = 0) =>
  new Intl.NumberFormat("pt-BR", { maximumFractionDigits }).format(
    Number.isFinite(Number(value)) ? Number(value) : 0,
  );

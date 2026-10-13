import { Button } from "@/components/ui/button";

export function OrderViewPagination({
  page,
  pageSize,
  total,
  pending,
  onPage,
  onPageSize,
}: {
  page: number;
  pageSize: number;
  total: number;
  pending: boolean;
  onPage: (page: number) => void;
  onPageSize: (size: number) => void;
}) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  return (
    <nav
      aria-label="Paginação da listagem"
      className="my-3 flex flex-wrap items-center justify-between gap-3 text-xs"
    >
      <span aria-live="polite">
        {total ? (page - 1) * pageSize + 1 : 0}–
        {Math.min(page * pageSize, total)} de {total} ordens · Página {page} de{" "}
        {pages}
      </span>
      <div className="flex flex-wrap items-center gap-2">
        <label className="flex items-center gap-2">
          Por página
          <select
            aria-label="Ordens por página"
            className="h-11 rounded-md border bg-card px-2 sm:h-8"
            value={pageSize}
            onChange={(event) => onPageSize(Number(event.target.value))}
          >
            {[10, 20, 30, 50, 100].map((size) => (
              <option key={size}>{size}</option>
            ))}
          </select>
        </label>
        <Button
          variant="outline"
          size="sm"
          className="h-11 sm:h-8"
          disabled={pending || page <= 1}
          onClick={() => onPage(page - 1)}
        >
          Anterior
        </Button>
        <Button
          variant="outline"
          size="sm"
          className="h-11 sm:h-8"
          disabled={pending || page >= pages}
          onClick={() => onPage(page + 1)}
        >
          Próxima
        </Button>
      </div>
    </nav>
  );
}

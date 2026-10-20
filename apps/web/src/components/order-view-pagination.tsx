import { Button } from "@/components/ui/button";
import { SearchableSelect } from "@/components/searchable-select";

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
        <div className="flex items-center gap-2">
          Por página
          <SearchableSelect
            label="Ordens por página"
            className="w-20 sm:h-8 px-2 text-xs"
            value={String(pageSize)}
            onValueChange={(value) => onPageSize(Number(value))}
            options={[10, 20, 30, 50, 100].map((size) => ({
              value: String(size),
              label: String(size),
            }))}
          />
        </div>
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

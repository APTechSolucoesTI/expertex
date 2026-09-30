import { AlertCircle, Inbox, Loader2, SearchX, ShieldX } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
export function LoadingState({ rows = 7 }: { rows?: number }) {
  return (
    <div role="status" aria-label="Carregando dados" className="space-y-2 p-4">
      {Array.from({ length: rows }).map((_, i) => (
        <Skeleton key={i} className="h-10 w-full" />
      ))}
    </div>
  );
}
export function DataState({
  type,
  title,
  description,
  action,
}: {
  type: "empty" | "no-results" | "error" | "forbidden" | "loading";
  title?: string;
  description?: string;
  action?: { label: string; onClick: () => void };
}) {
  if (type === "loading") return <LoadingState />;
  const icons = {
    empty: Inbox,
    "no-results": SearchX,
    error: AlertCircle,
    forbidden: ShieldX,
  };
  const Icon = icons[type];
  const defaults = {
    empty: [
      "Nada por aqui ainda",
      "Os registros aparecerão aqui assim que forem criados.",
    ],
    "no-results": [
      "Nenhum resultado",
      "Ajuste a busca ou limpe os filtros para tentar novamente.",
    ],
    error: [
      "Não foi possível carregar",
      "Tente novamente. Se o problema continuar, verifique a conexão.",
    ],
    forbidden: [
      "Acesso restrito",
      "Seu perfil não possui permissão para visualizar este conteúdo.",
    ],
  }[type];
  return (
    <div className="grid min-h-64 place-items-center p-8 text-center">
      <div>
        <div className="mx-auto grid size-11 place-items-center rounded-full bg-muted text-muted-foreground">
          <Icon className="size-5" />
        </div>
        <h3 className="mt-4 text-base font-semibold">{title ?? defaults[0]}</h3>
        <p className="mt-1 max-w-md text-sm text-muted-foreground">
          {description ?? defaults[1]}
        </p>
        {action && (
          <Button
            variant="outline"
            size="sm"
            className="mt-4"
            onClick={action.onClick}
          >
            {action.label}
          </Button>
        )}
      </div>
    </div>
  );
}
export function InlineLoading({ label = "Processando…" }: { label?: string }) {
  return (
    <span role="status" className="inline-flex items-center gap-2">
      <Loader2 className="size-4 animate-spin" />
      {label}
    </span>
  );
}

import type { LucideIcon } from "lucide-react";
export function PageHeader({
  title,
  description,
  action,
  icon: Icon,
}: {
  title: string;
  description?: string;
  action?: React.ReactNode;
  icon?: LucideIcon;
}) {
  return (
    <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
      <div className="flex gap-3">
        {Icon && (
          <div className="mt-0.5 grid size-10 shrink-0 place-items-center rounded-lg bg-secondary text-secondary-foreground">
            <Icon className="size-5" />
          </div>
        )}
        <div>
          <h1 className="text-[30px] font-bold leading-9">{title}</h1>
          {description && (
            <p className="mt-1 max-w-3xl text-sm text-muted-foreground">
              {description}
            </p>
          )}
        </div>
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}

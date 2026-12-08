"use client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { ColumnDef } from "@tanstack/react-table";
import {
  Archive,
  Boxes,
  Edit3,
  Loader2,
  PackageSearch,
  Plus,
  UsersRound,
} from "lucide-react";
import {
  cloneElement,
  isValidElement,
  useEffect,
  useId,
  useMemo,
  useState,
  type ReactElement,
} from "react";
import { useForm, type Resolver } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import {
  customerSchema,
  materialSchema,
  productSchema,
} from "@expertex/shared";
import { api } from "@/lib/api";
import type { ListResult } from "@/lib/types";
import { PageHeader } from "@/components/page-header";
import { ConfigurableTable } from "@/components/configurable-table";
import { StatusBadge } from "@/components/status-badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SearchableSelect } from "@/components/searchable-select";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";

type CatalogItem = {
  id: string;
  name?: string;
  tradeName?: string;
  code?: string;
  sku?: string;
  description?: string;
  category?: string;
  type?: string;
  usage?: "COMMON" | "CURTAIN" | "BLIND" | "HARDWARE";
  unit?: string;
  defaultLeadDays?: number;
  notes?: string;
  active: boolean;
  skuFamily?: { id: string; name: string; prefix: string };
};
type SkuFamilyOption = {
  id: string;
  category: CatalogForm["category"];
  name: string;
  prefix: string;
  active: boolean;
};
type CatalogForm = {
  name: string;
  tradeName: string;
  code: string;
  sku: string;
  description: string;
  category: "CURTAIN" | "BLIND" | "HARDWARE";
  type: "FABRIC" | "RAIL" | "ROD" | "COMPONENT" | "OTHER";
  usage: "COMMON" | "CURTAIN" | "BLIND" | "HARDWARE";
  unit: string;
  defaultLeadDays?: number;
  notes: string;
  active: boolean;
};
const configs = {
  customers: {
    title: "Clientes",
    description: "Cadastro comercial usado nas ordens de produção.",
    icon: UsersRound,
    endpoint: "/customers",
    permission: "customers",
    schema: customerSchema,
  },
  products: {
    title: "Produtos",
    description:
      "Modelos de cortinas, persianas e ferragens em uma estrutura única.",
    icon: Boxes,
    endpoint: "/products",
    permission: "products",
    schema: productSchema,
  },
  materials: {
    title: "Materiais e tecidos",
    description:
      "Tecidos, trilhos, varões e componentes associados à produção.",
    icon: PackageSearch,
    endpoint: "/materials",
    permission: "materials",
    schema: materialSchema,
  },
} as const;
export function CatalogPage({ resource }: { resource: keyof typeof configs }) {
  const config = configs[resource];
  const qc = useQueryClient();
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [search, setSearch] = useState("");
  const [materialUsage, setMaterialUsage] = useState("ALL");
  const [dialog, setDialog] = useState(false);
  const [editing, setEditing] = useState<CatalogItem | null>(null);
  const query = useQuery({
    queryKey: [resource, page, pageSize, search, materialUsage],
    queryFn: () =>
      api<ListResult<CatalogItem>>(
        `${config.endpoint}?page=${page}&pageSize=${pageSize}&search=${encodeURIComponent(search)}${resource === "materials" && materialUsage !== "ALL" ? `&materialUsage=${materialUsage}` : ""}`,
      ),
  });
  const skuFamilies = useQuery({
    queryKey: ["product-sku-families"],
    queryFn: () => api<SkuFamilyOption[]>("/product-sku-families"),
    enabled: resource === "products",
  });
  useEffect(() => setPage(1), [search, pageSize]);
  const save = useMutation({
    mutationFn: (values: CatalogForm) =>
      api<CatalogItem>(
        editing ? `${config.endpoint}/${editing.id}` : config.endpoint,
        { method: editing ? "PATCH" : "POST", body: JSON.stringify(values) },
      ),
    onSuccess: () => {
      toast.success(editing ? "Registro atualizado." : "Registro criado.");
      setDialog(false);
      setEditing(null);
      qc.invalidateQueries({ queryKey: [resource] });
      qc.invalidateQueries({ queryKey: ["select-options"] });
    },
    onError: (error) => toast.error(error.message),
  });
  const archive = useMutation({
    mutationFn: (id: string) =>
      api(`${config.endpoint}/${id}`, { method: "DELETE" }),
    onSuccess: () => {
      toast.success("Registro arquivado.");
      qc.invalidateQueries({ queryKey: [resource] });
      qc.invalidateQueries({ queryKey: ["select-options"] });
    },
    onError: (error) => toast.error(error.message),
  });
  const columns = useMemo<ColumnDef<CatalogItem>[]>(
    () => [
      {
        id: "identifier",
        header: resource === "customers" ? "Cliente" : "Código",
        cell: ({ row }) => (
          <div>
            <p className="font-semibold">
              {resource === "customers"
                ? `${row.original.code} · ${row.original.name}`
                : (row.original.code ?? row.original.sku)}
            </p>
            {resource === "customers" && row.original.tradeName && (
              <p className="text-[11px] text-muted-foreground">
                {row.original.tradeName}
              </p>
            )}
          </div>
        ),
      },
      {
        id: "description",
        header: "Descrição",
        cell: ({ row }) => (
          <span
            className="max-w-[420px] truncate"
            title={row.original.description ?? row.original.notes}
          >
            {row.original.description ?? row.original.notes ?? "—"}
          </span>
        ),
      },
      ...(resource !== "customers"
        ? [
            {
              id: "classification",
              header: resource === "products" ? "Categoria" : "Tipo",
              cell: ({ row }: { row: { original: CatalogItem } }) => (
                <span>
                  {row.original.skuFamily?.name ??
                    labels[row.original.category ?? row.original.type ?? ""] ??
                    row.original.category ??
                    row.original.type}
                </span>
              ),
            },
          ]
        : []),
      ...(resource === "materials"
        ? [
            {
              id: "usage",
              header: "Aplicação",
              cell: ({ row }: { row: { original: CatalogItem } }) =>
                usageLabels[row.original.usage ?? "COMMON"],
            },
          ]
        : []),
      ...(resource !== "customers"
        ? [
            {
              id: "unit",
              header: "Unidade",
              cell: ({ row }: { row: { original: CatalogItem } }) => (
                <span className="font-mono text-[11px]">
                  {row.original.unit}
                </span>
              ),
            },
          ]
        : []),
      {
        id: "status",
        header: "Status",
        cell: ({ row }) => (
          <StatusBadge
            status={row.original.active ? "COMPLETED" : "CANCELED"}
            label={row.original.active ? "Ativo" : "Inativo"}
          />
        ),
      },
      {
        id: "actions",
        header: "Ações",
        enableHiding: false,
        cell: ({ row }) => (
          <div className="flex w-20 items-center justify-end gap-1">
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  className="size-8"
                  aria-label={`Editar ${row.original.name ?? row.original.description}`}
                  onClick={() => {
                    setEditing(row.original);
                    setDialog(true);
                  }}
                >
                  <Edit3 className="size-4" />
                </Button>
              </TooltipTrigger>
              <TooltipContent>Editar</TooltipContent>
            </Tooltip>
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  className="size-8 text-destructive"
                  aria-label={`Arquivar ${row.original.name ?? row.original.description}`}
                  disabled={!row.original.active || archive.isPending}
                  onClick={() =>
                    confirm(
                      "Arquivar este registro? O histórico será preservado.",
                    ) && archive.mutate(row.original.id)
                  }
                >
                  <Archive className="size-4" />
                </Button>
              </TooltipTrigger>
              <TooltipContent>Arquivar</TooltipContent>
            </Tooltip>
          </div>
        ),
      },
    ],
    [archive, resource],
  );
  return (
    <>
      <PageHeader
        title={config.title}
        description={config.description}
        icon={config.icon}
        action={
          <Button
            onClick={() => {
              setEditing(null);
              setDialog(true);
            }}
          >
            <Plus className="size-4" />
            Novo{" "}
            {resource === "customers"
              ? "cliente"
              : resource === "products"
                ? "produto"
                : "material"}
          </Button>
        }
      />
      <ConfigurableTable
        toolbar={
          resource === "materials" ? (
            <SearchableSelect
              label="Aplicação do material"
              value={materialUsage}
              onValueChange={(value) => {
                setMaterialUsage(value);
                setPage(1);
              }}
              options={[{ value: "ALL", label: "Todos" }, ...usageOptions]}
              className="w-full sm:w-48"
            />
          ) : undefined
        }
        listKey={`catalog-${resource}`}
        columns={columns}
        data={query.data?.items ?? []}
        total={query.data?.total ?? 0}
        page={page}
        pageSize={pageSize}
        search={search}
        onSearchChange={setSearch}
        onPageChange={setPage}
        onPageSizeChange={setPageSize}
        loading={query.isLoading}
        error={query.isError}
        emptyAction={{
          label: "Criar primeiro registro",
          onClick: () => setDialog(true),
        }}
      />
      <CatalogDialog
        resource={resource}
        item={editing}
        open={dialog}
        onOpenChange={setDialog}
        saving={save.isPending}
        skuFamilies={skuFamilies.data ?? []}
        onSave={(values) => save.mutate(values)}
      />
    </>
  );
}
const labels: Record<string, string> = {
  CURTAIN: "Cortina",
  BLIND: "Persiana",
  HARDWARE: "Ferragem",
  FABRIC: "Tecido",
  RAIL: "Trilho",
  ROD: "Varão",
  COMPONENT: "Componente",
  OTHER: "Outro",
};
const usageLabels = {
  COMMON: "Uso comum",
  CURTAIN: "Cortinas",
  BLIND: "Persianas",
  HARDWARE: "Ferragens",
};
const usageOptions = Object.entries(usageLabels).map(([value, label]) => ({
  value,
  label,
}));
function CatalogDialog({
  resource,
  item,
  open,
  onOpenChange,
  saving,
  skuFamilies,
  onSave,
}: {
  resource: keyof typeof configs;
  item: CatalogItem | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  saving: boolean;
  skuFamilies: SkuFamilyOption[];
  onSave: (values: CatalogForm) => void;
}) {
  const config = configs[resource];
  const defaults = useMemo<CatalogForm>(
    () => ({
      name: "",
      tradeName: "",
      code: "",
      sku: "",
      description: "",
      category: "CURTAIN",
      type: "FABRIC",
      usage: "COMMON",
      unit: resource === "materials" ? "M" : "UN",
      defaultLeadDays: undefined,
      notes: "",
      active: true,
    }),
    [resource],
  );
  const form = useForm<CatalogForm>({
    resolver: zodResolver(config.schema) as unknown as Resolver<CatalogForm>,
    defaultValues: defaults,
  });
  useEffect(() => {
    if (open)
      form.reset({
        ...defaults,
        ...(item ?? {}),
        category:
          (item?.category as CatalogForm["category"]) ?? defaults.category,
        type: (item?.type as CatalogForm["type"]) ?? defaults.type,
        notes: item?.notes ?? "",
      });
  }, [open, item, form, defaults]);
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>
            {item ? "Editar" : "Novo"}{" "}
            {resource === "customers"
              ? "cliente"
              : resource === "products"
                ? "produto"
                : "material"}
          </DialogTitle>
          <DialogDescription>
            Campos marcados são validados antes do envio.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={form.handleSubmit(onSave)} className="space-y-4">
          {resource === "customers" ? (
            <>
              <Field
                label="Nome / razão social"
                error={form.formState.errors.name?.message}
              >
                <Input {...form.register("name")} />
              </Field>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Nome fantasia">
                  <Input {...form.register("tradeName")} />
                </Field>
                <Field label="Código do cliente">
                  <Input
                    value={item?.code ?? "Gerado ao salvar (C0001, C0002…)"}
                    disabled
                    className="font-mono"
                  />
                </Field>
              </div>
            </>
          ) : (
            <>
              <div className="grid gap-4 sm:grid-cols-[.8fr_1.2fr]">
                <Field
                  label="Código / SKU"
                  error={
                    (form.formState.errors.code ?? form.formState.errors.sku)
                      ?.message
                  }
                >
                  {resource === "products" ? (
                    <Input
                      value={item?.sku ?? "Gerado automaticamente ao salvar"}
                      disabled
                    />
                  ) : (
                    <Input {...form.register("code")} />
                  )}
                </Field>
                <Field label="Unidade">
                  <Input {...form.register("unit")} />
                </Field>
              </div>
              <Field
                label="Descrição"
                error={form.formState.errors.description?.message}
              >
                <Input {...form.register("description")} />
              </Field>
              {resource === "products" ? (
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="Categoria">
                    <SearchableSelect
                      label="Categoria"
                      value={form.watch("category")}
                      disabled={!!item}
                      onValueChange={(value) =>
                        form.setValue(
                          "category",
                          value as CatalogForm["category"],
                        )
                      }
                      options={skuFamilies
                        .filter(
                          (family) =>
                            family.active || family.category === item?.category,
                        )
                        .map((family) => ({
                          value: family.category,
                          label: `${family.name} (${family.prefix})`,
                        }))}
                    />
                    {item && (
                      <p className="mt-1 text-[11px] text-muted-foreground">
                        Categoria e SKU são estruturais. Altere o prefixo em
                        Configurações e ressincronize a família.
                      </p>
                    )}
                  </Field>
                  <Field label="Prazo padrão (dias úteis)">
                    <Input
                      type="number"
                      min="1"
                      {...form.register("defaultLeadDays", {
                        valueAsNumber: true,
                      })}
                    />
                  </Field>
                </div>
              ) : (
                <Field label="Tipo">
                  <SearchableSelect
                    label="Tipo de material"
                    value={form.watch("type")}
                    onValueChange={(value) =>
                      form.setValue("type", value as CatalogForm["type"])
                    }
                    options={[
                      { value: "FABRIC", label: "Tecido" },
                      { value: "RAIL", label: "Trilho" },
                      { value: "ROD", label: "Varão" },
                      { value: "COMPONENT", label: "Componente" },
                      { value: "OTHER", label: "Outro" },
                    ]}
                  />
                </Field>
              )}
            </>
          )}
          {resource === "materials" && (
            <Field
              label="Aplicação"
              error={form.formState.errors.usage?.message}
            >
              <SearchableSelect
                label="Aplicação"
                value={form.watch("usage")}
                onValueChange={(value) =>
                  form.setValue("usage", value as CatalogForm["usage"], {
                    shouldDirty: true,
                    shouldValidate: true,
                  })
                }
                options={usageOptions}
              />
              <p className="text-xs text-muted-foreground">
                Uso comum fica disponível para cortinas, persianas e ferragens.
                Reclassificar não altera os materiais já associados às OPs.
              </p>
            </Field>
          )}
          <Field label="Observações">
            <Textarea rows={3} {...form.register("notes")} />
          </Field>
          <label className="flex items-center justify-between rounded-md border p-3">
            <span>
              <span className="block text-sm font-medium">Registro ativo</span>
              <span className="text-xs text-muted-foreground">
                Disponível para novas ordens
              </span>
            </span>
            <Switch
              checked={form.watch("active")}
              onCheckedChange={(value) => form.setValue("active", value)}
            />
          </label>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
            >
              Cancelar
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? (
                <>
                  <Loader2 className="size-4 animate-spin" />
                  Salvando…
                </>
              ) : (
                "Salvar"
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
function Field({
  label,
  error,
  children,
}: {
  label: string;
  error?: string;
  children: React.ReactNode;
}) {
  const inputId = useId();
  const errorId = `${inputId}-error`;
  const control = isValidElement(children)
    ? cloneElement(
        children as ReactElement<{
          id?: string;
          "aria-invalid"?: boolean;
          "aria-describedby"?: string;
        }>,
        {
          id: inputId,
          "aria-invalid": Boolean(error),
          "aria-describedby": error ? errorId : undefined,
        },
      )
    : children;
  return (
    <div className="space-y-2">
      <Label htmlFor={inputId}>{label}</Label>
      {control}
      {error && (
        <p id={errorId} className="text-xs text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}

"use client";
import { zodResolver } from "@hookform/resolvers/zod";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Loader2, Plus, Save, Trash2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Controller,
  useFieldArray,
  useForm,
  type Resolver,
  type UseFormReturn,
} from "react-hook-form";
import { toast } from "sonner";
import {
  orderSchema,
  allocateOrderTotal,
  parseCurrencyInput,
} from "@expertex/shared";
import { api, formatCurrency, formatNumber } from "@/lib/api";
import type { User } from "@/lib/types";
import { CatalogPicker } from "@/components/catalog-picker";
import { PageHeader } from "@/components/page-header";
import { ThirdPartyPicker } from "@/components/third-party-picker";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
type OrderForm = {
  number: string;
  customerId: string;
  releaseDate: string;
  dueDate: string;
  notes: string;
  totalValue?: number;
  distributeTotal: boolean;
  items: Array<{
    productId: string;
    quantity: number;
    unitValue: number;
    dueDate?: string;
    outsourced: boolean;
    thirdPartyId?: string;
    notes: string;
    materials: Array<{ materialId: string; quantity: number; unit: string }>;
  }>;
};
export default function NewOrderPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const userQuery = useQuery({
    queryKey: ["me"],
    queryFn: () => api<User>("/auth/me"),
  });
  const canSetFinancial =
    userQuery.data?.permissions.includes("orders:bill") ?? false;
  const form = useForm<OrderForm>({
    resolver: zodResolver(orderSchema) as unknown as Resolver<OrderForm>,
    defaultValues: {
      number: "",
      customerId: "",
      releaseDate: new Date().toISOString().slice(0, 10),
      dueDate: "",
      notes: "",
      distributeTotal: false,
      items: [
        {
          productId: "",
          quantity: 1,
          unitValue: 0,
          outsourced: false,
          thirdPartyId: "",
          notes: "",
          materials: [],
        },
      ],
    },
  });
  const outsourced = form.watch("items.0.outsourced");
  const thirdPartyId = form.watch("items.0.thirdPartyId") ?? "";
  const setOutsourcing = (enabled: boolean, partyId: string) => {
    form.getValues("items").forEach((_, index) => {
      form.setValue(`items.${index}.outsourced`, enabled, {
        shouldDirty: true,
      });
      form.setValue(`items.${index}.thirdPartyId`, enabled ? partyId : "", {
        shouldDirty: true,
      });
    });
  };
  const items = useFieldArray({ control: form.control, name: "items" });
  const totalValue = form.watch("totalValue");
  const distributeTotal = form.watch("distributeTotal");
  const watchedItems = form.watch("items");
  let preview: number[] | undefined;
  if (distributeTotal && typeof totalValue === "number") {
    try {
      preview = allocateOrderTotal(
        totalValue,
        watchedItems.map((item) => item.quantity),
      );
    } catch {
      /* Campos ainda incompletos são tratados pelo formulário. */
    }
  }
  const submit = form.handleSubmit(async (values) => {
    try {
      const created = await api<{ id: string }>("/orders", {
        method: "POST",
        body: JSON.stringify(
          canSetFinancial
            ? values
            : { ...values, totalValue: undefined, distributeTotal: false },
        ),
      });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["pcp"] }),
        queryClient.invalidateQueries({ queryKey: ["pcp-calendar"] }),
        queryClient.invalidateQueries({ queryKey: ["orders-production"] }),
        queryClient.invalidateQueries({
          queryKey: ["orders-production-calendar"],
        }),
        queryClient.invalidateQueries({ queryKey: ["orders"] }),
      ]);
      toast.success("Ordem criada e disponibilizada no PCP.");
      router.push(
        `/pedidos/${created.id}${canSetFinancial && userQuery.data?.permissions.includes("pcp:view") ? "?origem=pcp" : ""}`,
      );
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Falha ao criar ordem.",
      );
    }
  });
  return (
    <>
      <PageHeader
        title="Nova ordem de produção"
        description="Cadastre a OS operacional com seus prazos, produtos e materiais para acompanhamento da fábrica."
        action={
          <Button variant="outline" asChild>
            <Link href="/pedidos">
              <ArrowLeft className="size-4" />
              Voltar
            </Link>
          </Button>
        }
      />
      <form onSubmit={submit} className="space-y-5">
        <Card className="shadow-card">
          <CardHeader>
            <CardTitle className="text-base">Dados da ordem</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
            <Field
              label="Número da OS"
              error={form.formState.errors.number?.message}
            >
              <Input className="font-mono" {...form.register("number")} />
            </Field>
            <Field
              label="Cliente"
              error={form.formState.errors.customerId?.message}
            >
              <Controller
                control={form.control}
                name="customerId"
                render={({ field }) => (
                  <CatalogPicker
                    resource="customers"
                    value={field.value}
                    onValueChange={field.onChange}
                    onBlur={field.onBlur}
                    invalid={!!form.formState.errors.customerId}
                  />
                )}
              />
            </Field>
            <Field
              label="Data de liberação"
              error={form.formState.errors.releaseDate?.message}
            >
              <Input type="date" {...form.register("releaseDate")} />
            </Field>
            <Field
              label="Prazo da ordem"
              error={form.formState.errors.dueDate?.message}
            >
              <Input type="date" {...form.register("dueDate")} />
            </Field>
            <div className="md:col-span-2 xl:col-span-4">
              <Field label="Observações">
                <Textarea rows={2} {...form.register("notes")} />
              </Field>
            </div>
          </CardContent>
        </Card>
        {canSetFinancial && (
          <Card className="shadow-card">
            <CardHeader>
              <CardTitle className="text-base">Valor do pedido</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="max-w-sm">
                <Field
                  label="Valor total do pedido (R$)"
                  error={form.formState.errors.totalValue?.message}
                >
                  <Input
                    id="order-total"
                    aria-label="Valor total do pedido (R$)"
                    aria-invalid={!!form.formState.errors.totalValue}
                    aria-describedby="order-total-help"
                    inputMode="decimal"
                    placeholder="0,00"
                    {...form.register("totalValue", {
                      setValueAs: parseCurrencyInput,
                    })}
                  />
                </Field>
              </div>
              <label className="flex min-h-11 cursor-pointer items-center gap-2 text-sm">
                <Checkbox
                  checked={distributeTotal}
                  onCheckedChange={(checked) =>
                    form.setValue("distributeTotal", checked === true, {
                      shouldDirty: true,
                      shouldValidate: form.formState.isSubmitted,
                    })
                  }
                />
                Distribuir o valor entre os itens
              </label>
              <p
                id="order-total-help"
                className="text-sm text-muted-foreground"
              >
                {distributeTotal
                  ? "O total será distribuído proporcionalmente às quantidades. A soma dos itens mantém todos os centavos do valor informado."
                  : "O valor fica apenas no pedido, sem definir preços para os produtos. Os indicadores gerais consideram as quantidades para o acompanhamento financeiro."}{" "}
                O preenchimento é opcional.
              </p>
              {typeof totalValue === "number" &&
                Number.isFinite(totalValue) &&
                totalValue >= 0 && (
                  <p className="text-sm font-semibold tabular-nums">
                    Total do pedido: {formatCurrency(totalValue)}
                  </p>
                )}
              {preview && (
                <div className="rounded-lg border bg-muted/40 p-3">
                  <p className="mb-2 text-sm font-semibold">
                    Prévia da distribuição
                  </p>
                  <ul className="space-y-2">
                    {preview.map((value, index) => (
                      <li
                        key={items.fields[index]?.id ?? index}
                        className="flex items-center justify-between gap-3 text-sm"
                      >
                        <span>
                          Item {index + 1} ·{" "}
                          {formatNumber(watchedItems[index].quantity, 3)}{" "}
                          unidades
                        </span>
                        <span className="font-semibold tabular-nums">
                          {formatCurrency(value)}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </CardContent>
          </Card>
        )}
        <Card className="shadow-card">
          <CardHeader>
            <CardTitle className="text-base">Execução da ordem</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <label className="flex min-h-11 items-center gap-2 text-sm">
              <Checkbox
                checked={outsourced}
                onCheckedChange={(checked) =>
                  setOutsourcing(checked === true, thirdPartyId)
                }
              />
              Terceirizar a ordem inteira
            </label>
            <p className="text-sm text-muted-foreground">
              A ordem terceirizada fica somente na aba Terceiros e mantém seu
              prazo na agenda.
            </p>
            {outsourced && (
              <Field
                label="Terceiro responsável *"
                error={form.formState.errors.items?.[0]?.thirdPartyId?.message}
              >
                <ThirdPartyPicker
                  value={thirdPartyId}
                  onChange={(id) => setOutsourcing(true, id)}
                />
              </Field>
            )}
          </CardContent>
        </Card>
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-xl font-semibold">Itens da produção</h2>
            <p className="text-sm text-muted-foreground">
              Cada item mantém seu próprio status, prazo e consumo de materiais.
            </p>
          </div>
          <Button
            type="button"
            variant="outline"
            onClick={() =>
              items.append({
                productId: "",
                quantity: 1,
                unitValue: 0,
                outsourced,
                thirdPartyId,
                notes: "",
                materials: [],
              })
            }
          >
            <Plus className="size-4" />
            Adicionar item
          </Button>
        </div>
        {items.fields.map((item, index) => (
          <OrderItemForm
            key={item.id}
            index={index}
            form={form}
            remove={() => items.remove(index)}
            canRemove={items.fields.length > 1}
          />
        ))}
        <div className="sticky bottom-4 flex justify-end rounded-lg border bg-card/95 p-3 shadow-lg backdrop-blur">
          <Button type="submit" disabled={form.formState.isSubmitting}>
            {form.formState.isSubmitting ? (
              <>
                <Loader2 className="size-4 animate-spin" />
                Salvando…
              </>
            ) : (
              <>
                <Save className="size-4" />
                Criar ordem
              </>
            )}
          </Button>
        </div>
      </form>
    </>
  );
}
function OrderItemForm({
  index,
  form,
  remove,
  canRemove,
}: {
  index: number;
  form: UseFormReturn<OrderForm>;
  remove: () => void;
  canRemove: boolean;
}) {
  const links = useFieldArray({
    control: form.control,
    name: `items.${index}.materials`,
  });

  return (
    <Card className="shadow-card">
      <CardHeader className="flex-row items-center justify-between">
        <CardTitle className="text-base">Item {index + 1}</CardTitle>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label={`Remover item ${index + 1}`}
          disabled={!canRemove}
          onClick={remove}
        >
          <Trash2 className="size-4 text-destructive" />
        </Button>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          <Field
            label="Produto"
            error={form.formState.errors.items?.[index]?.productId?.message}
          >
            <Controller
              control={form.control}
              name={`items.${index}.productId`}
              render={({ field }) => (
                <CatalogPicker
                  resource="products"
                  label={`Produto do item ${index + 1}`}
                  value={field.value}
                  onValueChange={field.onChange}
                  onBlur={field.onBlur}
                  invalid={!!form.formState.errors.items?.[index]?.productId}
                />
              )}
            />
          </Field>
          <Field label="Quantidade">
            <Input
              type="number"
              min="0.001"
              step="0.001"
              {...form.register(`items.${index}.quantity`, {
                valueAsNumber: true,
              })}
            />
          </Field>
          <Field label="Prazo específico">
            <Input type="date" {...form.register(`items.${index}.dueDate`)} />
          </Field>
        </div>
        <Field label="Observação do item">
          <Input {...form.register(`items.${index}.notes`)} />
        </Field>
        <div className="rounded-lg bg-muted/60 p-3">
          <div className="mb-3 flex items-center justify-between">
            <p className="text-xs font-semibold uppercase tracking-wider">
              Tecidos e materiais
            </p>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() =>
                links.append({ materialId: "", quantity: 1, unit: "M" })
              }
            >
              <Plus className="size-3.5" />
              Associar
            </Button>
          </div>
          {links.fields.length === 0 ? (
            <p className="text-xs text-muted-foreground">
              Nenhum material associado. Isso pode ser feito agora ou depois.
            </p>
          ) : (
            <div className="space-y-2">
              {links.fields.map((link, materialIndex) => (
                <div
                  key={link.id}
                  className="grid gap-2 sm:grid-cols-[1fr_120px_90px_36px]"
                >
                  <Controller
                    control={form.control}
                    name={`items.${index}.materials.${materialIndex}.materialId`}
                    render={({ field }) => (
                      <CatalogPicker
                        resource="materials"
                        label={`Material ${materialIndex + 1} do item ${index + 1}`}
                        value={field.value}
                        onValueChange={field.onChange}
                        onBlur={field.onBlur}
                        invalid={
                          !!form.formState.errors.items?.[index]?.materials?.[
                            materialIndex
                          ]?.materialId
                        }
                        onSelectOption={(material) => {
                          if (material.unit)
                            form.setValue(
                              `items.${index}.materials.${materialIndex}.unit`,
                              material.unit,
                            );
                        }}
                      />
                    )}
                  />
                  <Input
                    aria-label="Quantidade do material"
                    type="number"
                    min="0.001"
                    step="0.001"
                    {...form.register(
                      `items.${index}.materials.${materialIndex}.quantity`,
                      { valueAsNumber: true },
                    )}
                  />
                  <Input
                    aria-label="Unidade do material"
                    {...form.register(
                      `items.${index}.materials.${materialIndex}.unit`,
                    )}
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label="Remover material"
                    onClick={() => links.remove(materialIndex)}
                  >
                    <Trash2 className="size-4" />
                  </Button>
                </div>
              ))}
            </div>
          )}
        </div>
      </CardContent>
    </Card>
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
  return (
    <div className="space-y-2">
      <Label>{label}</Label>
      {children}
      {error && <p className="text-xs text-destructive">{error}</p>}
    </div>
  );
}

"use client";
import { zodResolver } from "@hookform/resolvers/zod";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Loader2, Plus, Save, Trash2 } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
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
  sumOrderItemTotals,
} from "@expertex/shared";
import { api, formatCurrency } from "@/lib/api";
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
import { SearchableSelect } from "@/components/searchable-select";
type OrderForm = {
  number: string;
  customerId: string;
  releaseDate: string;
  dueDate: string;
  notes: string;
  totalValue?: number;
  items: Array<{
    clientId: string;
    parentClientId?: string | null;
    productCategory?: string;
    productLabel?: string;
    productId: string;
    quantity: number;
    unitValue: number;
    lineTotal: number;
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
      items: [
        {
          clientId: crypto.randomUUID(),
          productId: "",
          quantity: 1,
          unitValue: 0,
          lineTotal: 0,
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
  const [distributionInput, setDistributionInput] = useState("");
  const [distributionPending, setDistributionPending] = useState(false);
  const [distributionError, setDistributionError] = useState("");
  const watchedItems = form.watch("items");
  let totalValue: number | undefined;
  try {
    totalValue = sumOrderItemTotals(
      watchedItems.map((item) => item.lineTotal ?? 0),
    );
  } catch {
    /* A validação de cada campo informa o erro ao salvar. */
  }
  const distribute = () => {
    try {
      const amount = parseCurrencyInput(distributionInput);
      if (amount === undefined)
        throw new Error("Informe o valor para distribuir.");
      const values = allocateOrderTotal(
        amount,
        form.getValues("items").map((item) => item.quantity),
      );
      values.forEach((value, index) =>
        form.setValue(`items.${index}.lineTotal`, value, {
          shouldDirty: true,
          shouldValidate: form.formState.isSubmitted,
        }),
      );
      setDistributionError("");
      setDistributionPending(false);
      toast.success("Valor distribuído entre os itens.");
    } catch (error) {
      setDistributionError(
        error instanceof Error
          ? error.message
          : "Revise o valor e as quantidades antes de distribuir.",
      );
    }
  };
  const submit = form.handleSubmit(async (values) => {
    try {
      const sum = sumOrderItemTotals(
        values.items.map((item) => item.lineTotal ?? 0),
      );
      if (
        canSetFinancial &&
        distributionPending &&
        parseCurrencyInput(distributionInput) !== sum
      ) {
        setDistributionError(
          "O valor informado ainda não corresponde à soma dos itens. Clique em Distribuir ou limpe o campo para usar os valores dos itens.",
        );
        return;
      }
      const created = await api<{ id: string }>("/orders", {
        method: "POST",
        body: JSON.stringify(
          canSetFinancial
            ? { ...values, totalValue: sum }
            : {
                ...values,
                totalValue: undefined,
                items: values.items.map((item) => ({
                  ...item,
                  lineTotal: undefined,
                })),
              },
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
              <CardTitle className="text-base">
                Distribuir valor do pedido
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
                <div className="w-full space-y-2 sm:max-w-sm">
                  <Label htmlFor="distribution-amount">
                    Valor para distribuir (R$)
                  </Label>
                  <Input
                    id="distribution-amount"
                    inputMode="decimal"
                    placeholder="0,00"
                    value={distributionInput}
                    aria-invalid={!!distributionError}
                    aria-describedby="distribution-help distribution-error"
                    onChange={(event) => {
                      setDistributionInput(event.target.value);
                      setDistributionPending(!!event.target.value.trim());
                      setDistributionError("");
                    }}
                  />
                </div>
                <Button type="button" variant="outline" onClick={distribute}>
                  Distribuir
                </Button>
              </div>
              <p
                id="distribution-help"
                className="text-sm text-muted-foreground"
              >
                Distribui proporcionalmente às quantidades e preenche os valores
                abaixo. Você pode ajustá-los em cada item. Distribuir novamente
                substitui os valores dos itens.
              </p>
              {distributionError && (
                <p
                  id="distribution-error"
                  role="alert"
                  className="text-sm text-destructive"
                >
                  {distributionError}
                </p>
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
        <div className="flex flex-wrap items-center justify-between gap-3">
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
                clientId: crypto.randomUUID(),
                productId: "",
                quantity: 1,
                unitValue: 0,
                lineTotal: 0,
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
          <Button
            type="button"
            variant="outline"
            onClick={() =>
              items.append({
                clientId: crypto.randomUUID(),
                productId: "",
                productCategory: "HARDWARE",
                quantity: 1,
                unitValue: 0,
                lineTotal: 0,
                outsourced,
                thirdPartyId,
                notes: "",
                materials: [],
              })
            }
          >
            <Plus className="size-4" /> Adicionar ferragem avulsa
          </Button>
        </div>
        {items.fields.map((item, index) => (
          <OrderItemForm
            key={item.id}
            index={index}
            form={form}
            remove={() => {
              form.getValues("items").forEach((row, rowIndex) => {
                if (row.parentClientId === item.clientId)
                  form.setValue(`items.${rowIndex}.parentClientId`, null);
              });
              items.remove(index);
            }}
            addHardware={() =>
              items.append({
                clientId: crypto.randomUUID(),
                parentClientId: item.clientId,
                productId: "",
                productCategory: "HARDWARE",
                quantity: 1,
                unitValue: 0,
                lineTotal: 0,
                outsourced,
                thirdPartyId,
                notes: "",
                materials: [],
              })
            }
            canRemove={items.fields.length > 1}
            canSetFinancial={canSetFinancial}
          />
        ))}
        <div className="sticky bottom-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-card/95 p-3 shadow-lg backdrop-blur">
          {canSetFinancial && (
            <div role="status">
              <p className="text-sm font-semibold tabular-nums">
                Total do pedido:{" "}
                {totalValue === undefined
                  ? "Revise os valores dos itens"
                  : formatCurrency(totalValue)}
              </p>
              <p className="text-xs text-muted-foreground">
                Soma dos valores dos itens.
              </p>
              {form.formState.errors.totalValue?.message && (
                <p className="text-xs text-destructive">
                  {form.formState.errors.totalValue.message}
                </p>
              )}
            </div>
          )}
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
  canSetFinancial,
  addHardware,
}: {
  index: number;
  form: UseFormReturn<OrderForm>;
  remove: () => void;
  canRemove: boolean;
  canSetFinancial: boolean;
  addHardware: () => void;
}) {
  const links = useFieldArray({
    control: form.control,
    name: `items.${index}.materials`,
  });
  const category = form.watch(`items.${index}.productCategory`);
  const isHardware = category === "HARDWARE";
  const parentOptions = form.watch("items").flatMap((item, itemIndex) =>
    ["CURTAIN", "BLIND"].includes(item.productCategory ?? "") &&
    itemIndex !== index
      ? [
          {
            value: item.clientId,
            label: `Item ${itemIndex + 1} · ${item.productLabel ?? "Cortina/persiana"}`,
          },
        ]
      : [],
  );

  return (
    <Card className="shadow-card">
      <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
        <CardTitle className="text-base">
          {isHardware ? "Ferragem" : "Item"} {index + 1}
        </CardTitle>
        {!isHardware && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={addHardware}
            disabled={!form.watch(`items.${index}.productId`)}
          >
            <Plus className="size-4" /> Adicionar trilho ou varão
          </Button>
        )}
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
                  category={isHardware ? "HARDWARE" : undefined}
                  label={`Produto do item ${index + 1}`}
                  value={field.value}
                  onValueChange={field.onChange}
                  onSelectOption={(product) => {
                    form.setValue(
                      `items.${index}.productCategory`,
                      product.category,
                    );
                    form.setValue(`items.${index}.productLabel`, product.label);
                    if (product.category !== "HARDWARE")
                      form.setValue(`items.${index}.parentClientId`, null);
                  }}
                  onBlur={field.onBlur}
                  invalid={!!form.formState.errors.items?.[index]?.productId}
                />
              )}
            />
          </Field>
          <Field
            label={isHardware ? "Metragem total (m)" : "Quantidade"}
            error={form.formState.errors.items?.[index]?.quantity?.message}
          >
            <Input
              aria-label={
                isHardware
                  ? `Metragem total da ferragem ${index + 1}`
                  : `Quantidade do item ${index + 1}`
              }
              type="number"
              min="0.001"
              step="0.001"
              {...form.register(`items.${index}.quantity`, {
                valueAsNumber: true,
              })}
            />
            {isHardware && (
              <p className="text-xs text-muted-foreground">
                Informe a metragem total deste modelo, já somada.
              </p>
            )}
          </Field>
          <Field label="Prazo específico">
            <Input type="date" {...form.register(`items.${index}.dueDate`)} />
          </Field>
          {canSetFinancial && (
            <Field
              label="Valor do item (R$)"
              error={form.formState.errors.items?.[index]?.lineTotal?.message}
            >
              <Input
                aria-label={`Valor do item ${index + 1} (R$)`}
                inputMode="decimal"
                placeholder="0,00"
                aria-invalid={!!form.formState.errors.items?.[index]?.lineTotal}
                {...form.register(`items.${index}.lineTotal`, {
                  setValueAs: (value) => parseCurrencyInput(value) ?? 0,
                })}
              />
              <p className="text-xs text-muted-foreground">
                Valor total deste item, considerando a quantidade.
              </p>
            </Field>
          )}
        </div>
        {isHardware && (
          <Field
            label="Vincular a uma cortina ou persiana"
            error={
              form.formState.errors.items?.[index]?.parentClientId?.message
            }
          >
            <SearchableSelect
              label={`Vínculo da ferragem ${index + 1}`}
              value={
                form.watch(`items.${index}.parentClientId`) ?? "STANDALONE"
              }
              onValueChange={(value) =>
                form.setValue(
                  `items.${index}.parentClientId`,
                  value === "STANDALONE" ? null : value,
                  { shouldDirty: true },
                )
              }
              options={[
                { value: "STANDALONE", label: "Ferragem avulsa" },
                ...parentOptions,
              ]}
            />
          </Field>
        )}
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
                        disabled={!form.watch(`items.${index}.productId`)}
                        productId={form.watch(`items.${index}.productId`)}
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

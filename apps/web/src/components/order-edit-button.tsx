"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { orderEditSchema, type OrderEditInput } from "@expertex/shared";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2, Pencil, Plus, Save, Trash2 } from "lucide-react";
import { useState, type ReactNode } from "react";
import {
  Controller,
  useFieldArray,
  useForm,
  type UseFormReturn,
} from "react-hook-form";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { invalidateOrderViews } from "@/lib/order-views";
import type { Order, OrderItem, User } from "@/lib/types";
import { CatalogPicker } from "@/components/catalog-picker";
import { ThirdPartyPicker } from "@/components/third-party-picker";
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
import { Textarea } from "@/components/ui/textarea";
import { SearchableSelect } from "@/components/searchable-select";

export function OrderEditButton({
  order,
  compact = false,
}: {
  order: Order;
  compact?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const fullOrder = useQuery({
    queryKey: ["order", order.id],
    queryFn: () => api<Order>(`/orders/${order.id}`),
    enabled: open && !!order.categoryScope,
    staleTime: 0,
  });
  const user = useQuery({
    queryKey: ["me"],
    queryFn: () => api<User>("/auth/me"),
  });
  if (
    !user.data?.permissions.includes("orders:edit") ||
    !user.data?.permissions.includes("pcp:view") ||
    order.archivedAt
  )
    return null;
  return (
    <>
      <Button
        type="button"
        variant={compact ? "ghost" : "outline"}
        size={compact ? "icon" : "default"}
        className={compact ? "size-11 shrink-0 sm:size-8" : undefined}
        aria-label={`Editar OP ${order.number}`}
        title="Editar ordem"
        onClick={() => setOpen(true)}
      >
        <Pencil className="size-4" />
        {!compact && "Editar OP"}
      </Button>
      {open &&
        (!order.categoryScope ||
          (fullOrder.data && !fullOrder.isFetching && !fullOrder.isError)) && (
          <OrderEditDialog
            order={order.categoryScope ? fullOrder.data! : order}
            onClose={() => setOpen(false)}
          />
        )}
      {open &&
        order.categoryScope &&
        (!fullOrder.data || fullOrder.isFetching || fullOrder.isError) && (
          <Dialog open onOpenChange={setOpen}>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Carregando a OP completa</DialogTitle>
                <DialogDescription>
                  A edição mantém todos os itens da ordem, inclusive de outras
                  categorias.
                </DialogDescription>
              </DialogHeader>
              {fullOrder.isError ? (
                <Button variant="outline" onClick={() => fullOrder.refetch()}>
                  Tentar novamente
                </Button>
              ) : (
                <Loader2
                  role="status"
                  aria-label="Carregando ordem"
                  className="size-5 animate-spin"
                />
              )}
            </DialogContent>
          </Dialog>
        )}
    </>
  );
}

function OrderEditDialog({
  order,
  onClose,
}: {
  order: Order;
  onClose: () => void;
}) {
  const qc = useQueryClient();
  const form = useForm<OrderEditInput>({
    resolver: zodResolver(orderEditSchema),
    defaultValues: {
      number: order.number,
      customerId: order.customer.id,
      releaseDate: order.releaseDate.slice(0, 10),
      dueDate: order.dueDate.slice(0, 10),
      notes: order.notes ?? "",
      expectedUpdatedAt: order.updatedAt ?? "",
      thirdPartyId:
        order.items.find((item) => item.outsourcing?.thirdParty)?.outsourcing
          ?.thirdParty?.id ?? "",
      items: order.items.map((item) => ({
        id: item.id,
        parentItemId: item.parentItemId ?? null,
        productId: item.product.id,
        quantity: item.quantity,
        dueDate: item.dueDate?.slice(0, 10) ?? "",
        notes: item.notes ?? "",
        materials: item.materials.map((link) => ({
          materialId: link.material.id,
          quantity: link.quantity,
          unit: link.unit,
        })),
      })),
    },
  });
  const itemFields = useFieldArray({
    control: form.control,
    name: "items",
    keyName: "formKey",
  });
  const addHardware = (parentItemId?: string) =>
    itemFields.append({
      id: crypto.randomUUID(),
      newHardware: true,
      parentItemId: parentItemId ?? null,
      productId: "",
      quantity: 1,
      dueDate: "",
      notes: "",
      materials: [],
    });
  const [error, setError] = useState("");
  const pending = form.formState.isSubmitting;
  const errors = form.formState.errors;
  const submit = form.handleSubmit(async (values) => {
    setError("");
    try {
      await api(`/orders/${order.id}`, {
        method: "PATCH",
        body: JSON.stringify(values),
      });
      await invalidateOrderViews(qc);
      toast.success("Ordem de produção atualizada.");
      onClose();
    } catch (error) {
      setError(
        error instanceof Error
          ? error.message
          : "Não foi possível salvar. Tente novamente.",
      );
    }
  });
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !pending) onClose();
      }}
    >
      <DialogContent
        showCloseButton={!pending}
        className="flex max-h-[92dvh] flex-col overflow-hidden p-4 sm:max-w-4xl sm:p-6"
        onEscapeKeyDown={(event) => {
          if (pending) event.preventDefault();
        }}
        onInteractOutside={(event) => {
          if (pending || form.formState.isDirty) event.preventDefault();
        }}
      >
        <DialogHeader className="shrink-0 pr-7">
          <DialogTitle>Editar ordem de produção</DialogTitle>
          <DialogDescription>
            Atualize os dados e os itens da OP #{order.number}. Etapas, valores
            e histórico são preservados.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="flex min-h-0 flex-1 flex-col gap-4">
          <div className="min-h-0 flex-1 overflow-y-auto px-1 pb-1">
            <fieldset
              disabled={pending}
              className="space-y-5 [&_input]:h-11 sm:[&_input]:h-9"
            >
              <section
                className="space-y-4 rounded-lg border p-4"
                aria-labelledby="edit-order-data"
              >
                <h2 id="edit-order-data" className="text-sm font-semibold">
                  Dados da ordem
                </h2>
                <div className="grid gap-4 sm:grid-cols-2">
                  <EditField
                    id="edit-op-number"
                    label="Número da OS"
                    error={errors.number?.message}
                  >
                    <Input
                      id="edit-op-number"
                      maxLength={80}
                      className="font-mono"
                      aria-invalid={!!errors.number}
                      aria-describedby="edit-op-number-error"
                      {...form.register("number")}
                    />
                  </EditField>
                  <EditField label="Cliente" error={errors.customerId?.message}>
                    <Controller
                      control={form.control}
                      name="customerId"
                      render={({ field }) => (
                        <CatalogPicker
                          resource="customers"
                          endpoint="/orders/edit-options/customers"
                          label="Cliente da OP"
                          value={field.value}
                          onValueChange={field.onChange}
                          onBlur={field.onBlur}
                          invalid={!!errors.customerId}
                          initial={{
                            value: order.customer.id,
                            label: order.customer.name,
                            description: order.customer.code,
                          }}
                        />
                      )}
                    />
                  </EditField>
                  <EditField
                    id="edit-op-release"
                    label="Data de liberação"
                    error={errors.releaseDate?.message}
                  >
                    <Input
                      id="edit-op-release"
                      type="date"
                      aria-invalid={!!errors.releaseDate}
                      aria-describedby="edit-op-release-error"
                      {...form.register("releaseDate")}
                    />
                  </EditField>
                  <EditField
                    id="edit-op-due"
                    label="Prazo da ordem"
                    error={errors.dueDate?.message}
                  >
                    <Input
                      id="edit-op-due"
                      type="date"
                      min={form.watch("releaseDate")}
                      aria-invalid={!!errors.dueDate}
                      aria-describedby="edit-op-due-error"
                      {...form.register("dueDate")}
                    />
                  </EditField>
                </div>
                <EditField
                  id="edit-op-notes"
                  label="Observações"
                  error={errors.notes?.message}
                >
                  <Textarea
                    id="edit-op-notes"
                    rows={2}
                    maxLength={4000}
                    {...form.register("notes")}
                  />
                </EditField>
              </section>
              {order.outsourced && (
                <section className="space-y-3 rounded-lg border p-4">
                  <h2 className="text-sm font-semibold">Terceirização</h2>
                  <EditField
                    label="Terceiro responsável"
                    error={errors.thirdPartyId?.message}
                  >
                    <Controller
                      control={form.control}
                      name="thirdPartyId"
                      render={({ field }) => (
                        <ThirdPartyPicker
                          value={field.value ?? ""}
                          onChange={field.onChange}
                          initial={
                            order.items.find(
                              (item) => item.outsourcing?.thirdParty,
                            )?.outsourcing?.thirdParty
                          }
                        />
                      )}
                    />
                  </EditField>
                  <p className="text-xs text-muted-foreground">
                    A troca do responsável vale para os itens terceirizados.
                    Datas de envio, recebimento, etapas e histórico são
                    mantidos.
                  </p>
                </section>
              )}
              <Button
                type="button"
                variant="outline"
                onClick={() => addHardware()}
              >
                <Plus className="size-4" /> Adicionar ferragem avulsa
              </Button>
              {itemFields.fields.map((field, index) => (
                <EditOrderItem
                  key={field.formKey}
                  index={index}
                  item={order.items.find((item) => item.id === field.id)}
                  form={form}
                  order={order}
                  addHardware={() => addHardware(field.id)}
                  removeNew={
                    field.newHardware
                      ? () => itemFields.remove(index)
                      : undefined
                  }
                />
              ))}
              <p className="text-xs text-muted-foreground">
                Esta edição mantém todos os itens existentes e suas etapas.
                Materiais podem ser associados ou removidos.
              </p>
            </fieldset>
          </div>
          {error && (
            <p
              role="alert"
              className="shrink-0 rounded-md border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive"
            >
              {error}
            </p>
          )}
          {!!Object.keys(errors).length && (
            <p role="alert" className="text-sm text-destructive">
              Revise os campos destacados antes de salvar.
            </p>
          )}
          <DialogFooter className="shrink-0 border-t bg-background pt-4 [&_button]:h-11 sm:[&_button]:h-9">
            <Button
              type="button"
              variant="outline"
              disabled={pending}
              onClick={onClose}
            >
              Cancelar
            </Button>
            <Button type="submit" disabled={pending || !form.formState.isDirty}>
              {pending ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <Save className="size-4" />
              )}
              {pending ? "Salvando…" : "Salvar alterações"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function EditOrderItem({
  item,
  index,
  form,
  order,
  addHardware,
  removeNew,
}: {
  item?: OrderItem;
  index: number;
  form: UseFormReturn<OrderEditInput>;
  order: Order;
  addHardware: () => void;
  removeNew?: () => void;
}) {
  const links = useFieldArray({
    control: form.control,
    name: `items.${index}.materials`,
  });
  const errors = form.formState.errors.items?.[index];
  const [selectedCategory, setSelectedCategory] = useState(
    item?.product.category,
  );
  const isHardware = !!removeNew || selectedCategory === "HARDWARE";
  return (
    <section
      className="space-y-4 rounded-lg border p-4"
      aria-label={`Editar item ${index + 1}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-semibold">
          {isHardware ? "Ferragem" : "Item"} {index + 1}{" "}
          <span className="ml-2 font-mono text-xs text-muted-foreground">
            {item?.product.sku}
          </span>
        </h2>
        {removeNew ? (
          <Button type="button" size="sm" variant="ghost" onClick={removeNew}>
            <Trash2 className="size-4" /> Remover ferragem
          </Button>
        ) : (
          !isHardware && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={addHardware}
            >
              <Plus className="size-4" /> Adicionar trilho ou varão
            </Button>
          )
        )}
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-[2fr_1fr_1fr]">
        <EditField label="Produto" error={errors?.productId?.message}>
          <Controller
            control={form.control}
            name={`items.${index}.productId`}
            render={({ field }) => (
              <CatalogPicker
                resource="products"
                category={isHardware ? "HARDWARE" : undefined}
                endpoint="/orders/edit-options/products"
                label={`Produto do item ${index + 1}`}
                value={field.value}
                onValueChange={field.onChange}
                onSelectOption={(product) => {
                  setSelectedCategory(product.category);
                  if (product.category !== "HARDWARE")
                    form.setValue(`items.${index}.parentItemId`, null);
                }}
                onBlur={field.onBlur}
                invalid={!!errors?.productId}
                initial={
                  item
                    ? {
                        value: item.product.id,
                        label: item.product.description,
                        description: item.product.sku,
                      }
                    : null
                }
              />
            )}
          />
        </EditField>
        <EditField
          id={`edit-quantity-${index}`}
          label={
            isHardware && (!item || (item.unit ?? item.product.unit) === "M")
              ? "Metragem total (m)"
              : isHardware
                ? `Quantidade (${item?.unit ?? item?.product.unit ?? "UN"})`
                : "Quantidade"
          }
          error={errors?.quantity?.message}
        >
          <Input
            id={`edit-quantity-${index}`}
            type="number"
            min="0.001"
            step="0.001"
            aria-invalid={!!errors?.quantity}
            aria-describedby={`edit-quantity-${index}-error`}
            {...form.register(`items.${index}.quantity`, {
              valueAsNumber: true,
            })}
          />
        </EditField>
        <EditField
          id={`edit-due-${index}`}
          label="Prazo do item"
          error={errors?.dueDate?.message}
        >
          <Input
            id={`edit-due-${index}`}
            type="date"
            min={form.watch("releaseDate")}
            aria-invalid={!!errors?.dueDate}
            aria-describedby={`edit-due-${index}-error`}
            {...form.register(`items.${index}.dueDate`)}
          />
        </EditField>
      </div>
      {isHardware && (
        <EditField
          label="Vincular a uma cortina ou persiana"
          error={errors?.parentItemId?.message}
        >
          <SearchableSelect
            label={`Vínculo da ferragem ${index + 1}`}
            value={form.watch(`items.${index}.parentItemId`) ?? "STANDALONE"}
            onValueChange={(value) =>
              form.setValue(
                `items.${index}.parentItemId`,
                value === "STANDALONE" ? null : value,
                { shouldDirty: true },
              )
            }
            options={[
              { value: "STANDALONE", label: "Ferragem avulsa" },
              ...order.items.flatMap((parent, parentIndex) =>
                ["CURTAIN", "BLIND"].includes(parent.product.category)
                  ? [
                      {
                        value: parent.id,
                        label: `Item ${parentIndex + 1} · ${parent.product.description}`,
                      },
                    ]
                  : [],
              ),
            ]}
          />
          <p className="text-xs text-muted-foreground">
            Quantidade em metros totais. Cada ferragem tem seu próprio
            andamento.
          </p>
        </EditField>
      )}
      <EditField
        id={`edit-notes-${index}`}
        label="Observação do item"
        error={errors?.notes?.message}
      >
        <Input
          id={`edit-notes-${index}`}
          maxLength={2000}
          {...form.register(`items.${index}.notes`)}
        />
      </EditField>
      <div className="space-y-3 rounded-md bg-muted/40 p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-xs font-semibold">Tecidos e materiais</h3>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() =>
              links.append({ materialId: "", quantity: 1, unit: "M" })
            }
          >
            <Plus className="size-4" />
            Associar material
          </Button>
        </div>
        {links.fields.length === 0 && (
          <p className="text-xs text-muted-foreground">
            Nenhum material associado.
          </p>
        )}
        {links.fields.map((link, materialIndex) => {
          const initial = item?.materials.find(
            (row) => row.material.id === link.materialId,
          );
          const error = errors?.materials?.[materialIndex];
          return (
            <div
              key={link.id}
              className="grid gap-3 rounded-md border bg-card p-3 sm:grid-cols-[minmax(0,1fr)_100px_80px_40px]"
            >
              <EditField label="Material" error={error?.materialId?.message}>
                <Controller
                  control={form.control}
                  name={`items.${index}.materials.${materialIndex}.materialId`}
                  render={({ field }) => (
                    <CatalogPicker
                      resource="materials"
                      disabled={!form.watch(`items.${index}.productId`)}
                      productId={form.watch(`items.${index}.productId`)}
                      endpoint="/orders/edit-options/materials"
                      label={`Material ${materialIndex + 1} do item ${index + 1}`}
                      value={field.value}
                      onValueChange={field.onChange}
                      onBlur={field.onBlur}
                      invalid={!!error?.materialId}
                      initial={
                        initial
                          ? {
                              value: initial.material.id,
                              label: initial.material.description,
                              description: initial.material.code,
                            }
                          : undefined
                      }
                      onSelectOption={(option) => {
                        if (option.unit)
                          form.setValue(
                            `items.${index}.materials.${materialIndex}.unit`,
                            option.unit,
                            { shouldDirty: true },
                          );
                      }}
                    />
                  )}
                />
              </EditField>
              <EditField
                id={`edit-material-quantity-${index}-${materialIndex}`}
                label="Quantidade"
                error={error?.quantity?.message}
              >
                <Input
                  id={`edit-material-quantity-${index}-${materialIndex}`}
                  type="number"
                  min="0.001"
                  step="0.001"
                  aria-invalid={!!error?.quantity}
                  {...form.register(
                    `items.${index}.materials.${materialIndex}.quantity`,
                    { valueAsNumber: true },
                  )}
                />
              </EditField>
              <EditField
                id={`edit-material-unit-${index}-${materialIndex}`}
                label="Unidade"
                error={error?.unit?.message}
              >
                <Input
                  id={`edit-material-unit-${index}-${materialIndex}`}
                  maxLength={20}
                  {...form.register(
                    `items.${index}.materials.${materialIndex}.unit`,
                  )}
                />
              </EditField>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="size-11 self-end text-destructive sm:mb-0.5 sm:size-8"
                aria-label={`Remover material ${materialIndex + 1} do item ${index + 1}`}
                onClick={() => links.remove(materialIndex)}
              >
                <Trash2 className="size-4" />
              </Button>
            </div>
          );
        })}
        {errors?.materials?.message && (
          <p role="alert" className="text-xs text-destructive">
            {errors.materials.message}
          </p>
        )}
      </div>
    </section>
  );
}

function EditField({
  id,
  label,
  error,
  children,
}: {
  id?: string;
  label: string;
  error?: string;
  children: ReactNode;
}) {
  return (
    <div className="min-w-0 space-y-1.5">
      <Label htmlFor={id}>{label}</Label>
      {children}
      {error && (
        <p
          id={id ? `${id}-error` : undefined}
          role="alert"
          className="text-xs text-destructive"
        >
          {error}
        </p>
      )}
    </div>
  );
}

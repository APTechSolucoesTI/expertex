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
import { orderSchema } from "@expertex/shared";
import { api } from "@/lib/api";
import type { ListResult } from "@/lib/types";
import { PageHeader } from "@/components/page-header";
import { ThirdPartyPicker } from "@/components/third-party-picker";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
type Option = {
  id: string;
  name?: string;
  description?: string;
  code?: string;
  sku?: string;
  unit?: string;
};
type OrderForm = {
  number: string;
  customerId: string;
  releaseDate: string;
  dueDate: string;
  notes: string;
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
  const customers = useQuery({
    queryKey: ["customers-options"],
    queryFn: () => api<ListResult<Option>>("/customers?pageSize=100"),
  });
  const products = useQuery({
    queryKey: ["products-options"],
    queryFn: () => api<ListResult<Option>>("/products?pageSize=100"),
  });
  const materials = useQuery({
    queryKey: ["materials-options"],
    queryFn: () => api<ListResult<Option>>("/materials?pageSize=100"),
  });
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
  const items = useFieldArray({ control: form.control, name: "items" });
  const submit = form.handleSubmit(async (values) => {
    try {
      const created = await api<{ id: string }>("/orders", {
        method: "POST",
        body: JSON.stringify(values),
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
      router.push(`/pedidos/${created.id}`);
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
                  <Select value={field.value} onValueChange={field.onChange}>
                    <SelectTrigger>
                      <SelectValue placeholder="Selecione" />
                    </SelectTrigger>
                    <SelectContent>
                      {customers.data?.items.map((item) => (
                        <SelectItem key={item.id} value={item.id}>
                          {item.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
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
                outsourced: false,
                thirdPartyId: "",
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
            products={products.data?.items ?? []}
            materials={materials.data?.items ?? []}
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
  products,
  materials,
  remove,
  canRemove,
}: {
  index: number;
  form: UseFormReturn<OrderForm>;
  products: Option[];
  materials: Option[];
  remove: () => void;
  canRemove: boolean;
}) {
  const links = useFieldArray({
    control: form.control,
    name: `items.${index}.materials`,
  });
  const outsourced = form.watch(`items.${index}.outsourced`);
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
          <Field label="Produto">
            <Controller
              control={form.control}
              name={`items.${index}.productId`}
              render={({ field }) => (
                <Select value={field.value} onValueChange={field.onChange}>
                  <SelectTrigger>
                    <SelectValue placeholder="Selecione" />
                  </SelectTrigger>
                  <SelectContent>
                    {products.map((item) => (
                      <SelectItem key={item.id} value={item.id}>
                        {item.sku} · {item.description}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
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
          <label className="flex h-10 items-center gap-2 self-end rounded-md border px-3 text-sm">
            <Controller
              control={form.control}
              name={`items.${index}.outsourced`}
              render={({ field }) => (
                <Checkbox
                  checked={field.value}
                  onCheckedChange={(checked) => {
                    field.onChange(checked === true);
                    if (!checked)
                      form.setValue(`items.${index}.thirdPartyId`, "");
                  }}
                />
              )}
            />
            Terceirizado
          </label>
        </div>
        {outsourced && (
          <Field
            label="Terceiro responsável *"
            error={form.formState.errors.items?.[index]?.thirdPartyId?.message}
          >
            <Controller
              control={form.control}
              name={`items.${index}.thirdPartyId`}
              render={({ field }) => (
                <ThirdPartyPicker
                  value={field.value ?? ""}
                  onChange={field.onChange}
                />
              )}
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
                      <Select
                        value={field.value}
                        onValueChange={(value) => {
                          field.onChange(value);
                          const material = materials.find(
                            (item) => item.id === value,
                          );
                          if (material?.unit)
                            form.setValue(
                              `items.${index}.materials.${materialIndex}.unit`,
                              material.unit,
                            );
                        }}
                      >
                        <SelectTrigger>
                          <SelectValue placeholder="Material" />
                        </SelectTrigger>
                        <SelectContent>
                          {materials.map((item) => (
                            <SelectItem key={item.id} value={item.id}>
                              {item.code} · {item.description}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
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

"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { productCategoryLabels } from "@expertex/shared";
import {
  CalendarClock,
  Loader2,
  Pencil,
  Plus,
  Save,
  Trash2,
} from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { api, formatDate, formatNumber } from "@/lib/api";
import type {
  CapacityConfig,
  CapacityException,
  CapacityPlan,
  User,
} from "@/lib/types";
import { DataState, LoadingState } from "@/components/data-state";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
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

const weekdays = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
const planSchema = z.object({
  capacity: z
    .number()
    .positive("Informe uma capacidade maior que zero.")
    .max(999999999.999),
  unit: z.string().trim().toUpperCase().min(1, "Informe a unidade.").max(20),
  workingDays: z
    .array(z.number().int().min(0).max(6))
    .min(1, "Selecione ao menos um dia de trabalho."),
});
const exceptionSchema = z.object({
  date: z.iso.date("Informe uma data válida."),
  capacity: z
    .number()
    .min(0, "A capacidade não pode ser negativa.")
    .max(999999999.999),
  note: z.string().trim().max(240),
});

export function CapacitySettings() {
  const qc = useQueryClient();
  const query = useQuery({
    queryKey: ["capacity-config"],
    queryFn: () => api<CapacityConfig>("/capacities/config"),
  });
  const user = useQuery({
    queryKey: ["me"],
    queryFn: () => api<User>("/auth/me"),
  });
  const canEdit = user.data?.permissions.includes("settings:edit") ?? false;
  const [editing, setEditing] = useState<CapacityException | "new" | null>(
    null,
  );
  const [removing, setRemoving] = useState<CapacityException | null>(null);
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ["capacity-config"] });
    qc.invalidateQueries({ queryKey: ["dashboard-premium"] });
  };
  const remove = useMutation({
    mutationFn: (id: string) =>
      api(`/capacities/exceptions/${id}`, { method: "DELETE" }),
    onSuccess: () => {
      toast.success("Exceção removida. O padrão voltou a valer nesta data.");
      setRemoving(null);
      invalidate();
    },
    onError: (error) => toast.error(error.message),
  });
  const data = query.data;
  const exceptions = (data?.exceptions ?? []).filter(
    (row) =>
      (!from || row.date.slice(0, 10) >= from) &&
      (!to || row.date.slice(0, 10) <= to),
  );
  return (
    <Card className="min-w-0 shadow-card">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <CalendarClock className="size-4 text-primary" />
          Capacidade de produção
        </CardTitle>
        <CardDescription>
          Um limite diário para toda a fábrica. O dashboard compara esse limite
          com as quantidades das OPs de produção própria, na mesma unidade.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        {query.isLoading ? (
          <LoadingState rows={4} />
        ) : query.isError ? (
          <DataState
            type="error"
            action={{
              label: "Tentar novamente",
              onClick: () => query.refetch(),
            }}
          />
        ) : (
          data && (
            <>
              <DailyCapacityForm
                key={data.plan?.updatedAt ?? "new"}
                plan={data.plan}
                canEdit={canEdit}
                onSaved={invalidate}
              />
              <section
                className="space-y-4 border-t pt-5"
                aria-labelledby="capacity-exceptions-title"
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3
                      id="capacity-exceptions-title"
                      className="text-sm font-semibold"
                    >
                      Exceções por dia
                    </h3>
                    <p className="mt-1 text-xs text-muted-foreground">
                      Substituem o padrão só nesta data. Use zero para férias,
                      feriado ou parada.
                    </p>
                  </div>
                  {canEdit && (
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={!data.plan}
                      onClick={() => setEditing("new")}
                    >
                      <Plus className="size-4" />
                      Nova exceção
                    </Button>
                  )}
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="capacity-from">Data ≥</Label>
                    <Input
                      id="capacity-from"
                      type="date"
                      max={to || undefined}
                      value={from}
                      onChange={(e) => setFrom(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="capacity-to">Data ≤</Label>
                    <Input
                      id="capacity-to"
                      type="date"
                      min={from || undefined}
                      value={to}
                      onChange={(e) => setTo(e.target.value)}
                    />
                  </div>
                </div>
                <div className="divide-y rounded-lg border">
                  {exceptions.length ? (
                    exceptions.map((row) => (
                      <div
                        key={row.id}
                        className="flex flex-wrap items-center gap-3 p-3"
                      >
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-semibold">
                            {formatDate(row.date)}{" "}
                            <span className="ml-2 font-normal text-muted-foreground">
                              {row.capacity === 0
                                ? "Sem produção"
                                : `${formatNumber(row.capacity, 3)} ${data.plan?.unit ?? ""}`}
                            </span>
                          </p>
                          <p className="mt-1 break-words text-xs text-muted-foreground">
                            {row.note || "Ajuste da capacidade diária"}
                          </p>
                        </div>
                        {canEdit && (
                          <div className="flex gap-1">
                            <Button
                              variant="ghost"
                              size="icon"
                              aria-label={`Editar exceção de ${formatDate(row.date)}`}
                              onClick={() => setEditing(row)}
                            >
                              <Pencil className="size-4" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon"
                              className="text-destructive"
                              aria-label={`Remover exceção de ${formatDate(row.date)}`}
                              onClick={() => setRemoving(row)}
                            >
                              <Trash2 className="size-4" />
                            </Button>
                          </div>
                        )}
                      </div>
                    ))
                  ) : (
                    <p className="p-5 text-center text-sm text-muted-foreground">
                      {from || to
                        ? "Nenhuma exceção neste intervalo."
                        : "Sem exceções. O padrão será aplicado nos dias de trabalho."}
                    </p>
                  )}
                </div>
              </section>
              {!!data.legacy.length && (
                <details className="rounded-lg border bg-muted/30 p-3 text-xs">
                  <summary className="cursor-pointer font-semibold">
                    Registros anteriores preservados ({data.legacy.length})
                  </summary>
                  <p className="my-3 text-muted-foreground">
                    Estes valores eram por categoria/data e não definem o novo
                    limite geral. Cadastre o padrão acima e, se necessário,
                    recrie a data como exceção.
                  </p>
                  {data.legacy.map((row) => (
                    <p key={row.id} className="py-1">
                      {formatDate(row.date)} ·{" "}
                      {
                        productCategoryLabels[
                          row.category as keyof typeof productCategoryLabels
                        ]
                      }{" "}
                      · {formatNumber(row.capacity, 3)} {row.unit}
                    </p>
                  ))}
                </details>
              )}
            </>
          )
        )}
      </CardContent>
      {editing && data?.plan && (
        <CapacityExceptionDialog
          key={editing === "new" ? "new" : editing.id}
          row={editing === "new" ? null : editing}
          unit={data.plan.unit}
          onClose={() => setEditing(null)}
          onSaved={invalidate}
        />
      )}
      <Dialog
        open={!!removing}
        onOpenChange={(open) => {
          if (!open && !remove.isPending) setRemoving(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Remover exceção?</DialogTitle>
            <DialogDescription>
              Em {removing && formatDate(removing.date)}, a capacidade voltará a
              seguir o padrão e os dias de trabalho configurados.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              variant="outline"
              disabled={remove.isPending}
              onClick={() => setRemoving(null)}
            >
              Cancelar
            </Button>
            <Button
              variant="destructive"
              disabled={remove.isPending}
              onClick={() => removing && remove.mutate(removing.id)}
            >
              {remove.isPending && <Loader2 className="size-4 animate-spin" />}
              Remover exceção
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
}

function DailyCapacityForm({
  plan,
  canEdit,
  onSaved,
}: {
  plan: CapacityPlan | null;
  canEdit: boolean;
  onSaved: () => void;
}) {
  const {
    register,
    handleSubmit,
    watch,
    setValue,
    formState: { errors, isDirty },
  } = useForm<z.infer<typeof planSchema>>({
    resolver: zodResolver(planSchema),
    defaultValues: {
      capacity: plan?.capacity,
      unit: plan?.unit ?? "UN",
      workingDays: plan?.workingDays ?? [1, 2, 3, 4, 5],
    },
  });
  const days = watch("workingDays");
  const save = useMutation({
    mutationFn: (values: z.infer<typeof planSchema>) =>
      api("/capacities/default", {
        method: "PUT",
        body: JSON.stringify(values),
      }),
    onSuccess: () => {
      toast.success(
        "Capacidade diária salva. O dashboard já utiliza o novo padrão.",
      );
      onSaved();
    },
    onError: (error) => toast.error(error.message),
  });
  return (
    <form
      onSubmit={handleSubmit((values) => save.mutate(values))}
      className="space-y-4"
    >
      <fieldset disabled={!canEdit || save.isPending} className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-[1fr_100px]">
          <div className="space-y-1.5">
            <Label htmlFor="capacity-default">Capacidade padrão por dia</Label>
            <Input
              id="capacity-default"
              type="number"
              min="0.001"
              max="999999999.999"
              step="0.001"
              placeholder="Ex.: 100"
              aria-invalid={!!errors.capacity}
              aria-describedby="capacity-default-error"
              {...register("capacity", { valueAsNumber: true })}
            />
            <p
              id="capacity-default-error"
              role={errors.capacity ? "alert" : undefined}
              className="text-xs text-destructive"
            >
              {errors.capacity?.message}
            </p>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="capacity-unit">Unidade</Label>
            <Input
              id="capacity-unit"
              maxLength={20}
              placeholder="UN"
              aria-invalid={!!errors.unit}
              {...register("unit")}
            />
            <p
              role={errors.unit ? "alert" : undefined}
              className="text-xs text-destructive"
            >
              {errors.unit?.message}
            </p>
          </div>
        </div>
        <div className="space-y-2">
          <p className="text-sm font-medium">Dias de trabalho</p>
          <div className="flex flex-wrap gap-2">
            {weekdays.map((label, day) => (
              <label
                key={day}
                className="flex min-h-11 cursor-pointer items-center gap-2 rounded-md border px-3 text-xs"
              >
                <Checkbox
                  checked={days.includes(day)}
                  onCheckedChange={(checked) =>
                    setValue(
                      "workingDays",
                      checked
                        ? [...days, day].sort()
                        : days.filter((value) => value !== day),
                      { shouldDirty: true, shouldValidate: true },
                    )
                  }
                />
                {label}
              </label>
            ))}
          </div>
          <p
            role={errors.workingDays ? "alert" : undefined}
            className="text-xs text-destructive"
          >
            {errors.workingDays?.message}
          </p>
        </div>
        <p className="text-xs leading-relaxed text-muted-foreground">
          Dias não selecionados têm capacidade zero, salvo exceção. A unidade
          deve corresponder à dos produtos (ex.: UN). Alterar o padrão recalcula
          a referência de todo o período no gráfico; não altera as OPs.
        </p>
        {canEdit && (
          <Button type="submit" disabled={!isDirty || save.isPending}>
            {save.isPending ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <Save className="size-4" />
            )}
            Salvar padrão diário
          </Button>
        )}
      </fieldset>
      {save.isError && (
        <p role="alert" className="text-sm text-destructive">
          {save.error.message}
        </p>
      )}
    </form>
  );
}

function CapacityExceptionDialog({
  row,
  unit,
  onClose,
  onSaved,
}: {
  row: CapacityException | null;
  unit: string;
  onClose: () => void;
  onSaved: () => void;
}) {
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<z.infer<typeof exceptionSchema>>({
    resolver: zodResolver(exceptionSchema),
    defaultValues: {
      date: row?.date.slice(0, 10) ?? "",
      capacity: row?.capacity,
      note: row?.note ?? "",
    },
  });
  const save = useMutation({
    mutationFn: (values: z.infer<typeof exceptionSchema>) =>
      api("/capacities/exceptions", {
        method: "POST",
        body: JSON.stringify(values),
      }),
    onSuccess: () => {
      toast.success("Exceção salva.");
      onSaved();
      onClose();
    },
    onError: (error) => toast.error(error.message),
  });
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !save.isPending) onClose();
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            {row ? "Editar exceção" : "Nova exceção de capacidade"}
          </DialogTitle>
          <DialogDescription>
            A quantidade substitui o padrão nesta data, inclusive em dia não
            útil. Uma exceção existente na mesma data será atualizada.
          </DialogDescription>
        </DialogHeader>
        <form
          onSubmit={handleSubmit((values) => save.mutate(values))}
          className="space-y-4"
        >
          <fieldset disabled={save.isPending} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="exception-date">Data</Label>
              <Input
                id="exception-date"
                type="date"
                readOnly={!!row}
                aria-invalid={!!errors.date}
                {...register("date")}
              />
              <p
                className="text-xs text-destructive"
                role={errors.date ? "alert" : undefined}
              >
                {errors.date?.message}
              </p>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="exception-capacity">
                Capacidade excepcional ({unit})
              </Label>
              <Input
                id="exception-capacity"
                type="number"
                min="0"
                max="999999999.999"
                step="0.001"
                aria-invalid={!!errors.capacity}
                {...register("capacity", { valueAsNumber: true })}
              />
              <p
                className="text-xs text-destructive"
                role={errors.capacity ? "alert" : undefined}
              >
                {errors.capacity?.message}
              </p>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="exception-note">Motivo (opcional)</Label>
              <Input
                id="exception-note"
                maxLength={240}
                placeholder="Ex.: manutenção, feriado ou turno extra"
                {...register("note")}
              />
            </div>
          </fieldset>
          {save.isError && (
            <p role="alert" className="text-sm text-destructive">
              {save.error.message}
            </p>
          )}
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={save.isPending}
              onClick={onClose}
            >
              Cancelar
            </Button>
            <Button type="submit" disabled={save.isPending}>
              {save.isPending && <Loader2 className="size-4 animate-spin" />}
              Salvar exceção
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

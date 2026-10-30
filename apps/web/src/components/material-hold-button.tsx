"use client";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, Loader2, Play } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { invalidateOrderViews } from "@/lib/order-views";
import type { Order, User } from "@/lib/types";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

export function MaterialHoldButton({ order }: { order: Order }) {
  const user = useQuery({
    queryKey: ["me"],
    queryFn: () => api<User>("/auth/me"),
  });
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState(order.materialHoldReason ?? "");
  const save = useMutation({
    mutationFn: (value: string | null) =>
      api(`/orders/${order.id}/material-hold`, {
        method: "PATCH",
        body: JSON.stringify({ reason: value }),
      }),
    onSuccess: () => {
      setOpen(false);
      toast.success("Pendência de material atualizada.");
      void invalidateOrderViews(qc);
    },
  });
  if (
    !user.data?.permissions.includes("orders:change_production") ||
    ["COMPLETED", "CANCELED"].includes(order.operationalStatus) ||
    order.archivedAt
  )
    return null;
  const paused = !!order.materialHoldReason;
  return (
    <>
      <Button
        type="button"
        variant="outline"
        className={
          paused ? "border-destructive/50 text-destructive" : undefined
        }
        onClick={() => {
          save.reset();
          setReason(order.materialHoldReason ?? "");
          setOpen(true);
        }}
      >
        {paused ? (
          <Play className="size-4" />
        ) : (
          <AlertTriangle className="size-4" />
        )}
        {paused ? "Material disponível / retomar" : "Falta de material"}
      </Button>
      <Dialog
        open={open}
        onOpenChange={(value) => {
          if (!save.isPending) setOpen(value);
        }}
      >
        <DialogContent showCloseButton={!save.isPending}>
          <DialogHeader>
            <DialogTitle>
              {paused
                ? "Pendência de material"
                : "Parar OP por falta de material"}
            </DialogTitle>
            <DialogDescription>
              OP #{order.number}. A etapa e os prazos são mantidos. O pedido
              fica destacado em vermelho até a retomada.
            </DialogDescription>
          </DialogHeader>
          <form
            onSubmit={(event) => {
              event.preventDefault();
              if (reason.trim()) save.mutate(reason.trim());
            }}
            className="space-y-4"
          >
            <div className="space-y-2">
              <Label htmlFor={`hold-${order.id}`}>O que está faltando?</Label>
              <Textarea
                id={`hold-${order.id}`}
                required
                maxLength={2000}
                rows={4}
                value={reason}
                disabled={save.isPending}
                onChange={(event) => setReason(event.target.value)}
                placeholder="Ex.: faltam 20 metros de tecido azul para concluir o corte."
              />
            </div>
            {save.isError && (
              <p role="alert" className="text-sm text-destructive">
                {save.error.message}
              </p>
            )}
            <DialogFooter className="flex-wrap [&_button]:min-h-11">
              <Button
                type="button"
                variant="outline"
                disabled={save.isPending}
                onClick={() => setOpen(false)}
              >
                Cancelar
              </Button>
              {paused && (
                <Button
                  type="button"
                  disabled={save.isPending}
                  onClick={() => save.mutate(null)}
                >
                  Retomar produção
                </Button>
              )}
              <Button
                type="submit"
                variant={paused ? "outline" : "destructive"}
                disabled={!reason.trim() || save.isPending}
              >
                {save.isPending && <Loader2 className="size-4 animate-spin" />}
                {paused ? "Atualizar descrição" : "Registrar parada"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}

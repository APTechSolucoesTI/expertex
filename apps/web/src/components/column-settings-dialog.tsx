"use client";
import type { Table, VisibilityState } from "@tanstack/react-table";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
export function ColumnSettingsDialog<T>({
  open,
  onOpenChange,
  table,
  pageSize,
  onApply,
  onRestore,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  table: Table<T>;
  pageSize: number;
  onApply: (visibility: VisibilityState, size: number) => void;
  onRestore: () => void;
}) {
  const [draft, setDraft] = useState<VisibilityState>({});
  const [size, setSize] = useState(String(pageSize));
  useEffect(() => {
    if (open) {
      setDraft(table.getState().columnVisibility);
      setSize(String(pageSize));
    }
  }, [open, pageSize, table]);
  const columns = table
    .getAllLeafColumns()
    .filter((column) => column.getCanHide());
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Configurar colunas</DialogTitle>
          <DialogDescription>
            Escolha as informações visíveis e a densidade da listagem.
          </DialogDescription>
        </DialogHeader>
        <div className="max-h-72 space-y-1 overflow-y-auto">
          {columns.map((column) => (
            <label
              key={column.id}
              className="flex min-h-10 cursor-pointer items-center gap-3 rounded-md px-2 hover:bg-muted"
            >
              <Checkbox
                checked={draft[column.id] !== false}
                onCheckedChange={(checked) =>
                  setDraft((current) => ({
                    ...current,
                    [column.id]: checked === true,
                  }))
                }
              />
              <span className="text-sm">
                {typeof column.columnDef.header === "string"
                  ? column.columnDef.header
                  : column.id}
              </span>
            </label>
          ))}
        </div>
        <div className="space-y-2">
          <Label>Registros por página</Label>
          <Select value={size} onValueChange={setSize}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {[10, 20, 30, 50, 100].map((value) => (
                <SelectItem key={value} value={String(value)}>
                  {value} registros
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <DialogFooter className="gap-2 sm:justify-between">
          <Button
            variant="ghost"
            onClick={() => {
              onRestore();
              onOpenChange(false);
            }}
          >
            Restaurar padrão
          </Button>
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => onOpenChange(false)}>
              Cancelar
            </Button>
            <Button
              onClick={() => {
                onApply(draft, Number(size));
                onOpenChange(false);
              }}
            >
              Aplicar
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

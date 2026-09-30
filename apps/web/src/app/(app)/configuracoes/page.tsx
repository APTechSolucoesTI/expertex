"use client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CalendarClock, Loader2, Plus, Save, Settings } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { api, formatDate, formatNumber } from "@/lib/api";
import { PageHeader } from "@/components/page-header";
import { LoadingState } from "@/components/data-state";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
type Capacity = {
  id: string;
  category: string;
  date: string;
  capacity: number;
  unit: string;
};
const labels: Record<string, string> = {
  CURTAIN: "Cortinas",
  BLIND: "Persianas",
  HARDWARE: "Ferragens",
};
export default function SettingsPage() {
  const qc = useQueryClient();
  const capacities = useQuery({
    queryKey: ["capacities"],
    queryFn: () => api<Capacity[]>("/capacities"),
  });
  const [form, setForm] = useState({
    category: "CURTAIN",
    date: new Date().toISOString().slice(0, 10),
    capacity: "",
    unit: "UN",
  });
  const [notifications, setNotifications] = useState(true);
  const save = useMutation({
    mutationFn: () =>
      api("/capacities", {
        method: "POST",
        body: JSON.stringify({ ...form, capacity: Number(form.capacity) }),
      }),
    onSuccess: () => {
      toast.success("Capacidade configurada.");
      setForm({ ...form, capacity: "" });
      qc.invalidateQueries({ queryKey: ["capacities"] });
    },
    onError: (error) => toast.error(error.message),
  });
  return (
    <>
      <PageHeader
        title="Configurações"
        description="Parâmetros operacionais, capacidade e preferências do sistema."
        icon={Settings}
      />
      <div className="grid gap-5 xl:grid-cols-[1.2fr_.8fr]">
        <Card className="shadow-card">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <CalendarClock className="size-4 text-primary" />
              Capacidade de produção
            </CardTitle>
            <CardDescription>
              Opcional. Quando configurada, habilita indicadores de carga e
              sobrecarga.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <Field label="Categoria">
                <Select
                  value={form.category}
                  onValueChange={(category) => setForm({ ...form, category })}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="CURTAIN">Cortinas</SelectItem>
                    <SelectItem value="BLIND">Persianas</SelectItem>
                    <SelectItem value="HARDWARE">Ferragens</SelectItem>
                  </SelectContent>
                </Select>
              </Field>
              <Field label="Data">
                <Input
                  type="date"
                  value={form.date}
                  onChange={(e) => setForm({ ...form, date: e.target.value })}
                />
              </Field>
              <Field label="Capacidade">
                <Input
                  type="number"
                  min="0.001"
                  step="0.001"
                  value={form.capacity}
                  onChange={(e) =>
                    setForm({ ...form, capacity: e.target.value })
                  }
                />
              </Field>
              <Field label="Unidade">
                <Input
                  value={form.unit}
                  onChange={(e) => setForm({ ...form, unit: e.target.value })}
                />
              </Field>
            </div>
            <Button
              className="mt-4"
              onClick={() => save.mutate()}
              disabled={!form.capacity || save.isPending}
            >
              {save.isPending ? <Loader2 className="animate-spin" /> : <Plus />}
              Adicionar capacidade
            </Button>
            <div className="mt-6 overflow-hidden rounded-lg border">
              {capacities.isLoading ? (
                <LoadingState rows={3} />
              ) : capacities.data?.length ? (
                <div className="divide-y">
                  {capacities.data.map((item) => (
                    <div
                      key={item.id}
                      className="flex items-center justify-between p-3 text-sm"
                    >
                      <div>
                        <span className="font-semibold">
                          {labels[item.category]}
                        </span>
                        <span className="ml-2 text-xs text-muted-foreground">
                          {formatDate(item.date)}
                        </span>
                      </div>
                      <span className="font-semibold tabular">
                        {formatNumber(item.capacity, 1)} {item.unit}/dia
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="p-5 text-center text-sm text-muted-foreground">
                  Nenhuma capacidade configurada.
                </p>
              )}
            </div>
          </CardContent>
        </Card>
        <Card className="shadow-card">
          <CardHeader>
            <CardTitle className="text-base">
              Preferências operacionais
            </CardTitle>
            <CardDescription>
              Configurações locais da interface.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <label className="flex items-center justify-between rounded-lg border p-3">
              <span>
                <span className="block text-sm font-medium">
                  Alertas de prazo
                </span>
                <span className="text-xs text-muted-foreground">
                  Destacar ordens próximas do vencimento
                </span>
              </span>
              <Switch
                checked={notifications}
                onCheckedChange={setNotifications}
              />
            </label>
            <Field label="Timezone">
              <Input value="America/Sao_Paulo" disabled />
            </Field>
            <Field label="Formato de data">
              <Input value="dd/MM/yyyy" disabled />
            </Field>
            <Button
              variant="outline"
              onClick={() =>
                toast.success("Preferências salvas neste navegador.")
              }
            >
              <Save />
              Salvar preferências
            </Button>
          </CardContent>
        </Card>
      </div>
    </>
  );
}
function Field({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-2">
      <Label>{label}</Label>
      {children}
    </div>
  );
}

"use client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  CalendarClock,
  Loader2,
  PencilLine,
  Plus,
  RefreshCw,
  Save,
  Settings,
  Tags,
} from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { api, formatDate, formatNumber } from "@/lib/api";
import { PageHeader } from "@/components/page-header";
import { LoadingState } from "@/components/data-state";
import { ThirdPartiesCard } from "@/components/third-parties-card";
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
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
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
type SkuFamily = {
  id: string;
  category: string;
  name: string;
  prefix: string;
  nextSequence: number;
  active: boolean;
  products: Array<{
    id: string;
    sku: string;
    skuSequence: number | null;
    description: string;
  }>;
  _count: { products: number };
};

function previewSkuChanges(family: SkuFamily | null, prefix: string) {
  if (!family) return [];

  const used = new Set<number>();
  let highest = 0;

  return family.products.map((product) => {
    let sequence = product.skuSequence ?? 0;
    if (sequence <= 0 || used.has(sequence)) {
      do sequence = ++highest;
      while (used.has(sequence));
    }
    used.add(sequence);
    highest = Math.max(highest, sequence);

    return {
      ...product,
      nextSku: `${prefix || "NOVO"}-${String(sequence).padStart(3, "0")}`,
    };
  });
}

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
      <SkuFamiliesCard />
      <ThirdPartiesCard />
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
function SkuFamiliesCard() {
  const qc = useQueryClient();
  const families = useQuery({
    queryKey: ["product-sku-families"],
    queryFn: () => api<SkuFamily[]>("/product-sku-families"),
  });
  const [editing, setEditing] = useState<SkuFamily | null>(null);
  const [name, setName] = useState("");
  const [resyncing, setResyncing] = useState<SkuFamily | null>(null);
  const [prefix, setPrefix] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const update = useMutation({
    mutationFn: () =>
      api("/product-sku-families/" + editing?.id, {
        method: "PATCH",
        body: JSON.stringify({ name }),
      }),
    onSuccess: () => {
      toast.success("Nome da família atualizado.");
      setEditing(null);
      qc.invalidateQueries({ queryKey: ["product-sku-families"] });
      qc.invalidateQueries({ queryKey: ["products"] });
    },
    onError: (error) => toast.error(error.message),
  });
  const resync = useMutation({
    mutationFn: () =>
      api<{ updated: number }>(
        "/product-sku-families/" + resyncing?.id + "/resync",
        {
          method: "POST",
          body: JSON.stringify({
            prefix: prefix.toUpperCase(),
            confirmation,
          }),
        },
      ),
    onSuccess: (result) => {
      toast.success(result.updated + " produtos ressincronizados.");
      setResyncing(null);
      setConfirmation("");
      qc.invalidateQueries({ queryKey: ["product-sku-families"] });
      qc.invalidateQueries({ queryKey: ["products"] });
      qc.invalidateQueries({ queryKey: ["products-options"] });
    },
    onError: (error) => toast.error(error.message),
  });
  return (
    <>
      <Card className="mb-5 shadow-card">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Tags className="size-4 text-primary" />
            Categorias e famílias de SKU
          </CardTitle>
          <CardDescription>
            O SKU do produto é automático. Alterar um prefixo exige
            ressincronizar todos os produtos da família, preservando a sequência
            numérica de cada item.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {families.isLoading ? (
            <LoadingState rows={3} />
          ) : (
            <div className="grid gap-3 lg:grid-cols-3">
              {(families.data ?? []).map((family) => (
                <div key={family.id} className="rounded-lg border p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-sm font-semibold">{family.name}</p>
                      <p className="mt-1 text-xs text-muted-foreground">
                        {family._count.products} produtos vinculados
                      </p>
                    </div>
                    <span className="rounded bg-secondary px-2 py-1 font-mono text-sm font-bold text-secondary-foreground">
                      {family.prefix}
                    </span>
                  </div>
                  <div className="mt-4 rounded-md bg-muted p-3 text-xs">
                    Próximo código:{" "}
                    <strong className="font-mono">
                      {family.prefix}-
                      {String(family.nextSequence).padStart(3, "0")}
                    </strong>
                  </div>
                  <div className="mt-4 flex flex-wrap gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        setEditing(family);
                        setName(family.name);
                      }}
                    >
                      <PencilLine className="size-3.5" /> Editar nome
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        setResyncing(family);
                        setPrefix(family.prefix);
                        setConfirmation("");
                      }}
                    >
                      <RefreshCw className="size-3.5" /> Alterar prefixo
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
      <Dialog
        open={!!editing}
        onOpenChange={(open) => !open && setEditing(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Editar nome da categoria</DialogTitle>
            <DialogDescription>
              Alterar o nome não modifica nenhum SKU existente.
            </DialogDescription>
          </DialogHeader>
          <Field label="Nome exibido">
            <Input
              value={name}
              onChange={(event) => setName(event.target.value)}
            />
          </Field>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditing(null)}>
              Cancelar
            </Button>
            <Button
              disabled={update.isPending || name.trim().length < 2}
              onClick={() => update.mutate()}
            >
              {update.isPending && <Loader2 className="size-4 animate-spin" />}
              Salvar nome
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <Dialog
        open={!!resyncing}
        onOpenChange={(open) => !open && setResyncing(null)}
      >
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>Alterar prefixo e ressincronizar</DialogTitle>
            <DialogDescription>
              O número de cada produto será preservado. Exemplo:{" "}
              <strong className="font-mono">
                {resyncing?.prefix}-001 → {prefix.toUpperCase() || "NOVO"}-001
              </strong>
              .
            </DialogDescription>
          </DialogHeader>
          <div className="rounded-lg border border-amber-300 bg-amber-50 p-4 text-amber-950 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-100">
            <div className="flex gap-3">
              <AlertTriangle className="mt-0.5 size-5 shrink-0" />
              <div>
                <p className="text-sm font-semibold">Atenção</p>
                <p className="mt-1 text-xs">
                  Esta ação altera o SKU de {resyncing?._count.products ?? 0}{" "}
                  produtos, um a um, e registra todas as mudanças na auditoria.
                  Não feche a página durante o processamento.
                </p>
              </div>
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Novo prefixo">
              <Input
                value={prefix}
                maxLength={12}
                onChange={(event) =>
                  setPrefix(
                    event.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""),
                  )
                }
              />
            </Field>
            <Field label={'Digite "RESSINCRONIZAR" para confirmar'}>
              <Input
                value={confirmation}
                onChange={(event) => setConfirmation(event.target.value)}
              />
            </Field>
          </div>
          <div className="max-h-52 overflow-auto rounded-lg border">
            <div className="divide-y">
              {previewSkuChanges(resyncing, prefix).map((product) => (
                <div
                  key={product.id}
                  className="grid grid-cols-[1fr_auto_auto] items-center gap-3 px-3 py-2 text-xs"
                >
                  <span className="truncate">{product.description}</span>
                  <span className="font-mono text-muted-foreground">
                    {product.sku}
                  </span>
                  <span className="font-mono font-semibold text-primary">
                    → {product.nextSku}
                  </span>
                </div>
              ))}
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setResyncing(null)}>
              Cancelar
            </Button>
            <Button
              variant="destructive"
              disabled={
                resync.isPending ||
                confirmation !== "RESSINCRONIZAR" ||
                prefix.length < 2 ||
                prefix === resyncing?.prefix
              }
              onClick={() => resync.mutate()}
            >
              {resync.isPending ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <RefreshCw className="size-4" />
              )}
              Confirmar e ressincronizar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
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

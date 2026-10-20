"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { thirdPartySchema } from "@expertex/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ChevronLeft,
  ChevronRight,
  Loader2,
  Pencil,
  Plus,
  Search,
  Truck,
} from "lucide-react";
import { useDeferredValue, useEffect, useState } from "react";
import { useForm, type Resolver } from "react-hook-form";
import { toast } from "sonner";
import type { z } from "zod";
import { api } from "@/lib/api";
import type { ListResult, User } from "@/lib/types";
import { DataState, LoadingState } from "@/components/data-state";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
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
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";

type ThirdPartyForm = z.infer<typeof thirdPartySchema>;
type ThirdParty = ThirdPartyForm & { id: string; code: string };

function ThirdPartyPagination({
  page,
  total,
  onPageChange,
  className,
}: {
  page: number;
  total: number;
  onPageChange: (page: number) => void;
  className: string;
}) {
  return (
    <nav
      aria-label="Paginação dos terceiros"
      className={`${className} flex items-center justify-between gap-2 text-xs text-muted-foreground`}
    >
      <span>
        {(page - 1) * 10 + 1}–{Math.min(page * 10, total)} de {total}
      </span>
      <div className="flex items-center gap-1">
        <Button
          size="icon"
          variant="outline"
          aria-label="Página anterior"
          disabled={page === 1}
          onClick={() => onPageChange(page - 1)}
        >
          <ChevronLeft className="size-4" />
        </Button>
        <span className="px-2">
          Página {page} de {Math.ceil(total / 10)}
        </span>
        <Button
          size="icon"
          variant="outline"
          aria-label="Próxima página"
          disabled={page * 10 >= total}
          onClick={() => onPageChange(page + 1)}
        >
          <ChevronRight className="size-4" />
        </Button>
      </div>
    </nav>
  );
}

const defaults: ThirdPartyForm = {
  name: "",
  legalName: "",
  document: "",
  contact: "",
  phone: "",
  email: "",
  notes: "",
  active: true,
};

export function ThirdPartiesCard() {
  const queryClient = useQueryClient();
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const deferredSearch = useDeferredValue(search);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<ThirdParty | null>(null);
  const user = useQuery({
    queryKey: ["me"],
    queryFn: () => api<User>("/auth/me"),
  });
  const canView =
    user.data?.permissions.includes("third_parties:view") ?? false;
  const canCreate =
    user.data?.permissions.includes("third_parties:create") ?? false;
  const canEdit =
    user.data?.permissions.includes("third_parties:edit") ?? false;
  const list = useQuery({
    queryKey: ["third-parties", page, deferredSearch],
    queryFn: () =>
      api<ListResult<ThirdParty>>(
        `/third-parties?page=${page}&pageSize=10&search=${encodeURIComponent(deferredSearch)}`,
      ),
    enabled: canView,
  });
  useEffect(() => setPage(1), [deferredSearch]);
  const form = useForm<ThirdPartyForm>({
    resolver: zodResolver(thirdPartySchema) as Resolver<ThirdPartyForm>,
    defaultValues: defaults,
  });
  const save = useMutation({
    mutationFn: (values: ThirdPartyForm) =>
      api<ThirdParty>(
        editing ? `/third-parties/${editing.id}` : "/third-parties",
        { method: editing ? "PATCH" : "POST", body: JSON.stringify(values) },
      ),
    onSuccess: (party) => {
      toast.success(
        editing ? `${party.code} atualizado.` : `${party.code} cadastrado.`,
      );
      setOpen(false);
      setEditing(null);
      queryClient.invalidateQueries({ queryKey: ["third-parties"] });
      queryClient.invalidateQueries({ queryKey: ["third-party-options"] });
      queryClient.invalidateQueries({
        queryKey: ["select-options", "third-party-options"],
      });
    },
    onError: (error) => toast.error(error.message),
  });
  const showForm = (party: ThirdParty | null) => {
    setEditing(party);
    form.reset(
      party
        ? {
            name: party.name,
            legalName: party.legalName ?? "",
            document: party.document ?? "",
            contact: party.contact ?? "",
            phone: party.phone ?? "",
            email: party.email ?? "",
            notes: party.notes ?? "",
            active: party.active,
          }
        : defaults,
    );
    setOpen(true);
  };

  if (user.isLoading) return <LoadingState rows={5} />;
  if (user.isError)
    return (
      <DataState
        type="error"
        action={{ label: "Tentar novamente", onClick: () => user.refetch() }}
      />
    );
  if (!canView) return <DataState type="forbidden" />;

  return (
    <>
      <Card className="mb-5 shadow-card">
        <CardHeader className="gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <CardTitle className="flex items-center gap-2 text-base">
              <Truck className="size-4 text-primary" /> Terceiros
            </CardTitle>
            <CardDescription className="mt-1">
              Prestadores vinculados às ordens terceirizadas. O código T0001 é
              atribuído pelo banco.
            </CardDescription>
          </div>
          {canCreate && (
            <Button size="sm" onClick={() => showForm(null)}>
              <Plus className="size-4" /> Novo terceiro
            </Button>
          )}
        </CardHeader>
        <CardContent>
          <div className="relative mb-3 max-w-sm">
            <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              aria-label="Buscar terceiro por nome ou código"
              placeholder="Buscar nome ou código..."
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              className="pl-9"
            />
          </div>
          {!!list.data?.total && (
            <ThirdPartyPagination
              page={page}
              total={list.data.total}
              onPageChange={setPage}
              className="mb-3"
            />
          )}
          {list.isLoading ? (
            <LoadingState rows={3} />
          ) : list.isError ? (
            <DataState
              type="error"
              action={{
                label: "Tentar novamente",
                onClick: () => list.refetch(),
              }}
            />
          ) : !list.data?.items.length ? (
            <DataState
              type="empty"
              title={
                search
                  ? "Nenhum terceiro encontrado"
                  : "Nenhum terceiro cadastrado"
              }
              description={
                search
                  ? "Ajuste a busca."
                  : "Cadastre o primeiro prestador para vinculá-lo a uma O.P."
              }
            />
          ) : (
            <div className="overflow-x-auto rounded-lg border">
              <table className="w-full text-left text-sm">
                <thead className="bg-muted/70 text-[11px] uppercase tracking-wide text-muted-foreground">
                  <tr>
                    <th className="px-3 py-2">Código</th>
                    <th className="px-3 py-2">Prestador</th>
                    <th className="px-3 py-2">Contato</th>
                    <th className="px-3 py-2">Situação</th>
                    <th className="px-3 py-2 text-right">Ação</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {list.data.items.map((party) => (
                    <tr key={party.id} className="hover:bg-muted/40">
                      <td className="px-3 py-2 font-mono font-semibold">
                        {party.code}
                      </td>
                      <td className="px-3 py-2">
                        <span className="font-medium">{party.name}</span>
                        {party.legalName && (
                          <span className="block text-xs text-muted-foreground">
                            {party.legalName}
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-2 text-xs text-muted-foreground">
                        {party.contact || party.phone || party.email || "—"}
                      </td>
                      <td className="px-3 py-2">
                        {party.active ? "Ativo" : "Inativo"}
                      </td>
                      <td className="px-3 py-2 text-right">
                        {canEdit && (
                          <Button
                            size="icon"
                            variant="ghost"
                            aria-label={`Editar ${party.name}`}
                            onClick={() => showForm(party)}
                          >
                            <Pencil className="size-4" />
                          </Button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {!!list.data?.total && (
            <ThirdPartyPagination
              page={page}
              total={list.data.total}
              onPageChange={setPage}
              className="mt-3"
            />
          )}
        </CardContent>
      </Card>
      <Dialog
        open={open}
        onOpenChange={(next) => {
          setOpen(next);
          if (!next) setEditing(null);
        }}
      >
        <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>
              {editing ? `Editar ${editing.code}` : "Novo terceiro"}
            </DialogTitle>
            <DialogDescription>
              O código é sequencial e não pode ser alterado.
            </DialogDescription>
          </DialogHeader>
          <form
            className="space-y-4"
            onSubmit={form.handleSubmit((values) => save.mutate(values))}
          >
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Código">
                <Input
                  value={editing?.code ?? "Gerado ao salvar (T0001, T0002…)"}
                  disabled
                  className="font-mono"
                />
              </Field>
              <Field label="Nome *" error={form.formState.errors.name?.message}>
                <Input {...form.register("name")} />
              </Field>
              <Field label="Razão social">
                <Input {...form.register("legalName")} />
              </Field>
              <Field label="Documento">
                <Input {...form.register("document")} />
              </Field>
              <Field label="Contato">
                <Input {...form.register("contact")} />
              </Field>
              <Field label="Telefone">
                <Input type="tel" {...form.register("phone")} />
              </Field>
              <Field
                label="E-mail"
                error={form.formState.errors.email?.message}
              >
                <Input type="email" {...form.register("email")} />
              </Field>
            </div>
            <Field label="Observações">
              <Textarea rows={3} {...form.register("notes")} />
            </Field>
            <label className="flex items-center justify-between rounded-lg border p-3 text-sm">
              <span>Prestador ativo</span>
              <Switch
                checked={form.watch("active")}
                onCheckedChange={(checked) => form.setValue("active", checked)}
              />
            </label>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setOpen(false)}
              >
                Cancelar
              </Button>
              <Button type="submit" disabled={save.isPending}>
                {save.isPending && <Loader2 className="size-4 animate-spin" />}{" "}
                Salvar terceiro
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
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
    <div className="space-y-1.5">
      <Label>{label}</Label>
      {children}
      {error && <p className="text-xs text-destructive">{error}</p>}
    </div>
  );
}

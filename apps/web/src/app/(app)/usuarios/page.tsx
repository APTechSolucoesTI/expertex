"use client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Edit3, Loader2, Plus, Users } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { api, formatDate } from "@/lib/api";
import { PageHeader } from "@/components/page-header";
import { DataState, LoadingState } from "@/components/data-state";
import { StatusBadge } from "@/components/status-badge";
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
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
type Role = { id: string; name: string };
type UserRow = {
  id: string;
  name: string;
  email: string;
  active: boolean;
  lastAccessAt?: string;
  roles: Array<{ role: Role }>;
};
export default function UsersPage() {
  const qc = useQueryClient();
  const [dialog, setDialog] = useState(false);
  const [editing, setEditing] = useState<UserRow | null>(null);
  const [form, setForm] = useState({
    name: "",
    email: "",
    password: "",
    active: true,
    roleIds: [] as string[],
  });
  const users = useQuery({
    queryKey: ["users"],
    queryFn: () => api<UserRow[]>("/users"),
  });
  const roles = useQuery({
    queryKey: ["roles"],
    queryFn: () => api<Role[]>("/roles"),
  });
  const save = useMutation({
    mutationFn: () =>
      api(editing ? `/users/${editing.id}` : "/users", {
        method: editing ? "PATCH" : "POST",
        body: JSON.stringify(form),
      }),
    onSuccess: () => {
      toast.success(editing ? "Usuário atualizado." : "Usuário criado.");
      setDialog(false);
      qc.invalidateQueries({ queryKey: ["users"] });
    },
    onError: (error) => toast.error(error.message),
  });
  const open = (user?: UserRow) => {
    setEditing(user ?? null);
    setForm(
      user
        ? {
            name: user.name,
            email: user.email,
            password: "",
            active: user.active,
            roleIds: user.roles.map((r) => r.role.id),
          }
        : { name: "", email: "", password: "", active: true, roleIds: [] },
    );
    setDialog(true);
  };
  return (
    <>
      <PageHeader
        title="Usuários"
        description="Acesso individual, perfis e último uso do sistema."
        icon={Users}
        action={
          <Button onClick={() => open()}>
            <Plus />
            Novo usuário
          </Button>
        }
      />
      {users.isLoading ? (
        <LoadingState />
      ) : users.isError ? (
        <DataState type="error" />
      ) : (
        <div className="overflow-hidden rounded-lg border bg-card shadow-card">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b bg-muted/50 text-[11px] uppercase tracking-wider text-muted-foreground">
                <tr>
                  <th className="px-3 py-3">Nome</th>
                  <th className="px-3 py-3">E-mail</th>
                  <th className="px-3 py-3">Perfis</th>
                  <th className="px-3 py-3">Último acesso</th>
                  <th className="px-3 py-3">Status</th>
                  <th className="w-20 px-3 py-3">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {users.data?.map((user) => (
                  <tr key={user.id} className="hover:bg-muted/50">
                    <td className="px-3 py-3 font-semibold">{user.name}</td>
                    <td className="px-3 py-3">{user.email}</td>
                    <td className="px-3 py-3">
                      {user.roles.map((r) => r.role.name).join(", ")}
                    </td>
                    <td className="px-3 py-3">
                      {user.lastAccessAt
                        ? formatDate(user.lastAccessAt)
                        : "Nunca"}
                    </td>
                    <td className="px-3 py-3">
                      <StatusBadge
                        status={user.active ? "COMPLETED" : "CANCELED"}
                        label={user.active ? "Ativo" : "Inativo"}
                      />
                    </td>
                    <td className="px-3 py-3">
                      <Button
                        variant="ghost"
                        size="icon"
                        className="size-8"
                        aria-label={`Editar ${user.name}`}
                        onClick={() => open(user)}
                      >
                        <Edit3 className="size-4" />
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
      <Dialog open={dialog} onOpenChange={setDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {editing ? "Editar usuário" : "Novo usuário"}
            </DialogTitle>
            <DialogDescription>
              Associe ao menos um perfil de acesso.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <Field label="Nome">
              <Input
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
              />
            </Field>
            <Field label="E-mail">
              <Input
                type="email"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
              />
            </Field>
            <Field
              label={editing ? "Nova senha (opcional)" : "Senha temporária"}
            >
              <Input
                type="password"
                value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
              />
            </Field>
            <div>
              <Label>Perfis</Label>
              <div className="mt-2 grid gap-2 sm:grid-cols-2">
                {roles.data?.map((role) => (
                  <label
                    key={role.id}
                    className="flex items-center gap-2 rounded border p-2 text-sm"
                  >
                    <Checkbox
                      checked={form.roleIds.includes(role.id)}
                      onCheckedChange={(checked) =>
                        setForm({
                          ...form,
                          roleIds: checked
                            ? [...form.roleIds, role.id]
                            : form.roleIds.filter((id) => id !== role.id),
                        })
                      }
                    />
                    {role.name}
                  </label>
                ))}
              </div>
            </div>
            <label className="flex items-center gap-2 text-sm">
              <Checkbox
                checked={form.active}
                onCheckedChange={(checked) =>
                  setForm({ ...form, active: checked === true })
                }
              />
              Usuário ativo
            </label>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDialog(false)}>
              Cancelar
            </Button>
            <Button
              onClick={() => save.mutate()}
              disabled={
                save.isPending ||
                !form.name ||
                !form.email ||
                (!editing && form.password.length < 8) ||
                !form.roleIds.length
              }
            >
              {save.isPending ? <Loader2 className="animate-spin" /> : null}
              Salvar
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

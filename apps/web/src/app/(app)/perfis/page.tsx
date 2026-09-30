"use client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2, Save, ShieldCheck } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { PageHeader } from "@/components/page-header";
import { DataState, LoadingState } from "@/components/data-state";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Card, CardContent } from "@/components/ui/card";
type Permission = { id: string; key: string; resource: string; action: string };
type Role = {
  id: string;
  name: string;
  description?: string;
  permissions: Array<{ permission: Permission }>;
  _count: { users: number };
};
const actionLabels: Record<string, string> = {
  view: "Visualizar",
  create: "Criar",
  edit: "Editar",
  archive: "Arquivar",
  change_production: "Alterar produção",
  bill: "Faturar",
  export: "Exportar",
  admin: "Administrar",
};
const resourceLabels: Record<string, string> = {
  dashboard: "Dashboard",
  pcp: "PCP administrativo",
  orders: "Ordens de produção",
  customers: "Clientes",
  third_parties: "Terceiros",
  products: "Produtos",
  materials: "Materiais",
  reports: "Relatórios",
  imports: "Importações",
  users: "Usuários",
  roles: "Perfis",
  settings: "Configurações",
  audit: "Auditoria",
};
export default function RolesPage() {
  const qc = useQueryClient();
  const roles = useQuery({
    queryKey: ["roles"],
    queryFn: () => api<Role[]>("/roles"),
  });
  const permissions = useQuery({
    queryKey: ["permissions"],
    queryFn: () => api<Permission[]>("/permissions"),
  });
  const [roleId, setRoleId] = useState("");
  const [selected, setSelected] = useState<string[]>([]);
  const current = roles.data?.find((role) => role.id === roleId);
  useEffect(() => {
    if (!roleId && roles.data?.[0]) setRoleId(roles.data[0].id);
  }, [roles.data, roleId]);
  useEffect(() => {
    setSelected(current?.permissions.map((link) => link.permission.id) ?? []);
  }, [current]);
  const save = useMutation({
    mutationFn: () =>
      api(`/roles/${roleId}`, {
        method: "PATCH",
        body: JSON.stringify({ permissionIds: selected }),
      }),
    onSuccess: () => {
      toast.success("Matriz de permissões atualizada.");
      qc.invalidateQueries({ queryKey: ["roles"] });
    },
    onError: (error) => toast.error(error.message),
  });
  if (roles.isLoading || permissions.isLoading) return <LoadingState />;
  if (roles.isError || permissions.isError) return <DataState type="error" />;
  const resources = [
    ...new Set(permissions.data?.map((p) => p.resource) ?? []),
  ];
  const actions = [...new Set(permissions.data?.map((p) => p.action) ?? [])];
  return (
    <>
      <PageHeader
        title="Perfis de acesso"
        description="Matriz RBAC: cada recurso exige uma permissão explícita no backend."
        icon={ShieldCheck}
        action={
          <Button
            onClick={() => save.mutate()}
            disabled={!roleId || save.isPending}
          >
            {save.isPending ? <Loader2 className="animate-spin" /> : <Save />}
            Salvar permissões
          </Button>
        }
      />
      <div className="mb-4 flex gap-2 overflow-x-auto pb-1">
        {roles.data?.map((role) => (
          <button
            key={role.id}
            onClick={() => setRoleId(role.id)}
            className={`min-w-44 rounded-lg border p-3 text-left ${role.id === roleId ? "border-primary bg-secondary" : "bg-card"}`}
          >
            <p className="text-sm font-semibold">{role.name}</p>
            <p className="mt-1 text-xs text-muted-foreground">
              {role._count.users} usuários
            </p>
          </button>
        ))}
      </div>
      <Card className="overflow-hidden shadow-card">
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="border-b bg-muted/50">
                <tr>
                  <th className="sticky left-0 z-10 min-w-40 bg-muted px-3 py-3 text-left text-[11px] uppercase tracking-wider">
                    Recurso
                  </th>
                  {actions.map((action) => (
                    <th
                      key={action}
                      className="min-w-28 px-2 py-3 text-center text-[11px] font-semibold"
                    >
                      {actionLabels[action] ?? action}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y">
                {resources.map((resource) => (
                  <tr key={resource}>
                    <td className="sticky left-0 bg-card px-3 py-3 font-semibold">
                      {resourceLabels[resource] ?? resource}
                    </td>
                    {actions.map((action) => {
                      const permission = permissions.data?.find(
                        (p) => p.resource === resource && p.action === action,
                      );
                      return (
                        <td key={action} className="px-2 py-3 text-center">
                          {permission ? (
                            <Checkbox
                              aria-label={`${resourceLabels[resource]}: ${actionLabels[action]}`}
                              checked={selected.includes(permission.id)}
                              onCheckedChange={(checked) =>
                                setSelected(
                                  checked
                                    ? [...selected, permission.id]
                                    : selected.filter(
                                        (id) => id !== permission.id,
                                      ),
                                )
                              }
                            />
                          ) : (
                            <span className="text-muted-foreground">—</span>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
    </>
  );
}

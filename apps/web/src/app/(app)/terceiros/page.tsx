"use client";

import { Truck } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { ThirdPartiesCard } from "@/components/third-parties-card";

export default function ThirdPartiesPage() {
  return (
    <>
      <PageHeader
        title="Terceiros"
        description="Cadastre os prestadores que executam itens terceirizados das ordens de produção."
        icon={Truck}
      />
      <ThirdPartiesCard />
    </>
  );
}

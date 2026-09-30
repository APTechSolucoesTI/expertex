"use client";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { loginSchema } from "@expertex/shared";
import { z } from "zod";
import {
  ArrowRight,
  CheckCircle2,
  Loader2,
  LockKeyhole,
  Mail,
} from "lucide-react";
import { api } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Alert, AlertDescription } from "@/components/ui/alert";

type LoginData = z.infer<typeof loginSchema>;
export default function LoginPage() {
  const router = useRouter();
  const [generalError, setGeneralError] = useState("");
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginData>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: "admin@expertex.local", password: "" },
  });
  const submit = handleSubmit(async (data) => {
    setGeneralError("");
    try {
      await api("/auth/login", { method: "POST", body: JSON.stringify(data) });
      router.replace("/dashboard");
      router.refresh();
    } catch (error) {
      setGeneralError(
        error instanceof Error ? error.message : "Não foi possível entrar.",
      );
    }
  });
  return (
    <main className="grid min-h-dvh bg-card lg:grid-cols-[minmax(420px,0.86fr)_1.14fr]">
      <section className="flex min-h-dvh flex-col px-6 py-8 sm:px-12 lg:px-16 xl:px-24">
        <Image
          src="/expertex-logo.png"
          alt="Expertex — Tecidos para Cortinas e Decoração"
          width={220}
          height={126}
          className="h-auto w-44"
          priority
        />
        <div className="my-auto w-full max-w-[420px] py-12">
          <div className="mb-8">
            <p className="mb-3 text-xs font-semibold uppercase tracking-[.16em] text-primary">
              PCP & Controle de produção
            </p>
            <h1 className="text-[30px] font-bold leading-9">
              Bem-vindo de volta
            </h1>
            <p className="mt-2 text-sm leading-5 text-muted-foreground">
              Acompanhe ordens, prazos, materiais e faturamento em um único
              lugar.
            </p>
          </div>
          <form onSubmit={submit} className="space-y-5" noValidate>
            {generalError && (
              <Alert variant="destructive" role="alert">
                <AlertDescription>{generalError}</AlertDescription>
              </Alert>
            )}
            <div className="space-y-2">
              <Label htmlFor="email">E-mail</Label>
              <div className="relative">
                <Mail className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  id="email"
                  type="email"
                  autoComplete="email"
                  className="h-11 pl-10"
                  aria-invalid={!!errors.email}
                  {...register("email")}
                />
              </div>
              {errors.email && (
                <p className="text-xs text-destructive">
                  {errors.email.message}
                </p>
              )}
            </div>
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label htmlFor="password">Senha</Label>
                <span className="text-xs text-muted-foreground">
                  Mínimo 8 caracteres
                </span>
              </div>
              <div className="relative">
                <LockKeyhole className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  id="password"
                  type="password"
                  autoComplete="current-password"
                  className="h-11 pl-10"
                  aria-invalid={!!errors.password}
                  {...register("password")}
                />
              </div>
              {errors.password && (
                <p className="text-xs text-destructive">
                  {errors.password.message}
                </p>
              )}
            </div>
            <Button
              type="submit"
              className="h-11 w-full gap-2"
              disabled={isSubmitting}
            >
              {isSubmitting ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <>
                  Entrar no sistema
                  <ArrowRight className="size-4" />
                </>
              )}
            </Button>
          </form>
          <p className="mt-8 text-center text-xs text-muted-foreground">
            Ambiente protegido · America/São_Paulo
          </p>
        </div>
      </section>
      <aside className="brand-gradient relative hidden overflow-hidden p-12 text-white lg:flex lg:flex-col lg:justify-between">
        <div className="absolute inset-0 opacity-20 [background-image:linear-gradient(rgba(255,255,255,.12)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,.12)_1px,transparent_1px)] [background-size:48px_48px] [mask-image:linear-gradient(to_bottom,black,transparent_80%)]" />
        <div className="relative flex items-center gap-2 text-sm font-medium">
          <span className="size-2 rounded-full bg-cyan-300 shadow-[0_0_0_4px_rgba(103,232,249,.15)]" />
          Operação conectada
        </div>
        <div className="relative max-w-xl">
          <p className="font-mono text-sm text-cyan-200">EXPERTEX / PRODUÇÃO</p>
          <h2 className="mt-5 text-4xl font-semibold leading-tight">
            Decisões melhores começam com uma produção visível.
          </h2>
          <p className="mt-5 max-w-lg text-base leading-7 text-blue-100/85">
            Do pedido ao faturamento: prioridades, capacidade e prazos claros
            para cada etapa.
          </p>
          <div className="mt-10 grid gap-3 sm:grid-cols-2">
            {[
              "PCP unificado",
              "Prazos em tempo real",
              "Rastreabilidade completa",
              "Indicadores acionáveis",
            ].map((item) => (
              <div
                key={item}
                className="flex items-center gap-2 rounded-lg border border-white/15 bg-white/8 p-3 text-sm backdrop-blur"
              >
                <CheckCircle2 className="size-4 text-cyan-300" />
                {item}
              </div>
            ))}
          </div>
        </div>
        <p className="relative text-xs text-blue-100/70">
          Expertex · Tecidos para Cortinas e Decoração
        </p>
      </aside>
    </main>
  );
}

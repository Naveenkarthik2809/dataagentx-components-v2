"use client";

import { useState, useCallback } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { BreadcrumbNav } from "@/components/layout/breadcrumb-nav";
import { Icon } from "@/components/ui/icon";
import { StatusBadge } from "@/components/ui/status-badge";
import { connectors } from "@/lib/mock/generators";
import { createSourceSchema, type CreateSourceInput } from "@/lib/schemas/source";
import { toast } from "sonner";

type Step = "select" | "configure" | "test";

const connectorCategories = ["database", "warehouse", "file", "streaming", "saas", "api"] as const;

export default function ConnectSourcePage() {
  const [step, setStep] = useState<Step>("select");
  const [selectedConnector, setSelectedConnector] = useState<string | null>(null);
  const [testStatus, setTestStatus] = useState<"idle" | "testing" | "success" | "failed">("idle");

  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors },
  } = useForm<CreateSourceInput>({
    resolver: zodResolver(createSourceSchema),
    defaultValues: { name: "", connectorType: "", config: {} },
  });

  const handleSelectConnector = useCallback(
    (name: string) => {
      setSelectedConnector(name);
      setValue("connectorType", name);
      setStep("configure");
    },
    [setValue],
  );

  const handleTestConnection = useCallback(async () => {
    setTestStatus("testing");
    await new Promise((r) => setTimeout(r, 1500));
    setTestStatus(Math.random() > 0.3 ? "success" : "failed");
  }, []);

  const onSubmit = useCallback(
    async (data: CreateSourceInput) => {
      if (testStatus !== "success") {
        toast.error("Please test the connection first");
        return;
      }
      await new Promise((r) => setTimeout(r, 500));
      toast.success(`Source "${data.name}" connected successfully`);
    },
    [testStatus],
  );

  return (
    <div className="p-[var(--content-padding)]">
      <BreadcrumbNav />

      <h1 className="font-headline text-[length:var(--text-display-lg)] text-on-surface mb-8">
        Connect Source
      </h1>

      {/* Step indicator */}
      <div className="flex items-center gap-4 mb-8">
        {(["select", "configure", "test"] as Step[]).map((s, i) => (
          <button
            key={s}
            type="button"
            onClick={() => {
              if (s === "select") setStep("select");
              if (s === "configure" && selectedConnector) setStep("configure");
              if (s === "test" && selectedConnector) setStep("test");
            }}
            className={`flex items-center gap-2 font-label text-[length:var(--text-label-md)] uppercase tracking-widest transition-colors ${
              step === s ? "text-primary" : "text-on-surface-variant"
            }`}
          >
            <span className={`w-6 h-6 flex items-center justify-center text-[length:var(--text-label-sm)] ${
              step === s ? "bg-primary text-on-primary" : "bg-surface-container-high text-on-surface-variant"
            }`}>
              {i + 1}
            </span>
            {s.charAt(0).toUpperCase() + s.slice(1)}
          </button>
        ))}
      </div>

      {/* Step: Select connector */}
      {step === "select" && (
        <div>
          <h2 className="border-l-4 border-primary pl-3 py-2 font-headline text-[length:var(--text-headline-md)] uppercase text-on-surface mb-4">
            Choose Connector
          </h2>
          {connectorCategories.map((cat) => {
            const items = connectors.filter((c) => c.category === cat);
            if (items.length === 0) return null;
            return (
              <div key={cat} className="mb-6">
                <span className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant mb-2 block">
                  {cat}
                </span>
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
                  {items.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => handleSelectConnector(c.name)}
                      className={`flex items-center gap-3 p-4 bg-surface-container-lowest shadow-brutalist hover:-translate-y-0.5 hover:translate-x-0.5 transition-transform text-left ${
                        selectedConnector === c.name ? "border-2 border-primary" : ""
                      }`}
                    >
                      <Icon name={c.icon} size={24} className="text-primary" />
                      <div className="flex flex-col">
                        <span className="font-headline text-[length:var(--text-body-md)] text-on-surface">
                          {c.name}
                        </span>
                        <span className="font-label text-[length:var(--text-label-sm)] text-on-surface-variant">
                          v{c.version}
                        </span>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Step: Configure */}
      {step === "configure" && selectedConnector && (
        <form onSubmit={handleSubmit(onSubmit)} className="max-w-xl flex flex-col gap-6">
          <h2 className="border-l-4 border-primary pl-3 py-2 font-headline text-[length:var(--text-headline-md)] uppercase text-on-surface mb-2">
            Configure {selectedConnector}
          </h2>

          <div className="flex flex-col gap-1">
            <label className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant">
              Source Name
            </label>
            <input
              {...register("name")}
              placeholder={`${selectedConnector}_Production`}
              className="w-full bg-transparent border-b-2 border-outline py-2 font-body text-[length:var(--text-body-md)] text-on-surface placeholder:text-on-surface-variant/50 focus:border-primary focus:outline-none transition-colors"
            />
            {errors.name && (
              <span className="font-label text-[length:var(--text-label-sm)] text-error">{errors.name.message}</span>
            )}
          </div>

          <div className="flex flex-col gap-1">
            <label className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant">
              Host
            </label>
            <input
              placeholder="db.example.com"
              onChange={(e) => setValue("config", { host: e.target.value })}
              className="w-full bg-transparent border-b-2 border-outline py-2 font-body text-[length:var(--text-body-md)] text-on-surface placeholder:text-on-surface-variant/50 focus:border-primary focus:outline-none transition-colors"
            />
          </div>

          <div className="flex gap-4">
            <div className="flex flex-col gap-1 flex-1">
              <label className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant">
                Port
              </label>
              <input
                placeholder="5432"
                className="w-full bg-transparent border-b-2 border-outline py-2 font-body text-[length:var(--text-body-md)] text-on-surface placeholder:text-on-surface-variant/50 focus:border-primary focus:outline-none transition-colors"
              />
            </div>
            <div className="flex flex-col gap-1 flex-1">
              <label className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant">
                Database
              </label>
              <input
                placeholder="production"
                className="w-full bg-transparent border-b-2 border-outline py-2 font-body text-[length:var(--text-body-md)] text-on-surface placeholder:text-on-surface-variant/50 focus:border-primary focus:outline-none transition-colors"
              />
            </div>
          </div>

          <div className="flex gap-4">
            <button
              type="button"
              onClick={() => { setStep("test"); handleTestConnection(); }}
              className="px-6 py-3 bg-surface-container-high text-on-surface font-headline text-[length:var(--text-label-md)] uppercase tracking-widest hover:bg-surface-container-highest transition-colors"
            >
              Test Connection
            </button>
            <button
              type="submit"
              className="px-6 py-3 bg-primary text-on-primary font-headline text-[length:var(--text-label-md)] uppercase tracking-widest shadow-brutalist hover:-translate-y-0.5 hover:translate-x-0.5 transition-transform"
            >
              Save Source
            </button>
          </div>
        </form>
      )}

      {/* Step: Test */}
      {step === "test" && (
        <div className="max-w-xl flex flex-col gap-6">
          <h2 className="border-l-4 border-primary pl-3 py-2 font-headline text-[length:var(--text-headline-md)] uppercase text-on-surface mb-2">
            Connection Test
          </h2>
          <div className="p-6 bg-surface-container-lowest shadow-brutalist flex items-center gap-4">
            {testStatus === "testing" && (
              <>
                <Icon name="sync" size={24} className="text-primary animate-spin" />
                <span className="font-body text-[length:var(--text-body-md)] text-on-surface">Testing connection…</span>
              </>
            )}
            {testStatus === "success" && (
              <>
                <StatusBadge status="healthy" label="Connected" />
                <span className="font-body text-[length:var(--text-body-md)] text-on-surface">
                  Successfully connected to {selectedConnector}
                </span>
              </>
            )}
            {testStatus === "failed" && (
              <>
                <StatusBadge status="failed" label="Failed" />
                <span className="font-body text-[length:var(--text-body-md)] text-on-surface">
                  Connection failed. Check your credentials and try again.
                </span>
              </>
            )}
            {testStatus === "idle" && (
              <span className="font-body text-[length:var(--text-body-md)] text-on-surface-variant">
                Click &quot;Test Connection&quot; to verify.
              </span>
            )}
          </div>
          <div className="flex gap-4">
            <button
              type="button"
              onClick={() => setStep("configure")}
              className="px-6 py-3 bg-surface-container-high text-on-surface font-headline text-[length:var(--text-label-md)] uppercase tracking-widest hover:bg-surface-container-highest transition-colors"
            >
              Back
            </button>
            <button
              type="button"
              onClick={handleTestConnection}
              className="px-6 py-3 bg-primary text-on-primary font-headline text-[length:var(--text-label-md)] uppercase tracking-widest shadow-brutalist hover:-translate-y-0.5 hover:translate-x-0.5 transition-transform"
            >
              Retry Test
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

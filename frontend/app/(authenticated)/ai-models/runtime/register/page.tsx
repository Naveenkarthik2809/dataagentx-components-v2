"use client";

import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { BreadcrumbNav } from "@/components/layout/breadcrumb-nav";

const registerSchema = z.object({
  name: z.string().min(1, "Model name is required").max(100),
  provider: z.enum(["openai", "anthropic", "google", "meta", "mistral", "cohere", "custom"]),
  type: z.enum(["llm", "embedding", "vision", "audio", "multimodal"]),
  endpoint: z.string().url("Must be a valid URL"),
  apiKey: z.string().min(1, "API key is required"),
  contextWindow: z.number().int().min(1).max(2000000),
  maxTokens: z.number().int().min(1).max(128000),
});

type RegisterInput = z.infer<typeof registerSchema>;

export default function RegisterModelPage() {
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<RegisterInput>({
    resolver: zodResolver(registerSchema),
    defaultValues: {
      name: "",
      provider: "openai",
      type: "llm",
      endpoint: "",
      apiKey: "",
      contextWindow: 128000,
      maxTokens: 4096,
    },
  });

  const onSubmit = (data: RegisterInput) => {
    console.log("Model registered:", data);
  };

  const fieldClass =
    "w-full bg-surface-container-low border-b-2 border-outline px-3 py-2 font-body text-[length:var(--text-body-md)] text-on-surface focus:border-primary focus:outline-none transition-colors";
  const labelClass =
    "block font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant mb-1";
  const errorClass = "text-error font-label text-[length:var(--text-label-sm)] mt-1";

  return (
    <div className="p-[var(--content-padding)]">
      <BreadcrumbNav />
      <h1 className="font-headline text-[length:var(--text-display-lg)] text-on-surface mb-6">
        Register Model
      </h1>

      <form onSubmit={handleSubmit(onSubmit)} className="max-w-2xl space-y-6">
        {/* Model info */}
        <div className="bg-surface-container-lowest shadow-brutalist p-6 space-y-4">
          <h2 className="border-l-4 border-primary pl-3 py-1 font-headline text-[length:var(--text-headline-md)] uppercase text-on-surface">
            Model Information
          </h2>
          <div>
            <label className={labelClass}>Model Name</label>
            <input {...register("name")} className={fieldClass} placeholder="e.g. GPT-4o Custom" />
            {errors.name && <p className={errorClass}>{errors.name.message}</p>}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className={labelClass}>Provider</label>
              <select {...register("provider")} className={fieldClass}>
                {["openai", "anthropic", "google", "meta", "mistral", "cohere", "custom"].map((p) => (
                  <option key={p} value={p}>{p}</option>
                ))}
              </select>
              {errors.provider && <p className={errorClass}>{errors.provider.message}</p>}
            </div>
            <div>
              <label className={labelClass}>Type</label>
              <select {...register("type")} className={fieldClass}>
                {["llm", "embedding", "vision", "audio", "multimodal"].map((t) => (
                  <option key={t} value={t}>{t}</option>
                ))}
              </select>
              {errors.type && <p className={errorClass}>{errors.type.message}</p>}
            </div>
          </div>
        </div>

        {/* Endpoint config */}
        <div className="bg-surface-container-lowest shadow-brutalist p-6 space-y-4">
          <h2 className="border-l-4 border-primary pl-3 py-1 font-headline text-[length:var(--text-headline-md)] uppercase text-on-surface">
            Endpoint Configuration
          </h2>
          <div>
            <label className={labelClass}>API Endpoint</label>
            <input {...register("endpoint")} className={fieldClass} placeholder="https://api.openai.com/v1" />
            {errors.endpoint && <p className={errorClass}>{errors.endpoint.message}</p>}
          </div>
          <div>
            <label className={labelClass}>API Key</label>
            <input {...register("apiKey")} type="password" className={fieldClass} placeholder="sk-..." />
            {errors.apiKey && <p className={errorClass}>{errors.apiKey.message}</p>}
          </div>
        </div>

        {/* Parameters */}
        <div className="bg-surface-container-lowest shadow-brutalist p-6 space-y-4">
          <h2 className="border-l-4 border-primary pl-3 py-1 font-headline text-[length:var(--text-headline-md)] uppercase text-on-surface">
            Parameters
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className={labelClass}>Context Window</label>
              <input {...register("contextWindow")} type="number" className={fieldClass} />
              {errors.contextWindow && <p className={errorClass}>{errors.contextWindow.message}</p>}
            </div>
            <div>
              <label className={labelClass}>Max Output Tokens</label>
              <input {...register("maxTokens")} type="number" className={fieldClass} />
              {errors.maxTokens && <p className={errorClass}>{errors.maxTokens.message}</p>}
            </div>
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            className="bg-primary text-on-primary px-6 py-2.5 font-label text-[length:var(--text-label-md)] uppercase tracking-widest shadow-brutalist hover:-translate-y-0.5 hover:translate-x-0.5 transition-transform"
          >
            Register Model
          </button>
        </div>
      </form>
    </div>
  );
}

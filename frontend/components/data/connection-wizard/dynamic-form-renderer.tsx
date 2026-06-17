"use client";

import { forwardRef, useImperativeHandle, useMemo, useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Icon } from "@/components/ui/icon";
import { buildZodSchema, buildDefaultValues } from "@/lib/schemas/connection-wizard";
import type { AuthField } from "@/lib/mock/generators/connection-wizard";

// ── Types ───────────────────────────────────────────────────────────────────

interface DynamicFormRendererProps {
  fields: AuthField[];
  onSubmit: (values: Record<string, unknown>) => void;
  defaultValues?: Record<string, unknown>;
}

export interface DynamicFormRendererHandle {
  submit: () => void;
  getValues: () => Record<string, unknown>;
}

// ── Field Components ────────────────────────────────────────────────────────

function TextInput({
  field,
  register,
  error,
}: {
  field: AuthField;
  register: ReturnType<typeof useForm>["register"];
  error?: string;
}) {
  return (
    <div>
      <label
        htmlFor={field.name}
        className="block text-sm font-medium text-on-surface mb-1.5"
      >
        {field.label}
        {field.required && <span className="text-error ml-0.5">*</span>}
      </label>
      <input
        id={field.name}
        type="text"
        placeholder={field.placeholder}
        {...register(field.name)}
        className="w-full rounded-lg border border-outline-variant bg-surface px-4 py-3 font-body text-[length:var(--text-body-md)] text-on-surface focus:border-primary focus:ring-2 focus:ring-primary/20 focus:outline-none"
        aria-invalid={!!error}
        aria-describedby={error ? `${field.name}-error` : undefined}
      />
      {error && (
        <p
          id={`${field.name}-error`}
          className="text-error font-label text-[length:var(--text-label-sm)] mt-1"
          role="alert"
        >
          {error}
        </p>
      )}
    </div>
  );
}

function PasswordInput({
  field,
  register,
  error,
  showPassword,
  onToggleVisibility,
}: {
  field: AuthField;
  register: ReturnType<typeof useForm>["register"];
  error?: string;
  showPassword: boolean;
  onToggleVisibility: () => void;
}) {
  return (
    <div>
      <label
        htmlFor={field.name}
        className="block text-sm font-medium text-on-surface mb-1.5"
      >
        {field.label}
        {field.required && <span className="text-error ml-0.5">*</span>}
      </label>
      <div className="relative">
        <input
          id={field.name}
          type={showPassword ? "text" : "password"}
          placeholder={field.placeholder}
          {...register(field.name)}
          className="w-full rounded-lg border border-outline-variant bg-surface px-4 py-3 pr-10 font-body text-[length:var(--text-body-md)] text-on-surface focus:border-primary focus:ring-2 focus:ring-primary/20 focus:outline-none"
          aria-invalid={!!error}
          aria-describedby={error ? `${field.name}-error` : undefined}
        />
        <button
          type="button"
          onClick={onToggleVisibility}
          className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-on-surface-variant hover:text-on-surface transition-colors"
          aria-label={showPassword ? "Hide password" : "Show password"}
        >
          <Icon name={showPassword ? "visibility_off" : "visibility"} size={18} />
        </button>
      </div>
      {error && (
        <p
          id={`${field.name}-error`}
          className="text-error font-label text-[length:var(--text-label-sm)] mt-1"
          role="alert"
        >
          {error}
        </p>
      )}
    </div>
  );
}

function SelectDropdown({
  field,
  register,
  error,
}: {
  field: AuthField;
  register: ReturnType<typeof useForm>["register"];
  error?: string;
}) {
  return (
    <div>
      <label
        htmlFor={field.name}
        className="block text-sm font-medium text-on-surface mb-1.5"
      >
        {field.label}
        {field.required && <span className="text-error ml-0.5">*</span>}
      </label>
      <select
        id={field.name}
        {...register(field.name)}
        className="w-full rounded-lg border border-outline-variant bg-surface px-4 py-3 font-body text-[length:var(--text-body-md)] text-on-surface focus:border-primary focus:ring-2 focus:ring-primary/20 focus:outline-none"
        aria-invalid={!!error}
        aria-describedby={error ? `${field.name}-error` : undefined}
      >
        <option value="">{field.placeholder ?? "Select an option..."}</option>
        {field.options?.map((opt) => {
          // Backend may return plain strings or {label, value} objects
          const value = typeof opt === "string" ? opt : opt.value;
          const label = typeof opt === "string" ? opt : (opt.label ?? opt.value);
          if (!value && !label) return null;
          return (
            <option key={value} value={value}>
              {label}
            </option>
          );
        })}
      </select>
      {error && (
        <p
          id={`${field.name}-error`}
          className="text-error font-label text-[length:var(--text-label-sm)] mt-1"
          role="alert"
        >
          {error}
        </p>
      )}
    </div>
  );
}

function Toggle({
  field,
  register,
  error,
}: {
  field: AuthField;
  register: ReturnType<typeof useForm>["register"];
  error?: string;
}) {
  return (
    <div>
      <label
        htmlFor={field.name}
        className="flex items-center gap-3 cursor-pointer group"
      >
        <div className="relative">
          <input
            id={field.name}
            type="checkbox"
            {...register(field.name)}
            className="sr-only peer"
            aria-invalid={!!error}
            aria-describedby={error ? `${field.name}-error` : undefined}
          />
          <div className="w-10 h-5 bg-surface-container-high border border-outline rounded-full peer-checked:bg-primary peer-checked:border-primary transition-colors" />
          <div className="absolute top-0.5 left-0.5 w-4 h-4 rounded-full bg-on-surface-variant peer-checked:bg-on-primary peer-checked:translate-x-5 transition-all" />
        </div>
        <span className="text-sm font-medium text-on-surface-variant group-hover:text-on-surface transition-colors">
          {field.label}
        </span>
      </label>
      {error && (
        <p
          id={`${field.name}-error`}
          className="text-error font-label text-[length:var(--text-label-sm)] mt-1"
          role="alert"
        >
          {error}
        </p>
      )}
    </div>
  );
}

// ── Main Component ──────────────────────────────────────────────────────────

export const DynamicFormRenderer = forwardRef<
  DynamicFormRendererHandle,
  DynamicFormRendererProps
>(function DynamicFormRenderer({ fields, onSubmit, defaultValues }, ref) {
  const [passwordVisibility, setPasswordVisibility] = useState<
    Record<string, boolean>
  >({});

  const schema = useMemo(() => buildZodSchema(fields), [fields]);
  const computedDefaults = useMemo(() => buildDefaultValues(fields), [fields]);

  const {
    register,
    handleSubmit,
    watch,
    getValues,
    formState: { errors },
  } = useForm<Record<string, unknown>>({
    resolver: zodResolver(schema),
    defaultValues: defaultValues ?? computedDefaults,
    mode: "onBlur",
  });

  // Sync form values to parent on every change for real-time validation
  const watchedValues = watch();
  const watchedValuesStr = JSON.stringify(watchedValues);
  const prevValuesRef = useRef<string>("");

  if (watchedValuesStr !== prevValuesRef.current) {
    prevValuesRef.current = watchedValuesStr;
    // Use setTimeout to avoid calling setState during render
    setTimeout(() => onSubmit(watchedValues), 0);
  }

  // Expose submit and getValues methods to parent via ref
  useImperativeHandle(ref, () => ({
    submit: () => {
      handleSubmit(onSubmit)();
    },
    getValues: () => getValues(),
  }));

  const togglePasswordVisibility = (fieldName: string) => {
    setPasswordVisibility((prev) => ({
      ...prev,
      [fieldName]: !prev[fieldName],
    }));
  };

  return (
    <form
      onSubmit={handleSubmit(onSubmit)}
      className="space-y-4"
      noValidate
    >
      {fields.map((field) => {
        const errorMessage = errors[field.name]?.message as string | undefined;

        switch (field.type) {
          case "text":
            return (
              <TextInput
                key={field.name}
                field={field}
                register={register}
                error={errorMessage}
              />
            );
          case "password":
            return (
              <PasswordInput
                key={field.name}
                field={field}
                register={register}
                error={errorMessage}
                showPassword={!!passwordVisibility[field.name]}
                onToggleVisibility={() => togglePasswordVisibility(field.name)}
              />
            );
          case "select":
            return (
              <SelectDropdown
                key={field.name}
                field={field}
                register={register}
                error={errorMessage}
              />
            );
          case "toggle":
            return (
              <Toggle
                key={field.name}
                field={field}
                register={register}
                error={errorMessage}
              />
            );
          default:
            return null;
        }
      })}
    </form>
  );
});

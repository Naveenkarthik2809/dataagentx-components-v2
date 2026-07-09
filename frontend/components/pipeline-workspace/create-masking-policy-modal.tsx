"use client";

import React, { useState } from "react";
import { Icon } from "@/components/ui/icon";
import { WorkspaceModal, ModalCancelButton, ModalPrimaryButton } from "./workspace-modal";
import { createMaskingPolicy } from "@/lib/api/masking-policies";
import { useSchemaDiscoveryStore } from "@/stores/schema-discovery-store";
import { toast } from "sonner";

// ── Types ────────────────────────────────────────────────────────────────────

export interface CreateMaskingPolicyModalProps {
  open: boolean;
  onClose: () => void;
  database: string;
  schema: string;
  runtimeId?: string;
  onCreated: (policyName: string) => void;
}

const MASK_TYPES = [
  { value: "full_mask", label: "Full Mask", icon: "visibility_off", preview: "***MASKED***" },
  { value: "partial_mask", label: "Partial", icon: "password", preview: "Jo****oe" },
  { value: "hash", label: "SHA-256", icon: "tag", preview: "a3f2b8..." },
  { value: "custom", label: "Custom", icon: "code", preview: "SQL expr" },
];

const DATA_TYPES = ["STRING", "NUMBER", "TIMESTAMP", "DATE", "VARIANT"];

// ── Component ────────────────────────────────────────────────────────────────

export function CreateMaskingPolicyModal({
  open,
  onClose,
  database,
  schema,
  runtimeId,
  onCreated,
}: CreateMaskingPolicyModalProps) {
  const [policyName, setPolicyName] = useState("");
  const [maskType, setMaskType] = useState("full_mask");
  const [dataType, setDataType] = useState("STRING");
  const [visibleRoles, setVisibleRoles] = useState("ACCOUNTADMIN, SYSADMIN");
  const [customExpression, setCustomExpression] = useState("");
  const [comment, setComment] = useState("");
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Database and schema selection — default to props but allow override
  const [selectedDatabase, setSelectedDatabase] = useState(database);
  const [selectedSchema, setSelectedSchema] = useState(schema);

  // Get schema tree for database/schema options
  const schemaTree = useSchemaDiscoveryStore((s) => s.schemaTree);

  // Derive options from schema tree
  const databaseOptions = schemaTree.map((d) => d.name);
  const schemaOptions = schemaTree.find((d) => d.name === selectedDatabase)?.schemas.map((s) => s.name) ?? [];

  // Reset selections when modal opens
  React.useEffect(() => {
    if (open) {
      setSelectedDatabase(database || databaseOptions[0] || "");
      setSelectedSchema(schema || "PUBLIC");
      setError(null);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const handleCreate = async () => {
    if (!policyName.trim()) {
      setError("Policy name is required");
      return;
    }
    setCreating(true);
    setError(null);

    const roles = visibleRoles.split(",").map((r) => r.trim()).filter(Boolean);
    const result = await createMaskingPolicy({
      runtime_id: runtimeId,
      database: selectedDatabase,
      schema: selectedSchema,
      policy_name: policyName.trim(),
      mask_type: maskType as "full_mask" | "partial_mask" | "hash" | "custom",
      data_type: dataType,
      visible_roles: roles,
      custom_expression: maskType === "custom" ? customExpression : undefined,
      comment: comment || undefined,
    });

    setCreating(false);
    if (result.success) {
      toast.success(`Masking policy "${policyName}" created`);
      onCreated(policyName.trim());
      setPolicyName("");
      setMaskType("full_mask");
      setCustomExpression("");
      setComment("");
      onClose();
    } else {
      setError(result.error || "Failed to create masking policy");
    }
  };

  return (
    <WorkspaceModal
      open={open}
      onClose={onClose}
      title="Create Masking Policy"
      icon="shield"
      iconColor="text-primary"
      maxWidth="max-w-md"
      footer={
        <>
          <ModalCancelButton onClick={onClose} />
          <ModalPrimaryButton onClick={handleCreate} disabled={creating}>
            {creating ? "Creating..." : "Create"}
          </ModalPrimaryButton>
        </>
      }
    >
      <div className="p-4 space-y-4 max-h-[70vh] overflow-y-auto">
        {/* Database & Schema selectors */}
        <div className="grid grid-cols-2 gap-2">
          <div className="space-y-1">
            <label className="text-xs font-medium text-on-surface-variant">Database</label>
            <select
              value={selectedDatabase}
              onChange={(e) => { setSelectedDatabase(e.target.value); setSelectedSchema("PUBLIC"); }}
              className="w-full rounded border border-outline/30 bg-surface-container-lowest px-3 py-2 text-sm text-on-surface focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
            >
              {databaseOptions.length === 0 && <option value="">No databases</option>}
              {databaseOptions.map((db) => (
                <option key={db} value={db}>{db}</option>
              ))}
            </select>
          </div>
          <div className="space-y-1">
            <label className="text-xs font-medium text-on-surface-variant">Schema</label>
            <select
              value={selectedSchema}
              onChange={(e) => setSelectedSchema(e.target.value)}
              className="w-full rounded border border-outline/30 bg-surface-container-lowest px-3 py-2 text-sm text-on-surface focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
            >
              {schemaOptions.length === 0 && <option value="PUBLIC">PUBLIC</option>}
              {schemaOptions.map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
          </div>
        </div>

        {/* Policy Name */}
        <div className="space-y-1">
          <label className="text-xs font-medium text-on-surface-variant">
            Policy Name <span className="text-error">*</span>
          </label>
          <input
            type="text"
            value={policyName}
            onChange={(e) => { setPolicyName(e.target.value); setError(null); }}
            placeholder="e.g. pii_full_mask"
            className="w-full rounded border border-outline/30 bg-surface-container-lowest px-3 py-2 text-sm text-on-surface placeholder:text-on-surface-variant/50 focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
          />
        </div>

        {/* Mask Type — compact row */}
        <div className="space-y-1">
          <label className="text-xs font-medium text-on-surface-variant">Mask Type</label>
          <div className="grid grid-cols-4 gap-1.5">
            {MASK_TYPES.map((mt) => (
              <button
                key={mt.value}
                type="button"
                onClick={() => setMaskType(mt.value)}
                className={`flex flex-col items-center gap-1 rounded border px-2 py-2 transition-all text-center ${
                  maskType === mt.value
                    ? "border-primary bg-primary/5 ring-1 ring-primary"
                    : "border-outline/20 hover:border-outline/40"
                }`}
              >
                <Icon name={mt.icon} size={16} className={maskType === mt.value ? "text-primary" : "text-on-surface-variant"} />
                <span className="text-[10px] font-medium text-on-surface leading-tight">{mt.label}</span>
                <span className="text-[9px] text-on-surface-variant/60 font-mono truncate w-full">{mt.preview}</span>
              </button>
            ))}
          </div>
        </div>

        {/* Custom Expression */}
        {maskType === "custom" && (
          <div className="space-y-1">
            <label className="text-xs font-medium text-on-surface-variant">Custom SQL</label>
            <input
              type="text"
              value={customExpression}
              onChange={(e) => setCustomExpression(e.target.value)}
              placeholder="CONCAT('***', RIGHT(val, 4))"
              className="w-full rounded border border-outline/30 bg-surface-container-lowest px-3 py-2 text-sm font-mono text-on-surface placeholder:text-on-surface-variant/50 focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
            />
            <p className="text-[10px] text-on-surface-variant/60">Use `val` to reference the column value</p>
          </div>
        )}

        {/* Data Type + Roles — side by side */}
        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1">
            <label className="text-xs font-medium text-on-surface-variant">Data Type</label>
            <select
              value={dataType}
              onChange={(e) => setDataType(e.target.value)}
              className="w-full rounded border border-outline/30 bg-surface-container-lowest px-3 py-2 text-sm text-on-surface focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
            >
              {DATA_TYPES.map((dt) => (
                <option key={dt} value={dt}>{dt}</option>
              ))}
            </select>
          </div>
          <div className="space-y-1">
            <label className="text-xs font-medium text-on-surface-variant">Visible Roles</label>
            <input
              type="text"
              value={visibleRoles}
              onChange={(e) => setVisibleRoles(e.target.value)}
              placeholder="ACCOUNTADMIN"
              className="w-full rounded border border-outline/30 bg-surface-container-lowest px-3 py-2 text-sm text-on-surface placeholder:text-on-surface-variant/50 focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
            />
          </div>
        </div>

        {/* Comment */}
        <div className="space-y-1">
          <label className="text-xs font-medium text-on-surface-variant">Comment <span className="text-on-surface-variant/50">(optional)</span></label>
          <input
            type="text"
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            placeholder="e.g. Masks PII for non-admin roles"
            className="w-full rounded border border-outline/30 bg-surface-container-lowest px-3 py-2 text-sm text-on-surface placeholder:text-on-surface-variant/50 focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
          />
        </div>

        {/* Error */}
        {error && (
          <div className="flex items-center gap-2 text-xs text-error bg-error/5 border border-error/20 rounded px-3 py-2">
            <Icon name="error" size={14} />
            <span>{error}</span>
          </div>
        )}
      </div>
    </WorkspaceModal>
  );
}

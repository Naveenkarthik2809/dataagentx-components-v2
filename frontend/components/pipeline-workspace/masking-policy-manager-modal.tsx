"use client";

import React, { useState } from "react";
import { Icon } from "@/components/ui/icon";
import { WorkspaceModal, ModalCancelButton, ModalPrimaryButton } from "./workspace-modal";
import { deleteMaskingPolicy, createMaskingPolicy } from "@/lib/api/masking-policies";
import { toast } from "sonner";

export interface MaskingPolicyManagerModalProps {
  open: boolean;
  onClose: () => void;
  policies: Array<{ name: string }>;
  selectedPolicy: string;
  onSelect: (policyName: string) => void;
  onCreatePolicy: () => void;
  onPolicyDeleted: (policyName: string) => void;
  onPolicyUpdated?: (oldName: string, newName: string) => void;
  database: string;
  schema: string;
  runtimeId?: string;
}

const MASK_TYPES = [
  { value: "full_mask", label: "Full Mask", icon: "visibility_off" },
  { value: "partial_mask", label: "Partial Mask", icon: "password" },
  { value: "hash", label: "SHA-256 Hash", icon: "tag" },
  { value: "custom", label: "Custom SQL", icon: "code" },
];

const DATA_TYPES = ["STRING", "NUMBER", "TIMESTAMP", "DATE", "VARIANT"];

export function MaskingPolicyManagerModal({
  open,
  onClose,
  policies,
  selectedPolicy,
  onSelect,
  onCreatePolicy,
  onPolicyDeleted,
  onPolicyUpdated,
  database,
  schema,
  runtimeId,
}: MaskingPolicyManagerModalProps) {
  const [menuOpenFor, setMenuOpenFor] = useState<string | null>(null);
  const [expandedFor, setExpandedFor] = useState<string | null>(null);
  const [updateName, setUpdateName] = useState("");
  const [updateMaskType, setUpdateMaskType] = useState("full_mask");
  const [updateDataType, setUpdateDataType] = useState("STRING");
  const [updateRoles, setUpdateRoles] = useState("ACCOUNTADMIN, SYSADMIN");
  const [updateCustomExpr, setUpdateCustomExpr] = useState("");
  const [updating, setUpdating] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<string | null>(null);
  const [updateError, setUpdateError] = useState<string | null>(null);

  const handleSelect = (policyName: string) => {
    onSelect(policyName);
  };

  const handleClearSelection = () => {
    onSelect("");
  };

  const handleDelete = async (policyName: string) => {
    setDeleting(policyName);
    const result = await deleteMaskingPolicy(runtimeId, database, schema, policyName);
    setDeleting(null);
    setMenuOpenFor(null);

    if (result.success) {
      toast.success(`Masking policy "${policyName}" deleted`);
      onPolicyDeleted(policyName);
      if (selectedPolicy === policyName) {
        onSelect("");
      }
    } else {
      toast.error(result.error || "Failed to delete masking policy");
    }
  };

  const handleUpdate = async (originalName: string) => {
    const newName = updateName.trim() || originalName;
    setUpdating(originalName);
    setUpdateError(null);

    // Drop the old policy
    const deleteResult = await deleteMaskingPolicy(runtimeId, database, schema, originalName);
    if (!deleteResult.success) {
      setUpdateError(deleteResult.error || "Failed to drop existing policy");
      setUpdating(null);
      return;
    }

    // Recreate with new settings (and optionally new name)
    const roles = updateRoles.split(",").map((r) => r.trim()).filter(Boolean);
    const createResult = await createMaskingPolicy({
      runtime_id: runtimeId,
      database,
      schema,
      policy_name: newName,
      mask_type: updateMaskType as "full_mask" | "partial_mask" | "hash" | "custom",
      data_type: updateDataType,
      visible_roles: roles,
      custom_expression: updateMaskType === "custom" ? updateCustomExpr : undefined,
    });

    setUpdating(null);
    if (createResult.success) {
      toast.success(`Masking policy updated${newName !== originalName ? ` → "${newName}"` : ""}`);
      setExpandedFor(null);
      // Notify parent about the update
      if (onPolicyUpdated) {
        onPolicyUpdated(originalName, newName);
      } else {
        // Fallback: delete old + notify about new
        onPolicyDeleted(originalName);
      }
      // If the original was selected, update selection to new name
      if (selectedPolicy === originalName && newName !== originalName) {
        onSelect(newName);
      }
    } else {
      setUpdateError(createResult.error || "Failed to recreate policy with new settings");
      // Try to restore the old policy (best effort)
      await createMaskingPolicy({
        runtime_id: runtimeId,
        database,
        schema,
        policy_name: originalName,
        mask_type: "full_mask",
        data_type: "STRING",
        visible_roles: roles,
      });
    }
  };

  const handleExpandUpdate = (policyName: string) => {
    setMenuOpenFor(null);
    setExpandedFor(expandedFor === policyName ? null : policyName);
    setUpdateName(policyName);
    setUpdateMaskType("full_mask");
    setUpdateDataType("STRING");
    setUpdateRoles("ACCOUNTADMIN, SYSADMIN");
    setUpdateCustomExpr("");
    setUpdateError(null);
  };

  return (
    <WorkspaceModal
      open={open}
      onClose={onClose}
      title="Masking Policy"
      icon="shield"
      iconColor="text-primary"
      maxWidth="max-w-lg"
      footer={
        <>
          <ModalCancelButton onClick={onClose} />
          <ModalPrimaryButton onClick={onClose}>
            Save
          </ModalPrimaryButton>
        </>
      }
    >
      <div className="flex-1 overflow-y-auto px-4 py-3 space-y-2">
        <div className="flex items-center justify-between mb-3">
          <p className="text-xs text-gray-500">
            Select a masking policy to apply to all columns, or manage existing policies.
          </p>
          <button
            type="button"
            onClick={onCreatePolicy}
            className="shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-blue-600 rounded hover:bg-blue-700 transition-colors"
          >
            <Icon name="add" size={14} />
            Create New
          </button>
        </div>

        {/* None option */}
        <label
          className={`flex items-center gap-3 px-3 py-2.5 rounded border cursor-pointer transition-colors ${
            !selectedPolicy
              ? "border-blue-500 bg-blue-50"
              : "border-gray-200 hover:bg-gray-50"
          }`}
        >
          <input
            type="radio"
            name="masking-policy"
            checked={!selectedPolicy}
            onChange={handleClearSelection}
            className="w-4 h-4 accent-blue-600 shrink-0"
          />
          <div className="flex-1">
            <span className="text-sm text-gray-700 font-medium">None</span>
            <p className="text-xs text-gray-400">No masking policy applied</p>
          </div>
        </label>

        {/* Policy list */}
        {policies.map((p) => (
          <div
            key={p.name}
            className={`relative rounded border transition-colors ${
              selectedPolicy === p.name
                ? "border-blue-500 bg-blue-50"
                : "border-gray-200 hover:bg-gray-50"
            }`}
          >
            <div className="flex items-center gap-3 px-3 py-2.5">
              <label className="flex items-center gap-3 flex-1 cursor-pointer">
                <input
                  type="radio"
                  name="masking-policy"
                  checked={selectedPolicy === p.name}
                  onChange={() => handleSelect(p.name)}
                  className="w-4 h-4 accent-blue-600 shrink-0"
                />
                <div className="flex-1 min-w-0">
                  <span className="text-sm text-gray-700 font-medium truncate block">{p.name}</span>
                  <p className="text-xs text-gray-400 truncate">
                    {database}.{schema}.{p.name}
                  </p>
                </div>
              </label>

              {/* Actions dropdown */}
              <div className="relative">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setMenuOpenFor(menuOpenFor === p.name ? null : p.name);
                  }}
                  className="p-1 text-gray-400 hover:text-gray-600 rounded transition-colors"
                  aria-label="Policy actions"
                >
                  <Icon name="more_vert" size={18} />
                </button>

                {menuOpenFor === p.name && (
                  <div className="absolute right-0 top-full mt-1 w-36 bg-white border border-gray-200 rounded-lg shadow-lg z-50 py-1">
                    <button
                      type="button"
                      onClick={() => handleExpandUpdate(p.name)}
                      className="w-full flex items-center gap-2 px-3 py-2 text-xs text-gray-700 hover:bg-gray-50 transition-colors"
                    >
                      <Icon name="edit" size={14} />
                      Update
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(p.name)}
                      disabled={deleting === p.name}
                      className="w-full flex items-center gap-2 px-3 py-2 text-xs text-red-600 hover:bg-red-50 transition-colors disabled:opacity-50"
                    >
                      <Icon name="delete" size={14} />
                      {deleting === p.name ? "Deleting..." : "Delete"}
                    </button>
                  </div>
                )}
              </div>
            </div>

            {/* Expanded update panel */}
            {expandedFor === p.name && (
              <div className="px-3 pb-3 pt-2 border-t border-gray-100 space-y-3">
                {/* Policy Name */}
                <div className="space-y-1">
                  <label className="block text-[10px] font-medium text-gray-600 uppercase tracking-wider">
                    Policy Name
                  </label>
                  <input
                    type="text"
                    value={updateName}
                    onChange={(e) => setUpdateName(e.target.value)}
                    placeholder={p.name}
                    className="w-full rounded border border-gray-300 bg-white px-2.5 py-1.5 text-xs text-gray-900 placeholder-gray-400 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
                  />
                </div>

                {/* Mask Type */}
                <div className="space-y-1">
                  <label className="block text-[10px] font-medium text-gray-600 uppercase tracking-wider">
                    Mask Type
                  </label>
                  <div className="grid grid-cols-4 gap-1.5">
                    {MASK_TYPES.map((mt) => (
                      <button
                        key={mt.value}
                        type="button"
                        onClick={() => setUpdateMaskType(mt.value)}
                        className={`flex flex-col items-center gap-0.5 rounded border px-1.5 py-1.5 transition-all text-center ${
                          updateMaskType === mt.value
                            ? "border-blue-500 bg-blue-50 ring-1 ring-blue-500"
                            : "border-gray-200 hover:border-gray-300"
                        }`}
                      >
                        <Icon name={mt.icon} size={14} className={updateMaskType === mt.value ? "text-blue-600" : "text-gray-400"} />
                        <span className="text-[9px] font-medium text-gray-700 leading-tight">{mt.label}</span>
                      </button>
                    ))}
                  </div>
                </div>

                {/* Custom SQL Expression */}
                {updateMaskType === "custom" && (
                  <div className="space-y-1">
                    <label className="block text-[10px] font-medium text-gray-600 uppercase tracking-wider">
                      Custom SQL Expression
                    </label>
                    <input
                      type="text"
                      value={updateCustomExpr}
                      onChange={(e) => setUpdateCustomExpr(e.target.value)}
                      placeholder="CONCAT('***', RIGHT(val, 4))"
                      className="w-full rounded border border-gray-300 bg-white px-2.5 py-1.5 text-xs font-mono text-gray-900 placeholder-gray-400 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
                    />
                    <p className="text-[9px] text-gray-400">Use `val` to reference the column value</p>
                  </div>
                )}

                {/* Data Type + Visible Roles */}
                <div className="grid grid-cols-2 gap-2">
                  <div className="space-y-1">
                    <label className="block text-[10px] font-medium text-gray-600 uppercase tracking-wider">
                      Data Type
                    </label>
                    <select
                      value={updateDataType}
                      onChange={(e) => setUpdateDataType(e.target.value)}
                      className="w-full rounded border border-gray-300 bg-white px-2.5 py-1.5 text-xs text-gray-900 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
                    >
                      {DATA_TYPES.map((dt) => (
                        <option key={dt} value={dt}>{dt}</option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-1">
                    <label className="block text-[10px] font-medium text-gray-600 uppercase tracking-wider">
                      Visible Roles
                    </label>
                    <input
                      type="text"
                      value={updateRoles}
                      onChange={(e) => setUpdateRoles(e.target.value)}
                      placeholder="ACCOUNTADMIN, SYSADMIN"
                      className="w-full rounded border border-gray-300 bg-white px-2.5 py-1.5 text-xs text-gray-900 placeholder-gray-400 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
                    />
                  </div>
                </div>

                {/* Error */}
                {updateError && (
                  <div className="flex items-center gap-2 text-[10px] text-red-600 bg-red-50 border border-red-200 rounded px-2 py-1.5">
                    <Icon name="error" size={12} />
                    <span>{updateError}</span>
                  </div>
                )}

                {/* Actions */}
                <div className="flex items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => handleUpdate(p.name)}
                    disabled={updating === p.name}
                    className="px-3 py-1.5 text-xs font-medium text-white bg-blue-600 rounded hover:bg-blue-700 disabled:opacity-50 transition-colors"
                  >
                    {updating === p.name ? "Updating..." : "Save Changes"}
                  </button>
                  <button
                    type="button"
                    onClick={() => setExpandedFor(null)}
                    className="px-3 py-1.5 text-xs font-medium text-gray-600 border border-gray-300 rounded hover:bg-gray-50 transition-colors"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}
          </div>
        ))}

        {policies.length === 0 && (
          <div className="text-center py-6">
            <Icon name="shield" size={32} className="text-gray-300 mx-auto mb-2" />
            <p className="text-sm text-gray-500">No masking policies found</p>
            <p className="text-xs text-gray-400 mt-1">Create one to get started</p>
          </div>
        )}
      </div>
    </WorkspaceModal>
  );
}

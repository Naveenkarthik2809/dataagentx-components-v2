"use client";

import { useState } from "react";
import { Icon } from "@/components/ui/icon";
import { useAiModelsStore } from "@/stores/ai-models-store";

interface ModelSelectorProps {
  selectedModelId: string | null;
  onSelect: (modelId: string) => void;
}

export function ModelSelector({ selectedModelId, onSelect }: ModelSelectorProps) {
  const { data: models } = useAiModelsStore();
  const [open, setOpen] = useState(false);

  const selectedModel = selectedModelId
    ? models.find((m) => m.id === selectedModelId)
    : null;

  const handleSelect = (id: string) => {
    onSelect(id);
    setOpen(false);
  };

  if (models.length === 0) {
    return (
      <span className="text-sm text-on-surface-variant opacity-60">
        No models available
      </span>
    );
  }

  return (
    <div className="relative">
      <button
        onClick={() => setOpen((prev) => !prev)}
        className="flex items-center gap-1.5 px-2 py-1 text-sm font-medium text-on-surface hover:bg-surface-dim transition-colors max-w-[150px]"
        aria-label="Select AI model"
        aria-expanded={open}
      >
        <Icon name="model_training" size={18} className="shrink-0" />
        <span className="truncate max-w-[120px]">
          {selectedModel ? selectedModel.name : "Select model"}
        </span>
        <Icon
          name={open ? "expand_less" : "expand_more"}
          size={18}
          className="text-on-surface-variant shrink-0"
        />
      </button>

      {open && (
        <>
          {/* Backdrop to close dropdown */}
          <div
            className="fixed inset-0 z-40"
            onClick={() => setOpen(false)}
          />
          <div className="absolute left-0 bottom-full mb-1 z-50 w-64 max-h-60 overflow-y-auto bg-surface-container border border-outline-variant rounded-lg shadow-card py-1">
            {models.map((model) => (
              <button
                key={model.id}
                onClick={() => handleSelect(model.id)}
                className={`flex items-center gap-2 w-full px-3 py-2 text-sm text-on-surface hover:bg-surface-dim transition-colors ${
                  model.id === selectedModelId
                    ? "bg-surface-dim font-medium"
                    : ""
                }`}
              >
                <Icon name="model_training" size={18} className="shrink-0" />
                <div className="flex flex-col items-start truncate">
                  <span className="truncate w-full">{model.name}</span>
                  <span className="text-xs text-on-surface-variant truncate w-full">
                    {model.provider}
                  </span>
                </div>
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

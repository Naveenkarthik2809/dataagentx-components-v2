"use client";

import { useEffect } from "react";
import { useSemanticModelStore } from "@/stores/semantic-model-store";

/**
 * Hook for wizard step pages. Ensures the wizard model exists in the store
 * and sets it as selectedItem so [id] page components can read it.
 * Returns the modelId or null if not in wizard mode.
 */
export function useSemanticWizardModel() {
  const wizardModelId = useSemanticModelStore((s) => s.wizardModelId);
  const wizardActive = useSemanticModelStore((s) => s.wizardActive);
  const wizardModelName = useSemanticModelStore((s) => s.wizardModelName);
  const data = useSemanticModelStore((s) => s.data);
  const create = useSemanticModelStore((s) => s.create);
  const setSelected = useSemanticModelStore((s) => s.setSelected);

  useEffect(() => {
    if (!wizardActive || !wizardModelId) return;

    // Ensure model exists
    let model = data.find((d) => d.id === wizardModelId);
    if (!model) {
      create({ id: wizardModelId, name: wizardModelName });
      // Re-read after create
      model = useSemanticModelStore.getState().data.find((d) => d.id === wizardModelId) ?? undefined;
    }
    if (model) setSelected(model);
  }, [wizardActive, wizardModelId, wizardModelName, data, create, setSelected]);

  return { modelId: wizardActive ? wizardModelId : null, ready: wizardActive && !!wizardModelId };
}

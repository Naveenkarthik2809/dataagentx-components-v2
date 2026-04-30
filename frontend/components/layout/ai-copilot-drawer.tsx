"use client";

import { useState } from "react";
import { z } from "zod";
import { Icon } from "@/components/ui/icon";
import { setStorageItem } from "@/lib/storage";
import { useCopilotState } from "@/components/layout/app-shell";
import {
  suggestedQueries,
  historicalContexts,
} from "@/lib/mock/generators/copilot";
import { ProjectNavigatorIcon } from "@/components/project-navigator/project-navigator-icon";
import { ModelSelector } from "@/components/layout/model-selector";
import { useAiModelsStore } from "@/stores/ai-models-store";

const STORAGE_KEY = "dataagentx-copilot-collapsed";

type Tab = "copilot" | "history" | "settings";

export function AICopilotDrawer() {
  const { collapsed, toggle } = useCopilotState();
  const [activeTab, setActiveTab] = useState<Tab>("copilot");
  const [chatInput, setChatInput] = useState("");
  const { data: models } = useAiModelsStore();
  const [selectedModelId, setSelectedModelId] = useState<string | null>(
    models.length > 0 ? models[0].id : null
  );

  const handleToggle = () => {
    toggle();
    setStorageItem(STORAGE_KEY, !collapsed);
  };

  if (collapsed) {
    return (
      <aside className="fixed top-[var(--topbar-height)] right-0 bottom-0 w-12 z-20 flex flex-col items-center pt-3 gap-2 bg-surface-container border-l border-outline-variant">
        <ProjectNavigatorIcon />
        <button
          onClick={handleToggle}
          className="p-1.5 hover:bg-surface-dim transition-colors"
          aria-label="Open DataAgentX AI"
        >
          <Icon name="auto_awesome" className="text-primary" size={20} />
        </button>
      </aside>
    );
  }

  return (
    <aside
      className="fixed top-[var(--topbar-height)] right-0 bottom-0 w-[var(--copilot-width)] z-20 flex flex-col bg-surface-container shadow-brutalist-left border-l border-outline-variant dark:backdrop-blur-[var(--glass-blur)]"
      style={{
        // Glassmorphism in Obsidian mode handled via dark: classes
      }}
    >
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-outline-variant shrink-0">
        <div className="flex items-center gap-2">
          <Icon name="auto_awesome" className="text-primary" size={20} />
          <span className="font-headline font-bold text-on-surface text-sm">
            DataAgentX AI
          </span>
        </div>
        <button
          onClick={handleToggle}
          className="p-1 hover:bg-surface-dim transition-colors"
          aria-label="Close DataAgentX AI"
        >
          <Icon name="close" size={18} />
        </button>
      </div>

      {/* Tab nav */}
      <div className="flex border-b border-outline-variant shrink-0">
        {(["copilot", "history", "settings"] as Tab[]).map((tab) => (
          <button
            key={tab}
            onClick={() => setActiveTab(tab)}
            className={`flex-1 px-3 py-2 text-xs font-label uppercase tracking-wider transition-colors ${
              activeTab === tab
                ? "text-primary border-b-2 border-primary"
                : "text-on-surface-variant hover:text-on-surface border-b-2 border-transparent"
            }`}
          >
            {tab.charAt(0).toUpperCase() + tab.slice(1)}
          </button>
        ))}
      </div>

      {/* Tab content */}
      <div className="flex-1 overflow-y-auto px-4 py-3">
        {activeTab === "copilot" && (
          <div className="space-y-4">
            {/* Suggested queries */}
            <div>
              <h3 className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant mb-2">
                Suggested Queries
              </h3>
              <div className="space-y-1.5">
                {suggestedQueries.slice(0, 5).map((q) => (
                  <button
                    key={q.id}
                    onClick={() => setChatInput(q.text)}
                    className="block w-full text-left px-3 py-2 text-xs text-on-surface bg-surface-container-low hover:bg-surface-dim transition-colors"
                  >
                    {q.text}
                  </button>
                ))}
              </div>
            </div>

            {/* Historical context */}
            <div>
              <h3 className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant mb-2">
                Recent Conversations
              </h3>
              <div className="space-y-2">
                {historicalContexts.slice(0, 5).map((ctx) => (
                  <div
                    key={ctx.id}
                    className="px-3 py-2 bg-surface-container-low text-xs"
                  >
                    <div className="font-medium text-on-surface truncate">
                      {ctx.query}
                    </div>
                    <div className="text-on-surface-variant mt-0.5 line-clamp-2">
                      {ctx.response}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {activeTab === "history" && (
          <div className="space-y-2">
            {historicalContexts.map((ctx) => (
              <div
                key={ctx.id}
                className="px-3 py-2 bg-surface-container-low text-xs"
              >
                <div className="font-medium text-on-surface">{ctx.query}</div>
                <div className="text-on-surface-variant mt-0.5 line-clamp-3">
                  {ctx.response}
                </div>
                <div className="text-on-surface-variant mt-1 text-[10px]">
                  {new Date(ctx.timestamp).toLocaleDateString()}
                </div>
              </div>
            ))}
          </div>
        )}

        {activeTab === "settings" && (
          <div className="space-y-3 text-xs text-on-surface-variant">
            <div>
              <label className="font-label uppercase tracking-wider text-[length:var(--text-label-sm)]">
                Model
              </label>
              <div className="mt-1 px-3 py-2 bg-surface-container-low text-on-surface">
                GPT-4o
              </div>
            </div>
            <div>
              <label className="font-label uppercase tracking-wider text-[length:var(--text-label-sm)]">
                Temperature
              </label>
              <div className="mt-1 px-3 py-2 bg-surface-container-low text-on-surface">
                0.7
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Chat input */}
      <div className="border-t border-outline-variant px-4 py-3 shrink-0 space-y-2">
        <ModelSelector
          selectedModelId={selectedModelId}
          onSelect={setSelectedModelId}
        />
        <div className="flex items-end gap-2">
          <textarea
            rows={1}
            value={chatInput}
            onChange={(e) => setChatInput(e.target.value)}
            onInput={(e) => {
              const target = e.target as HTMLTextAreaElement;
              target.style.height = "auto";
              target.style.height = `${target.scrollHeight}px`;
            }}
            placeholder="Ask DataAgentX AI…"
            className="flex-1 bg-transparent border-b-2 border-outline text-sm text-on-surface placeholder:text-on-surface-variant focus:border-primary focus:outline-none transition-colors py-1 resize-none max-h-[120px] overflow-y-auto"
          />
          <button
            className="p-1.5 text-primary hover:bg-surface-dim transition-colors shrink-0"
            aria-label="Send message"
          >
            <Icon name="send" size={18} />
          </button>
        </div>
      </div>
    </aside>
  );
}

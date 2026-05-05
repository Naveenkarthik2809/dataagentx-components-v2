/**
 * Agent Chat Store — Manages the agent chat sidebar state including
 * messages, model selection, and panel visibility.
 */

import { create } from "zustand";
import { aiModels, type AiModel } from "@/lib/mock/generators";

// ── Interfaces ──────────────────────────────────────────────────────────────

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  timestamp: string;
}

export interface AgentChatState {
  isOpen: boolean;
  messages: ChatMessage[];
  activeModelId: string | null;
  inputValue: string;
}

export interface AgentChatActions {
  openChat: () => void;
  closeChat: () => void;
  toggleChat: () => void;
  sendMessage: (content: string) => void;
  setActiveModel: (modelId: string) => void;
  setInputValue: (value: string) => void;
  clearMessages: () => void;
}

// ── Helpers ─────────────────────────────────────────────────────────────────

/** Get all LLM-type models from the AI models registry */
export const llmModels: AiModel[] = aiModels.filter((m) => m.type === "llm");

/** Default to the first available LLM model */
const defaultModelId = llmModels.length > 0 ? llmModels[0].id : null;

function generateId(): string {
  return `msg-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

// ── Store ───────────────────────────────────────────────────────────────────

export const useAgentChatStore = create<AgentChatState & AgentChatActions>((set) => ({
  // State
  isOpen: false,
  messages: [],
  activeModelId: defaultModelId,
  inputValue: "",

  // Actions
  openChat: () => set({ isOpen: true }),
  closeChat: () => set({ isOpen: false }),
  toggleChat: () => set((state) => ({ isOpen: !state.isOpen })),

  sendMessage: (content: string) => {
    const trimmed = content.trim();
    if (!trimmed) return;

    const userMessage: ChatMessage = {
      id: generateId(),
      role: "user",
      content: trimmed,
      timestamp: new Date().toISOString(),
    };

    set((state) => ({
      messages: [...state.messages, userMessage],
      inputValue: "",
    }));
  },

  setActiveModel: (modelId: string) => set({ activeModelId: modelId }),
  setInputValue: (value: string) => set({ inputValue: value }),
  clearMessages: () => set({ messages: [] }),
}));

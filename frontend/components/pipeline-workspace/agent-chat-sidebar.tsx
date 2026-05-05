"use client";

import { useRef, useEffect } from "react";
import { Icon } from "@/components/ui/icon";
import { useAgentChatStore, llmModels } from "@/stores/agent-chat-store";

export function AgentChatSidebar() {
  const {
    isOpen,
    messages,
    activeModelId,
    inputValue,
    closeChat,
    sendMessage,
    setActiveModel,
    setInputValue,
  } = useAgentChatStore();

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  // Auto-scroll to bottom when new messages arrive
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  // Focus input when panel opens
  useEffect(() => {
    if (isOpen && inputRef.current) {
      inputRef.current.focus();
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleSubmit = () => {
    const trimmed = inputValue.trim();
    if (!trimmed) return;
    sendMessage(trimmed);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSubmit();
    }
  };

  return (
    <div className="w-[360px] border-r border-outline-variant bg-surface-container-lowest flex flex-col shrink-0 overflow-hidden">
      {/* Header */}
      <div className="flex items-center justify-between px-3 py-2 border-b border-outline-variant">
        <div className="flex items-center gap-2">
          <Icon name="smart_toy" size={18} className="text-primary" />
          <span className="font-headline text-[length:var(--text-title-sm)] text-on-surface uppercase tracking-widest">
            Agent Chat
          </span>
        </div>
        <button
          type="button"
          onClick={closeChat}
          className="p-1 hover:bg-surface-container-high transition-colors"
          aria-label="Close agent chat"
        >
          <Icon name="close" size={16} />
        </button>
      </div>

      {/* Message History */}
      <div className="flex-1 overflow-y-auto px-3 py-3 space-y-3">
        {messages.length === 0 && (
          <div className="flex flex-col items-center justify-center gap-3 py-12 text-on-surface-variant">
            <Icon name="chat_bubble_outline" size={40} className="opacity-40" />
            <p className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-center">
              Start a conversation
            </p>
            <p className="text-xs text-center max-w-[200px]">
              Ask the AI assistant about your pipeline, transformations, or data.
            </p>
          </div>
        )}
        {messages.map((msg) => (
          <div
            key={msg.id}
            className={`flex ${msg.role === "user" ? "justify-end" : "justify-start"}`}
          >
            <div
              className={`max-w-[85%] px-3 py-2 text-sm ${
                msg.role === "user"
                  ? "bg-primary text-on-primary"
                  : "bg-surface-container-high text-on-surface border border-outline-variant"
              }`}
            >
              <p className="whitespace-pre-wrap break-words">{msg.content}</p>
              <span
                className={`block mt-1 font-label text-[10px] ${
                  msg.role === "user" ? "text-on-primary/70" : "text-on-surface-variant"
                }`}
              >
                {new Date(msg.timestamp).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
              </span>
            </div>
          </div>
        ))}
        <div ref={messagesEndRef} />
      </div>

      {/* Input Area */}
      <div className="shrink-0 border-t border-outline-variant px-3 py-3">
        {/* Input row — text area with send button */}
        <div className="flex items-end gap-2 bg-surface-container-low border border-outline-variant p-2 rounded-sm">
          <textarea
            ref={inputRef}
            value={inputValue}
            onChange={(e) => setInputValue(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Ask a question or describe a task..."
            rows={1}
            className="flex-1 bg-transparent text-sm text-on-surface placeholder:text-on-surface-variant focus:outline-none resize-none min-h-[32px] max-h-[120px]"
          />
          <button
            type="button"
            onClick={handleSubmit}
            disabled={!inputValue.trim()}
            className="shrink-0 w-8 h-8 flex items-center justify-center bg-primary text-on-primary hover:opacity-90 transition-opacity disabled:opacity-40 disabled:cursor-not-allowed"
            aria-label="Send message"
          >
            <Icon name="arrow_upward" size={16} />
          </button>
        </div>
        {/* Bottom row — model selector on the right */}
        <div className="flex items-center justify-end mt-2">
          <select
            value={activeModelId ?? ""}
            onChange={(e) => setActiveModel(e.target.value)}
            className="bg-transparent border-none text-xs text-on-surface-variant focus:outline-none cursor-pointer"
            aria-label="Select AI model"
          >
            {llmModels.length === 0 && (
              <option value="" disabled>No models available</option>
            )}
            {llmModels.map((model) => (
              <option key={model.id} value={model.id}>
                {model.name}
              </option>
            ))}
          </select>
        </div>
      </div>
    </div>
  );
}

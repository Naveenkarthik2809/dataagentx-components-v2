"use client";

import { useRef, useEffect, useState, useCallback } from "react";
import { Icon } from "@/components/ui/icon";
import { useAgentChatStore, llmModels } from "@/stores/agent-chat-store";
import { getAgentChatMockResponse, agentChatSuggestedQuestions } from "@/lib/pipeline-workspace/mock/mock-agent-chat";
import { AGENT_CHAT_MIN_DELAY, AGENT_CHAT_MAX_DELAY } from "@/lib/pipeline-workspace/constants";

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
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const [planMode, setPlanMode] = useState(false);
  const [isTyping, setIsTyping] = useState(false);

  // Auto-scroll to bottom when new messages arrive
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, isTyping]);

  // Focus input when panel opens
  useEffect(() => {
    if (isOpen && textareaRef.current) {
      textareaRef.current.focus();
    }
  }, [isOpen]);

  // Auto-resize textarea
  const handleInputChange = useCallback((e: React.ChangeEvent<HTMLTextAreaElement>) => {
    setInputValue(e.target.value);
    const textarea = e.target;
    textarea.style.height = "auto";
    textarea.style.height = `${Math.min(textarea.scrollHeight, 150)}px`;
  }, [setInputValue]);

  if (!isOpen) return null;

  const handleSubmit = () => {
    const trimmed = inputValue.trim();
    if (!trimmed) return;
    sendMessage(trimmed);

    // Reset textarea height
    if (textareaRef.current) {
      textareaRef.current.style.height = "auto";
    }

    // Simulate AI response with typing animation
    setIsTyping(true);
    const delay = AGENT_CHAT_MIN_DELAY + Math.random() * (AGENT_CHAT_MAX_DELAY - AGENT_CHAT_MIN_DELAY);
    setTimeout(() => {
      setIsTyping(false);
      const response = getAgentChatMockResponse(trimmed, planMode);
      useAgentChatStore.setState((state) => ({
        messages: [...state.messages, {
          id: `msg-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
          role: "assistant" as const,
          content: response,
          timestamp: new Date().toISOString(),
        }],
      }));
    }, delay);
  };

  const handleSuggestedClick = (question: string) => {
    sendMessage(question);

    // Simulate AI response
    setIsTyping(true);
    const delay = AGENT_CHAT_MIN_DELAY + Math.random() * (AGENT_CHAT_MAX_DELAY - AGENT_CHAT_MIN_DELAY);
    setTimeout(() => {
      setIsTyping(false);
      const response = getAgentChatMockResponse(question, planMode);
      useAgentChatStore.setState((state) => ({
        messages: [...state.messages, {
          id: `msg-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
          role: "assistant" as const,
          content: response,
          timestamp: new Date().toISOString(),
        }],
      }));
    }, delay);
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
          {planMode && (
            <span className="px-1.5 py-0.5 bg-primary/10 text-primary text-[10px] font-label uppercase tracking-widest">
              Plan
            </span>
          )}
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
        {messages.length === 0 && !isTyping && (
          <div className="flex flex-col gap-2 py-6 px-1">
            <p className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant mb-2">
              Try asking
            </p>
            {agentChatSuggestedQuestions.map((q) => (
              <button
                key={q}
                type="button"
                onClick={() => handleSuggestedClick(q)}
                className="w-full text-left px-3 py-2.5 border border-outline-variant bg-surface-container-lowest text-sm text-on-surface hover:border-primary hover:bg-primary/5 transition-colors"
              >
                {q}
              </button>
            ))}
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
        {/* Typing indicator */}
        {isTyping && (
          <div className="flex justify-start">
            <div className="bg-surface-container-high border border-outline-variant px-3 py-2 flex items-center gap-1">
              <span className="w-2 h-2 bg-on-surface-variant/50 rounded-full animate-bounce" style={{ animationDelay: "0ms" }} />
              <span className="w-2 h-2 bg-on-surface-variant/50 rounded-full animate-bounce" style={{ animationDelay: "150ms" }} />
              <span className="w-2 h-2 bg-on-surface-variant/50 rounded-full animate-bounce" style={{ animationDelay: "300ms" }} />
            </div>
          </div>
        )}
        <div ref={messagesEndRef} />
      </div>

      {/* Input Area */}
      <div className="shrink-0 border-t border-outline-variant px-3 py-3">
        {/* Input row — text area with send button */}
        <div className="flex items-end gap-2 bg-surface-container-low border border-outline-variant p-2 rounded-sm">
          <textarea
            ref={textareaRef}
            value={inputValue}
            onChange={handleInputChange}
            onKeyDown={handleKeyDown}
            placeholder={planMode ? "Describe what you want to plan..." : "Ask a question or describe a task..."}
            rows={1}
            className="flex-1 bg-transparent text-sm text-on-surface placeholder:text-on-surface-variant focus:outline-none resize-none min-h-[32px] max-h-[150px]"
            style={{ height: "auto" }}
          />
          <button
            type="button"
            onClick={handleSubmit}
            disabled={!inputValue.trim() || isTyping}
            className="shrink-0 w-8 h-8 flex items-center justify-center bg-primary text-on-primary hover:opacity-90 transition-opacity disabled:opacity-40 disabled:cursor-not-allowed"
            aria-label="Send message"
          >
            <Icon name="arrow_upward" size={16} />
          </button>
        </div>
        {/* Bottom row — plan mode toggle + model selector */}
        <div className="flex items-center justify-between mt-2">
          {/* Plan mode toggle — toggle on left side */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setPlanMode(!planMode)}
              className={`relative inline-flex items-center w-10 h-[22px] rounded-full transition-colors duration-200 ${
                planMode ? "bg-primary" : "bg-outline-variant"
              }`}
              role="switch"
              aria-checked={planMode}
              aria-label="Toggle plan mode"
            >
              <span
                className={`inline-block w-4 h-4 rounded-full bg-white shadow transition-transform duration-200 ${
                  planMode ? "translate-x-[22px]" : "translate-x-[3px]"
                }`}
              />
            </button>
            <span className={`text-xs font-label uppercase tracking-widest ${planMode ? "text-primary" : "text-on-surface-variant"}`}>Plan</span>
          </div>

          {/* Model selector */}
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

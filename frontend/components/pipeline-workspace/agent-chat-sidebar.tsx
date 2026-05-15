"use client";

import { useRef, useEffect, useState } from "react";
import { Icon } from "@/components/ui/icon";
import { useAgentChatStore } from "@/stores/agent-chat-store";
import { getAgentChatMockResponse, agentChatSuggestedQuestions } from "@/lib/pipeline-workspace/mock/mock-agent-chat";
import { AGENT_CHAT_MIN_DELAY, AGENT_CHAT_MAX_DELAY } from "@/lib/pipeline-workspace/constants";

export function AgentChatSidebar() {
  const {
    isOpen,
    messages,
    isTyping,
    closeChat,
    sendMessage,
  } = useAgentChatStore();

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const [planMode, setPlanMode] = useState(false);

  // Auto-scroll to bottom when new messages arrive
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, isTyping]);

  if (!isOpen) return null;

  const handleSuggestedClick = (question: string) => {
    sendMessage(question);

    // Simulate AI response
    useAgentChatStore.getState().setIsTyping(true);
    const delay = AGENT_CHAT_MIN_DELAY + Math.random() * (AGENT_CHAT_MAX_DELAY - AGENT_CHAT_MIN_DELAY);
    setTimeout(() => {
      useAgentChatStore.getState().setIsTyping(false);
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

  return (
    <div className="w-full h-full border-r border-outline-variant bg-surface-container-lowest flex flex-col overflow-hidden">
      {/* Header */}
      <div className="flex items-center justify-between px-3 py-2 border-b border-outline-variant">
        <div className="flex items-center gap-2">
          <Icon name="smart_toy" size={18} className="text-primary" />
          <span className="font-headline text-[length:var(--text-title-sm)] text-on-surface uppercase tracking-widest">
            D.Ai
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
          aria-label="Close D.Ai"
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
    </div>
  );
}

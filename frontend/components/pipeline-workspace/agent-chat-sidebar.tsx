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

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, isTyping]);

  if (!isOpen) return null;

  const handleSuggestedClick = (question: string) => {
    sendMessage(question);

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
    <div className="w-full h-full flex flex-col overflow-hidden">
      {/* Header */}
      <div className="flex items-center justify-between px-3 py-2.5 border-b border-outline/40">
        <div className="flex items-center gap-2">
          <Icon name="smart_toy" size={16} className="text-on-surface-variant" />
          <span className="font-medium text-xs text-on-surface">
            D.Ai
          </span>
          {planMode && (
            <span className="text-[10px] font-medium rounded px-1.5 py-0.5 bg-primary/10 text-primary">
              Plan
            </span>
          )}
        </div>
        <button
          type="button"
          onClick={closeChat}
          className="p-1 text-on-surface-variant/60 hover:text-on-surface rounded transition-colors"
          aria-label="Close D.Ai"
        >
          <Icon name="close" size={14} />
        </button>
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto px-3 py-3 space-y-2.5">
        {messages.length === 0 && !isTyping && (
          <div className="flex flex-col gap-1.5 py-4 px-1">
            <p className="font-medium text-xs text-on-surface-variant mb-2">
              Try asking
            </p>
            {agentChatSuggestedQuestions.map((q) => (
              <button
                key={q}
                type="button"
                onClick={() => handleSuggestedClick(q)}
                className="w-full text-left px-3 py-2 border border-outline/50 text-xs text-on-surface hover:border-on-surface-variant/40 hover:bg-surface-container-low rounded-md transition-colors"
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
              className={`max-w-[85%] px-3 py-2 text-xs rounded-lg ${
                msg.role === "user"
                  ? "bg-primary text-on-primary"
                  : "bg-surface-container-low text-on-surface border border-outline/30"
              }`}
            >
              <p className="whitespace-pre-wrap break-words leading-relaxed">{msg.content}</p>
              <span
                className={`block mt-1 text-[10px] ${
                  msg.role === "user" ? "text-on-primary/60" : "text-on-surface-variant/60"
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
            <div className="bg-surface-container-low border border-outline/30 rounded-lg px-3 py-2 flex items-center gap-1">
              <span className="w-1.5 h-1.5 bg-on-surface-variant/40 rounded-full animate-bounce" style={{ animationDelay: "0ms" }} />
              <span className="w-1.5 h-1.5 bg-on-surface-variant/40 rounded-full animate-bounce" style={{ animationDelay: "150ms" }} />
              <span className="w-1.5 h-1.5 bg-on-surface-variant/40 rounded-full animate-bounce" style={{ animationDelay: "300ms" }} />
            </div>
          </div>
        )}
        <div ref={messagesEndRef} />
      </div>
    </div>
  );
}

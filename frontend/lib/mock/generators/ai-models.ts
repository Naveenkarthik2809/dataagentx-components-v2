import { mockId, daysAgo } from "./helpers";

export interface AiModel {
  id: string;
  name: string;
  provider: string;
  version: string;
  type: "llm" | "embedding" | "vision" | "audio" | "multimodal";
  status: "available" | "deployed" | "deprecated";
  contextWindow: number;
  costPer1kTokens: number;
  latencyMs: number;
  createdAt: string;
}

const defs: Pick<AiModel, "name" | "provider" | "type" | "contextWindow">[] = [
  { name: "GPT-4o", provider: "OpenAI", type: "llm", contextWindow: 128000 },
  { name: "GPT-4o-mini", provider: "OpenAI", type: "llm", contextWindow: 128000 },
  { name: "GPT-4-turbo", provider: "OpenAI", type: "llm", contextWindow: 128000 },
  { name: "o1-preview", provider: "OpenAI", type: "llm", contextWindow: 128000 },
  { name: "Claude 3.5 Sonnet", provider: "Anthropic", type: "llm", contextWindow: 200000 },
  { name: "Claude 3 Haiku", provider: "Anthropic", type: "llm", contextWindow: 200000 },
  { name: "Claude 3 Opus", provider: "Anthropic", type: "llm", contextWindow: 200000 },
  { name: "Llama 3.1 70B", provider: "Meta", type: "llm", contextWindow: 128000 },
  { name: "Llama 3.1 8B", provider: "Meta", type: "llm", contextWindow: 128000 },
  { name: "Mistral Large", provider: "Mistral", type: "llm", contextWindow: 32000 },
  { name: "Mixtral 8x7B", provider: "Mistral", type: "llm", contextWindow: 32000 },
  { name: "Gemini 1.5 Pro", provider: "Google", type: "multimodal", contextWindow: 1000000 },
  { name: "Gemini 1.5 Flash", provider: "Google", type: "multimodal", contextWindow: 1000000 },
  { name: "text-embedding-3-small", provider: "OpenAI", type: "embedding", contextWindow: 8191 },
  { name: "text-embedding-3-large", provider: "OpenAI", type: "embedding", contextWindow: 8191 },
  { name: "voyage-3", provider: "Voyage AI", type: "embedding", contextWindow: 32000 },
  { name: "DALL-E 3", provider: "OpenAI", type: "vision", contextWindow: 4096 },
  { name: "Whisper v3", provider: "OpenAI", type: "audio", contextWindow: 0 },
  { name: "Cohere Command R+", provider: "Cohere", type: "llm", contextWindow: 128000 },
  { name: "Qwen 2.5 72B", provider: "Alibaba", type: "llm", contextWindow: 128000 },
  { name: "DeepSeek V3", provider: "DeepSeek", type: "llm", contextWindow: 64000 },
];

const modelStatuses: AiModel["status"][] = ["available", "deployed", "deployed", "deprecated"];

export const aiModels: AiModel[] = defs.map((d, i) => ({
  id: mockId("aim"),
  ...d,
  version: `${2024 + Math.floor(i / 10)}.${(i % 12) + 1}`,
  status: modelStatuses[i % modelStatuses.length],
  costPer1kTokens: +(0.001 + i * 0.002).toFixed(4),
  latencyMs: 100 + i * 50,
  createdAt: daysAgo(120 - i * 5),
}));

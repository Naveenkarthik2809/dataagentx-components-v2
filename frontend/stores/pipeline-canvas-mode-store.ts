import { create } from "zustand";

/**
 * Signals whether the pipeline builder is in full-screen canvas mode.
 * When active, the AppShell hides the TopBar, AI Copilot drawer,
 * and the pipeline sidebar to give the canvas maximum viewport space.
 */
interface PipelineCanvasModeState {
  isCanvasMode: boolean;
  setCanvasMode: (active: boolean) => void;
}

export const usePipelineCanvasModeStore = create<PipelineCanvasModeState>((set) => ({
  isCanvasMode: false,
  setCanvasMode: (active) => set({ isCanvasMode: active }),
}));

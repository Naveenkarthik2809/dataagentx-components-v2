# Implementation Plan: Pipeline Orchestration Tabs

## Overview

This plan implements pipeline type differentiation (Orchestration vs Transformation), a virtual file system mirroring the pipeline structure, and a mock Git workflow. Implementation proceeds incrementally: foundational data model and store changes first, then UI components, then the file sync layer with bidirectional sync. Each task builds on the previous, ensuring no orphaned code.

## Tasks

- [x] 1. Extend Pipeline Type Data Model and Store
  - [x] 1.1 Add `pipelineType` field to `PipelineTab` interface and update `CreatePipelineFormData`
    - Modify `frontend/lib/pipeline-workspace/types.ts` to add `pipelineType: "orchestration" | "transformation"` to the `PipelineTab` interface
    - Update `CreatePipelineFormData` to include `name: string` and `pipelineType: "orchestration" | "transformation"`
    - Update the `DEFAULT_TAB` constant in `frontend/stores/pipeline-builder-store.ts` to include `pipelineType: "orchestration"`
    - _Requirements: 1.1, 1.2_

  - [x] 1.2 Add `getTransformationPipelines` selector to `usePipelineBuilderStore`
    - Add a `getTransformationPipelines` method that returns `tabs.filter(t => t.pipelineType === "transformation")`
    - Expose it as a store action so components can call it reactively
    - _Requirements: 1.3, 6.2_

  - [x] 1.3 Update `addTab` action to accept `CreatePipelineFormData` and initialize with Start node
    - Modify `addTab` in `frontend/stores/pipeline-builder-store.ts` to accept `{ name, pipelineType }` parameters
    - Set the new tab's `label` to the provided name and `pipelineType` to the provided type
    - Initialize the workspace store with a single Start node (`type: "start"`, `label: "Start"`, `config: { nodeMode: "output-only" }`) at position `{ x: 100, y: 200 }`
    - Set `pipelineName` in workspace store to the provided name
    - Save canvas state to `pipelineCanvasMap` keyed by the new tab ID
    - _Requirements: 2.5, 3.1, 3.2, 3.3_

- [x] 2. Implement Pipeline Name Inline Editing
  - [x] 2.1 Add `renameTab` action to `usePipelineBuilderStore`
    - Add a `renameTab(tabId: string, newName: string)` action
    - If `newName` is empty, revert to the previous label (no-op)
    - Otherwise update the tab's `label`, set `isDirty: true`, and sync `pipelineName` in workspace store if the tab is active
    - _Requirements: 4.2, 4.3, 4.4, 4.5_

- [x] 3. Implement Tab Switch and Close State Persistence
  - [x] 3.1 Update `switchTab` to preserve `pipelineType` metadata across switches
    - Verify existing `switchTab` saves/restores canvas state correctly
    - Ensure `pipelineType` on each tab is not mutated during switch operations
    - _Requirements: 5.1, 5.3_

  - [x] 3.2 Verify `closeTab` removes canvas state from `pipelineCanvasMap`
    - Ensure the existing `closeTab` logic removes the closed tab's entry from `pipelineCanvasMap`
    - _Requirements: 5.4_

- [x] 4. Implement Create Pipeline Modal Component
  - [x] 4.1 Create `CreatePipelineModal` component
    - Create `frontend/components/pipeline-workspace/CreatePipelineModal.tsx`
    - Include a text input for pipeline name with default value "Untitled Pipeline"
    - Include a select field for pipeline type with options "Orchestration Pipeline" and "Transformation Pipeline", defaulting to "Orchestration Pipeline"
    - Disable confirm button when name input is empty
    - On confirm, call `usePipelineBuilderStore.addTab({ name, pipelineType })`
    - On cancel/dismiss, do nothing (close modal)
    - _Requirements: 2.1, 2.2, 2.3, 2.4, 2.5, 2.6, 2.7_

  - [x] 4.2 Update `PipelineTabBar` to open modal on (+) click
    - Modify the add (+) button handler in the tab bar to open `CreatePipelineModal` instead of directly calling `addTab()`
    - _Requirements: 2.1_

  - [x] 4.3 Add inline rename on double-click in `PipelineTabBar`
    - On double-click of a tab label, show an inline text input
    - On Enter or blur, call `renameTab(tabId, newName)`
    - On Escape, cancel editing without saving
    - _Requirements: 4.1_

- [x] 5. Implement Pipeline Type Indicator on Tabs
  - [x] 5.1 Create `PipelineTypeIndicator` component
    - Create `frontend/components/pipeline-workspace/PipelineTypeIndicator.tsx`
    - Render a distinct icon or badge for "orchestration" vs "transformation" pipeline types
    - _Requirements: 7.1, 7.2_

  - [x] 5.2 Integrate `PipelineTypeIndicator` into `PipelineTabBar`
    - Display the type indicator on each tab next to the label
    - Ensure new tabs show the correct indicator immediately
    - _Requirements: 7.3_

- [x] 6. Implement Run Transformation Node Configuration
  - [x] 6.1 Add `transformationPipelineId` to `NodeConfig` interface
    - Add optional `transformationPipelineId?: string` field to `NodeConfig` in `frontend/lib/pipeline-workspace/types.ts`
    - _Requirements: 6.4_

  - [x] 6.2 Add Run Transformation node config schema
    - Add a config schema entry for the "run-transformation" custom node with a select field labeled "Transformation Pipeline"
    - Options sourced from `getTransformationPipelines()` with `label = tab.label`, `value = tab.id`
    - Show disabled state with "No transformation pipelines available" when list is empty
    - Persist selection to `node.config.transformationPipelineId`
    - _Requirements: 6.1, 6.2, 6.3, 6.4, 6.5, 6.6_

- [x] 7. Implement File Sync Store Foundation
  - [x] 7.1 Create `VirtualFileNode`, `MockCommit`, and `FileStatus` types
    - Create `frontend/lib/pipeline-workspace/file-sync-types.ts`
    - Define `FileStatus`, `VirtualFileNode`, and `MockCommit` interfaces per the design document
    - _Requirements: 8.1, 11.4, 11.7_

  - [x] 7.2 Create `useFileSyncStore` with project initialization
    - Create `frontend/stores/file-sync-store.ts`
    - Implement `initializeProject(projectName)` that creates the root folder, `.d.ai/` folder with `config.json` and `README.md`, and a root `README.md`
    - Implement `fileTree` state and `syncLock` flag
    - _Requirements: 8.1, 8.2, 10.1_

  - [x] 7.3 Implement `toFileName` and `fromFileName` utility functions
    - Create `frontend/lib/pipeline-workspace/file-name-utils.ts`
    - `toFileName(label, templateMode)`: lowercase, replace spaces with hyphens, remove non-alphanumeric, append `.sql` or `.py`
    - `fromFileName(fileName)`: reverse derivation (remove extension, hyphens to spaces, title case)
    - Handle name collisions by appending numeric suffix
    - _Requirements: 9.2_

- [x] 8. Implement Pipeline Folder and Node File Sync
  - [x] 8.1 Implement `addPipelineFolder`, `renamePipelineFolder`, `removePipelineFolder` actions
    - When a tab is created, add a folder under root with the tab's label
    - When a tab is renamed, rename the corresponding folder
    - When a tab is closed/deleted, remove the corresponding folder
    - _Requirements: 8.3, 8.4, 8.5_

  - [x] 8.2 Implement `addNodeFile`, `removeNodeFile`, `renameNodeFile`, `updateNodeFileContent` actions
    - `addNodeFile`: create a file in the active pipeline folder derived from node label + template mode
    - `removeNodeFile`: remove the file corresponding to the node ID
    - `renameNodeFile`: rename file when node label changes
    - `updateNodeFileContent`: update file content when node config changes
    - _Requirements: 9.1, 9.2, 9.3, 9.4, 9.6_

  - [x] 8.3 Implement `reorderNodeFiles` action
    - Sort node files within a pipeline folder by ascending `position.x` of their corresponding canvas nodes
    - _Requirements: 9.5_

- [x] 9. Implement Root README Auto-Generation
  - [x] 9.1 Implement `updateReadme` action in `useFileSyncStore`
    - Generate README content with project name as heading and list of all pipeline tab names
    - Call `updateReadme` whenever a tab is added, removed, or renamed
    - _Requirements: 10.1, 10.2, 10.3_

- [x] 10. Implement Git Mock (Commit and Publish)
  - [x] 10.1 Implement file status tracking in `useFileSyncStore`
    - Track each file's `fileStatus` as "untracked" | "added" | "modified" | "committed" | "deleted"
    - Update status on file creation ("added"), modification ("modified"), deletion ("deleted")
    - _Requirements: 11.7, 11.9_

  - [x] 10.2 Implement `stageFile`, `stageAll`, `unstageFile` actions
    - Maintain a `stagedFiles: string[]` array in the store
    - `stageFile(path)`: add path to staged files
    - `stageAll()`: stage all files with status "added", "modified", or "deleted"
    - `unstageFile(path)`: remove path from staged files
    - _Requirements: 11.2_

  - [x] 10.3 Implement `commit` and `push` actions
    - `commit(message)`: create a `MockCommit` with hash (generated), message, timestamp, staged file paths; append to `commitHistory`; update committed files' status to "committed"; clear staged files
    - `push()`: mark all commits as `pushed: true`; display success notification
    - _Requirements: 11.4, 11.5, 11.6, 11.8_

  - [x] 10.4 Create `CommitDialog` component
    - Create `frontend/components/pipeline-workspace/CommitDialog.tsx`
    - Display list of modified/added/deleted files with checkboxes for staging
    - Include "Stage All" button
    - Include commit message text input
    - Disable commit button when message is empty or no files staged
    - On confirm, call `commit(message)` then optionally `push()`
    - _Requirements: 11.1, 11.2, 11.3, 11.4, 11.8_

  - [x] 10.5 Wire "Publish" button to open `CommitDialog`
    - Update the existing Publish button in the workspace top bar to open the commit dialog
    - _Requirements: 11.1_

- [x] 11. Implement Bidirectional File Sync
  - [x] 11.1 Implement forward sync (canvas → file tree) via workspace store subscription
    - Subscribe `useFileSyncStore` to `useWorkspaceStore` changes
    - On node add/remove/label change/config update, call corresponding file sync actions
    - Use `withSyncLock` to prevent reverse propagation
    - _Requirements: 12.1, 12.5_

  - [x] 11.2 Implement reverse sync (file tree → canvas) actions
    - `onFileEdit(filePath, content)`: parse content, update corresponding node config in workspace store
    - `onFileDelete(filePath)`: remove corresponding node and its connections from workspace store
    - `onFileRename(oldPath, newPath)`: update corresponding node label in workspace store
    - Use `withSyncLock` to prevent forward propagation
    - _Requirements: 12.2, 12.3, 12.4, 12.6_

  - [x] 11.3 Implement sync lock mechanism
    - Add `syncLock: boolean` to store state
    - `withSyncLock(fn)`: set lock to true, execute fn synchronously, set lock to false
    - All sync handlers check `syncLock` before propagating; skip if locked
    - _Requirements: 12.7_

- [x] 12. Integrate FileTreeView with File Sync Store
  - [x] 12.1 Update `FileTreeView` to render from `useFileSyncStore` state
    - Connect the existing `FileTreeView` component to read its tree data from `useFileSyncStore.fileTree`
    - Display Git status indicators (icon or color) on files based on `fileStatus`
    - _Requirements: 8.6, 8.7, 11.9_

  - [x] 12.2 Wire file tree interactions to reverse sync
    - On file edit in code editor, call `onFileEdit`
    - On file delete, call `onFileDelete`
    - On file rename, call `onFileRename`
    - _Requirements: 12.2, 12.3, 12.4_

- [x] 13. Implement Auto-Sync Debounce
  - [x] 13.1 Add 300ms debounced auto-sync for canvas state to `pipelineCanvasMap`
    - When canvas is modified (nodes/connections change), debounce the sync to `pipelineCanvasMap` by 300ms
    - Ensure the debounce does not lose the final state on rapid changes
    - _Requirements: 5.2_

## Notes

- Each task references specific requirements for traceability
- The implementation uses TypeScript with Zustand, matching the existing project patterns
- Do NOT run `npm run build` or `tsc` checks during task execution — validate after all tasks are complete
    to run these commands first check avaialbe docker container running on this project, then run all these commands inside frontend container

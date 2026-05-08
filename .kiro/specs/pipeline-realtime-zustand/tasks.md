# Implementation Plan: Pipeline Realtime Zustand Architecture

## Overview

This plan converts the DataAgentX pipeline builder from partially-mocked state to a fully realtime Zustand-driven architecture. Implementation proceeds bottom-up: types and interfaces first, then store extensions, code generation engine, forward/reverse sync updates, UI components (language selector, context menus, publish sidebar), and finally property-based and unit tests. Each task builds incrementally on the previous, ensuring no orphaned code.

## Tasks

- [x] 1. Extend types and interfaces for multi-language support
  - [x] 1.1 Add LanguageMap interface and SupportedLanguage type to file-sync-types.ts
    - Add `LanguageMap` interface with keys: `sql`, `python`, `yaml`, `json`, `snowsql`
    - Add `SupportedLanguage = keyof LanguageMap` type alias
    - Extend `VirtualFileNode` interface with optional `languages?: LanguageMap` field
    - Update `extension` type comment to include `.snowsql`
    - _Requirements: 2.5_

  - [x] 1.2 Extend Pipeline_Store (workspace-store) with new state fields and actions
    - Add `selectedCodeLanguage: SupportedLanguage` state field (default: `"sql"`)
    - Add `publishSidebarOpen: boolean` state field (default: `false`)
    - Add `setSelectedCodeLanguage(lang: SupportedLanguage)` action
    - Add `setPublishSidebarOpen(open: boolean)` action
    - Export the new types from the workspace store module
    - _Requirements: 3.3, 7.1_

  - [x] 1.3 Extend File_Sync_Store with new context menu actions
    - Add `createFolder(parentPath: string, name: string)` action
    - Add `createFile(parentPath: string, name: string)` action
    - Add `deleteFolder(path: string)` action
    - Add `renameItem(path: string, newName: string)` action
    - Add `changeFileFormat(path: string, newFormat: SupportedLanguage)` action
    - Implement duplicate name handling (append numeric suffix)
    - _Requirements: 5.2, 5.3, 5.4, 5.5, 6.2, 6.3, 6.4, 6.5_

  - [x] 1.4 Update addNodeFile and updateNodeFileContent signatures for multi-language
    - Change `addNodeFile` to accept `nodeType` and `config` parameters instead of just `templateMode`
    - Change `updateNodeFileContent` to accept `languages: LanguageMap` instead of `content: string`
    - Ensure backward compatibility by keeping `content` field populated with the selected language variant
    - _Requirements: 2.1, 2.2_

- [x] 2. Build multi-language code generation engine
  - [x] 2.1 Implement YAML and JSON generators in config-code-engine.ts
    - Add `generateSourceTableYAML`, `generateTransformYAML`, `generateModelYAML`, `generateExposureYAML` functions
    - Add `generateSourceTableJSON`, `generateTransformJSON`, `generateModelJSON`, `generateExposureJSON` functions
    - Each generator produces contextually appropriate output based on node type and config
    - Handle missing config fields with placeholder comments/values
    - _Requirements: 2.1, 2.6_

  - [x] 2.2 Implement SnowSQL generator in config-code-engine.ts
    - Add `generateSourceTableSnowSQL`, `generateTransformSnowSQL`, `generateModelSnowSQL`, `generateExposureSnowSQL` functions
    - Use Snowflake-specific SQL syntax (QUALIFY clause, FLATTEN, etc.)
    - Add comment noting non-Snowflake runtime when applicable
    - _Requirements: 2.1, 2.6_

  - [x] 2.3 Add unified generateAllLanguages function
    - Create `generateAllLanguages(node: CanvasNode): LanguageMap` that calls all 5 generators
    - Route to correct generator based on `node.type` (source, source-table, transform, model, exposure)
    - Return placeholder content for unknown node types
    - Export individual generators: `generateSQL`, `generatePython`, `generateYAML`, `generateJSON`, `generateSnowSQL`
    - _Requirements: 2.1, 2.2, 2.5_

  - [ ]* 2.4 Write property test: All five language variants are generated (Property 2)
    - **Property 2: All five language variants are generated for file-producing nodes**
    - Use fast-check to generate arbitrary valid node configs for source, transform, model, exposure types
    - Assert that `generateAllLanguages` returns non-empty strings for all 5 keys
    - Minimum 100 iterations
    - **Validates: Requirements 2.1, 2.5**

  - [ ]* 2.5 Write property test: Code generation round-trip (Property 5)
    - **Property 5: Code generation round-trip preserves node configuration**
    - Use fast-check to generate arbitrary valid node configs
    - Generate SQL from config, parse SQL back, assert equivalence of parseable fields
    - Minimum 100 iterations
    - **Validates: Requirements 3.5**

- [x] 3. Extend forward sync for multi-language generation and start node exclusion
  - [x] 3.1 Update forward-sync.ts to skip start nodes
    - Add check `if (node.type === "start") continue` in the added nodes loop
    - Ensure start nodes are also skipped for config changes and label changes
    - _Requirements: 4.1, 4.2_

  - [x] 3.2 Update forward-sync.ts to generate all 5 language variants on node add/config change
    - Replace `addNodeFile(tabId, node.id, node.label, templateMode)` with call that passes node type and config
    - On node add: call `generateAllLanguages(node)` and pass full `LanguageMap` to file sync store
    - On config change: call `generateAllLanguages(node)` and update file entry with new `LanguageMap`
    - Ensure `content` field is set to the currently selected language variant from `useWorkspaceStore`
    - _Requirements: 1.1, 1.2, 2.2, 8.4_

  - [ ]* 3.3 Write property test: Forward sync propagates all node mutations (Property 1)
    - **Property 1: Forward sync propagates all node mutations to file tree**
    - Use fast-check to generate sequences of node mutations (add, remove, label change, config change)
    - Assert file tree reflects corresponding operations after each mutation
    - Minimum 100 iterations
    - **Validates: Requirements 1.1, 1.2, 1.3, 1.4, 2.2, 8.4**

  - [ ]* 3.4 Write property test: Start node produces no files (Property 4)
    - **Property 4: Start node produces no files**
    - Use fast-check to generate pipelines with varying numbers of start nodes with arbitrary labels/configs
    - Assert zero file entries exist with nodeId matching any start node
    - Minimum 100 iterations
    - **Validates: Requirements 4.1, 4.2**

- [x] 4. Checkpoint - Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.

- [ ] 5. Build Language Selector component and integrate with code editor
  - [x] 5.1 Create LanguageSelector component
    - Create `frontend/components/pipeline-workspace/language-selector.tsx`
    - Implement a select dropdown with options: SQL, Python, YAML, JSON, SnowSQL
    - Read `selectedCodeLanguage` from `useWorkspaceStore`
    - Call `setSelectedCodeLanguage` on change
    - Style consistently with existing workspace topbar controls
    - _Requirements: 3.1, 3.2, 3.3_

  - [x] 5.2 Integrate LanguageSelector into the file-tree-view code editor panel
    - Add `LanguageSelector` to the code editor header area in `file-tree-view.tsx`
    - When language changes, update the displayed content from the file's `languages` map
    - Set Monaco editor language mode based on selected language (sql, python, yaml, json, sql for snowsql)
    - _Requirements: 3.2, 3.4_

  - [x] 5.3 Wire reverse sync for code edits to update node config
    - When user edits code in the editor, call `parseCode` with the current language
    - Update the corresponding node config in Pipeline_Store via `onFileEdit`
    - Ensure sync lock prevents infinite loops
    - _Requirements: 3.5, 8.5_

  - [ ]* 5.4 Write property test: Language switching preserves all content (Property 3)
    - **Property 3: Language switching preserves all language content**
    - Use fast-check to generate file entries with populated LanguageMaps
    - Switch language A → B → A and assert content equality
    - Minimum 100 iterations
    - **Validates: Requirements 2.4, 3.2**

- [ ] 6. Build context menu components for file tree
  - [x] 6.1 Create FolderContextMenu component
    - Create `frontend/components/pipeline-workspace/folder-context-menu.tsx`
    - Display options: "Create Folder", "Create File", "Delete Folder", "Rename"
    - Position menu at right-click coordinates
    - Close on click outside or Escape key
    - _Requirements: 5.1_

  - [x] 6.2 Create FileContextMenu component
    - Create `frontend/components/pipeline-workspace/file-context-menu.tsx`
    - Display options: "Rename", "Delete", "Change File Format"
    - "Change File Format" shows submenu with SQL, Python, YAML, JSON, SnowSQL options
    - Position menu at right-click coordinates
    - Close on click outside or Escape key
    - _Requirements: 6.1_

  - [x] 6.3 Integrate context menus into file-tree-view.tsx
    - Add `onContextMenu` handlers to file and folder tree items
    - Track context menu state (position, target type, target path)
    - Render appropriate context menu component based on target type
    - Wire menu actions to File_Sync_Store actions (createFolder, createFile, deleteFolder, renameItem, changeFileFormat)
    - Implement inline rename input with focus and confirmation on Enter/blur
    - _Requirements: 5.1, 5.2, 5.3, 5.4, 5.5, 6.1, 6.2, 6.3, 6.4_

  - [-] 6.4 Implement reverse sync for context menu delete and rename operations
    - When a node-linked file is deleted via context menu, remove the corresponding node from Pipeline_Store
    - When a node-linked file is renamed, update the corresponding node label in Pipeline_Store
    - When a folder with node-linked files is deleted, remove all corresponding nodes
    - Use syncLock to prevent infinite loops
    - _Requirements: 5.6, 6.2, 6.3, 8.5_

  - [ ]* 6.5 Write property test: Create folder/file adds child (Property 6)
    - **Property 6: Creating a folder or file adds it as a child of the target parent**
    - Use fast-check to generate arbitrary folder paths and names
    - Assert child count increases by 1 and new entry has correct name/type
    - Minimum 100 iterations
    - **Validates: Requirements 5.2, 5.3**

  - [ ]* 6.6 Write property test: Folder deletion cascade (Property 7)
    - **Property 7: Folder deletion removes the folder, all descendants, and linked nodes**
    - Use fast-check to generate folder trees with nested node-linked files
    - Assert folder removed, all descendants removed, linked nodes removed from Pipeline_Store
    - Minimum 100 iterations
    - **Validates: Requirements 5.4, 5.6**

  - [ ]* 6.7 Write property test: File rename propagates to node label (Property 8)
    - **Property 8: File rename propagates to linked node label via reverse sync**
    - Use fast-check to generate file entries with nodeId links and arbitrary new names
    - Assert node label in Pipeline_Store matches derived label from new file name
    - Minimum 100 iterations
    - **Validates: Requirements 6.2**

  - [ ]* 6.8 Write property test: File deletion removes linked node (Property 9)
    - **Property 9: File deletion removes linked node via reverse sync**
    - Use fast-check to generate file entries with nodeId links
    - Assert corresponding node removed from Pipeline_Store nodes array
    - Minimum 100 iterations
    - **Validates: Requirements 6.3**

  - [ ]* 6.9 Write property test: File format change updates extension and content (Property 10)
    - **Property 10: File format change updates extension and regenerates content**
    - Use fast-check to generate files and target formats from {sql, python, yaml, json, snowsql}
    - Assert extension matches (.sql, .py, .yaml, .json, .snowsql) and content is regenerated
    - Minimum 100 iterations
    - **Validates: Requirements 6.4, 6.5**

- [x] 7. Checkpoint - Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.

- [ ] 8. Replace CommitDialog with PublishSidebar panel
  - [x] 8.1 Create PublishSidebar component
    - Create `frontend/components/pipeline-workspace/publish-sidebar.tsx`
    - Implement as a sliding right panel (not modal overlay) using existing `resizable-panel.tsx` patterns
    - Display staged files with checkboxes, commit message input, and "Commit & Push" button
    - Disable "Commit & Push" when no staged files or empty commit message
    - Add close button and click-outside-to-close behavior
    - Panel must NOT block interaction with the rest of the workspace
    - _Requirements: 7.1, 7.2, 7.5, 7.6_

  - [x] 8.2 Implement Draft → Active status transition on Commit & Push
    - On "Commit & Push" click: call `commit()` and `push()` on File_Sync_Store
    - After successful commit, set `isDraft = false` in Pipeline_Store (useWorkspaceStore)
    - Update workspace topbar to show "Active" badge when `isDraft` is false
    - _Requirements: 7.3, 7.4, 1.5, 1.6_

  - [x] 8.3 Wire PublishSidebar into workspace layout and replace CommitDialog usage
    - Add `PublishSidebar` to the pipeline workspace layout
    - Update the "Publish" button in `workspace-topbar.tsx` to call `setPublishSidebarOpen(true)` instead of opening CommitDialog
    - Remove or deprecate CommitDialog import/usage from the workspace
    - Ensure `publishSidebarOpen` state drives the panel visibility
    - _Requirements: 7.1, 7.5, 7.6_

  - [ ]* 8.4 Write property test: Commit & Push transitions status (Property 11)
    - **Property 11: Commit & Push transitions pipeline status from Draft to Active**
    - Use fast-check to generate non-empty staged file sets and non-empty commit messages
    - Assert `isDraft` becomes `false`, staged files get `fileStatus: "committed"`, commit appears in history
    - Minimum 100 iterations
    - **Validates: Requirements 7.3**

- [ ] 9. Implement sync lock safety and tab persistence
  - [x] 9.1 Ensure sync lock releases correctly with try/finally and timeout
    - Verify `withSyncLock` in file-sync-store uses try/finally pattern
    - Add a 5-second timeout fallback that resets `syncLock` to `false` if stuck
    - Ensure both forward sync and reverse sync paths respect the lock
    - _Requirements: 8.5_

  - [x] 9.2 Verify tab switch canvas state persistence in Pipeline_Builder_Store
    - Ensure `switchTab` action saves current canvas state to `pipelineCanvasMap` before switching
    - Ensure restoring a tab loads nodes and connections from `pipelineCanvasMap`
    - Verify deep equality of state before and after round-trip
    - _Requirements: 8.7_

  - [ ]* 9.3 Write property test: Reverse sync completes without infinite loops (Property 12)
    - **Property 12: Reverse sync completes without infinite loops**
    - Use fast-check to generate file edit/delete/rename operations
    - Assert `syncLock` returns to `false` after each operation
    - Assert bounded number of state updates (no infinite subscription cycles)
    - Minimum 100 iterations
    - **Validates: Requirements 8.5**

  - [ ]* 9.4 Write property test: Tab switch preserves canvas state (Property 13)
    - **Property 13: Tab switch preserves canvas state round-trip**
    - Use fast-check to generate arbitrary canvas states (nodes and connections)
    - Switch to different tab and back, assert deep equality
    - Minimum 100 iterations
    - **Validates: Requirements 8.7**

- [ ] 10. Integration wiring and final validation
  - [x] 10.1 Wire forward sync initialization in the file-tree-view component
    - Ensure `initForwardSync()` is called on component mount with the updated multi-language logic
    - Verify that switching between GRAPH and FILES tabs reflects current Zustand state without re-fetching
    - Remove any remaining mock data references from file-tree-view.tsx
    - _Requirements: 8.4, 8.6_

  - [x] 10.2 Ensure all components subscribe to correct Zustand selectors
    - Verify code editor reads from `selectedCodeLanguage` and file's `languages` map
    - Verify workspace topbar reads `isDraft` for badge display
    - Verify file tree reads from File_Sync_Store `fileTree` reactively
    - Verify all subscribed components re-render within a single React render cycle on state change
    - _Requirements: 8.1, 8.2, 8.3_

  - [ ]* 10.3 Write unit tests for Monaco language mapping and edge cases
    - Test correct Monaco language IDs for each SupportedLanguage (sql→sql, python→python, yaml→yaml, json→json, snowsql→sql)
    - Test start node with various configs produces no files
    - Test file name sanitization for special characters
    - Test context menu renders correct items for files vs folders
    - _Requirements: 3.4, 4.1, 4.3_

- [x] 11. Final checkpoint - Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.

## Notes

- Tasks marked with `*` are optional and can be skipped for faster MVP
- Each task references specific requirements for traceability
- Checkpoints ensure incremental validation
- Property tests validate universal correctness properties from the design document (13 total)
- Unit tests validate specific examples and edge cases
- The project already has fast-check v4.7.0, vitest, and @testing-library/react configured
- All code is TypeScript targeting Next.js 16 with React 19 and Zustand 5.x

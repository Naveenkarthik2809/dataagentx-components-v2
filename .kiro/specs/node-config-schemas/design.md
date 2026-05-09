# Design Document: Node Config Schemas

## Overview

This feature adds ~64 `NodeConfigSchema` definitions to `frontend/lib/pipeline-workspace/mock/node-configs-mock.ts` for pipeline workspace nodes that currently lack dedicated configuration schemas. The schemas drive the dynamic Config Sidebar rendering when a user selects a node on the pipeline canvas.

The implementation is purely additive — new `const` declarations following the established pattern, appended to the `nodeConfigSchemas` exported array. No new interfaces, utilities, or architectural changes are required.

## Architecture

The existing architecture remains unchanged:

```mermaid
graph LR
    A[nodeConfigSchemas array] --> B[Workspace Store]
    B --> C[Config Sidebar Component]
    C --> D[Dynamic Form Renderer]
    D --> E[ConfigField → Form Input]
```

Each `NodeConfigSchema` is a static data object with:
- `nodeType`: unique identifier for workspace store lookup
- `label`: human-readable name shown in the sidebar header
- `fields`: array of `ConfigField` objects defining form inputs

The workspace store performs a lookup by `nodeType` when a node is selected. The Config Sidebar renders the matched schema's fields as a dynamic form.

### Key Design Decision: nodeType Derivation

The existing codebase uses **different nodeType strategies** depending on the category:

| Category | Card nodeType | Schema nodeType Strategy |
|----------|--------------|--------------------------|
| Prepare | `"transform"` (shared) | Unique per node: kebab-case of label (e.g., `"data-cleansing"`) |
| Join/Parse | `"transform"` (shared) | Unique per node: kebab-case of label (e.g., `"except"`, `"text-to-columns"`) |
| Logic | `"logic"` (shared) | Unique per node: kebab-case of label (e.g., `"and"`, `"end-failure"`, `"file-iterator"`) |
| Action | `"custom"` (shared) | Unique per node: kebab-case of label (e.g., `"alter-warehouse"`, `"sns-message"`) |
| Report | `"custom"` (shared) | Unique per node: kebab-case of label (e.g., `"email-report"`, `"powerbi-write"`) |
| Custom | `"custom"` (shared) | Unique per node: kebab-case of label (e.g., `"condition"`, `"rest-api"`) |
| Transform | `"transform-pipeline"` (shared) | Unique per node: `"pivot"`, `"unpivot"` |

**Rationale**: The card metadata uses a shared `nodeType` for category-level grouping, but each schema needs a unique `nodeType` for the workspace store to resolve the correct config form. The kebab-case derivation from the card label provides a predictable, collision-free identifier.

**Note on lookup resolution**: Since cards share a generic `nodeType` (e.g., `"custom"`) but schemas use specific ones (e.g., `"alter-warehouse"`), the workspace store will need to match using the card's `defaultConfig` action/subtype or a label-based lookup. This is consistent with how existing schemas like `runTransformationSchema` work alongside the generic `"custom"` nodeType cards.

## Components and Interfaces

### Existing Interfaces (No Changes)

```typescript
// from frontend/lib/pipeline-workspace/types.ts
interface NodeConfigSchema {
  nodeType: string;
  label: string;
  fields: ConfigField[];
}

interface ConfigField {
  name: string;
  type: ConfigFieldType;  // "text" | "number" | "select" | "multi-select" | "boolean" | "textarea" | "column-definition-list"
  label: string;
  description?: string;
  defaultValue?: unknown;
  options?: Array<{ label: string; value: string }>;
  validation?: ConfigFieldValidation;
  visibleWhen?: ConditionalVisibility;
  order: number;
  disabled?: boolean;
}
```

### Naming Convention for Schema Constants

Pattern: `{camelCaseNodeName}Schema`

Examples:
- `dataCleansing` → `dataCleansingSchema`
- `endFailure` → `endFailureSchema`
- `azureQueueStorageMessage` → `azureQueueStorageMessageSchema`
- `textToColumns` → `textToColumnsSchema`

### Shared Options (Reusable Across Schemas)

Several new shared option arrays will be defined to avoid repetition:

```typescript
// Storage location options (used by File Iterator, Directory)
const SHARED_STORAGE_OPTIONS = [
  { label: "Local", value: "local" },
  { label: "S3", value: "s3" },
  { label: "GCS", value: "gcs" },
  { label: "Azure Blob", value: "azure-blob" },
  { label: "SFTP", value: "sftp" },
];

// HTTP method options (used by Webhook Post, RestAPI)
const SHARED_HTTP_METHOD_OPTIONS = [
  { label: "GET", value: "GET" },
  { label: "POST", value: "POST" },
  { label: "PUT", value: "PUT" },
  { label: "PATCH", value: "PATCH" },
  { label: "DELETE", value: "DELETE" },
];

// Aggregate function options (used by Pivot)
const SHARED_AGGREGATE_FUNCTION_OPTIONS = [
  { label: "SUM", value: "SUM" },
  { label: "COUNT", value: "COUNT" },
  { label: "AVG", value: "AVG" },
  { label: "MIN", value: "MIN" },
  { label: "MAX", value: "MAX" },
];

// Write mode options (used by PowerBI Write, Tableau Write)
const SHARED_WRITE_MODE_OPTIONS = [
  { label: "Append", value: "append" },
  { label: "Overwrite", value: "overwrite" },
];

// Authentication method options (used by PowerBI Write, Tableau Write)
const SHARED_AUTH_METHOD_OPTIONS = [
  { label: "OAuth 2.0", value: "oauth2" },
  { label: "Service Account", value: "service-account" },
  { label: "API Key", value: "api-key" },
];
```

## Data Models

### Schema Definition Pattern

Each schema follows this structure:

```typescript
const exampleNodeSchema: NodeConfigSchema = {
  nodeType: "example-node",  // kebab-case derived from card label
  label: "Example Node",     // matches the card label
  fields: [
    {
      name: "fieldName",           // camelCase
      type: "select",              // one of ConfigFieldType
      label: "Field Label",        // human-readable
      description: "Help text",    // optional tooltip
      options: [...],              // required for select/multi-select
      defaultValue: "default",     // optional
      validation: { required: true },  // optional
      order: 1,                    // sequential starting from 1
    },
    // ... more fields
  ],
};
```

### nodeType Mapping Table

| Category | Card Label | Schema nodeType | Constant Name |
|----------|-----------|-----------------|---------------|
| **Prepare** | | | |
| | DataCleansing | `"data-cleansing"` | `dataCleansingSchema` |
| | DataMasking | `"data-masking"` | `dataMaskingSchema` |
| | Deduplicate | `"deduplicate"` | `deduplicateSchema` |
| | Filter (Prepare) | `"prepare-filter"` | `prepareFilterSchema` |
| | FindDuplicates | `"find-duplicates"` | `findDuplicatesSchema` |
| | GenerateRows | `"generate-rows"` | `generateRowsSchema` |
| | Limit | `"limit"` | `limitSchema` |
| | MultiColumnEdit | `"multi-column-edit"` | `multiColumnEditSchema` |
| | MultiColumnRename | `"multi-column-rename"` | `multiColumnRenameSchema` |
| | OrderBy | `"order-by"` | `orderBySchema` |
| | RecordID | `"record-id"` | `recordIdSchema` |
| | Reformat | `"reformat"` | `reformatSchema` |
| **Join/Parse** | | | |
| | Except | `"except"` | `exceptSchema` |
| | Intersect | `"intersect"` | `intersectSchema` |
| | Union | `"union"` | `unionSchema` |
| | UnionByName | `"union-by-name"` | `unionByNameSchema` |
| | Regex | `"regex"` | `regexSchema` |
| | TextToColumns | `"text-to-columns"` | `textToColumnsSchema` |
| **Logic** | | | |
| | And | `"and"` | `andSchema` |
| | End Failure | `"end-failure"` | `endFailureSchema` |
| | End Success | `"end-success"` | `endSuccessSchema` |
| | File Iterator | `"file-iterator"` | `fileIteratorSchema` |
| | Fixed Iterator | `"fixed-iterator"` | `fixedIteratorSchema` |
| | Grid Iterator | `"grid-iterator"` | `gridIteratorSchema` |
| | If | `"if"` | `ifSchema` |
| | Loop Iterator | `"loop-iterator"` | `loopIteratorSchema` |
| | Or | `"or"` | `orSchema` |
| | Retry | `"retry"` | `retrySchema` |
| | Start | `"start"` | `startSchema` |
| | Table Iterator | `"table-iterator"` | `tableIteratorSchema` |
| **Action** | | | |
| | Alter Warehouse | `"alter-warehouse"` | `alterWarehouseSchema` |
| | Assert External Table | `"assert-external-table"` | `assertExternalTableSchema` |
| | Assert Scalar Variables | `"assert-scalar-variables"` | `assertScalarVariablesSchema` |
| | Assert Table | `"assert-table"` | `assertTableSchema` |
| | Azure Queue Storage Message | `"azure-queue-storage-message"` | `azureQueueStorageMessageSchema` |
| | Cloud Pub/Sub | `"cloud-pub-sub"` | `cloudPubSubSchema` |
| | CloudWatch Publish | `"cloudwatch-publish"` | `cloudwatchPublishSchema` |
| | Create File Format | `"create-file-format"` | `createFileFormatSchema` |
| | Print Variables | `"print-variables"` | `printVariablesSchema` |
| | Python Pushdown | `"python-pushdown"` | `pythonPushdownSchema` |
| | Run Orchestration | `"run-orchestration"` | `runOrchestrationSchema` |
| | Run Shared Pipeline | `"run-shared-pipeline"` | `runSharedPipelineSchema` |
| | Run Transformation (Action) | `"action-run-transformation"` | `actionRunTransformationSchema` |
| | Send Email | `"send-email"` | `sendEmailSchema` |
| | SNS Message | `"sns-message"` | `snsMessageSchema` |
| | SQS Message | `"sqs-message"` | `sqsMessageSchema` |
| | Update Scalar | `"update-scalar"` | `updateScalarSchema` |
| | Webhook Post | `"webhook-post"` | `webhookPostSchema` |
| **Report** | | | |
| | Email (Report) | `"email-report"` | `emailReportSchema` |
| | PowerBI Write | `"powerbi-write"` | `powerbiWriteSchema` |
| | Tableau Write | `"tableau-write"` | `tableauWriteSchema` |
| | Visualize | `"visualize"` | `visualizeSchema` |
| **Custom** | | | |
| | Condition | `"condition"` | `conditionSchema` |
| | Directory | `"directory"` | `directorySchema` |
| | DynamicInput | `"dynamic-input"` | `dynamicInputSchema` |
| | Macro | `"macro"` | `macroSchema` |
| | Pipeline | `"pipeline"` | `pipelineSchema` |
| | RestAPI | `"rest-api"` | `restApiSchema` |
| | RunStoredProcedure | `"run-stored-procedure"` | `runStoredProcedureSchema` |
| | Script | `"script"` | `scriptSchema` |
| | SQLStatement | `"sql-statement"` | `sqlStatementSchema` |
| | ToDo | `"todo"` | `todoSchema` |
| **Transform** | | | |
| | Pivot | `"pivot"` | `pivotSchema` |
| | Unpivot | `"unpivot"` | `unpivotSchema` |

## Error Handling

No runtime error handling is needed. These are static schema definitions consumed at build time. TypeScript's type system enforces structural correctness:

- Missing required fields in `ConfigField` → compile error
- Invalid `ConfigFieldType` values → compile error
- Malformed `visibleWhen` references → caught by code review (runtime: field simply won't show/hide)

**Validation at design time:**
- Each schema must pass `tsc` compilation
- Each `visibleWhen.field` must reference a `name` that exists in the same schema's fields array
- Each `select`/`multi-select` field must have `options` with at least 2 entries

## Testing Strategy

**PBT is NOT applicable** for this feature. The implementation consists entirely of static TypeScript object declarations — there are no functions, transformations, or algorithmic logic to test with property-based testing. The "inputs" are fixed at compile time.

### Appropriate Testing Approaches

1. **TypeScript Compilation** (primary validation)
   - Running `tsc --noEmit` ensures all schemas conform to the `NodeConfigSchema` interface
   - This catches type errors, missing required fields, and invalid field types

2. **Unit Tests** (structural validation)
   - Verify each new schema constant is included in the `nodeConfigSchemas` array
   - Verify `nodeType` uniqueness across all schemas
   - Verify `order` fields are sequential (1-based) within each schema
   - Verify `select`/`multi-select` fields have `options` with ≥2 entries
   - Verify `visibleWhen` references point to valid field names within the same schema

3. **Snapshot/Smoke Tests**
   - Verify the total count of schemas in the exported array matches expected (24 existing + 64 new = 88)
   - Verify no duplicate `nodeType` values exist

### Test Implementation

A single test file `frontend/__tests__/pipeline-workspace/node-config-schemas.test.ts` with:
- Import `nodeConfigSchemas` from the mock file
- Assert array length
- Assert uniqueness of `nodeType` values
- Assert structural invariants per schema (sequential order, valid options, valid visibleWhen refs)

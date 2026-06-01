import { z } from "zod";

export const s3LoadConfigSchema = z.object({
  // Stage
  stageName: z.string().min(1, "Stage name is required"),
  s3Prefix: z.string().optional(),
  pattern: z.string().optional(),

  // Authentication
  credentialId: z.string().uuid().optional(),

  // Encryption
  encryptionType: z.string().optional(),
  encryptionKey: z.string().optional(),

  // Target (required)
  warehouse: z.string().min(1, "Warehouse is required"),
  database: z.string().min(1, "Database is required"),
  schema: z.string().min(1, "Schema is required"),
  targetTable: z.string().min(1, "Target table is required"),
  loadColumns: z.string().optional(),

  // Format
  fileType: z
    .enum(["CSV", "JSON", "AVRO", "ORC", "PARQUET", "XML"])
    .optional(),
  compression: z.string().optional(),
  recordDelimiter: z.string().optional(),
  fieldDelimiter: z.string().optional(),
  skipHeader: z.coerce.number().int().min(0).optional(),
  skipBlankLines: z.boolean().optional(),
  dateFormat: z.string().optional(),
  timeFormat: z.string().optional(),
  timestampFormat: z.string().optional(),
  escape: z.string().optional(),
  escapeUnenclosedField: z.string().optional(),
  trimSpace: z.boolean().optional(),
  fieldOptionallyEnclosed: z.string().optional(),
  nullIf: z.string().optional(),

  // Error Handling
  errorOnColumnCountMismatch: z.boolean().optional(),
  emptyFieldAsNull: z.boolean().optional(),
  replaceInvalidCharacters: z.boolean().optional(),
  encodingType: z.string().optional(),
  onError: z
    .enum(["CONTINUE", "SKIP_FILE", "SKIP_FILE_<num>", "ABORT_STATEMENT"])
    .optional(),
  sizeLimit: z.coerce.number().int().min(0).optional(),

  // Options
  purge: z.boolean().optional(),
  truncateColumns: z.boolean().optional(),
  force: z.boolean().optional(),
});

export type S3LoadConfig = z.infer<typeof s3LoadConfigSchema>;

export const cloudCredentialCreateSchema = z.object({
  credential_name: z.string().min(1, "Credential name is required").max(255),
  provider: z.literal("s3"),
  config: z.object({
    access_key_id: z
      .string()
      .min(16, "Access Key ID must be at least 16 characters")
      .max(128),
    secret_access_key: z.string().min(1, "Secret Access Key is required"),
    region: z.string().max(64).optional(),
  }),
});

export type CloudCredentialCreateInput = z.infer<
  typeof cloudCredentialCreateSchema
>;

import type {
  RawSchemaTable,
  MappedEntity,
} from "@/lib/semantic-architect/types";

export const rawSchemaTables: RawSchemaTable[] = [];

export const mappedEntities: MappedEntity[] = [
  {
    id: "me-001",
    businessName: "Total Revenue",
    dataType: "currency",
    entityType: "measure",
    sqlExpression: "SUM(clinical_encounters.encounter_id)",
    governanceTags: ["Confidential", "Internal"],
    retentionPolicy: "7 years",
    accessLevel: "Finance Team",
    sourceColumns: [
      { table: "clinical_encounters", column: "encounter_id" },
    ],
    enabled: true,
  },
  {
    id: "me-002",
    businessName: "Patient Full Name",
    dataType: "string",
    entityType: "dimension",
    sqlExpression: "CONCAT(patient_demographics.first_name, ' ', patient_demographics.last_name)",
    governanceTags: ["PII"],
    retentionPolicy: "5 years",
    accessLevel: "Restricted",
    sourceColumns: [
      { table: "patient_demographics", column: "first_name" },
      { table: "patient_demographics", column: "last_name" },
    ],
    enabled: true,
  },
  {
    id: "me-003",
    businessName: "Patient Email",
    dataType: "string",
    entityType: "dimension",
    sqlExpression: "patient_demographics.email",
    governanceTags: ["PII", "Confidential"],
    retentionPolicy: "5 years",
    accessLevel: "Restricted",
    sourceColumns: [
      { table: "patient_demographics", column: "email" },
    ],
    enabled: true,
  },
];

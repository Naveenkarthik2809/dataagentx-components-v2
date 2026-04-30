import type {
  RlsRule,
  RoleAssignment,
  ColumnMasking,
} from "@/lib/semantic-architect/types";

export const rlsRules: RlsRule[] = [
  {
    id: "rls-001",
    name: "PHI Row Filter",
    entity: "patient_demographics",
    condition: "region = CURRENT_USER_REGION()",
    role: "Analyst",
  },
  {
    id: "rls-002",
    name: "Encounter Access Control",
    entity: "clinical_encounters",
    condition: "provider_id = CURRENT_USER_ID()",
    role: "Provider",
  },
];

// Role assignments kept for type compatibility but not shown in Step 6 UI (removed per req 8)
export const roleAssignments: RoleAssignment[] = [];

// Column maskings displayed in Step 2 entity editor, not Step 6
export const columnMaskings: ColumnMasking[] = [];

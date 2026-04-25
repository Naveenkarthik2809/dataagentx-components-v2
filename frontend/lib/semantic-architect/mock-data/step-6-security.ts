import type {
  RlsRule,
  RoleAssignment,
  ColumnMasking,
} from "@/lib/semantic-architect/types";

// All security config starts empty — derived dynamically from selected tables
export const rlsRules: RlsRule[] = [];
export const roleAssignments: RoleAssignment[] = [];
export const columnMaskings: ColumnMasking[] = [];

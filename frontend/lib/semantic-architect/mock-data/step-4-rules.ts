import type { ValidationRule } from "@/lib/semantic-architect/types";

export const rules: ValidationRule[] = [
  {
    id: "rule-001",
    name: "Non-null Patient ID",
    status: "active",
    targetEntity: "patient_demographics",
    condition: "IF patient_id IS NULL",
    action: "RAISE VIOLATION",
    sqlExpression: "SELECT *\nFROM patient_demographics\nWHERE patient_id IS NULL;",
  },
  {
    id: "rule-002",
    name: "Valid Encounter Date",
    status: "active",
    targetEntity: "clinical_encounters",
    condition: "IF encounter_date > NOW()",
    action: "RAISE VIOLATION",
    sqlExpression: "SELECT *\nFROM clinical_encounters\nWHERE encounter_date > NOW();",
  },
  {
    id: "rule-003",
    name: "Diagnosis Code Format",
    status: "failing",
    targetEntity: "clinical_encounters",
    condition: "IF diagnosis_code NOT LIKE '[A-Z]%'",
    action: "RAISE WARNING",
    sqlExpression: "SELECT *\nFROM clinical_encounters\nWHERE diagnosis_code NOT SIMILAR TO '[A-Z][0-9]{2}%';",
  },
];

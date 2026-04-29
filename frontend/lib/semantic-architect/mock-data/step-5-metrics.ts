import type { Metric } from "@/lib/semantic-architect/types";

export const metrics: Metric[] = [
  {
    id: "met-001",
    name: "Total Encounters",
    entity: "clinical_encounters",
    aggregation: "COUNT",
    dataType: "integer",
    expression: "SELECT COUNT(*)\nFROM clinical_encounters;",
    previewData: [],
  },
  {
    id: "met-002",
    name: "Avg Patient Age",
    entity: "patient_demographics",
    aggregation: "AVG",
    dataType: "decimal",
    expression: "SELECT AVG(DATEDIFF(NOW(), date_of_birth) / 365.25)\nFROM patient_demographics;",
    previewData: [],
  },
  {
    id: "met-003",
    name: "Unique Patients",
    entity: "patient_demographics",
    aggregation: "COUNT",
    dataType: "integer",
    expression: "SELECT COUNT(DISTINCT patient_id)\nFROM patient_demographics;",
    previewData: [],
  },
];

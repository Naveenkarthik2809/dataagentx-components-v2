import type { Relationship } from "@/lib/semantic-architect/types";

export const relationships: Relationship[] = [
  {
    id: "rel-001",
    sourceEntity: "patient_demographics",
    targetEntity: "clinical_encounters",
    cardinality: "1:N",
    primaryKey: "patient_id",
    foreignKey: "patient_id",
    joinType: "left",
    alias: "patient_encounters",
  },
  {
    id: "rel-002",
    sourceEntity: "clinical_encounters",
    targetEntity: "lab_results",
    cardinality: "1:N",
    primaryKey: "patient_id",
    foreignKey: "patient_id",
    joinType: "left",
    alias: "encounter_labs",
  },
];

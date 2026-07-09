import { describe, it, expect } from "vitest";
import { applyMapping, removeMapping } from "../mapping-utils";
import type { MappingEntry } from "../types";

describe("applyMapping", () => {
  it("adds a mapping to an empty array", () => {
    const result = applyMapping([], "col_a", "string", "col_x", "varchar");
    expect(result).toEqual([
      { sourceColumn: "col_a", sourceType: "string", targetColumn: "col_x", targetType: "varchar" },
    ]);
  });

  it("appends a new mapping when no conflict exists", () => {
    const existing: MappingEntry[] = [
      { sourceColumn: "col_a", sourceType: "string", targetColumn: "col_x", targetType: "varchar" },
    ];
    const result = applyMapping(existing, "col_b", "int", "col_y", "integer");
    expect(result).toHaveLength(2);
    expect(result).toContainEqual({
      sourceColumn: "col_a", sourceType: "string", targetColumn: "col_x", targetType: "varchar",
    });
    expect(result).toContainEqual({
      sourceColumn: "col_b", sourceType: "int", targetColumn: "col_y", targetType: "integer",
    });
  });

  it("replaces existing mapping when source column is already mapped", () => {
    const existing: MappingEntry[] = [
      { sourceColumn: "col_a", sourceType: "string", targetColumn: "col_x", targetType: "varchar" },
      { sourceColumn: "col_b", sourceType: "int", targetColumn: "col_y", targetType: "integer" },
    ];
    // Re-map col_a to a different target
    const result = applyMapping(existing, "col_a", "string", "col_z", "text");
    expect(result).toHaveLength(2);
    expect(result).toContainEqual({
      sourceColumn: "col_a", sourceType: "string", targetColumn: "col_z", targetType: "text",
    });
    expect(result).toContainEqual({
      sourceColumn: "col_b", sourceType: "int", targetColumn: "col_y", targetType: "integer",
    });
    // Old mapping for col_a -> col_x should be gone
    expect(result).not.toContainEqual(
      expect.objectContaining({ sourceColumn: "col_a", targetColumn: "col_x" })
    );
  });

  it("replaces existing mapping when target column is already mapped", () => {
    const existing: MappingEntry[] = [
      { sourceColumn: "col_a", sourceType: "string", targetColumn: "col_x", targetType: "varchar" },
      { sourceColumn: "col_b", sourceType: "int", targetColumn: "col_y", targetType: "integer" },
    ];
    // Map a new source to col_x (already mapped from col_a)
    const result = applyMapping(existing, "col_c", "float", "col_x", "varchar");
    expect(result).toHaveLength(2);
    expect(result).toContainEqual({
      sourceColumn: "col_c", sourceType: "float", targetColumn: "col_x", targetType: "varchar",
    });
    expect(result).toContainEqual({
      sourceColumn: "col_b", sourceType: "int", targetColumn: "col_y", targetType: "integer",
    });
    // Old mapping for col_a -> col_x should be gone
    expect(result).not.toContainEqual(
      expect.objectContaining({ sourceColumn: "col_a" })
    );
  });

  it("replaces both source and target conflicts simultaneously", () => {
    const existing: MappingEntry[] = [
      { sourceColumn: "col_a", sourceType: "string", targetColumn: "col_x", targetType: "varchar" },
      { sourceColumn: "col_b", sourceType: "int", targetColumn: "col_y", targetType: "integer" },
      { sourceColumn: "col_c", sourceType: "float", targetColumn: "col_z", targetType: "text" },
    ];
    // Map col_a (already mapped) to col_y (already mapped from col_b)
    const result = applyMapping(existing, "col_a", "string", "col_y", "integer");
    expect(result).toHaveLength(2);
    expect(result).toContainEqual({
      sourceColumn: "col_a", sourceType: "string", targetColumn: "col_y", targetType: "integer",
    });
    expect(result).toContainEqual({
      sourceColumn: "col_c", sourceType: "float", targetColumn: "col_z", targetType: "text",
    });
  });

  it("does not mutate the original array", () => {
    const existing: MappingEntry[] = [
      { sourceColumn: "col_a", sourceType: "string", targetColumn: "col_x", targetType: "varchar" },
    ];
    const original = [...existing];
    applyMapping(existing, "col_b", "int", "col_y", "integer");
    expect(existing).toEqual(original);
  });
});

describe("removeMapping", () => {
  it("removes a mapping by source column", () => {
    const existing: MappingEntry[] = [
      { sourceColumn: "col_a", sourceType: "string", targetColumn: "col_x", targetType: "varchar" },
      { sourceColumn: "col_b", sourceType: "int", targetColumn: "col_y", targetType: "integer" },
    ];
    const result = removeMapping(existing, "col_a");
    expect(result).toHaveLength(1);
    expect(result).toContainEqual({
      sourceColumn: "col_b", sourceType: "int", targetColumn: "col_y", targetType: "integer",
    });
  });

  it("returns the same mappings when source column is not found", () => {
    const existing: MappingEntry[] = [
      { sourceColumn: "col_a", sourceType: "string", targetColumn: "col_x", targetType: "varchar" },
    ];
    const result = removeMapping(existing, "col_nonexistent");
    expect(result).toEqual(existing);
  });

  it("returns an empty array when removing the only mapping", () => {
    const existing: MappingEntry[] = [
      { sourceColumn: "col_a", sourceType: "string", targetColumn: "col_x", targetType: "varchar" },
    ];
    const result = removeMapping(existing, "col_a");
    expect(result).toHaveLength(0);
  });

  it("does not mutate the original array", () => {
    const existing: MappingEntry[] = [
      { sourceColumn: "col_a", sourceType: "string", targetColumn: "col_x", targetType: "varchar" },
      { sourceColumn: "col_b", sourceType: "int", targetColumn: "col_y", targetType: "integer" },
    ];
    const original = [...existing];
    removeMapping(existing, "col_a");
    expect(existing).toEqual(original);
  });
});

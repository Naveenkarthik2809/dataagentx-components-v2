/**
 * Config-to-Code Engine
 *
 * Pure functions for generating code (SQL/Python) from CanvasNode configurations
 * and parsing code back into node configurations. Supports round-trip:
 * parseCode(generateCode(node, mode).code, mode).config ≈ node.config
 *
 * Requirements: 6.1, 6.2, 6.3, 6.4, 6.5, 6.7
 */

import type {
  CanvasNode,
  TemplateMode,
  CodeGenerationResult,
  CodeParseResult,
  NodeConfig,
} from "./types";
import type { LanguageMap } from "./file-sync-types";
import { generateFromTemplates } from "./code-templates/template-engine";

// ── SQL Code Generation ─────────────────────────────────────────────────────

function generateSourceTableSQL(config: NodeConfig): string {
  const schema = config.schema || "public";
  const table = config.table || "unnamed_table";
  return `SELECT *\nFROM {{ source('${schema}', '${table}') }}`;
}

function generateTransformSQL(config: NodeConfig): string {
  const transformType = config.transformType || "filter";
  // All transforms use source_data as the FROM reference.
  // The pipeline bridge chain replaces source_data with the actual upstream table ref at run time.
  const SRC = "source_data";

  switch (transformType) {
    case "deduplication": {
      const col = (config.transformConfig?.column as string) || "id";
      const strategy = (config.transformConfig?.keepStrategy as string) || "first";
      const orderBy = (config.transformConfig?.orderBy as string) || col;
      return [
        `WITH ranked AS (`,
        `  SELECT *,`,
        `    ROW_NUMBER() OVER (PARTITION BY ${col} ORDER BY ${orderBy} ${strategy === "last" ? "DESC" : "ASC"}) AS _row_num`,
        `  FROM ${SRC}`,
        `)`,
        `SELECT * FROM ranked WHERE _row_num = 1`,
      ].join("\n");
    }
    case "filter": {
      const col = (config.transformConfig?.column as string) || "status";
      const operator = (config.transformConfig?.operator as string) || "eq";
      const value = (config.transformConfig?.value as string) || "active";
      const opMap: Record<string, string> = {
        eq: "=", neq: "!=", gt: ">", lt: "<", gte: ">=", lte: "<=", contains: "LIKE", in: "IN",
      };
      const sqlOp = opMap[operator] || "=";
      const sqlValue =
        operator === "contains" ? `'%${value}%'` :
        operator === "in"       ? `(${value})`   : `'${value}'`;
      return `SELECT *\nFROM ${SRC}\nWHERE ${col} ${sqlOp} ${sqlValue}`;
    }
    case "join": {
      const joinType = (config.transformConfig?.joinType as string) || "inner";
      const leftKey  = (config.transformConfig?.leftKey  as string) || "id";
      const rightKey = (config.transformConfig?.rightKey as string) || "id";
      return [
        `SELECT l.*, r.*`,
        `FROM ${SRC} AS l`,
        `${joinType.toUpperCase()} JOIN source_right AS r`,
        `  ON l.${leftKey} = r.${rightKey}`,
      ].join("\n");
    }
    case "aggregate": {
      const groupBy      = (config.transformConfig?.groupBy as string[]) || ["category"];
      const aggregations = (config.transformConfig?.aggregations as Array<{ column: string; function: string }>) || [
        { column: "amount", function: "SUM" },
      ];
      const aggCols = aggregations
        .map((a) => `${a.function}(${a.column}) AS ${a.function.toLowerCase()}_${a.column}`)
        .join(",\n  ");
      return [
        `SELECT`,
        `  ${groupBy.join(", ")},`,
        `  ${aggCols}`,
        `FROM ${SRC}`,
        `GROUP BY ${groupBy.join(", ")}`,
      ].join("\n");
    }
    case "type-casting": {
      const col    = (config.transformConfig?.column as string) || "value";
      const toType = (config.transformConfig?.toType as string) || "VARCHAR";
      return `SELECT * REPLACE (CAST(${col} AS ${toType}) AS ${col})\nFROM ${SRC}`;
    }
    case "null-handling": {
      const col         = (config.transformConfig?.column as string) || "value";
      const strategy    = (config.transformConfig?.strategy as string) || "static";
      const staticValue = (config.transformConfig?.staticValue as string) || "0";
      if (strategy === "drop") {
        return `SELECT *\nFROM ${SRC}\nWHERE ${col} IS NOT NULL`;
      }
      return `SELECT * REPLACE (COALESCE(${col}, ${staticValue}) AS ${col})\nFROM ${SRC}`;
    }
    case "data-validation": {
      const col  = (config.transformConfig?.column as string) || "email";
      const rule = (config.transformConfig?.rule as string) || "not_null";
      if (rule === "not_null") {
        return `SELECT *\nFROM ${SRC}\nWHERE ${col} IS NOT NULL`;
      }
      if (rule === "unique") {
        return `SELECT *\nFROM ${SRC}\nQUALIFY ROW_NUMBER() OVER (PARTITION BY ${col} ORDER BY 1) = 1`;
      }
      return `SELECT *\nFROM ${SRC}\nWHERE ${col} IS NOT NULL`;
    }
    case "standardization": {
      const col = (config.transformConfig?.column as string) || "name";
      return `SELECT * REPLACE (LOWER(TRIM(${col})) AS ${col})\nFROM ${SRC}`;
    }
    case "pii-masking": {
      // Use SELECT * REPLACE so the masked value replaces the original column in-place
      const col      = (config.transformConfig?.column as string) || "ssn";
      const bare     = col.replace(/"/g, "");
      const qcol     = `"${bare}"`;
      const strategy = (config.transformConfig?.strategy as string) || "full_mask";
      const maskedExpr = strategy === "hash"
        ? `SHA2(${qcol}, 256)`
        : `REPEAT('*', LENGTH(${qcol}))`;
      return `SELECT * REPLACE (${maskedExpr} AS ${qcol})\nFROM ${SRC}`;
    }
    case "custom-expression": {
      const expr = (config.transformConfig as Record<string, unknown>)?.expression as string || "-- write your expression here";
      return `SELECT *, ${expr} AS custom_value\nFROM ${SRC}`;
    }
    default:
      return `SELECT *\nFROM ${SRC}`;
  }
}

function generateModelSQL(config: NodeConfig, label: string): string {
  const modelName = label.toLowerCase().replace(/\s+/g, "_") || "upstream_model";
  const materialization = config.materialization || "table";
  return [
    `-- materialization: ${materialization}`,
    `SELECT *`,
    `FROM {{ ref('${modelName}') }}`,
  ].join("\n");
}

function generateExposureSQL(config: NodeConfig, label: string): string {
  const modelName = label.toLowerCase().replace(/\s+/g, "_") || "model";
  return `SELECT *\nFROM {{ ref('${modelName}') }}`;
}

// ── Python Code Generation ──────────────────────────────────────────────────

function generateSourceTablePython(config: NodeConfig): string {
  const schema = config.schema || "public";
  const table = config.table || "unnamed_table";
  return [
    `def model(dbt, session):`,
    `    df = dbt.source("${schema}", "${table}")`,
    `    return df`,
  ].join("\n");
}

function generateTransformPython(config: NodeConfig): string {
  const transformType = config.transformType || "filter";

  switch (transformType) {
    case "deduplication": {
      const col = (config.transformConfig?.column as string) || "id";
      return [
        `def model(dbt, session):`,
        `    df = dbt.ref("upstream")`,
        `    df = df.drop_duplicates(subset=["${col}"])`,
        `    return df`,
      ].join("\n");
    }
    case "filter": {
      const col = (config.transformConfig?.column as string) || "status";
      const value = (config.transformConfig?.value as string) || "active";
      return [
        `def model(dbt, session):`,
        `    df = dbt.ref("upstream")`,
        `    df = df.filter(df["${col}"] == "${value}")`,
        `    return df`,
      ].join("\n");
    }
    case "join": {
      const leftKey = (config.transformConfig?.leftKey as string) || "id";
      const rightKey = (config.transformConfig?.rightKey as string) || "id";
      const joinType = (config.transformConfig?.joinType as string) || "inner";
      return [
        `def model(dbt, session):`,
        `    left_df = dbt.ref("left_source")`,
        `    right_df = dbt.ref("right_source")`,
        `    df = left_df.join(right_df, left_df["${leftKey}"] == right_df["${rightKey}"], how="${joinType}")`,
        `    return df`,
      ].join("\n");
    }
    case "aggregate": {
      const groupBy = (config.transformConfig?.groupBy as string[]) || ["category"];
      return [
        `def model(dbt, session):`,
        `    df = dbt.ref("upstream")`,
        `    df = df.groupBy(${JSON.stringify(groupBy)}).agg({})`,
        `    return df`,
      ].join("\n");
    }
    default:
      return [
        `def model(dbt, session):`,
        `    df = dbt.ref("upstream")`,
        `    return df`,
      ].join("\n");
  }
}

function generateModelPython(config: NodeConfig, label: string): string {
  const modelName = label.toLowerCase().replace(/\s+/g, "_") || "upstream_model";
  return [
    `def model(dbt, session):`,
    `    df = dbt.ref("${modelName}")`,
    `    return df`,
  ].join("\n");
}

function generateExposurePython(config: NodeConfig, label: string): string {
  const modelName = label.toLowerCase().replace(/\s+/g, "_") || "model";
  return [
    `def model(dbt, session):`,
    `    df = dbt.ref("${modelName}")`,
    `    return df`,
  ].join("\n");
}

// ── YAML Code Generation ────────────────────────────────────────────────────

function generateSourceTableYAML(config: NodeConfig): string {
  const schema = config.schema || "# TODO: specify schema";
  const table = config.table || "# TODO: specify table name";
  return [
    `version: 2`,
    ``,
    `sources:`,
    `  - name: ${schema}`,
    `    schema: ${schema}`,
    `    tables:`,
    `      - name: ${table}`,
    `        description: "Source table from ${schema}.${table}"`,
  ].join("\n");
}

function generateTransformYAML(config: NodeConfig): string {
  const transformType = config.transformType || "filter";

  switch (transformType) {
    case "deduplication": {
      const col = (config.transformConfig?.column as string) || "# TODO: specify column";
      const strategy = (config.transformConfig?.keepStrategy as string) || "first";
      const orderBy = (config.transformConfig?.orderBy as string) || col;
      return [
        `version: 2`,
        ``,
        `models:`,
        `  - name: deduplicated`,
        `    config:`,
        `      materialized: table`,
        `    description: "Deduplication transform"`,
        `    meta:`,
        `      transform_type: deduplication`,
        `      column: ${col}`,
        `      keep_strategy: ${strategy}`,
        `      order_by: ${orderBy}`,
      ].join("\n");
    }
    case "filter": {
      const col = (config.transformConfig?.column as string) || "# TODO: specify column";
      const operator = (config.transformConfig?.operator as string) || "eq";
      const value = (config.transformConfig?.value as string) || "# TODO: specify value";
      return [
        `version: 2`,
        ``,
        `models:`,
        `  - name: filtered`,
        `    config:`,
        `      materialized: table`,
        `    description: "Filter transform"`,
        `    meta:`,
        `      transform_type: filter`,
        `      column: ${col}`,
        `      operator: ${operator}`,
        `      value: "${value}"`,
      ].join("\n");
    }
    case "join": {
      const joinType = (config.transformConfig?.joinType as string) || "inner";
      const leftKey = (config.transformConfig?.leftKey as string) || "# TODO: specify left key";
      const rightKey = (config.transformConfig?.rightKey as string) || "# TODO: specify right key";
      return [
        `version: 2`,
        ``,
        `models:`,
        `  - name: joined`,
        `    config:`,
        `      materialized: table`,
        `    description: "Join transform"`,
        `    meta:`,
        `      transform_type: join`,
        `      join_type: ${joinType}`,
        `      left_key: ${leftKey}`,
        `      right_key: ${rightKey}`,
      ].join("\n");
    }
    case "aggregate": {
      const groupBy = (config.transformConfig?.groupBy as string[]) || ["category"];
      const aggregations = (config.transformConfig?.aggregations as Array<{ column: string; function: string }>) || [
        { column: "amount", function: "SUM" },
      ];
      return [
        `version: 2`,
        ``,
        `models:`,
        `  - name: aggregated`,
        `    config:`,
        `      materialized: table`,
        `    description: "Aggregate transform"`,
        `    meta:`,
        `      transform_type: aggregate`,
        `      group_by:`,
        ...groupBy.map((col) => `        - ${col}`),
        `      aggregations:`,
        ...aggregations.map((a) => `        - column: ${a.column}\n          function: ${a.function}`),
      ].join("\n");
    }
    case "type-casting": {
      const col = (config.transformConfig?.column as string) || "# TODO: specify column";
      const toType = (config.transformConfig?.toType as string) || "VARCHAR";
      return [
        `version: 2`,
        ``,
        `models:`,
        `  - name: type_casted`,
        `    config:`,
        `      materialized: table`,
        `    description: "Type casting transform"`,
        `    meta:`,
        `      transform_type: type-casting`,
        `      column: ${col}`,
        `      to_type: ${toType}`,
      ].join("\n");
    }
    case "null-handling": {
      const col = (config.transformConfig?.column as string) || "# TODO: specify column";
      const strategy = (config.transformConfig?.strategy as string) || "static";
      const staticValue = (config.transformConfig?.staticValue as string) || "0";
      return [
        `version: 2`,
        ``,
        `models:`,
        `  - name: null_handled`,
        `    config:`,
        `      materialized: table`,
        `    description: "Null handling transform"`,
        `    meta:`,
        `      transform_type: null-handling`,
        `      column: ${col}`,
        `      strategy: ${strategy}`,
        `      static_value: "${staticValue}"`,
      ].join("\n");
    }
    case "data-validation": {
      const col = (config.transformConfig?.column as string) || "# TODO: specify column";
      const rule = (config.transformConfig?.rule as string) || "not_null";
      return [
        `version: 2`,
        ``,
        `models:`,
        `  - name: validated`,
        `    config:`,
        `      materialized: table`,
        `    description: "Data validation transform"`,
        `    meta:`,
        `      transform_type: data-validation`,
        `      column: ${col}`,
        `      rule: ${rule}`,
      ].join("\n");
    }
    case "standardization": {
      const col = (config.transformConfig?.column as string) || "# TODO: specify column";
      return [
        `version: 2`,
        ``,
        `models:`,
        `  - name: standardized`,
        `    config:`,
        `      materialized: table`,
        `    description: "Standardization transform"`,
        `    meta:`,
        `      transform_type: standardization`,
        `      column: ${col}`,
      ].join("\n");
    }
    case "pii-masking": {
      const col = (config.transformConfig?.column as string) || "# TODO: specify column";
      const strategy = (config.transformConfig?.strategy as string) || "full_mask";
      return [
        `version: 2`,
        ``,
        `models:`,
        `  - name: pii_masked`,
        `    config:`,
        `      materialized: table`,
        `    description: "PII masking transform"`,
        `    meta:`,
        `      transform_type: pii-masking`,
        `      column: ${col}`,
        `      strategy: ${strategy}`,
      ].join("\n");
    }
    case "custom-expression": {
      return [
        `version: 2`,
        ``,
        `models:`,
        `  - name: custom_transform`,
        `    config:`,
        `      materialized: table`,
        `    description: "Custom expression transform"`,
        `    meta:`,
        `      transform_type: custom-expression`,
        `      # TODO: define custom expression`,
      ].join("\n");
    }
    default:
      return [
        `version: 2`,
        ``,
        `models:`,
        `  - name: transform`,
        `    config:`,
        `      materialized: table`,
        `    description: "Transform"`,
        `    meta:`,
        `      transform_type: ${transformType}`,
      ].join("\n");
  }
}

function generateModelYAML(config: NodeConfig, label: string): string {
  const modelName = label.toLowerCase().replace(/\s+/g, "_") || "unnamed_model";
  const materialization = config.materialization || "table";
  const columns = config.columns || [];

  const lines = [
    `version: 2`,
    ``,
    `models:`,
    `  - name: ${modelName}`,
    `    config:`,
    `      materialized: ${materialization}`,
    `    description: "Model ${modelName}"`,
  ];

  if (columns.length > 0) {
    lines.push(`    columns:`);
    for (const col of columns) {
      lines.push(`      - name: ${col.name}`);
      lines.push(`        description: "${col.description || ""}"`);
      if (!col.nullable) {
        lines.push(`        tests:`);
        lines.push(`          - not_null`);
      }
    }
  } else {
    lines.push(`    # TODO: define columns`);
  }

  return lines.join("\n");
}

function generateExposureYAML(config: NodeConfig, label: string): string {
  const name = label.toLowerCase().replace(/\s+/g, "_") || "unnamed_exposure";
  const description = config.description || "# TODO: add description";

  return [
    `version: 2`,
    ``,
    `exposures:`,
    `  - name: ${name}`,
    `    type: dashboard`,
    `    description: "${description}"`,
    `    depends_on:`,
    `      - ref('upstream')`,
    `    owner:`,
    `      name: "# TODO: specify owner"`,
    `      email: "# TODO: specify email"`,
  ].join("\n");
}

// ── JSON Code Generation ────────────────────────────────────────────────────

function generateSourceTableJSON(config: NodeConfig): string {
  const schema = config.schema || null;
  const table = config.table || null;

  const obj = {
    source: {
      schema: schema || "TODO: specify schema",
      table: table || "TODO: specify table name",
      description: `Source table from ${schema || "unknown"}.${table || "unknown"}`,
    },
  };

  return JSON.stringify(obj, null, 2);
}

function generateTransformJSON(config: NodeConfig): string {
  const transformType = config.transformType || "filter";

  switch (transformType) {
    case "deduplication": {
      const col = (config.transformConfig?.column as string) || null;
      const strategy = (config.transformConfig?.keepStrategy as string) || "first";
      const orderBy = (config.transformConfig?.orderBy as string) || col;
      return JSON.stringify({
        transform: {
          type: "deduplication",
          config: {
            column: col || "TODO: specify column",
            keep_strategy: strategy,
            order_by: orderBy || "TODO: specify order column",
          },
        },
      }, null, 2);
    }
    case "filter": {
      const col = (config.transformConfig?.column as string) || null;
      const operator = (config.transformConfig?.operator as string) || "eq";
      const value = (config.transformConfig?.value as string) || null;
      return JSON.stringify({
        transform: {
          type: "filter",
          config: {
            column: col || "TODO: specify column",
            operator,
            value: value || "TODO: specify value",
          },
        },
      }, null, 2);
    }
    case "join": {
      const joinType = (config.transformConfig?.joinType as string) || "inner";
      const leftKey = (config.transformConfig?.leftKey as string) || null;
      const rightKey = (config.transformConfig?.rightKey as string) || null;
      return JSON.stringify({
        transform: {
          type: "join",
          config: {
            join_type: joinType,
            left_key: leftKey || "TODO: specify left key",
            right_key: rightKey || "TODO: specify right key",
          },
        },
      }, null, 2);
    }
    case "aggregate": {
      const groupBy = (config.transformConfig?.groupBy as string[]) || ["category"];
      const aggregations = (config.transformConfig?.aggregations as Array<{ column: string; function: string }>) || [
        { column: "amount", function: "SUM" },
      ];
      return JSON.stringify({
        transform: {
          type: "aggregate",
          config: {
            group_by: groupBy,
            aggregations: aggregations.map((a) => ({
              column: a.column,
              function: a.function,
            })),
          },
        },
      }, null, 2);
    }
    case "type-casting": {
      const col = (config.transformConfig?.column as string) || null;
      const toType = (config.transformConfig?.toType as string) || "VARCHAR";
      return JSON.stringify({
        transform: {
          type: "type-casting",
          config: {
            column: col || "TODO: specify column",
            to_type: toType,
          },
        },
      }, null, 2);
    }
    case "null-handling": {
      const col = (config.transformConfig?.column as string) || null;
      const strategy = (config.transformConfig?.strategy as string) || "static";
      const staticValue = (config.transformConfig?.staticValue as string) || "0";
      return JSON.stringify({
        transform: {
          type: "null-handling",
          config: {
            column: col || "TODO: specify column",
            strategy,
            static_value: staticValue,
          },
        },
      }, null, 2);
    }
    case "data-validation": {
      const col = (config.transformConfig?.column as string) || null;
      const rule = (config.transformConfig?.rule as string) || "not_null";
      return JSON.stringify({
        transform: {
          type: "data-validation",
          config: {
            column: col || "TODO: specify column",
            rule,
          },
        },
      }, null, 2);
    }
    case "standardization": {
      const col = (config.transformConfig?.column as string) || null;
      return JSON.stringify({
        transform: {
          type: "standardization",
          config: {
            column: col || "TODO: specify column",
          },
        },
      }, null, 2);
    }
    case "pii-masking": {
      const col = (config.transformConfig?.column as string) || null;
      const strategy = (config.transformConfig?.strategy as string) || "full_mask";
      return JSON.stringify({
        transform: {
          type: "pii-masking",
          config: {
            column: col || "TODO: specify column",
            strategy,
          },
        },
      }, null, 2);
    }
    case "custom-expression": {
      return JSON.stringify({
        transform: {
          type: "custom-expression",
          config: {
            expression: "TODO: define custom expression",
          },
        },
      }, null, 2);
    }
    default:
      return JSON.stringify({
        transform: {
          type: transformType,
          config: {},
        },
      }, null, 2);
  }
}

function generateModelJSON(config: NodeConfig, label: string): string {
  const modelName = label.toLowerCase().replace(/\s+/g, "_") || "unnamed_model";
  const materialization = config.materialization || "table";
  const columns = config.columns || [];

  const obj: Record<string, unknown> = {
    model: {
      name: modelName,
      materialization,
      description: `Model ${modelName}`,
      columns: columns.length > 0
        ? columns.map((col) => ({
            name: col.name,
            type: col.type,
            nullable: col.nullable,
            description: col.description || "",
          }))
        : "TODO: define columns",
    },
  };

  return JSON.stringify(obj, null, 2);
}

function generateExposureJSON(config: NodeConfig, label: string): string {
  const name = label.toLowerCase().replace(/\s+/g, "_") || "unnamed_exposure";
  const description = config.description || "TODO: add description";

  const obj = {
    exposure: {
      name,
      type: "dashboard",
      description,
      depends_on: ["ref('upstream')"],
      owner: {
        name: "TODO: specify owner",
        email: "TODO: specify email",
      },
    },
  };

  return JSON.stringify(obj, null, 2);
}

// ── SnowSQL Code Generation ─────────────────────────────────────────────────

function generateSourceTableSnowSQL(config: NodeConfig): string {
  const schema = config.schema || "public";
  const table = config.table || "unnamed_table";
  return [
    `-- Snowflake SQL (SnowSQL)`,
    `-- Note: This syntax requires Snowflake runtime`,
    `SELECT *`,
    `FROM {{ source('${schema}', '${table}') }}`,
  ].join("\n");
}

function generateTransformSnowSQL(config: NodeConfig): string {
  const transformType = config.transformType || "filter";

  switch (transformType) {
    case "deduplication": {
      const col = (config.transformConfig?.column as string) || "id";
      const orderBy = (config.transformConfig?.orderBy as string) || col;
      const strategy = (config.transformConfig?.keepStrategy as string) || "first";
      return [
        `-- Snowflake SQL (SnowSQL)`,
        `-- Note: This syntax requires Snowflake runtime`,
        `SELECT *`,
        `FROM {{ ref('upstream') }}`,
        `QUALIFY ROW_NUMBER() OVER (PARTITION BY ${col} ORDER BY ${orderBy} ${strategy === "last" ? "DESC" : "ASC"}) = 1`,
      ].join("\n");
    }
    case "filter": {
      const col = (config.transformConfig?.column as string) || "status";
      const operator = (config.transformConfig?.operator as string) || "eq";
      const value = (config.transformConfig?.value as string) || "active";
      const opMap: Record<string, string> = {
        eq: "=",
        neq: "!=",
        gt: ">",
        lt: "<",
        gte: ">=",
        lte: "<=",
        contains: "LIKE",
        in: "IN",
      };
      const sqlOp = opMap[operator] || "=";
      const sqlValue =
        operator === "contains"
          ? `'%${value}%'`
          : operator === "in"
            ? `(${value})`
            : `'${value}'`;
      return [
        `-- Snowflake SQL (SnowSQL)`,
        `-- Note: This syntax requires Snowflake runtime`,
        `SELECT *`,
        `FROM {{ ref('upstream') }}`,
        `WHERE ${col} ${sqlOp} ${sqlValue}`,
      ].join("\n");
    }
    case "join": {
      const joinType = (config.transformConfig?.joinType as string) || "inner";
      const leftKey = (config.transformConfig?.leftKey as string) || "id";
      const rightKey = (config.transformConfig?.rightKey as string) || "id";
      return [
        `-- Snowflake SQL (SnowSQL)`,
        `-- Note: This syntax requires Snowflake runtime`,
        `SELECT *`,
        `FROM {{ ref('left_source') }}`,
        `${joinType.toUpperCase()} JOIN {{ ref('right_source') }}`,
        `  ON left_source.${leftKey} = right_source.${rightKey}`,
      ].join("\n");
    }
    case "aggregate": {
      const groupBy = (config.transformConfig?.groupBy as string[]) || ["category"];
      const aggregations = (config.transformConfig?.aggregations as Array<{ column: string; function: string }>) || [
        { column: "amount", function: "SUM" },
      ];
      const aggCols = aggregations
        .map((a) => `${a.function}(${a.column}) AS ${a.function.toLowerCase()}_${a.column}`)
        .join(",\n  ");
      return [
        `-- Snowflake SQL (SnowSQL)`,
        `-- Note: This syntax requires Snowflake runtime`,
        `SELECT`,
        `  ${groupBy.join(", ")},`,
        `  ${aggCols}`,
        `FROM {{ ref('upstream') }}`,
        `GROUP BY ${groupBy.join(", ")}`,
      ].join("\n");
    }
    case "type-casting": {
      const col = (config.transformConfig?.column as string) || "value";
      const toType = (config.transformConfig?.toType as string) || "VARCHAR";
      return [
        `-- Snowflake SQL (SnowSQL)`,
        `-- Note: This syntax requires Snowflake runtime`,
        `SELECT *,`,
        `  TRY_CAST(${col} AS ${toType}) AS ${col}_casted`,
        `FROM {{ ref('upstream') }}`,
      ].join("\n");
    }
    case "null-handling": {
      const col = (config.transformConfig?.column as string) || "value";
      const strategy = (config.transformConfig?.strategy as string) || "static";
      const staticValue = (config.transformConfig?.staticValue as string) || "0";
      if (strategy === "drop") {
        return [
          `-- Snowflake SQL (SnowSQL)`,
          `-- Note: This syntax requires Snowflake runtime`,
          `SELECT *`,
          `FROM {{ ref('upstream') }}`,
          `WHERE ${col} IS NOT NULL`,
        ].join("\n");
      }
      return [
        `-- Snowflake SQL (SnowSQL)`,
        `-- Note: This syntax requires Snowflake runtime`,
        `SELECT *,`,
        `  IFF(${col} IS NULL, ${staticValue}, ${col}) AS ${col}_filled`,
        `FROM {{ ref('upstream') }}`,
      ].join("\n");
    }
    case "data-validation": {
      const col = (config.transformConfig?.column as string) || "email";
      const rule = (config.transformConfig?.rule as string) || "not_null";
      if (rule === "not_null") {
        return [
          `-- Snowflake SQL (SnowSQL)`,
          `-- Note: This syntax requires Snowflake runtime`,
          `SELECT *`,
          `FROM {{ ref('upstream') }}`,
          `WHERE ${col} IS NOT NULL`,
        ].join("\n");
      }
      if (rule === "unique") {
        return [
          `-- Snowflake SQL (SnowSQL)`,
          `-- Note: This syntax requires Snowflake runtime`,
          `SELECT *`,
          `FROM {{ ref('upstream') }}`,
          `QUALIFY ROW_NUMBER() OVER (PARTITION BY ${col} ORDER BY 1) = 1`,
        ].join("\n");
      }
      return [
        `-- Snowflake SQL (SnowSQL)`,
        `-- Note: This syntax requires Snowflake runtime`,
        `SELECT *`,
        `FROM {{ ref('upstream') }}`,
        `WHERE ${col} IS NOT NULL`,
      ].join("\n");
    }
    case "standardization": {
      const col = (config.transformConfig?.column as string) || "name";
      return [
        `-- Snowflake SQL (SnowSQL)`,
        `-- Note: This syntax requires Snowflake runtime`,
        `SELECT *,`,
        `  LOWER(TRIM(${col})) AS ${col}_standardized`,
        `FROM {{ ref('upstream') }}`,
      ].join("\n");
    }
    case "pii-masking": {
      const col = (config.transformConfig?.column as string) || "ssn";
      const strategy = (config.transformConfig?.strategy as string) || "full_mask";
      if (strategy === "hash") {
        return [
          `-- Snowflake SQL (SnowSQL)`,
          `-- Note: This syntax requires Snowflake runtime`,
          `SELECT *,`,
          `  SHA2(${col}, 256) AS ${col}_masked`,
          `FROM {{ ref('upstream') }}`,
        ].join("\n");
      }
      return [
        `-- Snowflake SQL (SnowSQL)`,
        `-- Note: This syntax requires Snowflake runtime`,
        `SELECT *,`,
        `  REPEAT('*', LENGTH(${col})) AS ${col}_masked`,
        `FROM {{ ref('upstream') }}`,
      ].join("\n");
    }
    case "custom-expression": {
      return [
        `-- Snowflake SQL (SnowSQL)`,
        `-- Note: This syntax requires Snowflake runtime`,
        `SELECT *`,
        `FROM {{ ref('upstream') }}`,
      ].join("\n");
    }
    default:
      return [
        `-- Snowflake SQL (SnowSQL)`,
        `-- Note: This syntax requires Snowflake runtime`,
        `SELECT *`,
        `FROM {{ ref('upstream') }}`,
      ].join("\n");
  }
}

function generateModelSnowSQL(config: NodeConfig, label: string): string {
  const modelName = label.toLowerCase().replace(/\s+/g, "_") || "upstream_model";
  const materialization = config.materialization || "table";
  return [
    `-- Snowflake SQL (SnowSQL)`,
    `-- Note: This syntax requires Snowflake runtime`,
    `-- materialization: ${materialization}`,
    `SELECT *`,
    `FROM {{ ref('${modelName}') }}`,
  ].join("\n");
}

function generateExposureSnowSQL(config: NodeConfig, label: string): string {
  const modelName = label.toLowerCase().replace(/\s+/g, "_") || "model";
  return [
    `-- Snowflake SQL (SnowSQL)`,
    `-- Note: This syntax requires Snowflake runtime`,
    `SELECT *`,
    `FROM {{ ref('${modelName}') }}`,
  ].join("\n");
}

// ── Additional Node Type Generators (delegate to template engine) ────────────

function generateDdlSQL(config: NodeConfig, label: string): string {
  const node = { type: "ddl" as const, config, label, id: "", position: { x: 0, y: 0 }, width: 0, height: 0, selected: false } as CanvasNode;
  return generateFromTemplates(node).sql;
}
function generateDdlPython(config: NodeConfig, label: string): string {
  const node = { type: "ddl" as const, config, label, id: "", position: { x: 0, y: 0 }, width: 0, height: 0, selected: false } as CanvasNode;
  return generateFromTemplates(node).python;
}
function generateDdlYAML(config: NodeConfig, label: string): string {
  const node = { type: "ddl" as const, config, label, id: "", position: { x: 0, y: 0 }, width: 0, height: 0, selected: false } as CanvasNode;
  return generateFromTemplates(node).yaml;
}
function generateDdlJSON(config: NodeConfig, label: string): string {
  const node = { type: "ddl" as const, config, label, id: "", position: { x: 0, y: 0 }, width: 0, height: 0, selected: false } as CanvasNode;
  return generateFromTemplates(node).json;
}
function generateDdlSnowSQL(config: NodeConfig, label: string): string {
  const node = { type: "ddl" as const, config, label, id: "", position: { x: 0, y: 0 }, width: 0, height: 0, selected: false } as CanvasNode;
  return generateFromTemplates(node).snowsql;
}

function generateTransactionSQL(config: NodeConfig, label: string): string {
  const node = { type: "transaction" as const, config, label, id: "", position: { x: 0, y: 0 }, width: 0, height: 0, selected: false } as CanvasNode;
  return generateFromTemplates(node).sql;
}
function generateTransactionPython(config: NodeConfig, label: string): string {
  const node = { type: "transaction" as const, config, label, id: "", position: { x: 0, y: 0 }, width: 0, height: 0, selected: false } as CanvasNode;
  return generateFromTemplates(node).python;
}
function generateTransactionYAML(config: NodeConfig, label: string): string {
  const node = { type: "transaction" as const, config, label, id: "", position: { x: 0, y: 0 }, width: 0, height: 0, selected: false } as CanvasNode;
  return generateFromTemplates(node).yaml;
}
function generateTransactionJSON(config: NodeConfig, label: string): string {
  const node = { type: "transaction" as const, config, label, id: "", position: { x: 0, y: 0 }, width: 0, height: 0, selected: false } as CanvasNode;
  return generateFromTemplates(node).json;
}
function generateTransactionSnowSQL(config: NodeConfig, label: string): string {
  const node = { type: "transaction" as const, config, label, id: "", position: { x: 0, y: 0 }, width: 0, height: 0, selected: false } as CanvasNode;
  return generateFromTemplates(node).snowsql;
}

function _makeNode(type: string, config: NodeConfig, label: string): CanvasNode {
  return { type, config, label, id: "", position: { x: 0, y: 0 }, width: 0, height: 0, selected: false } as CanvasNode;
}

function generateJoinNodeSQL(config: NodeConfig, label: string): string { return generateFromTemplates(_makeNode("join", config, label)).sql; }
function generateJoinNodePython(config: NodeConfig, label: string): string { return generateFromTemplates(_makeNode("join", config, label)).python; }
function generateJoinNodeYAML(config: NodeConfig, label: string): string { return generateFromTemplates(_makeNode("join", config, label)).yaml; }
function generateJoinNodeJSON(config: NodeConfig, label: string): string { return generateFromTemplates(_makeNode("join", config, label)).json; }
function generateJoinNodeSnowSQL(config: NodeConfig, label: string): string { return generateFromTemplates(_makeNode("join", config, label)).snowsql; }

function generateMergeNodeSQL(config: NodeConfig, label: string): string { return generateFromTemplates(_makeNode("merge", config, label)).sql; }
function generateMergeNodePython(config: NodeConfig, label: string): string { return generateFromTemplates(_makeNode("merge", config, label)).python; }
function generateMergeNodeYAML(config: NodeConfig, label: string): string { return generateFromTemplates(_makeNode("merge", config, label)).yaml; }
function generateMergeNodeJSON(config: NodeConfig, label: string): string { return generateFromTemplates(_makeNode("merge", config, label)).json; }
function generateMergeNodeSnowSQL(config: NodeConfig, label: string): string { return generateFromTemplates(_makeNode("merge", config, label)).snowsql; }

function generateFilterNodeSQL(config: NodeConfig, label: string): string { return generateFromTemplates(_makeNode("filter", config, label)).sql; }
function generateFilterNodePython(config: NodeConfig, label: string): string { return generateFromTemplates(_makeNode("filter", config, label)).python; }
function generateFilterNodeYAML(config: NodeConfig, label: string): string { return generateFromTemplates(_makeNode("filter", config, label)).yaml; }
function generateFilterNodeJSON(config: NodeConfig, label: string): string { return generateFromTemplates(_makeNode("filter", config, label)).json; }
function generateFilterNodeSnowSQL(config: NodeConfig, label: string): string { return generateFromTemplates(_makeNode("filter", config, label)).snowsql; }

function generateAggregateNodeSQL(config: NodeConfig, label: string): string { return generateFromTemplates(_makeNode("aggregate", config, label)).sql; }
function generateAggregateNodePython(config: NodeConfig, label: string): string { return generateFromTemplates(_makeNode("aggregate", config, label)).python; }
function generateAggregateNodeYAML(config: NodeConfig, label: string): string { return generateFromTemplates(_makeNode("aggregate", config, label)).yaml; }
function generateAggregateNodeJSON(config: NodeConfig, label: string): string { return generateFromTemplates(_makeNode("aggregate", config, label)).json; }
function generateAggregateNodeSnowSQL(config: NodeConfig, label: string): string { return generateFromTemplates(_makeNode("aggregate", config, label)).snowsql; }

function generateLogicNodeSQL(config: NodeConfig, label: string): string { return generateFromTemplates(_makeNode("logic", config, label)).sql; }
function generateLogicNodePython(config: NodeConfig, label: string): string { return generateFromTemplates(_makeNode("logic", config, label)).python; }
function generateLogicNodeYAML(config: NodeConfig, label: string): string { return generateFromTemplates(_makeNode("logic", config, label)).yaml; }
function generateLogicNodeJSON(config: NodeConfig, label: string): string { return generateFromTemplates(_makeNode("logic", config, label)).json; }
function generateLogicNodeSnowSQL(config: NodeConfig, label: string): string { return generateFromTemplates(_makeNode("logic", config, label)).snowsql; }

function generateRulesNodeSQL(config: NodeConfig, label: string): string { return generateFromTemplates(_makeNode("rules", config, label)).sql; }
function generateRulesNodePython(config: NodeConfig, label: string): string { return generateFromTemplates(_makeNode("rules", config, label)).python; }
function generateRulesNodeYAML(config: NodeConfig, label: string): string { return generateFromTemplates(_makeNode("rules", config, label)).yaml; }
function generateRulesNodeJSON(config: NodeConfig, label: string): string { return generateFromTemplates(_makeNode("rules", config, label)).json; }
function generateRulesNodeSnowSQL(config: NodeConfig, label: string): string { return generateFromTemplates(_makeNode("rules", config, label)).snowsql; }

function generateImportNodeSQL(config: NodeConfig, label: string): string { return generateFromTemplates(_makeNode("import", config, label)).sql; }
function generateImportNodePython(config: NodeConfig, label: string): string { return generateFromTemplates(_makeNode("import", config, label)).python; }
function generateImportNodeYAML(config: NodeConfig, label: string): string { return generateFromTemplates(_makeNode("import", config, label)).yaml; }
function generateImportNodeJSON(config: NodeConfig, label: string): string { return generateFromTemplates(_makeNode("import", config, label)).json; }
function generateImportNodeSnowSQL(config: NodeConfig, label: string): string { return generateFromTemplates(_makeNode("import", config, label)).snowsql; }

function generateDestinationNodeSQL(config: NodeConfig, label: string): string { return generateFromTemplates(_makeNode("destination", config, label)).sql; }
function generateDestinationNodePython(config: NodeConfig, label: string): string { return generateFromTemplates(_makeNode("destination", config, label)).python; }
function generateDestinationNodeYAML(config: NodeConfig, label: string): string { return generateFromTemplates(_makeNode("destination", config, label)).yaml; }
function generateDestinationNodeJSON(config: NodeConfig, label: string): string { return generateFromTemplates(_makeNode("destination", config, label)).json; }
function generateDestinationNodeSnowSQL(config: NodeConfig, label: string): string { return generateFromTemplates(_makeNode("destination", config, label)).snowsql; }

function generateCustomNodeSQL(config: NodeConfig, label: string): string { return generateFromTemplates(_makeNode("custom", config, label)).sql; }
function generateCustomNodePython(config: NodeConfig, label: string): string { return generateFromTemplates(_makeNode("custom", config, label)).python; }
function generateCustomNodeYAML(config: NodeConfig, label: string): string { return generateFromTemplates(_makeNode("custom", config, label)).yaml; }
function generateCustomNodeJSON(config: NodeConfig, label: string): string { return generateFromTemplates(_makeNode("custom", config, label)).json; }
function generateCustomNodeSnowSQL(config: NodeConfig, label: string): string { return generateFromTemplates(_makeNode("custom", config, label)).snowsql; }

function generateVirtualObjectNodeSQL(config: NodeConfig, label: string): string { return generateFromTemplates(_makeNode("virtual-object", config, label)).sql; }
function generateVirtualObjectNodePython(config: NodeConfig, label: string): string { return generateFromTemplates(_makeNode("virtual-object", config, label)).python; }
function generateVirtualObjectNodeYAML(config: NodeConfig, label: string): string { return generateFromTemplates(_makeNode("virtual-object", config, label)).yaml; }
function generateVirtualObjectNodeJSON(config: NodeConfig, label: string): string { return generateFromTemplates(_makeNode("virtual-object", config, label)).json; }
function generateVirtualObjectNodeSnowSQL(config: NodeConfig, label: string): string { return generateFromTemplates(_makeNode("virtual-object", config, label)).snowsql; }

function generateTestNodeSQL(config: NodeConfig, label: string): string { return generateFromTemplates(_makeNode("test", config, label)).sql; }
function generateTestNodePython(config: NodeConfig, label: string): string { return generateFromTemplates(_makeNode("test", config, label)).python; }
function generateTestNodeYAML(config: NodeConfig, label: string): string { return generateFromTemplates(_makeNode("test", config, label)).yaml; }
function generateTestNodeJSON(config: NodeConfig, label: string): string { return generateFromTemplates(_makeNode("test", config, label)).json; }
function generateTestNodeSnowSQL(config: NodeConfig, label: string): string { return generateFromTemplates(_makeNode("test", config, label)).snowsql; }

function generateSnapshotNodeSQL(config: NodeConfig, label: string): string { return generateFromTemplates(_makeNode("snapshot", config, label)).sql; }
function generateSnapshotNodePython(config: NodeConfig, label: string): string { return generateFromTemplates(_makeNode("snapshot", config, label)).python; }
function generateSnapshotNodeYAML(config: NodeConfig, label: string): string { return generateFromTemplates(_makeNode("snapshot", config, label)).yaml; }
function generateSnapshotNodeJSON(config: NodeConfig, label: string): string { return generateFromTemplates(_makeNode("snapshot", config, label)).json; }
function generateSnapshotNodeSnowSQL(config: NodeConfig, label: string): string { return generateFromTemplates(_makeNode("snapshot", config, label)).snowsql; }

function generateSemanticModelNodeSQL(config: NodeConfig, label: string): string { return generateFromTemplates(_makeNode("semantic-model", config, label)).sql; }
function generateSemanticModelNodePython(config: NodeConfig, label: string): string { return generateFromTemplates(_makeNode("semantic-model", config, label)).python; }
function generateSemanticModelNodeYAML(config: NodeConfig, label: string): string { return generateFromTemplates(_makeNode("semantic-model", config, label)).yaml; }
function generateSemanticModelNodeJSON(config: NodeConfig, label: string): string { return generateFromTemplates(_makeNode("semantic-model", config, label)).json; }
function generateSemanticModelNodeSnowSQL(config: NodeConfig, label: string): string { return generateFromTemplates(_makeNode("semantic-model", config, label)).snowsql; }

function generateDomainModelNodeSQL(config: NodeConfig, label: string): string { return generateFromTemplates(_makeNode("domain-model", config, label)).sql; }
function generateDomainModelNodePython(config: NodeConfig, label: string): string { return generateFromTemplates(_makeNode("domain-model", config, label)).python; }
function generateDomainModelNodeYAML(config: NodeConfig, label: string): string { return generateFromTemplates(_makeNode("domain-model", config, label)).yaml; }
function generateDomainModelNodeJSON(config: NodeConfig, label: string): string { return generateFromTemplates(_makeNode("domain-model", config, label)).json; }
function generateDomainModelNodeSnowSQL(config: NodeConfig, label: string): string { return generateFromTemplates(_makeNode("domain-model", config, label)).snowsql; }

function generateTransformPipelineNodeSQL(config: NodeConfig, label: string): string { return generateFromTemplates(_makeNode("transform-pipeline", config, label)).sql; }
function generateTransformPipelineNodePython(config: NodeConfig, label: string): string { return generateFromTemplates(_makeNode("transform-pipeline", config, label)).python; }
function generateTransformPipelineNodeYAML(config: NodeConfig, label: string): string { return generateFromTemplates(_makeNode("transform-pipeline", config, label)).yaml; }
function generateTransformPipelineNodeJSON(config: NodeConfig, label: string): string { return generateFromTemplates(_makeNode("transform-pipeline", config, label)).json; }
function generateTransformPipelineNodeSnowSQL(config: NodeConfig, label: string): string { return generateFromTemplates(_makeNode("transform-pipeline", config, label)).snowsql; }

// ── File Name Generation ────────────────────────────────────────────────────

function generateFileName(node: CanvasNode, mode: TemplateMode): string {
  const baseName = node.label.toLowerCase().replace(/\s+/g, "_").replace(/[^a-z0-9_]/g, "");
  const ext = mode === "python" ? ".py" : ".sql";
  const prefix =
    node.type === "source-table"
      ? "src_"
      : node.type === "transform"
        ? "stg_"
        : node.type === "model"
          ? "mart_"
          : node.type === "exposure"
            ? "exp_"
            : "";
  return `${prefix}${baseName}${ext}`;
}

// ── Public API ──────────────────────────────────────────────────────────────

/**
 * Generate SQL code from a CanvasNode, routing to the correct generator based on node.type.
 */
export function generateSQL(node: CanvasNode): string {
  const { type, config, label } = node;
  switch (type) {
    case "source":
    case "source-table":
      return generateSourceTableSQL(config);
    case "transform":
      return generateTransformSQL(config);
    case "model":
      return generateModelSQL(config, label);
    case "exposure":
      return generateExposureSQL(config, label);
    case "ddl":
      return generateDdlSQL(config, label);
    case "transaction":
      return generateTransactionSQL(config, label);
    case "join":
      return generateJoinNodeSQL(config, label);
    case "merge":
      return generateMergeNodeSQL(config, label);
    case "filter":
      return generateFilterNodeSQL(config, label);
    case "aggregate":
      return generateAggregateNodeSQL(config, label);
    case "logic":
      return generateLogicNodeSQL(config, label);
    case "rules":
      return generateRulesNodeSQL(config, label);
    case "import":
      return generateImportNodeSQL(config, label);
    case "destination":
      return generateDestinationNodeSQL(config, label);
    case "custom":
      return generateCustomNodeSQL(config, label);
    case "virtual-object":
      return generateVirtualObjectNodeSQL(config, label);
    case "test":
      return generateTestNodeSQL(config, label);
    case "snapshot":
      return generateSnapshotNodeSQL(config, label);
    case "semantic-model":
      return generateSemanticModelNodeSQL(config, label);
    case "domain-model":
      return generateDomainModelNodeSQL(config, label);
    case "transform-pipeline":
      return generateTransformPipelineNodeSQL(config, label);
    default:
      return `-- Node: ${label}\n-- Type: ${type}\nSELECT 1`;
  }
}

/**
 * Generate Python code from a CanvasNode, routing to the correct generator based on node.type.
 */
export function generatePython(node: CanvasNode): string {
  const { type, config, label } = node;
  switch (type) {
    case "source":
    case "source-table":
      return generateSourceTablePython(config);
    case "transform":
      return generateTransformPython(config);
    case "model":
      return generateModelPython(config, label);
    case "exposure":
      return generateExposurePython(config, label);
    case "ddl":
      return generateDdlPython(config, label);
    case "transaction":
      return generateTransactionPython(config, label);
    case "join":
      return generateJoinNodePython(config, label);
    case "merge":
      return generateMergeNodePython(config, label);
    case "filter":
      return generateFilterNodePython(config, label);
    case "aggregate":
      return generateAggregateNodePython(config, label);
    case "logic":
      return generateLogicNodePython(config, label);
    case "rules":
      return generateRulesNodePython(config, label);
    case "import":
      return generateImportNodePython(config, label);
    case "destination":
      return generateDestinationNodePython(config, label);
    case "custom":
      return generateCustomNodePython(config, label);
    case "virtual-object":
      return generateVirtualObjectNodePython(config, label);
    case "test":
      return generateTestNodePython(config, label);
    case "snapshot":
      return generateSnapshotNodePython(config, label);
    case "semantic-model":
      return generateSemanticModelNodePython(config, label);
    case "domain-model":
      return generateDomainModelNodePython(config, label);
    case "transform-pipeline":
      return generateTransformPipelineNodePython(config, label);
    default:
      return `# Node: ${label}\n# Type: ${type}\npass`;
  }
}

/**
 * Generate YAML code from a CanvasNode, routing to the correct generator based on node.type.
 */
export function generateYAML(node: CanvasNode): string {
  const { type, config, label } = node;
  switch (type) {
    case "source":
    case "source-table":
      return generateSourceTableYAML(config);
    case "transform":
      return generateTransformYAML(config);
    case "model":
      return generateModelYAML(config, label);
    case "exposure":
      return generateExposureYAML(config, label);
    case "ddl":
      return generateDdlYAML(config, label);
    case "transaction":
      return generateTransactionYAML(config, label);
    case "join":
      return generateJoinNodeYAML(config, label);
    case "merge":
      return generateMergeNodeYAML(config, label);
    case "filter":
      return generateFilterNodeYAML(config, label);
    case "aggregate":
      return generateAggregateNodeYAML(config, label);
    case "logic":
      return generateLogicNodeYAML(config, label);
    case "rules":
      return generateRulesNodeYAML(config, label);
    case "import":
      return generateImportNodeYAML(config, label);
    case "destination":
      return generateDestinationNodeYAML(config, label);
    case "custom":
      return generateCustomNodeYAML(config, label);
    case "virtual-object":
      return generateVirtualObjectNodeYAML(config, label);
    case "test":
      return generateTestNodeYAML(config, label);
    case "snapshot":
      return generateSnapshotNodeYAML(config, label);
    case "semantic-model":
      return generateSemanticModelNodeYAML(config, label);
    case "domain-model":
      return generateDomainModelNodeYAML(config, label);
    case "transform-pipeline":
      return generateTransformPipelineNodeYAML(config, label);
    default:
      return `# Node: ${label}\n# Type: ${type}`;
  }
}

/**
 * Generate JSON code from a CanvasNode, routing to the correct generator based on node.type.
 */
export function generateJSON(node: CanvasNode): string {
  const { type, config, label } = node;
  switch (type) {
    case "source":
    case "source-table":
      return generateSourceTableJSON(config);
    case "transform":
      return generateTransformJSON(config);
    case "model":
      return generateModelJSON(config, label);
    case "exposure":
      return generateExposureJSON(config, label);
    case "ddl":
      return generateDdlJSON(config, label);
    case "transaction":
      return generateTransactionJSON(config, label);
    case "join":
      return generateJoinNodeJSON(config, label);
    case "merge":
      return generateMergeNodeJSON(config, label);
    case "filter":
      return generateFilterNodeJSON(config, label);
    case "aggregate":
      return generateAggregateNodeJSON(config, label);
    case "logic":
      return generateLogicNodeJSON(config, label);
    case "rules":
      return generateRulesNodeJSON(config, label);
    case "import":
      return generateImportNodeJSON(config, label);
    case "destination":
      return generateDestinationNodeJSON(config, label);
    case "custom":
      return generateCustomNodeJSON(config, label);
    case "virtual-object":
      return generateVirtualObjectNodeJSON(config, label);
    case "test":
      return generateTestNodeJSON(config, label);
    case "snapshot":
      return generateSnapshotNodeJSON(config, label);
    case "semantic-model":
      return generateSemanticModelNodeJSON(config, label);
    case "domain-model":
      return generateDomainModelNodeJSON(config, label);
    case "transform-pipeline":
      return generateTransformPipelineNodeJSON(config, label);
    default:
      return JSON.stringify({ node: { label, type, config: {} } }, null, 2);
  }
}

/**
 * Generate SnowSQL code from a CanvasNode, routing to the correct generator based on node.type.
 */
export function generateSnowSQL(node: CanvasNode): string {
  const { type, config, label } = node;
  switch (type) {
    case "source":
    case "source-table":
      return generateSourceTableSnowSQL(config);
    case "transform":
      return generateTransformSnowSQL(config);
    case "model":
      return generateModelSnowSQL(config, label);
    case "exposure":
      return generateExposureSnowSQL(config, label);
    case "ddl":
      return generateDdlSnowSQL(config, label);
    case "transaction":
      return generateTransactionSnowSQL(config, label);
    case "join":
      return generateJoinNodeSnowSQL(config, label);
    case "merge":
      return generateMergeNodeSnowSQL(config, label);
    case "filter":
      return generateFilterNodeSnowSQL(config, label);
    case "aggregate":
      return generateAggregateNodeSnowSQL(config, label);
    case "logic":
      return generateLogicNodeSnowSQL(config, label);
    case "rules":
      return generateRulesNodeSnowSQL(config, label);
    case "import":
      return generateImportNodeSnowSQL(config, label);
    case "destination":
      return generateDestinationNodeSnowSQL(config, label);
    case "custom":
      return generateCustomNodeSnowSQL(config, label);
    case "virtual-object":
      return generateVirtualObjectNodeSnowSQL(config, label);
    case "test":
      return generateTestNodeSnowSQL(config, label);
    case "snapshot":
      return generateSnapshotNodeSnowSQL(config, label);
    case "semantic-model":
      return generateSemanticModelNodeSnowSQL(config, label);
    case "domain-model":
      return generateDomainModelNodeSnowSQL(config, label);
    case "transform-pipeline":
      return generateTransformPipelineNodeSnowSQL(config, label);
    default:
      return `-- Snowflake SQL (SnowSQL)\n-- Node: ${label}\n-- Type: ${type}\nSELECT 1`;
  }
}

/**
 * Generate all 5 language variants for a CanvasNode.
 * Uses the template engine for comprehensive coverage of all node types.
 * Returns a LanguageMap with sql, python, yaml, json, and snowsql keys.
 */
export function generateAllLanguages(node: CanvasNode): LanguageMap {
  return generateFromTemplates(node);
}

/**
 * Generate code (SQL or Python) from a CanvasNode configuration.
 */
export function generateCode(
  node: CanvasNode,
  mode: TemplateMode
): CodeGenerationResult {
  const { type, config, label } = node;
  const language = mode === "python" ? "python" : "sql";
  let code = "";

  if (language === "sql" || mode === "sql" || mode === "hybrid") {
    switch (type) {
      case "source-table":
        code = mode === "python" ? generateSourceTablePython(config) : generateSourceTableSQL(config);
        break;
      case "transform":
        code = mode === "python" ? generateTransformPython(config) : generateTransformSQL(config);
        break;
      case "model":
        code = mode === "python" ? generateModelPython(config, label) : generateModelSQL(config, label);
        break;
      case "exposure":
        code = mode === "python" ? generateExposurePython(config, label) : generateExposureSQL(config, label);
        break;
      default:
        code = mode === "python"
          ? `def model(dbt, session):\n    # ${type} node\n    return None`
          : `-- ${type} node\nSELECT 1`;
        break;
    }
  } else {
    // Python mode
    switch (type) {
      case "source-table":
        code = generateSourceTablePython(config);
        break;
      case "transform":
        code = generateTransformPython(config);
        break;
      case "model":
        code = generateModelPython(config, label);
        break;
      case "exposure":
        code = generateExposurePython(config, label);
        break;
      default:
        code = `def model(dbt, session):\n    # ${type} node\n    return None`;
        break;
    }
  }

  return {
    code,
    language: mode === "python" ? "python" : "sql",
    fileName: generateFileName(node, mode),
  };
}

// ── SQL Parsing ─────────────────────────────────────────────────────────────

// ── Business Rule SQL Parser (frontend, synchronous) ─────────────────────────

type BRRule = {
  id: string;
  type: "rule" | "group";
  column?: string;
  operator?: string;
  value?: string;
  name?: string;
  combinator?: "and" | "or";
  children?: BRRule[];
};

function _brGenId(): string {
  return `r-${Math.random().toString(36).slice(2, 9)}`;
}

/** Map a single SQL condition fragment to a BusinessRule leaf. */
function _parseBRCondition(expr: string): BRRule | null {
  const s = expr.trim();
  type Pat = { op: string; re: RegExp; val?: (m: RegExpMatchArray) => string };
  const PATTERNS: Pat[] = [
    { op: "is_not_null", re: /^"([^"]+)"\s+IS\s+NOT\s+NULL$/i },
    { op: "is_null",     re: /^"([^"]+)"\s+IS\s+NULL$/i },
    { op: "between",     re: /^"([^"]+)"\s+BETWEEN\s+(.+)$/i,               val: (m) => m[2].trim() },
    { op: "regex",       re: /^"([^"]+)"\s+RLIKE\s+'([^']*)'$/i,             val: (m) => m[2] },
    { op: "not_contains",re: /^"([^"]+)"\s+NOT\s+LIKE\s+'%([^']*)%'$/i,     val: (m) => m[2] },
    { op: "not_contains",re: /^"([^"]+)"\s+NOT\s+LIKE\s+'([^']*)'$/i,       val: (m) => m[2] },
    { op: "ends_with",   re: /^"([^"]+)"\s+LIKE\s+'%([^']*)'$/i,            val: (m) => m[2] },
    { op: "starts_with", re: /^"([^"]+)"\s+LIKE\s+'([^']*)%'$/i,            val: (m) => m[2] },
    { op: "contains",    re: /^"([^"]+)"\s+LIKE\s+'%([^']*)%'$/i,           val: (m) => m[2] },
    { op: "not_in",      re: /^"([^"]+)"\s+NOT\s+IN\s+\(([^)]*)\)$/i,       val: (m) => m[2].trim() },
    { op: "in",          re: /^"([^"]+)"\s+IN\s+\(([^)]*)\)$/i,             val: (m) => m[2].trim() },
    { op: "neq",         re: /^"([^"]+)"\s+!=\s+'([^']*)'$/i,               val: (m) => m[2] },
    { op: "neq",         re: /^"([^"]+)"\s+!=\s+(-?[\d.]+)$/i,              val: (m) => m[2] },
    { op: "gte",         re: /^"([^"]+)"\s+>=\s+'([^']*)'$/i,               val: (m) => m[2] },
    { op: "gte",         re: /^"([^"]+)"\s+>=\s+(-?[\d.]+)$/i,              val: (m) => m[2] },
    { op: "lte",         re: /^"([^"]+)"\s+<=\s+'([^']*)'$/i,               val: (m) => m[2] },
    { op: "lte",         re: /^"([^"]+)"\s+<=\s+(-?[\d.]+)$/i,              val: (m) => m[2] },
    { op: "gt",          re: /^"([^"]+)"\s+>\s+'([^']*)'$/i,                val: (m) => m[2] },
    { op: "gt",          re: /^"([^"]+)"\s+>\s+(-?[\d.]+)$/i,              val: (m) => m[2] },
    { op: "lt",          re: /^"([^"]+)"\s+<\s+'([^']*)'$/i,                val: (m) => m[2] },
    { op: "lt",          re: /^"([^"]+)"\s+<\s+(-?[\d.]+)$/i,              val: (m) => m[2] },
    { op: "eq",          re: /^"([^"]+)"\s+=\s+'([^']*)'$/i,                val: (m) => m[2] },
    { op: "eq",          re: /^"([^"]+)"\s+=\s+(-?[\d.]+)$/i,              val: (m) => m[2] },
  ];
  for (const p of PATTERNS) {
    const m = s.match(p.re);
    if (m) {
      return { id: _brGenId(), type: "rule", column: m[1], operator: p.op, value: p.val ? p.val(m) : "" };
    }
  }
  return null;
}

/** Split expr on top-level AND/OR (respects parentheses). */
function _splitTopLevel(expr: string): { parts: string[]; combinator: "and" | "or" } | null {
  let depth = 0;
  let combinator: "and" | "or" | null = null;
  const parts: string[] = [];
  let last = 0;
  for (let i = 0; i < expr.length; i++) {
    if (expr[i] === "(") { depth++; continue; }
    if (expr[i] === ")") { depth--; continue; }
    if (depth === 0) {
      const rest = expr.slice(i);
      const andM = rest.match(/^(\s+AND\s+)/i);
      const orM  = rest.match(/^(\s+OR\s+)/i);
      const sep = andM ?? orM;
      if (sep) {
        parts.push(expr.slice(last, i).trim());
        combinator = andM ? "and" : "or";
        i += sep[1].length - 1;
        last = i + 1;
      }
    }
  }
  if (!combinator) return null;
  parts.push(expr.slice(last).trim());
  return { parts, combinator };
}

/** Recursively parse a condition expression into a BusinessRule tree. */
function _parseBRTree(expr: string): BRRule | null {
  let s = expr.trim();
  // Strip wrapping parens
  if (s.startsWith("(") && s.endsWith(")")) s = s.slice(1, -1).trim();

  const split = _splitTopLevel(s);
  if (split) {
    const children = split.parts.map(_parseBRTree).filter((r): r is BRRule => r !== null);
    if (children.length === 0) return null;
    if (children.length === 1) return children[0];
    return { id: _brGenId(), type: "group", combinator: split.combinator, children };
  }
  return _parseBRCondition(s);
}

/** Parse FLAG-mode or REJECT-mode business rule SQL into ruleSet config. Returns null if not recognised. */
function _parseBusinessRuleSQL(code: string): NodeConfig["ruleSet"] | null {
  const upper = code.toUpperCase();
  const isFlagMode = /CASE\s+WHEN[\s\S]+?THEN\s+'(?:PASS|FAIL)'/.test(upper);

  if (isFlagMode) {
    const CASE_RE = /CASE\s+WHEN\s+([\s\S]+?)\s+THEN\s+'(?:pass|fail)'\s+ELSE\s+'(?:pass|fail)'\s+END(?:\s+AS\s+["']?(\w+)["']?)?/gi;
    const rules: BRRule[] = [];
    let outputColumn = "rule_result";
    let first = true;
    let m: RegExpExecArray | null;
    while ((m = CASE_RE.exec(code)) !== null) {
      const condition = m[1].trim();
      const alias = m[2] ?? undefined;
      if (first && alias) { outputColumn = alias; first = false; }
      const rule = _parseBRTree(condition);
      if (rule) {
        if (alias) rule.name = alias;
        rules.push(rule);
      }
    }
    if (rules.length === 0) return null;
    return { rules, combinator: "and", failAction: "flag", outputColumn, failMessage: "" };
  }

  // REJECT mode: SELECT * FROM t WHERE <conditions>
  const whereM = code.match(/WHERE\s+([\s\S]+?)(?:\s*;)?\s*$/i);
  if (whereM) {
    const root = _parseBRTree(whereM[1].trim());
    if (!root) return null;
    const rules = root.type === "group" ? (root.children ?? []) as BRRule[] : [root];
    const combinator = root.type === "group" ? (root.combinator ?? "and") : "and";
    return { rules, combinator, failAction: "reject", outputColumn: "rule_result", failMessage: "" };
  }
  return null;
}

// ── SQL Code Parser ───────────────────────────────────────────────────────────

function parseSQLCode(code: string): Partial<NodeConfig> {
  const config: Partial<NodeConfig> = {};
  config.codeLanguage = "sql";

  // ── Business Rule: CASE WHEN 'pass'/'fail' or WHERE-based reject rule ──
  if (/CASE\s+WHEN[\s\S]+?THEN\s+'(?:pass|fail)'/i.test(code) ||
      (/SELECT\s+\*[\s\S]*?FROM\s+\w+[\s\S]*?WHERE\s+/i.test(code) &&
       /"[^"]+"\s+(?:=|!=|>|<|>=|<=|LIKE|IN|IS\s+NULL|IS\s+NOT\s+NULL|BETWEEN|RLIKE)/i.test(code))) {
    const ruleSet = _parseBusinessRuleSQL(code);
    if (ruleSet) {
      return { ...config, ruleSet };
    }
  }

  // Parse source pattern: {{ source('schema', 'table') }}
  const sourceMatch = code.match(/\{\{\s*source\(\s*'([^']+)'\s*,\s*'([^']+)'\s*\)\s*\}\}/);
  if (sourceMatch) {
    config.schema = sourceMatch[1];
    config.table = sourceMatch[2];
    return config;
  }

  // Parse materialization comment: -- materialization: <type>
  const matMatch = code.match(/--\s*materialization:\s*(table|view|incremental|ephemeral)/);
  if (matMatch) {
    config.materialization = matMatch[1] as NodeConfig["materialization"];
  }

  // Parse ref pattern: {{ ref('model_name') }}
  const refMatch = code.match(/\{\{\s*ref\(\s*'([^']+)'\s*\)\s*\}\}/);
  if (refMatch) {
    // This is either a model or exposure reference — store as description context
    // The ref name is used to identify the upstream model
  }

  // Parse transform patterns
  // Deduplication: ROW_NUMBER() OVER (PARTITION BY col ...)
  const dedupMatch = code.match(/PARTITION BY (\w+)\s+ORDER BY (\w+)\s+(ASC|DESC)/i);
  if (dedupMatch) {
    config.transformType = "deduplication";
    config.transformConfig = {
      column: dedupMatch[1],
      orderBy: dedupMatch[2],
      keepStrategy: dedupMatch[3].toUpperCase() === "DESC" ? "last" : "first",
    };
    return config;
  }

  // Filter: WHERE col op value
  const filterMatch = code.match(
    /WHERE\s+(\w+)\s+(=|!=|>|<|>=|<=|LIKE|IN)\s+('([^']*)'|'%([^']*)%'|\(([^)]*)\))/i
  );
  if (filterMatch && !dedupMatch) {
    const col = filterMatch[1];
    const op = filterMatch[2];
    const opMap: Record<string, string> = {
      "=": "eq",
      "!=": "neq",
      ">": "gt",
      "<": "lt",
      ">=": "gte",
      "<=": "lte",
      LIKE: "contains",
      IN: "in",
    };
    const parsedOp = opMap[op.toUpperCase()] || "eq";
    const value = filterMatch[4] || filterMatch[5] || filterMatch[6] || "";
    config.transformType = "filter";
    config.transformConfig = {
      column: col,
      operator: parsedOp,
      value,
    };
    return config;
  }

  // Join: JOIN ... ON
  const joinMatch = code.match(
    /(INNER|LEFT|RIGHT|FULL|CROSS)\s+JOIN\s+\{\{\s*ref\(\s*'([^']+)'\s*\)\s*\}\}\s+ON\s+\w+\.(\w+)\s*=\s*\w+\.(\w+)/i
  );
  if (joinMatch) {
    config.transformType = "join";
    config.transformConfig = {
      joinType: joinMatch[1].toLowerCase(),
      leftKey: joinMatch[3],
      rightKey: joinMatch[4],
    };
    return config;
  }

  // Aggregate: GROUP BY
  const groupByMatch = code.match(/GROUP BY\s+(.+)$/im);
  if (groupByMatch) {
    const groupBy = groupByMatch[1].split(",").map((s) => s.trim());
    config.transformType = "aggregate";
    config.transformConfig = { groupBy };

    // Parse aggregation functions
    const aggMatches = [...code.matchAll(/(SUM|COUNT|AVG|MIN|MAX)\((\w+)\)/gi)];
    if (aggMatches.length > 0) {
      config.transformConfig.aggregations = aggMatches.map((m) => ({
        column: m[2],
        function: m[1].toUpperCase(),
      }));
    }
    return config;
  }

  // Type casting: CAST(col AS type)
  const castMatch = code.match(/CAST\((\w+)\s+AS\s+(\w+)\)/i);
  if (castMatch) {
    config.transformType = "type-casting";
    config.transformConfig = {
      column: castMatch[1],
      toType: castMatch[2],
    };
    return config;
  }

  // Null handling: COALESCE(col, value)
  const coalesceMatch = code.match(/COALESCE\((\w+),\s*([^)]+)\)/i);
  if (coalesceMatch) {
    config.transformType = "null-handling";
    config.transformConfig = {
      column: coalesceMatch[1],
      strategy: "static",
      staticValue: coalesceMatch[2].trim(),
    };
    return config;
  }

  // Null handling (drop): WHERE col IS NOT NULL (without other patterns)
  const nullDropMatch = code.match(/WHERE\s+(\w+)\s+IS\s+NOT\s+NULL/i);
  if (nullDropMatch && !filterMatch) {
    config.transformType = "null-handling";
    config.transformConfig = {
      column: nullDropMatch[1],
      strategy: "drop",
    };
    return config;
  }

  // PII masking: MD5(col) or REPEAT('*', LENGTH(col))
  const md5Match = code.match(/MD5\((\w+)\)/i);
  if (md5Match) {
    config.transformType = "pii-masking";
    config.transformConfig = {
      column: md5Match[1],
      strategy: "hash",
    };
    return config;
  }

  const maskMatch = code.match(/REPEAT\('\*',\s*LENGTH\((\w+)\)\)/i);
  if (maskMatch) {
    config.transformType = "pii-masking";
    config.transformConfig = {
      column: maskMatch[1],
      strategy: "full_mask",
    };
    return config;
  }

  // Standardization: LOWER(TRIM(col))
  const stdMatch = code.match(/LOWER\(TRIM\((\w+)\)\)/i);
  if (stdMatch) {
    config.transformType = "standardization";
    config.transformConfig = {
      column: stdMatch[1],
    };
    return config;
  }

  return config;
}

// ── Python Parsing ──────────────────────────────────────────────────────────

function parsePythonCode(code: string): Partial<NodeConfig> {
  const config: Partial<NodeConfig> = {};
  config.codeLanguage = "python";

  // Parse dbt.source("schema", "table")
  const sourceMatch = code.match(/dbt\.source\(\s*"([^"]+)"\s*,\s*"([^"]+)"\s*\)/);
  if (sourceMatch) {
    config.schema = sourceMatch[1];
    config.table = sourceMatch[2];
    return config;
  }

  // Parse dbt.ref("model_name")
  const refMatch = code.match(/dbt\.ref\(\s*"([^"]+)"\s*\)/);

  // Parse deduplication: drop_duplicates(subset=["col"])
  const dedupMatch = code.match(/drop_duplicates\(subset=\["([^"]+)"\]\)/);
  if (dedupMatch) {
    config.transformType = "deduplication";
    config.transformConfig = {
      column: dedupMatch[1],
      keepStrategy: "first",
    };
    return config;
  }

  // Parse filter: df.filter(df["col"] == "value")
  const filterMatch = code.match(/\.filter\(df\["([^"]+)"\]\s*==\s*"([^"]+)"\)/);
  if (filterMatch) {
    config.transformType = "filter";
    config.transformConfig = {
      column: filterMatch[1],
      operator: "eq",
      value: filterMatch[2],
    };
    return config;
  }

  // Parse join: left_df.join(right_df, ...)
  const joinMatch = code.match(
    /\.join\([^,]+,\s*\w+\["([^"]+)"\]\s*==\s*\w+\["([^"]+)"\],\s*how="([^"]+)"\)/
  );
  if (joinMatch) {
    config.transformType = "join";
    config.transformConfig = {
      leftKey: joinMatch[1],
      rightKey: joinMatch[2],
      joinType: joinMatch[3],
    };
    return config;
  }

  // Parse aggregate: groupBy(...)
  const aggMatch = code.match(/\.groupBy\((\[.*?\])\)/);
  if (aggMatch) {
    try {
      const groupBy = JSON.parse(aggMatch[1]);
      config.transformType = "aggregate";
      config.transformConfig = { groupBy };
    } catch {
      config.transformType = "aggregate";
      config.transformConfig = { groupBy: [] };
    }
    return config;
  }

  // If we only have a ref, it's a model/exposure reference
  if (refMatch) {
    // Model or exposure — no additional transform config
    return config;
  }

  return config;
}

// ── Public Parse API ────────────────────────────────────────────────────────

/**
 * Parse code (SQL or Python) back into a partial NodeConfig.
 * Extracts configuration fields from the generated code using regex patterns.
 */
export function parseCode(
  code: string,
  language: TemplateMode
): CodeParseResult {
  const parseErrors: string[] = [];

  if (!code || code.trim().length === 0) {
    return {
      config: {},
      parseErrors: ["Empty code input"],
    };
  }

  try {
    const config =
      language === "python" ? parsePythonCode(code) : parseSQLCode(code);
    return { config, parseErrors };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown parse error";
    return {
      config: {},
      parseErrors: [message],
    };
  }
}

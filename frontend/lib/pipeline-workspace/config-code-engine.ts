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

// ── SQL Code Generation ─────────────────────────────────────────────────────

function generateSourceTableSQL(config: NodeConfig): string {
  const schema = config.schema || "public";
  const table = config.table || "unnamed_table";
  return `SELECT *\nFROM {{ source('${schema}', '${table}') }}`;
}

function generateTransformSQL(config: NodeConfig): string {
  const transformType = config.transformType || "filter";

  switch (transformType) {
    case "deduplication": {
      const col = (config.transformConfig?.column as string) || "id";
      const strategy = (config.transformConfig?.keepStrategy as string) || "first";
      const orderBy = (config.transformConfig?.orderBy as string) || col;
      return [
        `WITH ranked AS (`,
        `  SELECT *,`,
        `    ROW_NUMBER() OVER (PARTITION BY ${col} ORDER BY ${orderBy} ${strategy === "last" ? "DESC" : "ASC"}) AS _row_num`,
        `  FROM {{ ref('upstream') }}`,
        `)`,
        `SELECT * FROM ranked WHERE _row_num = 1`,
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
      return `SELECT *\nFROM {{ ref('upstream') }}\nWHERE ${col} ${sqlOp} ${sqlValue}`;
    }
    case "join": {
      const joinType = (config.transformConfig?.joinType as string) || "inner";
      const leftKey = (config.transformConfig?.leftKey as string) || "id";
      const rightKey = (config.transformConfig?.rightKey as string) || "id";
      return [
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
      return `SELECT *,\n  CAST(${col} AS ${toType}) AS ${col}_casted\nFROM {{ ref('upstream') }}`;
    }
    case "null-handling": {
      const col = (config.transformConfig?.column as string) || "value";
      const strategy = (config.transformConfig?.strategy as string) || "static";
      const staticValue = (config.transformConfig?.staticValue as string) || "0";
      if (strategy === "drop") {
        return `SELECT *\nFROM {{ ref('upstream') }}\nWHERE ${col} IS NOT NULL`;
      }
      return `SELECT *,\n  COALESCE(${col}, ${staticValue}) AS ${col}_filled\nFROM {{ ref('upstream') }}`;
    }
    case "data-validation": {
      const col = (config.transformConfig?.column as string) || "email";
      const rule = (config.transformConfig?.rule as string) || "not_null";
      if (rule === "not_null") {
        return `SELECT *\nFROM {{ ref('upstream') }}\nWHERE ${col} IS NOT NULL`;
      }
      if (rule === "unique") {
        return `SELECT *\nFROM {{ ref('upstream') }}\nQUALIFY ROW_NUMBER() OVER (PARTITION BY ${col} ORDER BY 1) = 1`;
      }
      return `SELECT *\nFROM {{ ref('upstream') }}\nWHERE ${col} IS NOT NULL`;
    }
    case "standardization": {
      const col = (config.transformConfig?.column as string) || "name";
      return `SELECT *,\n  LOWER(TRIM(${col})) AS ${col}_standardized\nFROM {{ ref('upstream') }}`;
    }
    case "pii-masking": {
      const col = (config.transformConfig?.column as string) || "ssn";
      const strategy = (config.transformConfig?.strategy as string) || "full_mask";
      if (strategy === "hash") {
        return `SELECT *,\n  MD5(${col}) AS ${col}_masked\nFROM {{ ref('upstream') }}`;
      }
      return `SELECT *,\n  REPEAT('*', LENGTH(${col})) AS ${col}_masked\nFROM {{ ref('upstream') }}`;
    }
    case "custom-expression": {
      return `SELECT *\nFROM {{ ref('upstream') }}`;
    }
    default:
      return `SELECT *\nFROM {{ ref('upstream') }}`;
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

function parseSQLCode(code: string): Partial<NodeConfig> {
  const config: Partial<NodeConfig> = {};
  config.codeLanguage = "sql";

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

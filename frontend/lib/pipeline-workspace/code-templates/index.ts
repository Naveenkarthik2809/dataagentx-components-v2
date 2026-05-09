/**
 * Code Templates — JSON-based template system for generating code
 * in 5 languages (SQL, Python, YAML, JSON, SnowSQL) for all node types.
 *
 * Templates use {{placeholder}} tokens that are dynamically resolved
 * from node configuration. When a node's config changes, the code
 * regenerates automatically via the forward sync mechanism.
 *
 * Supported node types:
 * - Transform: dedup, typecast, null, validate, standardize, pii, filter, join, aggregate, custom
 * - DDL: create_table, alter_table, drop_table, truncate, sql_script
 * - Transaction: begin, commit, rollback
 * - Operations: merge, logic, rules, import, destination
 * - Models: virtual_object, semantic_model, domain_model
 * - Other: test, snapshot, transform_pipeline
 */

export { generateFromTemplates, getNodeTemplateKey } from "./template-engine";

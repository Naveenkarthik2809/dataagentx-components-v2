import { mockId, daysAgo, pick } from "./helpers";

// ── Core Types ──────────────────────────────────────────────────────────────

export type IndustryCategory =
  | "healthcare"
  | "insurance"
  | "manufacturing"
  | "retail"
  | "finance"
  | "logistics"
  | "energy"
  | "telecommunications";

export type EventClassification = "business" | "system" | "integration" | "compliance";

export type SemanticModelType = "CORE" | "EVENT";

export type ConditionOperator =
  | "equals"
  | "not_equals"
  | "greater_than"
  | "less_than"
  | "contains"
  | "starts_with"
  | "ends_with"
  | "in"
  | "not_in"
  | "is_null"
  | "is_not_null";

export type LogicalOperator = "AND" | "OR";

export type ActionType =
  | "apply_rule"
  | "update_query"
  | "trigger_event"
  | "execute_python"
  | "call_webhook";

export type DatabaseType = "PostgreSQL" | "MySQL" | "Snowflake" | "BigQuery" | "Redshift" | "MongoDB";

// ── Condition Types (shared between events and rules) ───────────────────────

export interface Condition {
  id: string;
  field: string;
  operator: ConditionOperator;
  value: string;
}

export interface ConditionGroup {
  id: string;
  logicalOperator: LogicalOperator;
  conditions: Condition[];
}

// ── Source Table ─────────────────────────────────────────────────────────────

export interface SourceTable {
  id: string;
  name: string;
  databaseType: DatabaseType;
  columnCount: number;
  linkedSemanticModelId: string | null;
}

// ── Semantic Model ──────────────────────────────────────────────────────────

export interface SemanticModel {
  id: string;
  type: SemanticModelType;
  name: string;
  description: string;
}

// ── Entity ──────────────────────────────────────────────────────────────────

export interface Entity {
  id: string;
  name: string;
  description: string;
  sourceTables: SourceTable[];
}

// ── Data Selection Row (Event Builder) ──────────────────────────────────────

export interface DataSelectionRow {
  id: string;
  sourceEntity: string;
  attribute: string;
  alias: string;
}

// ── Event ───────────────────────────────────────────────────────────────────

export interface DomainEvent {
  id: string;
  name: string;
  classification: EventClassification;
  description: string;
  version: string;
  dataSelection: DataSelectionRow[];
  triggerLogic: ConditionGroup;
  actions: EventAction[];
}

// ── Action ──────────────────────────────────────────────────────────────────

export interface EventAction {
  id: string;
  type: ActionType;
  label: string;
  config: Record<string, unknown>;
  order: number;
}

// ── Rule ────────────────────────────────────────────────────────────────────

export interface RuleDependency {
  id: string;
  name: string;
  type: "rule" | "trigger" | "event";
}

export interface DomainRule {
  id: string;
  name: string;
  description: string;
  version: string;
  conditionGroup: ConditionGroup;
  failureMessage: string;
  priority: number;
  timeoutSeconds: number;
  dependencies: RuleDependency[];
}

// ── Version History ─────────────────────────────────────────────────────────

export interface VersionEntry {
  version: string;
  date: string;
  description: string;
  author: string;
}

// ── Domain Model (top-level) ────────────────────────────────────────────────

export interface DomainModel {
  id: string;
  name: string;
  description: string;
  industry: IndustryCategory;
  version: string;
  icon: string;
  tags: string[];
  entities: Entity[];
  events: DomainEvent[];
  rules: DomainRule[];
  semanticModels: SemanticModel[];
  versionHistory: VersionEntry[];
  createdAt: string;
  updatedAt: string;
}

// ── Helper arrays ───────────────────────────────────────────────────────────

const dbTypes: DatabaseType[] = ["PostgreSQL", "MySQL", "Snowflake", "BigQuery", "Redshift", "MongoDB"];
const operators: ConditionOperator[] = ["equals", "not_equals", "greater_than", "less_than", "contains", "starts_with", "in", "is_not_null"];
const actionTypes: ActionType[] = ["apply_rule", "update_query", "trigger_event", "execute_python", "call_webhook"];
const classifications: EventClassification[] = ["business", "system", "integration", "compliance"];
const authors = ["alice@dataagentx.io", "bob@dataagentx.io", "carol@dataagentx.io", "dave@dataagentx.io"];

// ── Builder helpers ─────────────────────────────────────────────────────────

function buildCondition(field: string, i: number): Condition {
  return {
    id: mockId("cond"),
    field,
    operator: operators[i % operators.length],
    value: `value_${i}`,
  };
}

function buildConditionGroup(fields: string[], logOp: LogicalOperator = "AND"): ConditionGroup {
  return {
    id: mockId("cg"),
    logicalOperator: logOp,
    conditions: fields.map((f, i) => buildCondition(f, i)),
  };
}

function buildSourceTables(names: string[], semanticIds: string[], idx: number): SourceTable[] {
  return names.map((name, i) => ({
    id: mockId("st"),
    name,
    databaseType: dbTypes[(idx + i) % dbTypes.length],
    columnCount: 8 + ((idx + i) % 20),
    linkedSemanticModelId: i < semanticIds.length ? semanticIds[i] : null,
  }));
}

function buildSemanticModels(configs: { name: string; type: SemanticModelType; desc: string }[]): SemanticModel[] {
  return configs.map((c) => ({
    id: mockId("sm"),
    type: c.type,
    name: c.name,
    description: c.desc,
  }));
}

function buildEntity(name: string, desc: string, tableNames: string[], semanticIds: string[], idx: number): Entity {
  return {
    id: mockId("ent"),
    name,
    description: desc,
    sourceTables: buildSourceTables(tableNames, semanticIds, idx),
  };
}

function buildDataSelection(entityName: string, attrs: string[]): DataSelectionRow[] {
  return attrs.map((attr) => ({
    id: mockId("ds"),
    sourceEntity: entityName,
    attribute: attr,
    alias: `${entityName.toLowerCase()}_${attr}`,
  }));
}

function buildActions(count: number, offset: number): EventAction[] {
  const labels: Record<ActionType, string> = {
    apply_rule: "Apply Validation Rule",
    update_query: "Update Query Parameters",
    trigger_event: "Trigger Downstream Event",
    execute_python: "Execute Python Script",
    call_webhook: "Call External Webhook",
  };
  return Array.from({ length: count }, (_, i) => {
    const type = actionTypes[(offset + i) % actionTypes.length];
    return {
      id: mockId("act"),
      type,
      label: labels[type],
      config: { step: i + 1 },
      order: i + 1,
    };
  });
}

function buildEvent(name: string, classification: EventClassification, desc: string, entityName: string, attrs: string[], condFields: string[], actionCount: number, versionNum: number, offset: number): DomainEvent {
  return {
    id: mockId("evt"),
    name,
    classification,
    description: desc,
    version: `${versionNum}.0`,
    dataSelection: buildDataSelection(entityName, attrs),
    triggerLogic: buildConditionGroup(condFields, offset % 2 === 0 ? "AND" : "OR"),
    actions: buildActions(actionCount, offset),
  };
}

function buildRule(name: string, desc: string, condFields: string[], failMsg: string, priority: number, timeout: number, deps: { name: string; type: "rule" | "trigger" | "event" }[], versionNum: number, offset: number): DomainRule {
  return {
    id: mockId("rule"),
    name,
    description: desc,
    version: `${versionNum}.0`,
    conditionGroup: buildConditionGroup(condFields, offset % 2 === 0 ? "AND" : "OR"),
    failureMessage: failMsg,
    priority,
    timeoutSeconds: timeout,
    dependencies: deps.map((d) => ({ id: mockId("dep"), name: d.name, type: d.type })),
  };
}

function buildVersionHistory(count: number, baseDay: number): VersionEntry[] {
  const descriptions = ["Initial release", "Added new entities", "Updated event triggers", "Rule refinements", "Schema migration"];
  return Array.from({ length: count }, (_, i) => ({
    version: `${count - i}.0`,
    date: daysAgo(baseDay + i * 30),
    description: pick(descriptions),
    author: pick(authors),
  }));
}

// ── Industry Model Configurations ───────────────────────────────────────────

interface IndustryConfig {
  industry: IndustryCategory;
  name: string;
  description: string;
  tag: string;
  entities: { name: string; desc: string; tables: string[] }[];
  events: { name: string; classification: EventClassification; desc: string; entity: string; attrs: string[]; condFields: string[] }[];
  rules: { name: string; desc: string; condFields: string[]; failMsg: string; deps: { name: string; type: "rule" | "trigger" | "event" }[] }[];
  semanticModels: { name: string; type: SemanticModelType; desc: string }[];
}

const industryConfigs: IndustryConfig[] = [
  {
    industry: "healthcare",
    name: "Healthcare Data Model",
    description: "Comprehensive healthcare data model covering patient records, clinical encounters, insurance claims, provider networks, and medication management for HIPAA-compliant data operations.",
    tag: "HLS-CORE",
    entities: [
      { name: "Patient", desc: "Core patient demographic and identification data", tables: ["patients", "patient_demographics", "patient_identifiers"] },
      { name: "Encounter", desc: "Clinical encounter and visit records", tables: ["encounters", "visit_details"] },
      { name: "Claim", desc: "Insurance claim submissions and adjudication", tables: ["claims", "claim_lines", "claim_status"] },
      { name: "Provider", desc: "Healthcare provider and facility information", tables: ["providers", "facilities"] },
      { name: "Medication", desc: "Medication orders, dispensing, and administration", tables: ["medications", "prescriptions"] },
      { name: "Diagnosis", desc: "Clinical diagnosis codes and classifications", tables: ["diagnoses", "icd_codes"] },
    ],
    events: [
      { name: "Patient Admission", classification: "business", desc: "Triggered when a patient is admitted to a facility", entity: "Patient", attrs: ["patient_id", "name", "dob"], condFields: ["admission_type", "facility_id", "insurance_status"] },
      { name: "Claim Submitted", classification: "business", desc: "Triggered when a new insurance claim is submitted", entity: "Claim", attrs: ["claim_id", "amount", "provider_id"], condFields: ["claim_type", "amount", "payer_id"] },
      { name: "Lab Result Available", classification: "system", desc: "Triggered when lab results are ready for review", entity: "Encounter", attrs: ["encounter_id", "test_type", "result"], condFields: ["test_category", "urgency_level"] },
      { name: "Medication Dispensed", classification: "integration", desc: "Triggered when medication is dispensed to a patient", entity: "Medication", attrs: ["medication_id", "dosage", "patient_id"], condFields: ["drug_class", "quantity"] },
    ],
    rules: [
      { name: "HIPAA Compliance Check", desc: "Validates patient data meets HIPAA requirements", condFields: ["ssn_masked", "phi_encrypted", "access_logged"], failMsg: "Patient data does not meet HIPAA compliance requirements", deps: [{ name: "Data Encryption Rule", type: "rule" }, { name: "Patient Admission", type: "event" }] },
      { name: "Claim Amount Validation", desc: "Ensures claim amounts are within acceptable ranges", condFields: ["total_amount", "line_item_count", "provider_npi"], failMsg: "Claim amount exceeds acceptable threshold", deps: [{ name: "Claim Submitted", type: "trigger" }] },
      { name: "Provider Credential Verify", desc: "Verifies provider credentials are current and valid", condFields: ["license_status", "expiry_date", "specialty_code"], failMsg: "Provider credentials are expired or invalid", deps: [{ name: "HIPAA Compliance Check", type: "rule" }] },
      { name: "Duplicate Claim Detection", desc: "Detects potential duplicate claim submissions", condFields: ["patient_id", "service_date", "procedure_code", "provider_id"], failMsg: "Potential duplicate claim detected", deps: [{ name: "Claim Amount Validation", type: "rule" }, { name: "Claim Submitted", type: "event" }] },
    ],
    semanticModels: [
      { name: "Patient Core Model", type: "CORE", desc: "Core semantic model for patient data entities" },
      { name: "Clinical Events Model", type: "EVENT", desc: "Event-driven model for clinical workflows" },
      { name: "Claims Processing Model", type: "CORE", desc: "Semantic model for claims lifecycle management" },
    ],
  },
  {
    industry: "insurance",
    name: "Insurance Claims Model",
    description: "End-to-end insurance data model supporting policy management, claims processing, adjuster workflows, coverage analysis, and premium calculations across multiple lines of business.",
    tag: "INS-CORE",
    entities: [
      { name: "Policy", desc: "Insurance policy master records and terms", tables: ["policies", "policy_terms", "policy_riders"] },
      { name: "Claim", desc: "Claims intake, processing, and settlement", tables: ["claims", "claim_documents"] },
      { name: "Adjuster", desc: "Claims adjuster assignments and workload", tables: ["adjusters", "adjuster_assignments"] },
      { name: "Coverage", desc: "Coverage types, limits, and deductibles", tables: ["coverages", "coverage_limits"] },
      { name: "Premium", desc: "Premium calculations and payment schedules", tables: ["premiums", "payment_schedules"] },
      { name: "Underwriting", desc: "Risk assessment and underwriting decisions", tables: ["underwriting_decisions", "risk_scores"] },
    ],
    events: [
      { name: "Claim Filed", classification: "business", desc: "Triggered when a new claim is filed by a policyholder", entity: "Claim", attrs: ["claim_id", "policy_id", "loss_date"], condFields: ["claim_type", "loss_amount", "policy_status"] },
      { name: "Adjuster Assigned", classification: "system", desc: "Triggered when an adjuster is assigned to a claim", entity: "Adjuster", attrs: ["adjuster_id", "claim_id", "region"], condFields: ["workload_count", "specialty", "availability"] },
      { name: "Policy Renewed", classification: "business", desc: "Triggered when a policy is renewed for a new term", entity: "Policy", attrs: ["policy_id", "renewal_date", "premium"], condFields: ["risk_score", "claims_history", "payment_status"] },
      { name: "Coverage Updated", classification: "compliance", desc: "Triggered when coverage terms are modified", entity: "Coverage", attrs: ["coverage_id", "limit", "deductible"], condFields: ["effective_date", "approval_status"] },
    ],
    rules: [
      { name: "Fraud Detection Rule", desc: "Identifies potential fraudulent claim patterns", condFields: ["claim_frequency", "loss_amount", "claimant_history"], failMsg: "Claim flagged for potential fraud investigation", deps: [{ name: "Claim Filed", type: "event" }] },
      { name: "Coverage Limit Check", desc: "Validates claim does not exceed coverage limits", condFields: ["claim_amount", "coverage_limit", "deductible"], failMsg: "Claim amount exceeds coverage limit", deps: [{ name: "Fraud Detection Rule", type: "rule" }] },
      { name: "Adjuster Workload Balance", desc: "Ensures adjuster assignments are balanced", condFields: ["active_claims", "max_capacity", "region"], failMsg: "Adjuster workload exceeds maximum capacity", deps: [{ name: "Adjuster Assigned", type: "trigger" }] },
    ],
    semanticModels: [
      { name: "Policy Lifecycle Model", type: "CORE", desc: "Core model for policy management and lifecycle" },
      { name: "Claims Event Model", type: "EVENT", desc: "Event model for claims processing workflows" },
      { name: "Risk Assessment Model", type: "CORE", desc: "Semantic model for underwriting and risk analysis" },
    ],
  },
  {
    industry: "manufacturing",
    name: "Manufacturing Ops Model",
    description: "Manufacturing operations data model encompassing work orders, equipment tracking, inventory management, quality control inspections, and supplier relationship management.",
    tag: "MFG-CORE",
    entities: [
      { name: "WorkOrder", desc: "Production work orders and scheduling", tables: ["work_orders", "order_schedules", "order_materials"] },
      { name: "Equipment", desc: "Equipment registry and maintenance records", tables: ["equipment", "maintenance_logs"] },
      { name: "Inventory", desc: "Raw materials and finished goods inventory", tables: ["inventory", "stock_movements"] },
      { name: "QualityCheck", desc: "Quality inspection results and defect tracking", tables: ["quality_checks", "defect_reports"] },
      { name: "Supplier", desc: "Supplier profiles and performance metrics", tables: ["suppliers", "supplier_contracts"] },
    ],
    events: [
      { name: "Work Order Created", classification: "business", desc: "Triggered when a new production work order is created", entity: "WorkOrder", attrs: ["order_id", "product_id", "quantity"], condFields: ["priority", "due_date", "line_id"] },
      { name: "Equipment Failure", classification: "system", desc: "Triggered when equipment reports a failure or malfunction", entity: "Equipment", attrs: ["equipment_id", "error_code", "severity"], condFields: ["uptime_hours", "last_maintenance", "criticality"] },
      { name: "Quality Alert", classification: "compliance", desc: "Triggered when quality metrics fall below threshold", entity: "QualityCheck", attrs: ["check_id", "defect_rate", "batch_id"], condFields: ["defect_rate", "tolerance_limit"] },
      { name: "Inventory Low", classification: "integration", desc: "Triggered when inventory drops below reorder point", entity: "Inventory", attrs: ["item_id", "current_qty", "reorder_point"], condFields: ["current_qty", "min_threshold", "lead_time"] },
      { name: "Supplier Delivery", classification: "business", desc: "Triggered when a supplier delivery is received", entity: "Supplier", attrs: ["supplier_id", "po_number", "delivery_date"], condFields: ["on_time_status", "quality_score"] },
    ],
    rules: [
      { name: "Safety Compliance Check", desc: "Validates equipment meets safety standards", condFields: ["inspection_date", "safety_rating", "certification_status"], failMsg: "Equipment does not meet safety compliance standards", deps: [{ name: "Equipment Failure", type: "event" }] },
      { name: "Inventory Reorder Rule", desc: "Triggers reorder when stock falls below minimum", condFields: ["current_stock", "min_level", "reorder_qty"], failMsg: "Inventory below minimum reorder level", deps: [{ name: "Inventory Low", type: "trigger" }] },
      { name: "Quality Threshold Rule", desc: "Enforces minimum quality standards for production", condFields: ["defect_rate", "max_defect_rate", "sample_size"], failMsg: "Production quality below acceptable threshold", deps: [{ name: "Quality Alert", type: "event" }, { name: "Safety Compliance Check", type: "rule" }] },
      { name: "Supplier Performance Rule", desc: "Monitors supplier delivery and quality metrics", condFields: ["on_time_rate", "defect_rate", "response_time"], failMsg: "Supplier performance below contractual requirements", deps: [{ name: "Supplier Delivery", type: "event" }] },
    ],
    semanticModels: [
      { name: "Production Core Model", type: "CORE", desc: "Core model for production and work order management" },
      { name: "Equipment Events Model", type: "EVENT", desc: "Event model for equipment monitoring and maintenance" },
      { name: "Supply Chain Model", type: "CORE", desc: "Semantic model for inventory and supplier management" },
    ],
  },
  {
    industry: "retail",
    name: "Retail Commerce Model",
    description: "Retail commerce data model covering product catalogs, order management, customer profiles, store operations, and promotional campaigns for omnichannel retail operations.",
    tag: "RTL-CORE",
    entities: [
      { name: "Product", desc: "Product catalog and inventory management", tables: ["products", "product_variants", "product_categories"] },
      { name: "Order", desc: "Customer orders and fulfillment tracking", tables: ["orders", "order_items"] },
      { name: "Customer", desc: "Customer profiles and loyalty data", tables: ["customers", "loyalty_accounts"] },
      { name: "Store", desc: "Physical and digital store locations", tables: ["stores", "store_inventory"] },
      { name: "Promotion", desc: "Promotional campaigns and discount rules", tables: ["promotions", "discount_rules"] },
      { name: "Return", desc: "Product returns and refund processing", tables: ["returns", "refund_transactions"] },
    ],
    events: [
      { name: "Order Placed", classification: "business", desc: "Triggered when a customer places a new order", entity: "Order", attrs: ["order_id", "customer_id", "total"], condFields: ["order_total", "payment_method", "channel"] },
      { name: "Inventory Updated", classification: "system", desc: "Triggered when store inventory levels change", entity: "Store", attrs: ["store_id", "sku", "quantity"], condFields: ["stock_level", "reorder_point"] },
      { name: "Customer Registered", classification: "business", desc: "Triggered when a new customer account is created", entity: "Customer", attrs: ["customer_id", "email", "source"], condFields: ["registration_channel", "referral_code"] },
      { name: "Promotion Activated", classification: "integration", desc: "Triggered when a promotional campaign goes live", entity: "Promotion", attrs: ["promo_id", "discount_pct", "start_date"], condFields: ["target_segment", "min_purchase"] },
    ],
    rules: [
      { name: "Price Consistency Rule", desc: "Ensures pricing is consistent across channels", condFields: ["online_price", "store_price", "variance_pct"], failMsg: "Price variance exceeds acceptable threshold across channels", deps: [{ name: "Inventory Updated", type: "event" }] },
      { name: "Order Fraud Check", desc: "Validates orders against fraud indicators", condFields: ["order_amount", "shipping_address", "payment_velocity"], failMsg: "Order flagged for potential fraud review", deps: [{ name: "Order Placed", type: "event" }] },
      { name: "Promotion Eligibility Rule", desc: "Validates customer eligibility for promotions", condFields: ["customer_tier", "purchase_history", "promo_code"], failMsg: "Customer does not meet promotion eligibility criteria", deps: [{ name: "Promotion Activated", type: "trigger" }, { name: "Order Fraud Check", type: "rule" }] },
    ],
    semanticModels: [
      { name: "Commerce Core Model", type: "CORE", desc: "Core model for product and order management" },
      { name: "Customer Events Model", type: "EVENT", desc: "Event model for customer journey tracking" },
    ],
  },
  {
    industry: "finance",
    name: "Financial Services Model",
    description: "Financial services data model supporting account management, transaction processing, portfolio analytics, risk assessment, and regulatory compliance across banking and investment operations.",
    tag: "FIN-CORE",
    entities: [
      { name: "Account", desc: "Customer accounts and balance management", tables: ["accounts", "account_balances", "account_holders"] },
      { name: "Transaction", desc: "Financial transaction records and settlements", tables: ["transactions", "settlement_records"] },
      { name: "Portfolio", desc: "Investment portfolio composition and performance", tables: ["portfolios", "holdings"] },
      { name: "Risk", desc: "Risk assessment scores and exposure tracking", tables: ["risk_scores", "exposure_limits"] },
      { name: "Compliance", desc: "Regulatory compliance checks and reporting", tables: ["compliance_checks", "regulatory_reports"] },
      { name: "Instrument", desc: "Financial instruments and market data", tables: ["instruments", "market_prices"] },
    ],
    events: [
      { name: "Transaction Processed", classification: "business", desc: "Triggered when a financial transaction is completed", entity: "Transaction", attrs: ["txn_id", "amount", "currency"], condFields: ["txn_type", "amount", "account_status"] },
      { name: "Risk Threshold Breach", classification: "compliance", desc: "Triggered when risk exposure exceeds defined limits", entity: "Risk", attrs: ["risk_id", "exposure", "limit"], condFields: ["var_score", "exposure_pct", "asset_class"] },
      { name: "Portfolio Rebalanced", classification: "system", desc: "Triggered when a portfolio is automatically rebalanced", entity: "Portfolio", attrs: ["portfolio_id", "drift_pct", "action"], condFields: ["drift_threshold", "rebalance_frequency"] },
      { name: "Compliance Report Due", classification: "compliance", desc: "Triggered when a regulatory report deadline approaches", entity: "Compliance", attrs: ["report_id", "due_date", "regulation"], condFields: ["days_until_due", "report_status"] },
      { name: "Large Transaction Alert", classification: "integration", desc: "Triggered for transactions above reporting threshold", entity: "Transaction", attrs: ["txn_id", "amount", "counterparty"], condFields: ["amount", "reporting_threshold", "jurisdiction"] },
    ],
    rules: [
      { name: "AML Screening Rule", desc: "Anti-money laundering transaction screening", condFields: ["txn_amount", "country_risk", "customer_risk_score"], failMsg: "Transaction flagged for AML review", deps: [{ name: "Transaction Processed", type: "event" }, { name: "Large Transaction Alert", type: "event" }] },
      { name: "Capital Adequacy Check", desc: "Validates capital ratios meet regulatory minimums", condFields: ["tier1_ratio", "total_capital_ratio", "leverage_ratio"], failMsg: "Capital adequacy ratio below regulatory minimum", deps: [{ name: "Risk Threshold Breach", type: "trigger" }] },
      { name: "KYC Verification Rule", desc: "Ensures customer identity verification is complete", condFields: ["id_verified", "address_verified", "pep_check"], failMsg: "Customer KYC verification incomplete", deps: [{ name: "AML Screening Rule", type: "rule" }] },
    ],
    semanticModels: [
      { name: "Banking Core Model", type: "CORE", desc: "Core model for account and transaction management" },
      { name: "Trading Events Model", type: "EVENT", desc: "Event model for trading and portfolio activities" },
      { name: "Risk Analytics Model", type: "CORE", desc: "Semantic model for risk assessment and monitoring" },
    ],
  },
  {
    industry: "logistics",
    name: "Supply Chain Model",
    description: "Supply chain and logistics data model covering shipment tracking, warehouse management, route optimization, carrier relationships, and inventory visibility across the distribution network.",
    tag: "LOG-CORE",
    entities: [
      { name: "Shipment", desc: "Shipment tracking and delivery management", tables: ["shipments", "shipment_items", "tracking_events"] },
      { name: "Warehouse", desc: "Warehouse locations and capacity management", tables: ["warehouses", "warehouse_zones"] },
      { name: "Route", desc: "Delivery routes and optimization data", tables: ["routes", "route_stops"] },
      { name: "Carrier", desc: "Carrier profiles and service agreements", tables: ["carriers", "carrier_rates"] },
      { name: "Inventory", desc: "Distributed inventory across warehouse network", tables: ["inventory_positions", "stock_transfers"] },
    ],
    events: [
      { name: "Shipment Dispatched", classification: "business", desc: "Triggered when a shipment leaves the warehouse", entity: "Shipment", attrs: ["shipment_id", "origin", "destination"], condFields: ["carrier_id", "priority", "weight"] },
      { name: "Delivery Completed", classification: "business", desc: "Triggered when a shipment is delivered to destination", entity: "Shipment", attrs: ["shipment_id", "delivery_time", "signature"], condFields: ["on_time_status", "condition_code"] },
      { name: "Route Optimized", classification: "system", desc: "Triggered when route optimization recalculates paths", entity: "Route", attrs: ["route_id", "distance", "eta"], condFields: ["traffic_score", "fuel_cost", "stop_count"] },
      { name: "Warehouse Capacity Alert", classification: "integration", desc: "Triggered when warehouse utilization exceeds threshold", entity: "Warehouse", attrs: ["warehouse_id", "utilization_pct", "zone"], condFields: ["utilization_pct", "max_capacity"] },
    ],
    rules: [
      { name: "Delivery SLA Rule", desc: "Validates shipments meet delivery SLA commitments", condFields: ["promised_date", "actual_date", "sla_hours"], failMsg: "Shipment delivery exceeds SLA commitment", deps: [{ name: "Delivery Completed", type: "event" }] },
      { name: "Carrier Performance Rule", desc: "Monitors carrier on-time and damage rates", condFields: ["on_time_rate", "damage_rate", "cost_per_mile"], failMsg: "Carrier performance below contractual standards", deps: [{ name: "Shipment Dispatched", type: "trigger" }] },
      { name: "Capacity Planning Rule", desc: "Ensures warehouse capacity is within operational limits", condFields: ["current_utilization", "max_utilization", "inbound_forecast"], failMsg: "Warehouse capacity exceeds operational threshold", deps: [{ name: "Warehouse Capacity Alert", type: "event" }, { name: "Delivery SLA Rule", type: "rule" }] },
    ],
    semanticModels: [
      { name: "Logistics Core Model", type: "CORE", desc: "Core model for shipment and warehouse management" },
      { name: "Delivery Events Model", type: "EVENT", desc: "Event model for delivery tracking and notifications" },
    ],
  },
  {
    industry: "energy",
    name: "Energy Grid Model",
    description: "Energy grid data model for asset management, smart meter readings, consumption analytics, outage tracking, and predictive maintenance across power generation and distribution networks.",
    tag: "NRG-CORE",
    entities: [
      { name: "Asset", desc: "Grid assets including transformers, lines, and substations", tables: ["assets", "asset_specifications", "asset_locations"] },
      { name: "Meter", desc: "Smart meter devices and configuration", tables: ["meters", "meter_configs"] },
      { name: "Consumption", desc: "Energy consumption readings and aggregations", tables: ["consumption_readings", "consumption_aggregates"] },
      { name: "Outage", desc: "Power outage incidents and restoration tracking", tables: ["outages", "restoration_logs"] },
      { name: "Maintenance", desc: "Preventive and corrective maintenance schedules", tables: ["maintenance_orders", "maintenance_history"] },
      { name: "Generation", desc: "Power generation sources and output data", tables: ["generation_units", "output_readings"] },
    ],
    events: [
      { name: "Outage Detected", classification: "system", desc: "Triggered when a power outage is detected in the grid", entity: "Outage", attrs: ["outage_id", "affected_area", "severity"], condFields: ["affected_customers", "duration_estimate", "grid_section"] },
      { name: "Meter Reading Received", classification: "integration", desc: "Triggered when a smart meter submits a new reading", entity: "Meter", attrs: ["meter_id", "reading_kwh", "timestamp"], condFields: ["reading_type", "variance_pct"] },
      { name: "Maintenance Scheduled", classification: "business", desc: "Triggered when preventive maintenance is scheduled", entity: "Maintenance", attrs: ["order_id", "asset_id", "scheduled_date"], condFields: ["priority", "asset_criticality", "last_service_date"] },
      { name: "Peak Demand Alert", classification: "compliance", desc: "Triggered when grid demand approaches peak capacity", entity: "Consumption", attrs: ["region_id", "demand_mw", "capacity_mw"], condFields: ["demand_pct", "forecast_temp", "time_of_day"] },
    ],
    rules: [
      { name: "Grid Stability Rule", desc: "Monitors grid frequency and voltage stability", condFields: ["frequency_hz", "voltage_variance", "load_balance"], failMsg: "Grid stability parameters outside acceptable range", deps: [{ name: "Outage Detected", type: "event" }, { name: "Peak Demand Alert", type: "event" }] },
      { name: "Meter Accuracy Rule", desc: "Validates meter readings are within expected ranges", condFields: ["reading_value", "expected_range", "calibration_date"], failMsg: "Meter reading outside expected accuracy range", deps: [{ name: "Meter Reading Received", type: "trigger" }] },
      { name: "Maintenance Compliance Rule", desc: "Ensures maintenance schedules meet regulatory requirements", condFields: ["days_since_service", "max_interval", "asset_type"], failMsg: "Asset maintenance overdue per regulatory schedule", deps: [{ name: "Maintenance Scheduled", type: "event" }, { name: "Grid Stability Rule", type: "rule" }] },
      { name: "Emission Threshold Rule", desc: "Monitors emission levels against regulatory caps", condFields: ["co2_output", "nox_output", "emission_cap"], failMsg: "Emission levels exceed regulatory threshold", deps: [{ name: "Peak Demand Alert", type: "event" }] },
    ],
    semanticModels: [
      { name: "Grid Core Model", type: "CORE", desc: "Core model for grid asset and infrastructure management" },
      { name: "Consumption Events Model", type: "EVENT", desc: "Event model for meter readings and consumption tracking" },
      { name: "Outage Analytics Model", type: "CORE", desc: "Semantic model for outage analysis and restoration" },
    ],
  },
  {
    industry: "telecommunications",
    name: "Telecom Network Model",
    description: "Telecommunications data model covering subscriber management, network infrastructure, usage metering, billing operations, and incident management for fixed and mobile network operators.",
    tag: "TEL-CORE",
    entities: [
      { name: "Subscriber", desc: "Subscriber accounts and service plans", tables: ["subscribers", "service_plans", "subscriber_devices"] },
      { name: "Network", desc: "Network infrastructure and topology", tables: ["network_elements", "network_topology"] },
      { name: "Usage", desc: "Voice, data, and messaging usage records", tables: ["usage_records", "cdr_records"] },
      { name: "Billing", desc: "Billing cycles, invoices, and payments", tables: ["invoices", "payments"] },
      { name: "Incident", desc: "Network incidents and trouble tickets", tables: ["incidents", "trouble_tickets"] },
      { name: "Coverage", desc: "Network coverage maps and signal quality", tables: ["coverage_maps", "signal_measurements"] },
    ],
    events: [
      { name: "Service Activated", classification: "business", desc: "Triggered when a new service is activated for a subscriber", entity: "Subscriber", attrs: ["subscriber_id", "plan_id", "activation_date"], condFields: ["plan_type", "credit_check", "device_type"] },
      { name: "Network Incident", classification: "system", desc: "Triggered when a network element reports an incident", entity: "Incident", attrs: ["incident_id", "element_id", "severity"], condFields: ["severity_level", "affected_subscribers", "region"] },
      { name: "Usage Threshold Reached", classification: "integration", desc: "Triggered when subscriber usage approaches plan limits", entity: "Usage", attrs: ["subscriber_id", "usage_pct", "plan_limit"], condFields: ["usage_type", "threshold_pct"] },
      { name: "Invoice Generated", classification: "business", desc: "Triggered when a billing invoice is generated", entity: "Billing", attrs: ["invoice_id", "amount", "due_date"], condFields: ["billing_cycle", "payment_method", "overdue_flag"] },
      { name: "Coverage Degradation", classification: "compliance", desc: "Triggered when signal quality drops below SLA levels", entity: "Coverage", attrs: ["cell_id", "signal_strength", "area"], condFields: ["signal_dbm", "min_threshold", "duration_minutes"] },
    ],
    rules: [
      { name: "Fair Usage Policy", desc: "Enforces fair usage limits on unlimited plans", condFields: ["data_usage_gb", "fair_use_limit", "throttle_speed"], failMsg: "Subscriber data usage exceeds fair use policy limit", deps: [{ name: "Usage Threshold Reached", type: "event" }] },
      { name: "SLA Compliance Rule", desc: "Validates network uptime meets SLA commitments", condFields: ["uptime_pct", "sla_target", "downtime_minutes"], failMsg: "Network uptime below SLA commitment level", deps: [{ name: "Network Incident", type: "event" }, { name: "Coverage Degradation", type: "event" }] },
      { name: "Billing Accuracy Rule", desc: "Validates invoice amounts match usage records", condFields: ["calculated_amount", "invoiced_amount", "variance_pct"], failMsg: "Invoice amount does not match calculated usage charges", deps: [{ name: "Invoice Generated", type: "trigger" }] },
      { name: "Churn Risk Rule", desc: "Identifies subscribers at risk of churning", condFields: ["complaint_count", "usage_trend", "contract_end_date"], failMsg: "Subscriber identified as high churn risk", deps: [{ name: "Fair Usage Policy", type: "rule" }, { name: "SLA Compliance Rule", type: "rule" }] },
    ],
    semanticModels: [
      { name: "Subscriber Core Model", type: "CORE", desc: "Core model for subscriber and service management" },
      { name: "Network Events Model", type: "EVENT", desc: "Event model for network monitoring and incidents" },
      { name: "Billing Analytics Model", type: "CORE", desc: "Semantic model for billing and revenue analytics" },
    ],
  },
];

// ── Generate Domain Models ──────────────────────────────────────────────────

export const domainModels: DomainModel[] = industryConfigs.map((cfg, idx) => {
  const semanticModels = buildSemanticModels(cfg.semanticModels);
  const semanticIds = semanticModels.map((sm) => sm.id);

  const entities: Entity[] = cfg.entities.map((e, i) =>
    buildEntity(e.name, e.desc, e.tables, semanticIds, idx * 10 + i)
  );

  const events: DomainEvent[] = cfg.events.map((e, i) =>
    buildEvent(
      e.name,
      e.classification,
      e.desc,
      e.entity,
      e.attrs,
      e.condFields,
      2 + (i % 3),
      1 + i,
      idx * 10 + i,
    )
  );

  const rules: DomainRule[] = cfg.rules.map((r, i) =>
    buildRule(
      r.name,
      r.desc,
      r.condFields,
      r.failMsg,
      1 + (i % 10),
      30 + i * 15,
      r.deps,
      1 + i,
      idx * 10 + i,
    )
  );

  const versionCount = 3 + (idx % 3);

  return {
    id: mockId("dm"),
    name: cfg.name,
    description: cfg.description,
    industry: cfg.industry,
    version: `${versionCount}.0`,
    icon: "account_tree",
    tags: [cfg.tag, "ACTIVE MODEL"],
    entities,
    events,
    rules,
    semanticModels,
    versionHistory: buildVersionHistory(versionCount, 10 + idx * 5),
    createdAt: daysAgo(180 + idx * 15),
    updatedAt: daysAgo(idx * 3),
  };
});

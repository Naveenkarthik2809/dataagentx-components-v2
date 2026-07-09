# DataAgentX — Product Guide

> Everything you need to understand what DataAgentX is, what problems it solves, and how every part of the platform works — written for anyone, from freshers to senior engineers.

---

## Table of Contents

1. [What is DataAgentX?](#what-is-dataagentx)
2. [The Problem We Solve](#the-problem-we-solve)
3. [How DataAgentX is Different](#how-dataagentx-is-different)
4. [The Agent-First Philosophy](#the-agent-first-philosophy)
5. [Git-First: Everything as Code](#git-first-everything-as-code)
6. [Core Concepts](#core-concepts)
7. [Platform Domains](#platform-domains)
   - [Workspaces & Projects](#1-workspaces--projects)
   - [Data Connections](#2-data-connections)
   - [Connectors](#3-connectors)
   - [Runtimes](#4-runtimes)
   - [Pipelines ⭐](#5-pipelines--key-highlight)
   - [AI Agents ⭐](#6-ai-agents)
   - [AI Models](#7-ai-models)
   - [Semantic Models ⭐](#8-semantic-models--key-highlight)
   - [Domain Models ⭐](#9-domain-models--key-highlight)
   - [Schema Discovery & Lineage](#10-schema-discovery--lineage)
   - [Reports & Dashboards](#11-reports--dashboards)
   - [Contracts (Data Quality)](#12-contracts-data-quality)
   - [Policies (Governance)](#13-policies-governance)
   - [Operations & Monitoring](#14-operations--monitoring)
   - [User Management & Security](#15-user-management--security)
   - [Billing & Usage](#16-billing--usage)
   - [Audit Logs](#17-audit-logs)
8. [Use Cases](#use-cases)
9. [How It All Connects](#how-it-all-connects)
10. [Glossary](#glossary)

---

## What is DataAgentX?

DataAgentX is a **unified data platform** that helps organizations move, transform, and understand their data — all from one place.

Think of it as a control center where you can:
- **Prompt** the AI to do anything — build pipelines, create models, manage connections, all through conversation
- **Connect** to any data source (databases, cloud storage, SaaS apps)
- **Build pipelines** visually or through AI prompts to move and transform data
- **Run AI agents** that automate repetitive data tasks and orchestrate entire workflows
- **Model your data** so everyone in the organization speaks the same language
- **Version everything** in Git — sync with GitHub, import repos, use CI/CD workflows
- **Monitor everything** with real-time dashboards and alerts

It is designed to be **generic** — it works across industries (healthcare, finance, retail, manufacturing) and across cloud platforms (Snowflake, Databricks, and more).

---

## The Problem We Solve

Modern organizations face these data challenges:

| Challenge | What happens today |
|-----------|-------------------|
| **Data is scattered** | Data lives in 10+ systems — databases, APIs, spreadsheets, cloud storage. Getting a unified view is painful. |
| **Pipelines are fragile** | Teams write custom scripts to move data. When something breaks at 2 AM, nobody knows why. |
| **No single source of truth** | Marketing calls it "revenue," Finance calls it "bookings." Same data, different meanings. |
| **Manual repetitive work** | Data engineers spend hours on tasks that could be automated — schema changes, quality checks, report generation. |
| **Governance is an afterthought** | Nobody knows who accessed what data, when, or why. Compliance audits are a nightmare. |
| **Tools don't talk to each other** | You need Fivetran for ingestion, dbt for transformation, Airflow for orchestration, Looker for reporting — each with its own login, billing, and learning curve. |

**DataAgentX solves all of this in one platform.**

---

## How DataAgentX is Different

| Existing Tools | DataAgentX Advantage |
|---------------|---------------------|
| Fivetran / Airbyte (ingestion only) | We do ingestion + transformation + orchestration + AI in one platform |
| dbt (transformation only, code-heavy) | Visual pipeline builder + AI prompts — no SQL expertise needed for basic flows |
| Airflow / Dagster (orchestration, complex setup) | Built-in durable workflows with zero infrastructure management |
| Looker / Metabase (reporting only) | Reports are connected to the same pipelines that produce the data |
| Separate AI tools (ChatGPT, custom scripts) | AI agents are first-class citizens — they run inside your data platform with full context |
| Multiple vendor logins and billing | One workspace, one team, one bill |
| Tools with no version control | Git-first — every config, pipeline, and model is version-controlled and synced to GitHub |
| Platforms that require clicking through UIs | Agent-first — operate the entire platform through natural language prompts |
| No import/export capability | Import existing GitHub repos and load all services into the platform instantly |

**Key design principles:**

1. **Agent-First** — Every service in the platform is controllable through AI prompts. You can build pipelines, create models, manage connections, and run operations entirely through natural language
2. **Git-First** — All configurations, pipelines, models, and operations are version-controlled. Import existing repos, sync with GitHub, and treat your data platform like code
3. **Generic, not opinionated** — Works with any industry, any cloud, any data source
4. **Visual-first** — Build pipelines by dragging nodes on a canvas, not writing YAML — or just tell the AI what you want
5. **Multi-tenant** — Every team gets their own isolated workspace
6. **Observable** — Every action is logged, every pipeline run is tracked, every change is auditable

---

## The Agent-First Philosophy

DataAgentX is not just "a platform with AI features." It is **agent-first** — meaning the entire platform is designed to be operated through AI prompts.

**What does agent-first mean?**

Every single service in DataAgentX — pipelines, connections, models, reports, governance — can be fully controlled through natural language. You don't have to click buttons or fill forms (though you can). You can simply tell the AI what you want:

| Instead of... | You just say... |
|---------------|-----------------|
| Clicking through 5 forms to create a connection | "Connect to my PostgreSQL database at db.company.com" |
| Dragging nodes on a canvas to build a pipeline | "Create a pipeline that syncs orders from Salesforce to Snowflake daily" |
| Navigating to settings to create a semantic model | "Build a semantic model for our e-commerce data with revenue and customer metrics" |
| Manually checking data quality | "Set up a contract that alerts me if the orders table has nulls in customer_id" |
| Writing SQL to explore data | "Show me the top 10 customers by revenue this quarter" |

**Why this matters:**
- **Speed** — Describe what you want in 10 seconds instead of clicking through 10 screens
- **Accessibility** — Non-technical users can operate the entire platform through conversation
- **Automation** — Agents can orchestrate other agents, creating fully autonomous data workflows
- **Consistency** — AI follows best practices every time, reducing human error

**Agentic orchestration:**
The platform doesn't just respond to prompts — it can orchestrate entire workflows autonomously. An agent can:
1. Detect a new table in your source system
2. Automatically create a pipeline to ingest it
3. Build a semantic model mapping
4. Set up quality contracts
5. Notify the team when everything is ready

This is **fully agentic orchestration** — the AI doesn't just assist, it operates.

---

## Git-First: Everything as Code

DataAgentX treats your data platform like a software project. Every configuration, pipeline, model, and operation is stored in Git.

**What gets version-controlled:**
- Pipeline definitions (nodes, connections, configurations)
- Semantic models (tables, mappings, metrics, rules)
- Domain models (entities, events, business rules)
- Agent configurations (prompts, tools, RAG contexts)
- Connection configs (without secrets)
- Policies and contracts
- Reports and dashboard definitions

**GitHub Integration:**

| Feature | What it does |
|---------|-------------|
| **Sync to GitHub** | Push all your platform configurations to a GitHub repository |
| **Import from GitHub** | Import an existing repository and load all data/services into DataAgentX |
| **GitHub Workflows** | Trigger CI/CD pipelines, run validations, deploy changes via GitHub Actions |
| **Branch-based development** | Work on changes in a branch, review via PR, merge to deploy |
| **Version history** | See who changed what, when, and why — with full diff support |

**Import existing repositories:**
If your team already has dbt models, SQL scripts, or pipeline configs in a GitHub repo, you can import them directly into DataAgentX. The platform reads the repository structure and loads everything — models, transformations, configurations — into the platform as first-class objects.

**Why Git-first matters:**
- **Collaboration** — Multiple team members can work on the same pipeline without conflicts
- **Rollback** — Made a mistake? Revert to any previous version instantly
- **Review** — Use pull requests to review changes before they go live
- **CI/CD** — Automate testing and deployment through GitHub workflows
- **Portability** — Your configurations are never locked into the platform. Export anytime.
- **Compliance** — Full change history satisfies audit requirements

**GitHub Workflows & Orchestration:**
DataAgentX integrates with GitHub Actions to provide complete CI/CD for your data platform:
- Run data quality tests on every PR
- Deploy pipeline changes to staging automatically
- Promote to production after approval
- Trigger pipeline runs from GitHub events
- Sync platform state with repository state

---

## Core Concepts

Before diving into each domain, here are the foundational ideas:

### Workspace
Your team's private space. Everything you create — pipelines, connections, agents, models — lives inside a workspace. Think of it like a Google Workspace or Slack workspace.

### Pipeline
A series of steps that move and transform data. You build it visually (like a flowchart) and the platform executes it reliably, even if something fails midway.

### Connector
A plug-in that knows how to talk to a specific system. There's a PostgreSQL connector, a Snowflake connector, an S3 connector, etc. You don't write integration code — you just configure the connector.

### Runtime
The engine where your data transformations actually execute. Today that's Snowflake or Databricks. The platform sends your SQL/Python code to the runtime and gets results back.

### Agent
An AI-powered worker that can perform tasks autonomously — like monitoring data quality, generating reports, or answering questions about your data.

---

## Platform Domains

---

### 1. Workspaces & Projects

**What it is:**
A workspace is the top-level container for your team. Everything you do in DataAgentX happens inside a workspace.

**Why it matters:**
- Teams need isolation — marketing shouldn't accidentally break engineering's pipelines
- Organizations need control — who can see what, who can change what

**How it works:**
- Each organization gets one or more workspaces
- Inside a workspace, you create **Projects** to organize related work (e.g., "Q4 Analytics," "Customer 360")
- Projects can be tagged with environments: DEV, STAGING, PROD
- Team members are invited to workspaces with specific roles

**Real-world analogy:**
A workspace is like a department in a company. A project is like a specific initiative within that department.

---

### 2. Data Connections

**What it is:**
A saved connection to an external data system — your PostgreSQL database, your Snowflake warehouse, your S3 bucket, your Salesforce account.

**Why it matters:**
- You configure the connection once, then reuse it across all your pipelines
- Credentials are encrypted and never exposed
- You can test connections before using them

**How it works:**
- Pick a connector type (e.g., "PostgreSQL")
- Fill in the connection details (host, port, username, password)
- Click "Test" to verify it works
- Save it — now any pipeline in your workspace can use this connection

**Two directions:**
- **Source** — you read data FROM this system (e.g., extract customer records from Salesforce)
- **Destination** — you write data TO this system (e.g., load transformed data into Snowflake)

---

### 3. Connectors

**What it is:**
The plug-in system that makes DataAgentX work with any data source. Each connector is a self-contained module that knows how to communicate with a specific type of system.

**Why it matters:**
- Adding support for a new data source doesn't require changing the core platform
- Each connector handles its own quirks (pagination, authentication, rate limits)
- The platform is extensible — new connectors can be added without downtime

**Available connectors:**

| Connector | Category | What it connects to |
|-----------|----------|-------------------|
| PostgreSQL | Database | Any PostgreSQL database |
| MySQL | Database | Any MySQL/MariaDB database |
| MongoDB | Database | MongoDB document databases |
| Snowflake | Warehouse | Snowflake data warehouse |
| BigQuery | Warehouse | Google BigQuery |
| S3 | File Storage | Amazon S3 buckets (CSV, Parquet, JSON files) |
| Salesforce | SaaS | Salesforce CRM |
| QuickBooks | SaaS | QuickBooks accounting |
| GitHub | SaaS | GitHub repositories and data |
| HTTP/API | API | Any REST API endpoint |
| File | File | Local or uploaded files |

**What every connector can do:**
- Connect and disconnect
- Test the connection (is it reachable? are credentials valid?)
- Discover schema (what tables/collections exist?)
- Read data (extract records)
- Write data (load records)
- Batch extraction (efficiently pull millions of rows)

**Generic design:**
The connector system uses a "plug in / plug out" architecture. Every connector follows the same interface. This means the pipeline engine doesn't care whether it's reading from PostgreSQL or Salesforce — it just calls `read()` and gets data back.

---

### 4. Runtimes

**What it is:**
A runtime is the compute engine where your data transformations actually run. When you write SQL or Python in a pipeline, it doesn't run on the DataAgentX server — it runs on the runtime.

**Why it matters:**
- Your data stays in your cloud (Snowflake, Databricks) — DataAgentX orchestrates, it doesn't store your business data
- You get the full power of enterprise-grade compute engines
- You can switch runtimes without rewriting pipelines

**Available runtimes:**

| Runtime | Best for |
|---------|----------|
| **Snowflake** | SQL-heavy transformations, large-scale analytics, Snowpark (Python on Snowflake) |
| **Databricks** | Spark-based processing, ML workloads, Delta Lake |
| **DataAgentX** | Platform-managed operations (internal use) |

**What a runtime can do:**
- Execute SQL queries
- Execute Python/DataFrame code (Snowpark, PySpark)
- Discover schema (browse databases, schemas, tables, columns)
- Stage files (upload Parquet files for bulk loading)
- Bulk load data (COPY INTO operations)
- Create/alter/drop tables (DDL operations)
- Preview query results

**How it connects to pipelines:**
When you create a pipeline, you assign it a runtime. All SQL and Python nodes in that pipeline execute on that runtime. The platform handles connection pooling, session management, error retry, and cleanup.

---

### 5. Pipelines ⭐ (Key Highlight)

**What it is:**
The heart of DataAgentX. A pipeline is a visual workflow that moves and transforms data — from source systems, through transformations, into target tables. Pipelines support **fully agentic orchestration** — you can build, modify, and run them entirely through AI prompts.

**Why it matters:**
- No more fragile scripts running on someone's laptop
- Visual design means anyone can understand what the pipeline does
- **Agent-first:** Say "Create a pipeline that loads customer data from PostgreSQL to Snowflake" and it's done
- Built-in retry, error handling, and monitoring
- Full execution history — see every run, every error, every metric
- **Git-synced:** Pipeline definitions are version-controlled, reviewable via PRs, and deployable via CI/CD

**Two types of pipelines:**

| Type | Purpose | Typical nodes |
|------|---------|---------------|
| **Orchestration** | Move data from A to B (ELT) | Source → Mapping → Create Table → Load |
| **Transformation** | Transform data already in your warehouse | Table Input → SQL → Python → Output |

**How you build a pipeline:**
1. Open the visual canvas (drag-and-drop editor)
2. Add nodes (source, SQL, Python, mapping, etc.)
3. Connect nodes with edges (data flows from left to right)
4. Configure each node (which table? what SQL? what mapping?)
5. Click "Run" — the platform executes it reliably

**Pipeline nodes (building blocks):**

| Node Type | What it does |
|-----------|-------------|
| **Source** | Extracts data from a connected source system |
| **SQL** | Runs a SQL query on the runtime |
| **Python** | Runs Python code (Snowpark/PySpark) on the runtime |
| **Mapping** | Maps columns from source to target (rename, transform, filter) |
| **Create Table** | Creates a new table in the runtime |
| **Bridge/Output** | Writes results to a target table |

**Execution features:**
- **Durable execution** — if the platform crashes mid-pipeline, it resumes from where it left off
- **Real-time logs** — watch your pipeline execute step by step
- **Cancellation** — stop a running pipeline at any time
- **Dry run** — test your pipeline without actually writing data
- **Retry** — automatically retry failed steps with exponential backoff
- **Scheduling** — run pipelines on a cron schedule (e.g., every day at 6 AM)
- **Concurrency control** — prevent the same pipeline from running twice simultaneously

---

### 6. AI Agents

**What it is:**
AI agents are the primary interface to DataAgentX. They are autonomous workers powered by large language models (LLMs) that can control every service in the platform — build pipelines, manage connections, create models, run reports, and orchestrate entire workflows through natural language.

**Why it matters:**
- **The platform IS the agent** — you don't use agents as a feature, you use agents to operate the entire platform
- Automate repetitive data tasks (quality checks, report generation, anomaly detection)
- Give non-technical users a natural language interface to their data
- Agents have full context — they know your schemas, your pipelines, your business rules
- Agents can orchestrate other agents — creating fully autonomous data workflows

**How an agent works:**
1. You create an agent and assign it a model (GPT-4, Claude, Gemini, etc.)
2. You give it prompts (instructions on how to behave)
3. You give it tools (actions it can take — call APIs, run queries, send webhooks, control platform services)
4. You give it RAG contexts (knowledge bases it can search)
5. You trigger it — manually, on a schedule, via API, or through conversation

**Agent components:**

| Component | Purpose |
|-----------|---------|
| **Model** | The LLM brain (OpenAI, Anthropic, Google) |
| **Prompts** | Instructions that guide the agent's behavior |
| **Tools** | Actions the agent can perform (platform operations, webhook calls, API requests) |
| **RAG Contexts** | Knowledge bases the agent can search for relevant information |

**Fully agentic orchestration:**
Agents don't just respond to questions — they can autonomously operate the platform:
- "Set up a complete data pipeline from our CRM to Snowflake" → Agent creates connection, builds pipeline, configures scheduling, sets up monitoring
- "Our schema changed, update everything" → Agent detects changes, updates pipelines, modifies semantic models, validates contracts
- "Prepare the monthly analytics" → Agent runs pipelines, generates reports, sends notifications

**Example agents:**
- "Platform Operator" — builds and manages pipelines, connections, and models through conversation
- "Data Quality Monitor" — checks for null values, duplicates, and schema drift every morning
- "Report Generator" — creates weekly summary reports and emails them to stakeholders
- "Schema Assistant" — answers questions like "What tables contain customer email addresses?"
- "Pipeline Debugger" — analyzes failed pipeline runs and suggests fixes
- "Onboarding Agent" — imports a GitHub repo and sets up the entire platform configuration

**Monitoring:**
Every agent run is tracked. You can see when it ran, what it did, whether it succeeded, and how long it took.

---

### 7. AI Models

**What it is:**
A registry of AI/LLM models available in your workspace. This is where you configure which models your agents can use.

**Why it matters:**
- Centralized management of AI model access
- Compare model performance (cost, speed, quality)
- Switch models without changing agent logic

**How it works:**
- Register models from supported providers (OpenAI, Anthropic, Google)
- Configure API keys and base URLs
- Assign models to agents
- Track usage and evaluate performance

**Supported providers:**
- **OpenAI** — GPT-4, GPT-4o, GPT-3.5
- **Anthropic** — Claude 3.5, Claude 3
- **Google** — Gemini Pro, Gemini Ultra

---

### 8. Semantic Models ⭐ (Key Highlight)

**What it is:**
A semantic model is a **business-friendly layer** on top of your raw data. It translates database tables and columns into terms that business users understand. This is one of DataAgentX's most powerful differentiators.

**Why it matters:**
- Raw data is messy — column names like `cust_ltv_90d` mean nothing to a business user
- A semantic model says: "This column means Customer Lifetime Value over the last 90 days"
- It creates a single source of truth — everyone agrees on what "revenue" means
- It enables self-service analytics — business users can explore data without knowing SQL
- **Agent-powered:** You can build and maintain semantic models entirely through prompts ("Create a semantic model for our e-commerce data")
- **Git-synced:** Semantic models are version-controlled and can be imported/exported via GitHub

**What a semantic model contains:**

| Component | What it defines |
|-----------|----------------|
| **Tables** | Which physical tables are part of this model |
| **Mappings** | How physical columns map to business terms |
| **Relations** | How tables relate to each other (joins) |
| **Metrics** | Business KPIs and measures (e.g., "Monthly Revenue = SUM(amount) WHERE status='paid'") |
| **Validation Rules** | Data quality expectations (e.g., "email must not be null") |
| **Security** | Who can access which parts of the model |

**Example:**
Your database has tables `orders`, `order_items`, `customers`. Your semantic model defines:
- "Customer" = `customers` table
- "Order Value" = `SUM(order_items.price * order_items.quantity)`
- "Active Customer" = customer with an order in the last 90 days
- Relation: Customer → Orders (one-to-many via customer_id)

Now anyone in the organization can ask "How many active customers do we have?" and get a consistent answer.

---

### 9. Domain Models ⭐ (Key Highlight)

**What it is:**
A domain model is an **industry-specific template** that defines the standard entities, events, and business rules for a particular industry. Another key differentiator of DataAgentX.

**Why it matters:**
- Every healthcare company deals with Patients, Encounters, Claims, Providers
- Every retail company deals with Products, Orders, Customers, Inventory
- Instead of starting from scratch, you pick a domain model and customize it
- It accelerates onboarding — new team members immediately understand the data structure
- **Agent-powered:** Tell the AI "Set up a healthcare domain model" and it creates the complete structure
- **Git-synced:** Domain models are stored in Git, shareable across teams and organizations

**Supported industries:**
- Healthcare
- Insurance
- Manufacturing
- Retail
- Finance
- Logistics
- Energy
- Telecommunications

**What a domain model contains:**

| Component | What it defines |
|-----------|----------------|
| **Entities** | The core business objects (Patient, Order, Invoice, Product) |
| **Events** | Things that happen in the business (Order Placed, Payment Received, Claim Filed) |
| **Rules** | Business rules and constraints (An order must have at least one item, A claim cannot exceed policy limit) |

**Example (Healthcare):**
- Entities: Patient, Provider, Encounter, Claim, Medication
- Events: Patient Admitted, Claim Submitted, Prescription Filled
- Rules: A claim must reference a valid encounter, Medication requires provider authorization

**Difference from Semantic Models:**
- **Semantic Model** = how your actual data maps to business terms (specific to your database)
- **Domain Model** = the ideal structure for your industry (a template/reference)

---

### 10. Schema Discovery & Lineage

**What it is:**
Tools to explore and understand your data — what tables exist, what columns they have, where data comes from, and where it goes.

**Why it matters:**
- Before building a pipeline, you need to know what data is available
- Before changing a table, you need to know what depends on it
- Compliance teams need to trace sensitive data from source to destination

**Schema Discovery:**
- Browse your runtime's databases, schemas, and tables
- See column names, data types, and constraints
- Preview actual data (first N rows)
- All without leaving the platform

**Schema Lineage:**
- Track how data flows from source to destination
- See which pipelines produce which tables
- Understand the impact of changes ("If I rename this column, what breaks?")
- Version history — see how schemas evolved over time

**Namespaces:**
Data is organized into logical layers:
- `raw` — data as it arrives from source systems
- `staging` — cleaned and validated data
- `analytics` — transformed data ready for reporting
- `public` — shared datasets available to all teams

---

### 11. Reports & Dashboards

**What it is:**
Built-in reporting and analytics capabilities. Create reports, build dashboards, schedule automated delivery, and get AI-powered insights.

**Why it matters:**
- No need for a separate BI tool for basic reporting
- Reports are connected to the same data your pipelines produce — always fresh
- Schedule reports to run automatically and deliver results

**Features:**

| Feature | What it does |
|---------|-------------|
| **Explorer** | Browse and query your data interactively |
| **Builder** | Create custom reports with drag-and-drop |
| **Dashboards** | Combine multiple reports into a single view |
| **Scheduled** | Run reports on a schedule (daily, weekly, monthly) |
| **Insights** | AI-generated observations about your data trends |

---

### 12. Contracts (Data Quality)

**What it is:**
Data contracts define expectations about your data — what shape it should be in, how fresh it should be, and what quality standards it must meet.

**Why it matters:**
- Downstream consumers need guarantees ("This table will have data by 8 AM every day")
- Data quality issues should be caught early, not discovered in a board meeting
- Contracts create accountability between data producers and consumers

**How it works:**
- Define a contract (e.g., "The `orders` table must have no null `customer_id` values")
- Validate the contract against actual data
- Get pass/fail results with details on what violated the contract
- Set up alerts when contracts are broken

---

### 13. Policies (Governance)

**What it is:**
Data governance policies that define rules about how data should be handled — access control, retention, masking, and compliance requirements.

**Why it matters:**
- Regulations (GDPR, HIPAA, SOC2) require documented data handling policies
- Teams need clear rules about who can access sensitive data
- Policies prevent accidental exposure of PII or confidential information

**Examples:**
- "Customer email addresses must be masked in non-production environments"
- "Financial data older than 7 years must be archived"
- "Only users with 'compliance' role can access PII columns"

---

### 14. Operations & Monitoring

**What it is:**
A real-time operations dashboard that shows the health of your entire data platform — pipeline runs, agent executions, system performance, and alerts.

**Why it matters:**
- Know immediately when something breaks
- Understand performance trends over time
- Acknowledge and resolve alerts before they impact business users

**What you can monitor:**

| View | What it shows |
|------|--------------|
| **Dashboard** | Overall system health at a glance |
| **Agent Runs** | History of all AI agent executions |
| **Alerts** | Active alerts that need attention (acknowledge/resolve) |
| **Performance** | Query execution times, pipeline durations, resource usage |
| **Usage** | How much compute, storage, and API calls your workspace is consuming |

**Alert lifecycle:**
1. Alert fires (e.g., "Pipeline X failed 3 times in a row")
2. Team member acknowledges it ("I'm looking into this")
3. Issue is fixed
4. Alert is resolved

---

### 15. User Management & Security

**What it is:**
Complete identity and access management — who can log in, what they can see, and what they can do.

**Why it matters:**
- Not everyone should have the same access level
- Compliance requires knowing who did what
- Teams need to collaborate without stepping on each other's work

**Roles:**

| Role | What they can do |
|------|-----------------|
| **Superadmin** | Everything — manage users, configure system settings, access all data |
| **Editor** | Create and modify resources — pipelines, agents, connections, models |
| **Viewer** | Read-only access — view dashboards, browse data, see reports |

**Security layers:**
1. **Authentication** — Keycloak handles login (supports SSO, social login, MFA)
2. **Authorization** — Role-based access control on every API endpoint
3. **Workspace isolation** — Data in one workspace is invisible to another
4. **Credential encryption** — All passwords and API keys are encrypted at rest
5. **Audit trail** — Every action is logged with who, what, when

---

### 16. Billing & Usage

**What it is:**
Track workspace resource consumption and manage billing.

**Why it matters:**
- Organizations need visibility into costs
- Usage data helps optimize resource allocation
- Billing records provide accountability

**What it tracks:**
- Compute usage (pipeline runs, query executions)
- Storage consumption
- API call volume
- Monthly billing periods with line-item breakdowns
- Payment status (paid, pending, overdue)

---

### 17. Audit Logs

**What it is:**
An immutable, append-only record of every significant action taken in the platform.

**Why it matters:**
- Compliance (SOC2, HIPAA, GDPR) requires audit trails
- Security investigations need to trace who did what
- Change management — understand why something changed

**What gets logged:**
- Create, update, delete operations on any resource
- Login and logout events
- Pipeline executions
- Configuration changes
- Data exports and imports

**Key properties:**
- **Immutable** — audit logs cannot be edited or deleted by anyone
- **Timestamped** — every entry has a precise timestamp
- **Attributed** — every entry records which user performed the action
- **Searchable** — filter by user, resource type, action, or time range

---

## Use Cases

### Use Case 1: Daily Sales Data Pipeline

**Scenario:** A retail company needs to pull sales data from their PostgreSQL transactional database into Snowflake every morning for analytics.

**How DataAgentX solves it:**
1. Create a **Data Connection** to the PostgreSQL source
2. Configure **Snowflake** as the runtime
3. Build a **Pipeline**: Source (PostgreSQL) → Mapping (rename columns) → Load (Snowflake table)
4. Schedule it to run at 6 AM daily
5. Set up a **Contract** that validates row counts and freshness
6. Monitor via **Operations** dashboard

---

### Use Case 2: Multi-Source Customer 360

**Scenario:** A company has customer data in Salesforce (CRM), PostgreSQL (transactions), and S3 (clickstream logs). They want a unified customer view.

**How DataAgentX solves it:**
1. Create **Connectors** for Salesforce, PostgreSQL, and S3
2. Build three **Source Pipelines** to extract into Snowflake staging tables
3. Build a **Transformation Pipeline** with SQL nodes to join and deduplicate
4. Define a **Semantic Model** that maps the unified table to business terms
5. Create a **Report** dashboard showing customer metrics

---

### Use Case 3: AI-Powered Data Quality Monitoring

**Scenario:** A healthcare company needs to ensure patient data meets quality standards before it's used for billing.

**How DataAgentX solves it:**
1. Define a **Domain Model** (Healthcare) with Patient, Encounter, Claim entities
2. Create **Contracts** with validation rules (no null patient IDs, valid date ranges)
3. Build an **AI Agent** that runs daily, checks contracts, and alerts the team on Slack via webhook
4. Track all validations in **Audit Logs** for HIPAA compliance

---

### Use Case 4: Self-Service Analytics for Business Users

**Scenario:** Marketing wants to explore campaign performance data without asking the data team for every query.

**How DataAgentX solves it:**
1. Data team builds pipelines that produce clean analytics tables
2. Data team creates a **Semantic Model** with business-friendly names and pre-defined metrics
3. Marketing uses the **Reports Explorer** to query data using the semantic layer
4. **Policies** ensure marketing can only see their own campaign data, not finance data

---

### Use Case 5: Import Existing Repository into DataAgentX

**Scenario:** A team already has dbt models, SQL transformations, and pipeline configs in a GitHub repository. They want to bring everything into DataAgentX without starting over.

**How DataAgentX solves it:**
1. Connect your **GitHub account** via OAuth
2. Select the repository to import
3. DataAgentX scans the repo structure and automatically loads:
   - SQL files → Pipeline SQL nodes
   - Model definitions → Semantic/Domain models
   - Configuration files → Connection and runtime configs
   - Documentation → Agent RAG contexts
4. Everything is now manageable through the visual UI or AI prompts
5. Changes sync back to GitHub — edit in DataAgentX, commit to repo automatically

---

### Use Case 6: Fully Agentic Platform Operation

**Scenario:** A startup with a small data team wants to set up their entire data platform through conversation, without learning a complex UI.

**How DataAgentX solves it:**
1. Open the AI chat and say: "I have a PostgreSQL database and want to set up analytics in Snowflake"
2. Agent asks clarifying questions: "What tables do you want to sync? How often?"
3. Agent creates connections, builds pipelines, sets up scheduling — all autonomously
4. Say: "Create a semantic model for our e-commerce data" → Agent builds it from your schema
5. Say: "Set up daily quality checks" → Agent creates contracts and monitoring
6. Say: "Push everything to our GitHub repo" → Agent syncs all configs to version control
7. The entire platform is operational — built through conversation in minutes

---

### Use Case 7: Multi-Cloud Data Migration

**Scenario:** A company is migrating from on-premise PostgreSQL to Snowflake, but needs to run both in parallel during transition.

**How DataAgentX solves it:**
1. Set up **PostgreSQL connector** (source) and **Snowflake runtime** (target)
2. Build **Pipelines** for each table that needs to migrate
3. Use **Schema Discovery** to compare source and target schemas
4. Use **Schema Lineage** to track which tables have been migrated
5. Run pipelines on schedule until migration is complete
6. Switch the runtime — pipelines continue working on the new platform

---

## How It All Connects

Here's how the domains work together in a typical workflow:

```
┌─────────────────────────────────────────────────────────────────────┐
│                         USER JOURNEY                                  │
│                                                                      │
│  1. SETUP                                                            │
│     Create Workspace → Invite Team → Assign Roles                    │
│                                                                      │
│  2. CONNECT                                                          │
│     Add Data Connections → Test → Discover Schema                    │
│                                                                      │
│  3. MODEL                                                            │
│     Pick Domain Model (industry template)                            │
│     Build Semantic Model (map your actual data)                      │
│                                                                      │
│  4. BUILD                                                            │
│     Create Pipeline → Add Nodes → Configure → Test (Dry Run)        │
│                                                                      │
│  5. AUTOMATE                                                         │
│     Schedule Pipelines → Create AI Agents → Set Contracts            │
│                                                                      │
│  6. GOVERN                                                           │
│     Define Policies → Monitor Operations → Review Audit Logs         │
│                                                                      │
│  7. CONSUME                                                          │
│     Explore Reports → Build Dashboards → Get AI Insights             │
│                                                                      │
└─────────────────────────────────────────────────────────────────────┘
```

**Data flow through the platform:**

```
External Sources          DataAgentX Platform              Runtimes (Your Cloud)
─────────────────    ──────────────────────────────    ─────────────────────────

 PostgreSQL ─────┐                                     ┌──── Snowflake
 MySQL ──────────┤   Connectors → Pipeline Engine  ────┤
 Salesforce ─────┤        ↓              ↓             ├──── Databricks
 S3 ─────────────┤   Extract         Transform        │
 APIs ───────────┘        ↓              ↓             └──── Target Tables
                     Stage Files    Execute SQL/Python
                          ↓              ↓
                     Bulk Load      Write Results
                          ↓              ↓
                    ┌─────────────────────────────┐
                    │   Monitoring & Governance    │
                    │   • Transfer Runs tracked    │
                    │   • Contracts validated      │
                    │   • Audit logs recorded      │
                    │   • Alerts fired if needed   │
                    └─────────────────────────────┘
```

---

## Glossary

| Term | Definition |
|------|-----------|
| **Agent-First** | Design philosophy where every platform service is controllable through AI prompts |
| **Git-First** | Design philosophy where all configurations are version-controlled in Git |
| **Agentic Orchestration** | AI agents autonomously operating platform services without human intervention |
| **Workspace** | An isolated environment for a team, containing all their resources |
| **Project** | A logical grouping of related resources within a workspace |
| **Connector** | A module that knows how to communicate with a specific data system |
| **Runtime** | The compute engine (Snowflake/Databricks) where transformations execute |
| **Pipeline** | A visual workflow that moves and transforms data |
| **Node** | A single step in a pipeline (source, SQL, Python, mapping, etc.) |
| **Draft** | The saved state of a pipeline's visual design (nodes + connections) |
| **Transfer Run** | A record of a single pipeline/agent execution with status and metrics |
| **Agent** | An AI-powered worker that performs tasks autonomously |
| **RAG** | Retrieval-Augmented Generation — giving an AI agent access to a knowledge base |
| **Semantic Model** | A business-friendly layer that maps raw data to business terms |
| **Domain Model** | An industry-specific template defining standard entities and rules |
| **Contract** | A data quality agreement defining expectations about data shape and freshness |
| **Policy** | A governance rule about how data should be handled |
| **Schema Discovery** | Browsing available databases, tables, and columns on a runtime |
| **Schema Lineage** | Tracking how data flows from source to destination across the platform |
| **Staging** | A temporary area where files are uploaded before bulk loading into tables |
| **ELT** | Extract-Load-Transform — load raw data first, transform in the warehouse |
| **ETL** | Extract-Transform-Load — transform data before loading into the target |
| **OIDC** | OpenID Connect — the authentication protocol used for login |
| **RBAC** | Role-Based Access Control — permissions based on user roles |
| **Dry Run** | Testing a pipeline without actually writing data |
| **Cron** | A scheduling format (e.g., "0 6 * * *" means "every day at 6 AM") |
| **GitHub Sync** | Bidirectional synchronization between DataAgentX and a GitHub repository |
| **Import Repo** | Loading an existing GitHub repository's contents into the DataAgentX platform |

---

*This document is maintained alongside the codebase. Last updated: May 2026.*

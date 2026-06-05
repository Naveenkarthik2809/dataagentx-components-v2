-- ============================================================
-- Script Component Test: SQL Scripts
-- Table: DATAAGENTX_DEV.PUBLIC."Postgres10"
-- ============================================================

-- 1. Basic SELECT with filtering
SELECT "id", "name", "gender", "dob", "blood"
FROM DATAAGENTX_DEV.PUBLIC."Postgres10"
WHERE "gender" = 'Female'
  AND "dob" >= '1990-01-01'
ORDER BY "dob" DESC
LIMIT 100;

-- 2. Aggregation: Count patients by blood type and gender
SELECT "blood",
       "gender",
       COUNT(*) AS patient_count,
       MIN("dob") AS oldest_dob,
       MAX("dob") AS youngest_dob
FROM DATAAGENTX_DEV.PUBLIC."Postgres10"
GROUP BY "blood", "gender"
ORDER BY patient_count DESC;

-- 3. Data transformation: Mask contact info and create age column
SELECT "id",
       "uuid",
       "name",
       DATEDIFF('YEAR', "dob", CURRENT_DATE()) AS age,
       "gender",
       "blood",
       CONCAT(LEFT("contact", 3), '****', RIGHT("contact", 3)) AS masked_contact,
       CONCAT(LEFT("electronic_mail", 2), '***@***') AS masked_email,
       "chronic",
       "health_insurance",
       "created_at"
FROM DATAAGENTX_DEV.PUBLIC."Postgres10";

-- 4. Create a derived table: High-risk patients (chronic conditions + no insurance)
CREATE OR REPLACE TABLE DATAAGENTX_DEV.PUBLIC."Postgres10_HighRisk" AS
SELECT "id",
       "uuid",
       "name",
       "gender",
       "dob",
       "chronic",
       "pharmacological",
       "health_insurance",
       "emergency_contact"
FROM DATAAGENTX_DEV.PUBLIC."Postgres10"
WHERE "chronic" IS NOT NULL
  AND "chronic" != ''
  AND ("health_insurance" IS NULL OR "health_insurance" = '');

-- 5. Update: Normalize gender values
UPDATE DATAAGENTX_DEV.PUBLIC."Postgres10"
SET "gender" = CASE
    WHEN UPPER("gender") IN ('M', 'MALE') THEN 'Male'
    WHEN UPPER("gender") IN ('F', 'FEMALE') THEN 'Female'
    ELSE 'Other'
END
WHERE "gender" NOT IN ('Male', 'Female');

-- 6. Deduplication: Find and remove duplicate UUIDs
DELETE FROM DATAAGENTX_DEV.PUBLIC."Postgres10"
WHERE "id" NOT IN (
    SELECT MIN("id")
    FROM DATAAGENTX_DEV.PUBLIC."Postgres10"
    GROUP BY "uuid"
);

-- 7. Window function: Rank patients by creation date within each blood type
SELECT "id",
       "name",
       "blood",
       "created_at",
       ROW_NUMBER() OVER (PARTITION BY "blood" ORDER BY "created_at" DESC) AS rank_in_blood_group
FROM DATAAGENTX_DEV.PUBLIC."Postgres10";

-- 8. Pivot: Chronic conditions summary
SELECT "chronic",
       COUNT(*) AS total,
       SUM(CASE WHEN "gender" = 'Male' THEN 1 ELSE 0 END) AS male_count,
       SUM(CASE WHEN "gender" = 'Female' THEN 1 ELSE 0 END) AS female_count,
       AVG(DATEDIFF('YEAR', "dob", CURRENT_DATE())) AS avg_age
FROM DATAAGENTX_DEV.PUBLIC."Postgres10"
WHERE "chronic" IS NOT NULL AND "chronic" != ''
GROUP BY "chronic"
ORDER BY total DESC;

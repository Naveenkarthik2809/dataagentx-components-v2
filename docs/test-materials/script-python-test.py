# ============================================================
# Script Component Test: Python/Snowpark Scripts
# Table: DATAAGENTX_DEV.PUBLIC."Postgres10"
# ============================================================

import snowflake.snowpark as snowpark
from snowflake.snowpark.functions import (
    col, lit, when, concat, left, right,
    datediff, current_date, count, avg, min as sf_min, max as sf_max,
    upper, trim, row_number, sum as sf_sum
)
from snowflake.snowpark import Window


def main(session: snowpark.Session) -> snowpark.DataFrame:
    """
    Script 1: Basic data profiling and quality summary
    """
    df = session.table('DATAAGENTX_DEV.PUBLIC."Postgres10"')

    # Row count
    total_rows = df.count()

    # Null counts per column
    null_summary = df.select(
        lit(total_rows).alias("total_rows"),
        sf_sum(when(col('"name"').is_null(), 1).otherwise(0)).alias("null_name"),
        sf_sum(when(col('"gender"').is_null(), 1).otherwise(0)).alias("null_gender"),
        sf_sum(when(col('"dob"').is_null(), 1).otherwise(0)).alias("null_dob"),
        sf_sum(when(col('"blood"').is_null(), 1).otherwise(0)).alias("null_blood"),
        sf_sum(when(col('"contact"').is_null(), 1).otherwise(0)).alias("null_contact"),
        sf_sum(when(col('"electronic_mail"').is_null(), 1).otherwise(0)).alias("null_email"),
        sf_sum(when(col('"chronic"').is_null(), 1).otherwise(0)).alias("null_chronic"),
        sf_sum(when(col('"health_insurance"').is_null(), 1).otherwise(0)).alias("null_insurance"),
    )

    return null_summary


def transform_patients(session: snowpark.Session) -> snowpark.DataFrame:
    """
    Script 2: Transform and enrich patient data
    - Calculate age from DOB
    - Mask PII (contact, email)
    - Normalize gender
    - Flag high-risk patients
    """
    df = session.table('DATAAGENTX_DEV.PUBLIC."Postgres10"')

    transformed = df.select(
        col('"id"'),
        col('"uuid"'),
        col('"name"'),
        # Calculate age
        datediff("year", col('"dob"'), current_date()).alias("age"),
        # Normalize gender
        when(upper(col('"gender"')).isin("M", "MALE"), lit("Male"))
        .when(upper(col('"gender"')).isin("F", "FEMALE"), lit("Female"))
        .otherwise(lit("Other"))
        .alias("gender_normalized"),
        col('"blood"'),
        # Mask contact: show first 3 and last 3 chars
        concat(
            left(col('"contact"'), lit(3)),
            lit("****"),
            right(col('"contact"'), lit(3))
        ).alias("masked_contact"),
        # Mask email
        concat(
            left(col('"electronic_mail"'), lit(2)),
            lit("***@***")
        ).alias("masked_email"),
        col('"chronic"'),
        col('"pharmacological"'),
        col('"immunization"'),
        col('"health_insurance"'),
        # High-risk flag: has chronic condition but no insurance
        when(
            (col('"chronic"').is_not_null()) &
            (col('"chronic"') != lit("")) &
            ((col('"health_insurance"').is_null()) | (col('"health_insurance"') == lit(""))),
            lit("HIGH_RISK")
        ).otherwise(lit("NORMAL")).alias("risk_level"),
        col('"created_at"'),
    )

    return transformed


def deduplicate_records(session: snowpark.Session) -> snowpark.DataFrame:
    """
    Script 3: Remove duplicate records based on UUID
    Keeps the most recent record (by created_at) for each UUID
    """
    df = session.table('DATAAGENTX_DEV.PUBLIC."Postgres10"')

    window_spec = Window.partition_by(col('"uuid"')).order_by(col('"created_at"').desc())

    deduped = (
        df.with_column("row_num", row_number().over(window_spec))
        .filter(col("row_num") == 1)
        .drop("row_num")
    )

    return deduped


def blood_type_analysis(session: snowpark.Session) -> snowpark.DataFrame:
    """
    Script 4: Blood type distribution analysis with demographics
    """
    df = session.table('DATAAGENTX_DEV.PUBLIC."Postgres10"')

    analysis = (
        df.group_by(col('"blood"'), col('"gender"'))
        .agg(
            count("*").alias("patient_count"),
            avg(datediff("year", col('"dob"'), current_date())).alias("avg_age"),
            sf_min(col('"dob"')).alias("oldest_patient_dob"),
            sf_max(col('"dob"')).alias("youngest_patient_dob"),
        )
        .order_by(col("patient_count").desc())
    )

    return analysis


def chronic_condition_report(session: snowpark.Session) -> snowpark.DataFrame:
    """
    Script 5: Chronic condition report with medication cross-reference
    """
    df = session.table('DATAAGENTX_DEV.PUBLIC."Postgres10"')

    report = (
        df.filter(
            (col('"chronic"').is_not_null()) & (col('"chronic"') != lit(""))
        )
        .group_by(col('"chronic"'))
        .agg(
            count("*").alias("total_patients"),
            sf_sum(
                when(col('"pharmacological"').is_not_null() & (col('"pharmacological"') != lit("")), 1)
                .otherwise(0)
            ).alias("on_medication"),
            sf_sum(
                when(col('"health_insurance"').is_not_null() & (col('"health_insurance"') != lit("")), 1)
                .otherwise(0)
            ).alias("has_insurance"),
            sf_sum(
                when(col('"gender"') == lit("Male"), 1).otherwise(0)
            ).alias("male_count"),
            sf_sum(
                when(col('"gender"') == lit("Female"), 1).otherwise(0)
            ).alias("female_count"),
        )
        .order_by(col("total_patients").desc())
    )

    return report


def write_clean_data(session: snowpark.Session) -> str:
    """
    Script 6: Full ETL — clean, transform, and write to a new table
    """
    df = session.table('DATAAGENTX_DEV.PUBLIC."Postgres10"')

    # Clean and transform
    clean_df = (
        df.filter(col('"uuid"').is_not_null())
        .with_column("age", datediff("year", col('"dob"'), current_date()))
        .with_column(
            "gender_clean",
            when(upper(col('"gender"')).isin("M", "MALE"), lit("Male"))
            .when(upper(col('"gender"')).isin("F", "FEMALE"), lit("Female"))
            .otherwise(lit("Other"))
        )
        .with_column(
            "has_chronic",
            when(
                (col('"chronic"').is_not_null()) & (col('"chronic"') != lit("")),
                lit(True)
            ).otherwise(lit(False))
        )
        .with_column(
            "has_insurance",
            when(
                (col('"health_insurance"').is_not_null()) & (col('"health_insurance"') != lit("")),
                lit(True)
            ).otherwise(lit(False))
        )
        .select(
            col('"id"'),
            col('"uuid"'),
            col('"name"'),
            col("age"),
            col("gender_clean").alias("gender"),
            col('"blood"'),
            col('"contact"'),
            col('"electronic_mail"'),
            col('"chronic"'),
            col('"pharmacological"'),
            col('"immunization"'),
            col("has_chronic"),
            col("has_insurance"),
            col('"emergency_contact"'),
            col('"created_at"'),
        )
    )

    # Write to new table
    clean_df.write.mode("overwrite").save_as_table(
        'DATAAGENTX_DEV.PUBLIC."Postgres10_Clean"'
    )

    return f"Successfully wrote {clean_df.count()} rows to Postgres10_Clean"

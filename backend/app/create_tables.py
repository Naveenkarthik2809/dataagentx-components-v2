"""
One-shot script to create all database tables from SQLAlchemy models.
Run inside the backend container:
    python create_tables.py
"""
from sqlalchemy import text
from app.core.database import engine
from app.models import Base


def main():
    with engine.connect() as conn:
        # Create the UUID v7 function first (required by table defaults)
        conn.execute(text("""
            CREATE OR REPLACE FUNCTION gen_uuid_v7() RETURNS uuid AS $$
            DECLARE
                unix_ts_ms bytea;
                uuid_bytes bytea;
            BEGIN
                unix_ts_ms = substring(
                    int8send(floor(extract(epoch from clock_timestamp()) * 1000)::bigint)
                    from 3
                );
                uuid_bytes = unix_ts_ms || gen_random_bytes(10);
                uuid_bytes = set_byte(uuid_bytes, 6, (get_byte(uuid_bytes, 6) & 15) | 112);
                uuid_bytes = set_byte(uuid_bytes, 8, (get_byte(uuid_bytes, 8) & 63) | 128);
                RETURN encode(uuid_bytes, 'hex')::uuid;
            END
            $$ LANGUAGE plpgsql VOLATILE;
        """))
        conn.commit()
        print("✓ gen_uuid_v7() function created")

    # Create all tables
    Base.metadata.create_all(bind=engine)
    print("✓ All tables created successfully!")

    # List created tables
    with engine.connect() as conn:
        result = conn.execute(text(
            "SELECT tablename FROM pg_tables WHERE schemaname = 'public' ORDER BY tablename"
        ))
        tables = [row[0] for row in result]
        print(f"\nTables ({len(tables)}):")
        for t in tables:
            print(f"  - {t}")


if __name__ == "__main__":
    main()

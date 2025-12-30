#!/usr/bin/env python3
import pymysql

DB_CONFIG = {
    'host': 'localhost',
    'port': 3306,
    'user': 'greaterebiz',
    'password': 'p4dpt314',
    'database': 'DavesProjectTracker',
    'charset': 'utf8mb4',
}

# Read migration file
with open('/Users/greaterebiz/Applications/DaveProjectTracker/migration_add_selected.sql', 'r') as f:
    sql = f.read()

# Execute migration
conn = pymysql.connect(**DB_CONFIG)
cursor = conn.cursor()

try:
    cursor.execute(sql)
    conn.commit()
    print("✓ Added 'selected' column to tasks table successfully")
except Exception as e:
    print(f"Error: {e}")
finally:
    cursor.close()
    conn.close()

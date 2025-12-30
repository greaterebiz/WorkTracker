#!/usr/bin/env python3
"""
One-time script to import December 2025 historical hours for Shapefitness
"""

import pymysql
from datetime import datetime

# Database configuration (from app.py)
DB_CONFIG = {
    'host': 'localhost',
    'port': 3306,
    'user': 'greaterebiz',
    'password': 'p4dpt314',
    'database': 'DavesProjectTracker',
    'charset': 'utf8mb4',
    'cursorclass': pymysql.cursors.DictCursor
}

# December 2025 hours data
december_hours = [
    {'date': '2025-12-01', 'hours': 3.25, 'notes': 'Docker dev environment, shape_migration module'},
    {'date': '2025-12-02', 'hours': 8.00, 'notes': 'EFT batch processing issues, membership fixes'},
    {'date': '2025-12-03', 'hours': 6.25, 'notes': 'Automated EFT fix (160 memberships), performance optimization'},
    {'date': '2025-12-04', 'hours': 2.75, 'notes': 'Backup schedule optimization, code sync, Ubuntu stabilization'},
    {'date': '2025-12-05', 'hours': 3.50, 'notes': 'Automated late fee system, Ubuntu server migration'},
    {'date': '2025-12-06', 'hours': 3.25, 'notes': 'EFT testing framework development'},
    {'date': '2025-12-07', 'hours': 2.00, 'notes': 'NACHA tool implementation'},
    {'date': '2025-12-08', 'hours': 4.00, 'notes': 'NACHA validation, EFT log enhancements'},
    {'date': '2025-12-09', 'hours': 3.50, 'notes': 'Testing framework, bug fixes'},
    {'date': '2025-12-10', 'hours': 2.50, 'notes': 'Nexus email fixes, imposter feature'},
    {'date': '2025-12-11', 'hours': 3.25, 'notes': 'Version 7.5 H launch, overnight processes'},
    {'date': '2025-12-12', 'hours': 4.00, 'notes': 'NACHA cleanup, late fee timing, automated testing'},
    {'date': '2025-12-13', 'hours': 2.75, 'notes': 'Late fee test fixes, Ubuntu configuration, Python db scripts'},
    {'date': '2025-12-14', 'hours': 3.50, 'notes': 'Ubuntu testing, auto late fee validation'},
    {'date': '2025-12-15', 'hours': 4.00, 'notes': 'PCB Rev B inspection, Rev C design, rework documentation'},
    {'date': '2025-12-16', 'hours': 3.00, 'notes': 'Late fee bug fix (December 15 billing cycle)'},
    {'date': '2025-12-17', 'hours': 3.50, 'notes': 'shape_bookings integration, shape_facilities config'},
    {'date': '2025-12-18', 'hours': 2.00, 'notes': 'Website integration, late fee billing bug investigation'},
    {'date': '2025-12-19', 'hours': 2.00, 'notes': 'shape_testing updates, door_controller repo separation, Project Tracker app'},
    {'date': '2025-12-20', 'hours': 2.00, 'notes': 'shape_bugfix module implementation'},
    {'date': '2025-12-22', 'hours': 1.00, 'notes': 'Attempts stopped bug fix (EFT delinquent amounts)'},
]

def import_hours():
    """Import December 2025 hours for Shapefitness"""

    conn = pymysql.connect(**DB_CONFIG)
    cursor = conn.cursor()

    try:
        # Find or create Shapefitness client
        cursor.execute("SELECT id, name FROM clients WHERE name = 'Shapefitness'")
        client = cursor.fetchone()

        if not client:
            print("Creating Shapefitness client...")
            cursor.execute("INSERT INTO clients (name, active) VALUES ('Shapefitness', 1)")
            client_id = cursor.lastrowid
            client_name = 'Shapefitness'
            print(f"✓ Created client: Shapefitness (ID: {client_id})")
        else:
            client_id = client['id']
            client_name = client['name']
            print(f"✓ Found existing client: {client_name} (ID: {client_id})")

        # Find GMS project
        cursor.execute("SELECT id, code, name FROM projects WHERE code = 'GMS'")
        project = cursor.fetchone()

        if not project:
            print("ERROR: GMS project not found. Please create it first.")
            return

        print(f"✓ Using project: {project['name']} ({project['code']})")

        # Create or find task for December 2025 work
        task_title = "Shapefitness Development - December 2025"
        cursor.execute("""
            SELECT id, title FROM tasks
            WHERE title = %s AND project = 'GMS'
        """, (task_title,))

        task = cursor.fetchone()

        if not task:
            print(f"Creating task: {task_title}...")
            cursor.execute("""
                INSERT INTO tasks (
                    title, description, project, type, status,
                    priority, client_id, created_at
                )
                VALUES (%s, %s, %s, %s, %s, %s, %s, NOW())
            """, (
                task_title,
                'Historical hours import for December 2025 development work',
                'GMS',
                'Feature',
                'completed',
                'medium',
                client_id
            ))
            task_id = cursor.lastrowid
            print(f"✓ Created task: {task_title} (ID: {task_id})")
        else:
            task_id = task['id']
            print(f"✓ Found existing task: {task['title']} (ID: {task_id})")

        # Import time entries
        print(f"\nImporting {len(december_hours)} time entries...")
        imported_count = 0
        total_hours = 0

        for entry in december_hours:
            cursor.execute("""
                INSERT INTO time_entries (
                    task_id, hours, billable, date, notes, client_name, created_at
                )
                VALUES (%s, %s, %s, %s, %s, %s, NOW())
            """, (
                task_id,
                entry['hours'],
                1,  # All billable
                entry['date'],
                entry['notes'],
                client_name
            ))
            imported_count += 1
            total_hours += entry['hours']
            print(f"  ✓ {entry['date']}: {entry['hours']}h - {entry['notes'][:50]}...")

        conn.commit()

        print(f"\n{'='*60}")
        print(f"✓ Successfully imported {imported_count} time entries")
        print(f"✓ Total hours: {total_hours:.2f}h")
        print(f"✓ Client: {client_name}")
        print(f"✓ Task: {task_title}")
        print(f"{'='*60}")

    except Exception as e:
        conn.rollback()
        print(f"\n✗ Error during import: {e}")
        raise

    finally:
        cursor.close()
        conn.close()

if __name__ == '__main__':
    print("="*60)
    print("December 2025 Hours Import for Shapefitness")
    print("="*60)
    print()

    response = input("This will import 21 time entries totaling 69.25 hours. Continue? (y/n): ")

    if response.lower() == 'y':
        import_hours()
    else:
        print("Import cancelled.")

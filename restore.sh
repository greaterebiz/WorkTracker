#!/bin/bash

# Dave's Project Tracker Restore Script
# This script restores the database from a backup

# Configuration
BACKUP_DIR="$HOME/Backups/DaveProjectTracker"
DB_NAME="DavesProjectTracker"
DB_USER="greaterebiz"
DB_PASSWORD="p4dpt314"

echo "Available database backups:"
echo ""
ls -lht "$BACKUP_DIR/database" | grep ".sql.gz" | head -10

echo ""
echo "Enter the filename to restore (e.g., DavesProjectTracker_20251224_143000.sql.gz):"
read BACKUP_FILE

if [ ! -f "$BACKUP_DIR/database/$BACKUP_FILE" ]; then
    echo "Error: Backup file not found: $BACKUP_DIR/database/$BACKUP_FILE"
    exit 1
fi

echo ""
echo "WARNING: This will OVERWRITE the current database!"
echo "Current database: $DB_NAME"
echo "Backup file: $BACKUP_FILE"
echo ""
echo "Are you sure you want to continue? (type 'yes' to confirm)"
read CONFIRMATION

if [ "$CONFIRMATION" != "yes" ]; then
    echo "Restore cancelled."
    exit 0
fi

echo "Restoring database..."

# Decompress and restore
gunzip -c "$BACKUP_DIR/database/$BACKUP_FILE" | mysql -u "$DB_USER" -p"$DB_PASSWORD" "$DB_NAME"

if [ $? -eq 0 ]; then
    echo "✓ Database restored successfully from $BACKUP_FILE"
else
    echo "✗ Database restore failed!"
    exit 1
fi

echo "Restore completed at $(date)"

#!/bin/bash

# Dave's Project Tracker Backup Script
# This script backs up both the database and application files

# Configuration
BACKUP_DIR="$HOME/Backups/DaveProjectTracker"
DB_NAME="DavesProjectTracker"
DB_USER="greaterebiz"
DB_PASSWORD="p4dpt314"
APP_DIR="$HOME/Applications/DaveProjectTracker"
TIMESTAMP=$(date +"%Y%m%d_%H%M%S")

# Create backup directory if it doesn't exist
mkdir -p "$BACKUP_DIR/database"
mkdir -p "$BACKUP_DIR/app"

echo "Starting backup at $(date)"

# Backup MySQL database
echo "Backing up MySQL database..."
mysqldump -u "$DB_USER" -p"$DB_PASSWORD" "$DB_NAME" > "$BACKUP_DIR/database/${DB_NAME}_${TIMESTAMP}.sql"

if [ $? -eq 0 ]; then
    echo "✓ Database backup successful: ${DB_NAME}_${TIMESTAMP}.sql"

    # Compress the SQL dump
    gzip "$BACKUP_DIR/database/${DB_NAME}_${TIMESTAMP}.sql"
    echo "✓ Database backup compressed"
else
    echo "✗ Database backup failed!"
    exit 1
fi

# Backup application files
echo "Backing up application files..."
tar -czf "$BACKUP_DIR/app/DaveProjectTracker_${TIMESTAMP}.tar.gz" -C "$HOME/Applications" DaveProjectTracker

if [ $? -eq 0 ]; then
    echo "✓ Application files backup successful: DaveProjectTracker_${TIMESTAMP}.tar.gz"
else
    echo "✗ Application files backup failed!"
    exit 1
fi

# Clean up old backups (keep last 30 days)
echo "Cleaning up old backups (older than 30 days)..."
find "$BACKUP_DIR/database" -name "*.sql.gz" -type f -mtime +30 -delete
find "$BACKUP_DIR/app" -name "*.tar.gz" -type f -mtime +30 -delete

echo "Backup completed successfully at $(date)"
echo "Backup location: $BACKUP_DIR"
echo ""
echo "Database backups: $(ls -lh $BACKUP_DIR/database | tail -5)"
echo ""
echo "App backups: $(ls -lh $BACKUP_DIR/app | tail -5)"

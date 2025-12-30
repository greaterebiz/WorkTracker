# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

Dave's Project Tracker is a Flask-based web application for tracking development tasks with time tracking and client billing features. The application uses a MySQL database and provides a responsive UI with Bootstrap 5. Primary projects tracked: GMS (Gym Management System), Door Controller, and Chrome Extension.

## Database Configuration

**Database**: DavesProjectTracker (MySQL)
- Host: localhost:3306
- User: greaterebiz
- Database credentials are in app.py:17-24 (DB_CONFIG)
- Database schema includes: projects, subprojects, tasks, task_steps, clients, time_entries, app_config, work_notes, work_notes_history
- Schema updates are tracked in migration_*.sql files

**Dependencies** (requirements.txt):
- Flask==3.0.0 - Web framework
- pymysql==1.1.0 - MySQL database driver
- reportlab==4.0.7 - PDF generation
- pytz==2024.1 - Timezone handling (CRITICAL for UTC conversions)

**Important**: Database password is hardcoded in app.py:21. This is acceptable for local development but should be externalized for production.

## Development Commands

### Running the Application
```bash
python3 app.py
```
Application runs on http://localhost:5001 (port 5001, NOT 5000)

### Installing Dependencies
```bash
pip3 install -r requirements.txt
```

### Quick Start Script
```bash
./start.sh
```

### Database Schema Updates
```bash
# Apply migrations in order:
mysql -u greaterebiz -p DavesProjectTracker < update_schema.sql
mysql -u greaterebiz -p DavesProjectTracker < migration_dynamic_projects.sql
mysql -u greaterebiz -p DavesProjectTracker < migration_time_entries.sql
mysql -u greaterebiz -p DavesProjectTracker < migration_clients.sql
mysql -u greaterebiz -p DavesProjectTracker < migration_add_selected.sql
mysql -u greaterebiz -p DavesProjectTracker < migration_add_client_name.sql
mysql -u greaterebiz -p DavesProjectTracker < migration_project_billable_client.sql
mysql -u greaterebiz -p DavesProjectTracker < migration_task_clients.sql
mysql -u greaterebiz -p DavesProjectTracker < migration_app_config.sql
mysql -u greaterebiz -p DavesProjectTracker < migration_work_notes.sql
```

## Architecture

### Application Structure

**Backend (app.py)**
- Single-file Flask application with RESTful API endpoints
- Uses PyMySQL with DictCursor for database operations
- No ORM - direct SQL queries throughout
- All database connections are created per-request (no connection pooling)
- ReportLab for PDF generation of time tracking reports

**Frontend**
- Server-rendered HTML templates with JavaScript for interactivity
- templates/index.html - Main task management interface
- templates/todos.html - Daily to-do list view (consolidated across tasks)
- templates/config.html - Project/subproject configuration
- templates/time_tracking.html - Time tracking summary and PDF export
- templates/features.html - Features overview page
- static/js/app.js - Task management UI logic
- static/js/todos.js - Daily to-dos interface
- static/js/config.js - Configuration page logic
- static/js/time_tracking.js - Time tracking interface
- static/css/style.css - Custom styles

### Data Model Hierarchy

1. **Projects** (top-level)
   - Identified by unique uppercase CODE (e.g., "GMS", "DOOR_CONTROLLER")
   - Fields: id, code, name, description, billable_client, sort_order, active
   - Dynamic creation supported via API and import

2. **Subprojects** (belong to projects)
   - Identified by lowercase code (e.g., "billing", "card_reader")
   - UNIQUE constraint on (project_id, code)
   - CASCADE DELETE when parent project deleted

3. **Clients** (for billable work tracking)
   - Fields: id, name, active
   - Can be assigned to projects (billable_client) or tasks (client_id)

4. **Tasks** (reference projects and optionally subprojects/clients)
   - Reference project by CODE string (not foreign key to project.id)
   - Optional FK to subproject_id (SET NULL on delete)
   - Optional FK to client_id (SET NULL on delete)
   - Fields: title, description, type, status, priority, target_environment, target_revision, notes, selected

5. **Task Steps** (belong to tasks)
   - Multi-step breakdown of tasks
   - Fields: title, description, status, sort_order
   - CASCADE DELETE when parent task deleted

6. **Time Entries** (belong to tasks)
   - Time tracking with billable/non-billable distinction
   - Fields: hours, billable, date, notes, client_name
   - CASCADE DELETE when parent task deleted
   - client_name denormalized for historical accuracy

### Key Design Patterns

**Database Queries**:
- Tasks join to projects on `t.project = p.code` (string comparison, NOT integer FK)
- Dynamic SQL queries built for updates using allowed_fields lists
- Sort order managed manually with MAX(sort_order) + 1 pattern
- Priority ordering uses FIELD() for custom order: critical > high > medium > low

**API Endpoints**:
- RESTful pattern: GET, POST, PUT, DELETE
- All endpoints return JSON: `{'success': True/False, 'error': '...', ...}`
- Validation happens in endpoint handlers, not models
- Deletion checks for dependent records before allowing deletion

**Frontend-Backend Communication**:
- All UI updates go through REST API calls (no direct form submissions)
- Modal-based editing with real-time updates
- Filters use query parameters (e.g., ?project=GMS&status=in_progress)

**API Endpoint Structure**:

Projects & Subprojects:
- `/api/projects` - GET (list), POST (create)
- `/api/projects/<id>` - PUT (update), DELETE (delete)
- `/api/subprojects` - POST (create)
- `/api/subprojects/<project_id>` - GET (list by project)
- `/api/subprojects/<id>` - PUT (update), DELETE (delete)

Clients:
- `/api/clients` - GET (list), POST (create)
- `/api/clients/<id>` - PUT (update), DELETE (delete)

Tasks & Steps:
- `/api/tasks` - GET (list with filters), POST (create)
- `/api/tasks/<id>` - GET (single), PUT (update), DELETE (delete)
- `/api/tasks/<task_id>/toggle-selected` - POST (toggle selected flag)
- `/api/tasks/<task_id>/steps` - GET (list), POST (create)
- `/api/steps/<id>` - PUT (update), DELETE (delete)

Time Tracking:
- `/api/tasks/<task_id>/time` - GET (list entries), POST (add entry)
- `/api/tasks/<task_id>/time/update-client` - POST (update client_name for entries without client)
- `/api/time/<entry_id>` - PUT (update), DELETE (delete)
- `/api/time-tracking/summary` - GET (grouped by month/client)
- `/api/time-tracking/pdf` - GET (export PDF report)

Daily To-Dos:
- `/api/todos/daily` - GET (unfinished todos from active tasks, grouped by project)

Bulk Import:
- `/api/import` - POST (bulk import tasks from JSON)

### Task Types
- Feature, Bug, Enhancement, Documentation, Refactor

### Task Statuses
- planned, in_progress, completed, blocked, cancelled

### Task Priorities
- critical, high, medium, low (sorted in this order)

### Target Environments
- dev, staging, live

### Task Import Feature
- Bulk import tasks from JSON files via `/api/import` endpoint
- Access via Configuration page → Import Tasks section
- JSON format defined in example_import.json
- Automatically creates projects/subprojects if they don't exist
- Duplicate detection by title within same project/subproject
- Can import tasks with steps in a single operation

### Time Tracking Feature
- Track hours per task with billable/non-billable distinction
- Time entries linked to tasks via task_id (CASCADE delete)
- client_name stored denormalized for historical accuracy
- Summary view groups by month → client → billable/non-billable
- PDF export with landscape layout, quarter-hour rounding
- Filters: by client, by date range (current month or all)
- PDF generation uses ReportLab with custom styling and KeepTogether for client sections
- **Timer Auto-Save**: Uses Nyquist sampling (saves every ROUNDING_INTERVAL / 2)
- **Time Rounding Configuration**: Controlled by `TIME_ROUNDING_FACTOR` constant in app.js (default: 4 for quarter-hour)
  - Change this single constant to adjust time granularity across the entire application
  - Auto-save interval automatically adjusts using Nyquist theorem (saves at 2x frequency)

## Important Implementation Notes

1. **Project Code Conventions**:
   - Project codes are UPPERCASE (enforced in app.py:123)
   - Subproject codes are lowercase (enforced in app.py:176)
   - Tasks reference projects by code string, not ID

2. **Cascading Deletes**:
   - Deleting a project cascades to its subprojects (SQL CASCADE)
   - Deleting a task cascades to its steps and time_entries (SQL CASCADE)
   - Deleting a subproject sets task.subproject_id to NULL (SQL SET NULL)
   - Deleting a client sets task.client_id to NULL (SQL SET NULL)
   - Application-level checks prevent deletion when tasks reference projects/subprojects/clients

3. **Sort Order Management**:
   - Manual sort_order field on projects, subprojects, and task_steps
   - New items get MAX(sort_order) + 1
   - Frontend can update sort_order via PUT requests

4. **Connection Management**:
   - Each request creates a new database connection
   - Connections are manually closed after each operation
   - No connection pooling implemented

5. **Error Handling**:
   - Try-except blocks catch all exceptions
   - Return 500 status with error message on exceptions
   - Return 400 for validation errors, 404 for not found

6. **Security Note**:
   - Database password is hardcoded in app.py:21
   - Acceptable for local development only
   - Should use environment variables for production deployment

7. **Task Selection Feature**:
   - Tasks have a `selected` boolean flag (default FALSE)
   - Toggle via `/api/tasks/<task_id>/toggle-selected` endpoint
   - Filter tasks by selected status with `?selected=true` query parameter
   - Used for marking tasks for bulk operations or focus

8. **Time Tracking Data Denormalization**:
   - client_name is stored in time_entries (not just FK to clients table)
   - Ensures historical accuracy if client is renamed or deleted
   - Populated from task.client_id → clients.name at entry creation time

9. **PDF Generation Details**:
   - Landscape orientation for better table layout
   - Quarter-hour rounding formula: round(hours * 4) / 4
   - Hours < 1 minute (0.0167h) rounded to 0
   - KeepTogether wraps client sections to prevent orphaned headers
   - PageBreak between months
   - Filter options: client name, date range (all or current-month)

10. **Timer Client Validation**:
   - Timers cannot be started unless a client is assigned to the task
   - Alert shown to user if attempting to start timer without client
   - Prevents orphaned time entries without client attribution
   - Client selection is MANDATORY on task form (required field with validation)

11. **Automatic Time Entry Client Updates**:
   - When a client is assigned to a task (via edit or quick-edit), all time entries for that task without a client_name are automatically updated
   - Applies to entries with NULL, empty string, or "No Client" as client_name
   - Updates happen via `/api/tasks/<task_id>/time/update-client` endpoint
   - User receives confirmation message showing how many entries were updated

12. **Daily To-Do List View**:
   - Consolidated view of all uncompleted task steps (to-dos) from active tasks
   - Only shows to-dos that are NOT checked (status != 'completed')
   - Only shows to-dos from tasks that are NOT "planned" and NOT "completed"
   - Grouped by project, then by task
   - Sorted by priority (critical > high > medium > low)
   - Features:
     - Simple checkbox interface - check to mark complete (to-do disappears from list)
     - Uncheck to reopen a to-do (status reverts to 'pending')
     - Filter by task priority (critical, high, medium, low)
     - Click task title to jump to task in main view
     - Real-time stats showing total uncompleted to-dos and active tasks
   - Route: `/todos` (accessible via sidebar navigation)

13. **Task Edit Modal - To-Do List (Task Steps)**:
   - Task steps are presented as "To-Do List" in the UI (not "Task Steps")
   - Simple checkbox interface instead of status dropdowns
   - Implementation details:
     - Checkbox checked = 'completed' status (strikethrough styling applied)
     - Checkbox unchecked = 'pending' status (normal styling)
     - Clicking checkbox calls `toggleStepCompletion(stepId, isChecked)` function
     - Updates via `/api/steps/<id>` PUT endpoint with status change
     - Checkbox state reverts on API failure for consistency
   - Progress indicator on task cards shows "To-Dos: X/Y" format
   - Add new to-do via "Add To-Do" button (not "Add Step")
   - Each to-do item shows:
     - Checkbox (20px × 20px, clickable)
     - Title (with strikethrough if completed)
     - Description (if provided, shown as muted text)
     - Delete button (trash icon)
   - Database table is still `task_steps`, only UI terminology changed

14. **Timer Auto-Save and Persistence**:
   - When timer starts: creates time entry with 0.01h in database
   - Auto-saves every `(ROUNDING_INTERVAL / 2)` minutes using Nyquist sampling theorem
   - Currently: 7.5 minutes (half of 15-minute quarter-hour rounding)
   - Ensures maximum data loss of `ROUNDING_INTERVAL / 2` minutes on catastrophic failure
   - Timer data stored in localStorage with time entry ID for crash recovery
   - On page reload: restores timer UI and continues auto-saving
   - When timer stops: final update to time entry with total elapsed time
   - Notes field shows "Timer in progress..." during auto-saves, "Completed" when stopped
   - Time entry editing: click pencil icon to edit hours, date, billable status, and notes inline
   - Configuration: adjust `TIME_ROUNDING_FACTOR` in static/js/app.js:1517 to change time granularity
     - Auto-save interval automatically recalculates based on new rounding factor
     - Examples: 4 = quarter-hour (15 min), 2 = half-hour (30 min), 6 = tenth-hour (10 min)

## Timezone Handling

**CRITICAL: This application uses UTC exclusively for all datetime storage. The server and database timezone settings are NEVER relied upon.**

### Core Principles

1. **All datetime values are stored in UTC** in the database (work_notes.logged_at, time_entries.created_at, etc.)
2. **User timezone is configurable** via Configuration → Settings page (stored in app_config table)
3. **Default timezone**: America/Chicago (Central Time)
4. **Conversion happens at the application layer** using Python's pytz library

### Database Tables

**app_config**: Application configuration settings
- `user_timezone`: User's configured timezone (e.g., 'America/Chicago')
- Defaults to Central Time if not configured

**work_notes**: Activity log entries with UTC timestamps
- `logged_at`: DATETIME stored in UTC (never uses server/database timezone)

**work_notes_history**: Backup of work notes for undo functionality
- `backup_timestamp`: TIMESTAMP for when backup was created

### Helper Functions (app.py lines 43-127)

**get_user_timezone()**: Returns pytz timezone object for user's configured timezone
- Reads from app_config table
- Defaults to America/Chicago if not found
- Caches result for performance

**user_now()**: Returns current datetime in user's timezone
- Uses UTC as source: `datetime.now(pytz.utc)`
- Converts to user's timezone
- Example: Returns datetime in Central Time, not server time

**to_utc(date_str, time_str=None)**: Converts user timezone → UTC for storage
- Input: Date/time in user's configured timezone
- Output: UTC datetime (naive, for MySQL compatibility)
- Supports formats: 'YYYY-MM-DD', 'HH:MM AM/PM', 'HH:MM:SS AM/PM'
- Example: '2025-12-25 6:00 PM' CT → '2025-12-26 00:00:00' UTC

**from_utc(utc_dt, format_str=None)**: Converts UTC → user timezone for display
- Input: UTC datetime from database
- Output: Datetime in user's configured timezone
- Optional format string for direct formatting
- Example: '2025-12-26 00:00:00' UTC → '2025-12-25 6:00 PM' CT

### Critical Rules

**NEVER use these timezone-dependent functions:**
- ❌ SQL `NOW()` - uses database server timezone
- ❌ SQL `DATE(column)` - uses database server timezone
- ❌ SQL `CURDATE()` - uses database server timezone
- ❌ Python `datetime.now()` - uses system timezone (use `datetime.utcnow()` or `user_now()` instead)

**ALWAYS use these UTC-safe patterns:**
- ✅ Store: `datetime.utcnow()` for current UTC time
- ✅ Store user input: `to_utc(date_str, time_str)`
- ✅ Query by date range: `WHERE logged_at >= %s AND logged_at <= %s` with UTC boundaries
- ✅ Display: `from_utc(utc_dt, '%I:%M %p')` for formatted output

### Date Range Filtering Pattern

When filtering by a user's date (e.g., "show me Dec 25, 2025"):

```python
# User selects: 2025-12-25 (in Central Time)
date_str = '2025-12-25'

# Convert to UTC range covering the full day in user's timezone
start_utc = to_utc(date_str)              # 2025-12-25 00:00:00 CT → 2025-12-25 06:00:00 UTC
end_utc = to_utc(date_str, '11:59:59 PM') # 2025-12-25 23:59:59 CT → 2025-12-26 05:59:59 UTC

# Query using UTC range
cursor.execute("""
    SELECT * FROM work_notes
    WHERE logged_at >= %s AND logged_at <= %s
""", (start_utc, end_utc))
```

**Why this matters**: An entry logged at 6:42 PM Central Time on Dec 25 is stored as `2025-12-26 00:42:44` UTC. Using `DATE(logged_at) = '2025-12-25'` would MISS this entry because the database would see it as Dec 26.

### API Endpoints

Configuration:
- `GET /api/config` - Get all configuration including timezone
- `PUT /api/config/user_timezone` - Update user's timezone
- `GET /api/timezones` - List common US timezones
- `GET /api/current-datetime` - Get current date/time in user's configured timezone

### Work Notes (Activity Log)

**Storage**: All work notes stored with UTC timestamps in `work_notes.logged_at`

**Display**: Converted to user timezone when displayed
- Activity Log panel: Shows times in user's timezone (e.g., "6:42 PM")
- Daily Summary: Groups by user's date, shows times in user's timezone

**Date Filtering**:
- When user selects a date, it's converted to UTC range for querying
- Ensures all activity on that date (in user's timezone) is included

### Implementation Files

- `app.py` lines 43-127: Timezone helper functions
- `app.py` lines 451-539: Configuration API endpoints
- `app.py` lines 1808-2088: Work notes with UTC conversion
- `migration_app_config.sql`: Creates app_config table with default timezone
- `templates/config.html`: Settings tab with timezone selector
- `static/js/config.js`: Timezone selection and current time preview

### Common Pitfalls to Avoid

1. **Never assume server timezone matches user timezone**
2. **Never use `DATE()` SQL function for filtering - always use range queries with UTC boundaries**
3. **Never use `NOW()` in SQL - always pass UTC datetime from Python**
4. **Always convert user input to UTC before storing**
5. **Always convert UTC to user timezone before displaying**
6. **Remember that a user's "day" spans different UTC days** (e.g., Dec 25 CT = parts of Dec 25 and Dec 26 UTC)

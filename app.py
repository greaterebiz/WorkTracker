from flask import Flask, render_template, request, jsonify, send_file
import pymysql
from datetime import datetime
from io import BytesIO
from reportlab.lib.pagesizes import letter, landscape
from reportlab.lib import colors
from reportlab.lib.styles import getSampleStyleSheet
from reportlab.platypus import SimpleDocTemplate, Table, TableStyle, Paragraph, Spacer, PageBreak, KeepTogether
from reportlab.lib.units import inch
import subprocess
import os
from pathlib import Path
import pytz

app = Flask(__name__)

# Disable static file caching in development
app.config['SEND_FILE_MAX_AGE_DEFAULT'] = 0

# Database configuration
DB_CONFIG = {
    'host': 'localhost',
    'port': 3306,
    'user': 'greaterebiz',
    'password': 'p4dpt314',
    'database': 'DavesProjectTracker',
    'charset': 'utf8mb4',
    'cursorclass': pymysql.cursors.DictCursor
}

# Backup configuration
BACKUP_DIR = os.path.expanduser('~/Backups/DaveProjectTracker')
BACKUP_DB_DIR = os.path.join(BACKUP_DIR, 'database')
BACKUP_APP_DIR = os.path.join(BACKUP_DIR, 'application')
APP_DIR = os.path.dirname(os.path.abspath(__file__))
MYSQLDUMP_PATH = '/Applications/MAMP/Library/bin/mysqldump'
MYSQL_PATH = '/Applications/MAMP/Library/bin/mysql'

def get_db_connection():
    """Create and return a database connection"""
    return pymysql.connect(**DB_CONFIG)

def get_user_timezone():
    """Get the user's configured timezone from database, default to America/Chicago (Central Time)"""
    try:
        conn = get_db_connection()
        cursor = conn.cursor()
        cursor.execute("SELECT config_value FROM app_config WHERE config_key = 'user_timezone'")
        result = cursor.fetchone()
        cursor.close()
        conn.close()

        if result:
            return pytz.timezone(result['config_value'])
        return pytz.timezone('America/Chicago')  # Default to Central Time
    except:
        return pytz.timezone('America/Chicago')  # Fallback to Central Time

def user_now():
    """Get current datetime in user's timezone"""
    user_tz = get_user_timezone()
    return datetime.now(pytz.utc).astimezone(user_tz)

def to_utc(dt_str, time_str=None, date_only=False):
    """
    Convert a date/time string from user's timezone to UTC datetime

    Args:
        dt_str: Date string in format 'YYYY-MM-DD' or datetime string
        time_str: Optional time string in format 'HH:MM:SS AM/PM' or 'HH:MM AM/PM'
        date_only: If True, returns just the date part (for date comparisons)

    Returns:
        datetime object in UTC
    """
    user_tz = get_user_timezone()

    # Parse the datetime string
    if time_str:
        # Combine date and time
        dt_combined = f"{dt_str} {time_str}"
        try:
            # Try 12-hour format with seconds
            naive_dt = datetime.strptime(dt_combined, '%Y-%m-%d %I:%M:%S %p')
        except ValueError:
            try:
                # Try 12-hour format without seconds
                naive_dt = datetime.strptime(dt_combined, '%Y-%m-%d %I:%M %p')
            except ValueError:
                # Try 24-hour format
                naive_dt = datetime.strptime(dt_combined, '%Y-%m-%d %H:%M:%S')
    else:
        # Just a date, set time to midnight
        naive_dt = datetime.strptime(dt_str, '%Y-%m-%d')

    # Localize to user timezone
    user_dt = user_tz.localize(naive_dt)

    # Convert to UTC
    utc_dt = user_dt.astimezone(pytz.utc)

    # Remove timezone info for MySQL compatibility
    return utc_dt.replace(tzinfo=None)

def from_utc(utc_dt, format_str=None):
    """
    Convert a UTC datetime to user's timezone

    Args:
        utc_dt: datetime object in UTC (naive or aware)
        format_str: Optional format string for output

    Returns:
        datetime object in user timezone, or formatted string if format_str provided
    """
    if utc_dt is None:
        return None

    user_tz = get_user_timezone()

    # If naive datetime, assume it's UTC
    if utc_dt.tzinfo is None:
        utc_dt = pytz.utc.localize(utc_dt)

    # Convert to user timezone
    user_dt = utc_dt.astimezone(user_tz)

    if format_str:
        return user_dt.strftime(format_str)

    return user_dt

@app.route('/')
def index():
    """Main page"""
    return render_template('index.html')

@app.route('/todos')
def todos():
    """Daily To-Dos page"""
    return render_template('todos.html')

@app.route('/config')
def config():
    """Configuration page"""
    return render_template('config.html')

@app.route('/features')
def features():
    """Features overview page"""
    return render_template('features.html')

@app.route('/time-tracking')
def time_tracking():
    """Time tracking summary page"""
    return render_template('time_tracking.html')

@app.route('/daily-summary')
def daily_summary():
    """Daily work summary page"""
    return render_template('daily_summary.html')

@app.route('/backup')
def backup():
    """Backup and restore page"""
    return render_template('backup.html')

@app.route('/api/projects', methods=['GET'])
def get_projects():
    """Get all active projects"""
    try:
        conn = get_db_connection()
        cursor = conn.cursor()

        # Get all projects
        cursor.execute("""
            SELECT id, code, name, description, sort_order
            FROM projects
            WHERE active = TRUE
            ORDER BY sort_order, name
        """)
        projects = cursor.fetchall()

        cursor.close()
        conn.close()

        return jsonify({'success': True, 'projects': projects})

    except Exception as e:
        return jsonify({'success': False, 'error': str(e)}), 500

@app.route('/api/projects', methods=['POST'])
def create_project():
    """Create a new project"""
    try:
        data = request.json

        # Validate required fields
        if not data.get('code') or not data.get('name'):
            return jsonify({'success': False, 'error': 'Code and name are required'}), 400

        conn = get_db_connection()
        cursor = conn.cursor()

        # Check if code already exists
        cursor.execute("SELECT id FROM projects WHERE code = %s", (data['code'],))
        if cursor.fetchone():
            return jsonify({'success': False, 'error': 'Project code already exists'}), 400

        # Get max sort_order
        cursor.execute("SELECT MAX(sort_order) as max_order FROM projects")
        result = cursor.fetchone()
        next_order = (result['max_order'] or 0) + 1

        query = """
            INSERT INTO projects (code, name, description, billable_client, sort_order)
            VALUES (%s, %s, %s, %s, %s)
        """

        cursor.execute(query, (
            data['code'].upper(),
            data['name'],
            data.get('description', ''),
            data.get('billable_client', None),
            next_order
        ))

        conn.commit()
        project_id = cursor.lastrowid

        cursor.close()
        conn.close()

        return jsonify({'success': True, 'project_id': project_id, 'message': 'Project created successfully'})

    except Exception as e:
        return jsonify({'success': False, 'error': str(e)}), 500

@app.route('/api/projects/<int:project_id>', methods=['PUT'])
def update_project(project_id):
    """Update an existing project"""
    try:
        data = request.json

        conn = get_db_connection()
        cursor = conn.cursor()

        # Build update query dynamically
        fields = []
        values = []

        allowed_fields = ['name', 'description', 'billable_client', 'sort_order', 'active']

        for field in allowed_fields:
            if field in data:
                fields.append(f"{field} = %s")
                values.append(data[field])

        if not fields:
            return jsonify({'success': False, 'error': 'No fields to update'}), 400

        values.append(project_id)
        query = f"UPDATE projects SET {', '.join(fields)} WHERE id = %s"

        cursor.execute(query, values)
        conn.commit()

        cursor.close()
        conn.close()

        return jsonify({'success': True, 'message': 'Project updated successfully'})

    except Exception as e:
        return jsonify({'success': False, 'error': str(e)}), 500

@app.route('/api/projects/<int:project_id>', methods=['DELETE'])
def delete_project(project_id):
    """Delete a project"""
    try:
        conn = get_db_connection()
        cursor = conn.cursor()

        # Check if any tasks use this project
        cursor.execute("SELECT code FROM projects WHERE id = %s", (project_id,))
        project = cursor.fetchone()

        if not project:
            return jsonify({'success': False, 'error': 'Project not found'}), 404

        cursor.execute("SELECT COUNT(*) as count FROM tasks WHERE project = %s", (project['code'],))
        result = cursor.fetchone()

        if result['count'] > 0:
            return jsonify({'success': False, 'error': f"Cannot delete project: {result['count']} task(s) are using it"}), 400

        cursor.execute("DELETE FROM projects WHERE id = %s", (project_id,))
        conn.commit()

        cursor.close()
        conn.close()

        return jsonify({'success': True, 'message': 'Project deleted successfully'})

    except Exception as e:
        return jsonify({'success': False, 'error': str(e)}), 500

# Configuration Endpoints
@app.route('/api/config', methods=['GET'])
def get_config():
    """Get all configuration settings"""
    try:
        conn = get_db_connection()
        cursor = conn.cursor()

        cursor.execute("SELECT config_key, config_value FROM app_config")
        configs = cursor.fetchall()

        cursor.close()
        conn.close()

        # Convert to dictionary
        config_dict = {config['config_key']: config['config_value'] for config in configs}

        return jsonify({'success': True, 'config': config_dict})

    except Exception as e:
        return jsonify({'success': False, 'error': str(e)}), 500

@app.route('/api/config/<config_key>', methods=['PUT'])
def update_config(config_key):
    """Update a configuration setting"""
    try:
        data = request.get_json()
        config_value = data.get('value')

        if config_value is None:
            return jsonify({'success': False, 'error': 'Value is required'}), 400

        # Validate timezone if updating user_timezone
        if config_key == 'user_timezone':
            try:
                pytz.timezone(config_value)
            except:
                return jsonify({'success': False, 'error': 'Invalid timezone'}), 400

        conn = get_db_connection()
        cursor = conn.cursor()

        cursor.execute("""
            INSERT INTO app_config (config_key, config_value)
            VALUES (%s, %s)
            ON DUPLICATE KEY UPDATE config_value = %s
        """, (config_key, config_value, config_value))

        conn.commit()
        cursor.close()
        conn.close()

        return jsonify({'success': True, 'message': 'Configuration updated successfully'})

    except Exception as e:
        return jsonify({'success': False, 'error': str(e)}), 500

@app.route('/api/timezones', methods=['GET'])
def get_timezones():
    """Get list of common timezones"""
    # List of common US timezones
    common_timezones = [
        {'value': 'America/New_York', 'label': 'Eastern Time (ET)'},
        {'value': 'America/Chicago', 'label': 'Central Time (CT)'},
        {'value': 'America/Denver', 'label': 'Mountain Time (MT)'},
        {'value': 'America/Phoenix', 'label': 'Arizona (MT - No DST)'},
        {'value': 'America/Los_Angeles', 'label': 'Pacific Time (PT)'},
        {'value': 'America/Anchorage', 'label': 'Alaska Time (AKT)'},
        {'value': 'Pacific/Honolulu', 'label': 'Hawaii Time (HT)'},
        {'value': 'UTC', 'label': 'UTC (Coordinated Universal Time)'},
    ]

    return jsonify({'success': True, 'timezones': common_timezones})

@app.route('/api/current-datetime', methods=['GET'])
def get_current_datetime():
    """Get current date and time in user's configured timezone"""
    try:
        now = user_now()

        return jsonify({
            'success': True,
            'date': now.strftime('%Y-%m-%d'),
            'time': now.strftime('%H:%M:%S'),
            'datetime': now.strftime('%Y-%m-%d %H:%M:%S'),
            'timezone': str(get_user_timezone())
        })
    except Exception as e:
        return jsonify({'success': False, 'error': str(e)}), 500

# Client Endpoints
@app.route('/api/clients', methods=['GET'])
def get_clients():
    """Get all clients"""
    try:
        conn = get_db_connection()
        cursor = conn.cursor()

        cursor.execute("SELECT * FROM clients ORDER BY name")
        clients = cursor.fetchall()

        cursor.close()
        conn.close()

        return jsonify({'success': True, 'clients': clients})

    except Exception as e:
        return jsonify({'success': False, 'error': str(e)}), 500

@app.route('/api/clients', methods=['POST'])
def create_client():
    """Create a new client"""
    try:
        data = request.json

        if not data.get('name'):
            return jsonify({'success': False, 'error': 'Name is required'}), 400

        conn = get_db_connection()
        cursor = conn.cursor()

        # Check if name already exists
        cursor.execute("SELECT id FROM clients WHERE name = %s", (data['name'],))
        if cursor.fetchone():
            return jsonify({'success': False, 'error': 'Client name already exists'}), 400

        cursor.execute(
            "INSERT INTO clients (name, active) VALUES (%s, %s)",
            (data['name'], data.get('active', True))
        )

        conn.commit()
        client_id = cursor.lastrowid

        cursor.close()
        conn.close()

        return jsonify({'success': True, 'client_id': client_id, 'message': 'Client created successfully'})

    except Exception as e:
        return jsonify({'success': False, 'error': str(e)}), 500

@app.route('/api/clients/<int:client_id>', methods=['PUT'])
def update_client(client_id):
    """Update a client"""
    try:
        data = request.json

        conn = get_db_connection()
        cursor = conn.cursor()

        allowed_fields = ['name', 'active']
        fields = []
        values = []

        for field in allowed_fields:
            if field in data:
                fields.append(f"{field} = %s")
                values.append(data[field])

        if not fields:
            return jsonify({'success': False, 'error': 'No fields to update'}), 400

        values.append(client_id)
        query = f"UPDATE clients SET {', '.join(fields)} WHERE id = %s"

        cursor.execute(query, values)
        conn.commit()

        cursor.close()
        conn.close()

        return jsonify({'success': True, 'message': 'Client updated successfully'})

    except Exception as e:
        return jsonify({'success': False, 'error': str(e)}), 500

@app.route('/api/clients/<int:client_id>', methods=['DELETE'])
def delete_client(client_id):
    """Delete a client"""
    try:
        conn = get_db_connection()
        cursor = conn.cursor()

        # Check if any tasks use this client
        cursor.execute("SELECT COUNT(*) as count FROM tasks WHERE client_id = %s", (client_id,))
        result = cursor.fetchone()

        if result['count'] > 0:
            return jsonify({'success': False, 'error': f"Cannot delete client: {result['count']} task(s) are using it"}), 400

        cursor.execute("DELETE FROM clients WHERE id = %s", (client_id,))
        conn.commit()

        cursor.close()
        conn.close()

        return jsonify({'success': True, 'message': 'Client deleted successfully'})

    except Exception as e:
        return jsonify({'success': False, 'error': str(e)}), 500

@app.route('/api/tasks', methods=['GET'])
def get_tasks():
    """Get all tasks with optional filtering"""
    try:
        conn = get_db_connection()
        cursor = conn.cursor()

        # Build query with filters and joins
        query = """
            SELECT
                t.*,
                p.name as project_name,
                p.description as project_description,
                p.billable_client as billable_client,
                c.id as client_id,
                c.name as client_name
            FROM tasks t
            LEFT JOIN projects p ON t.project = p.code
            LEFT JOIN clients c ON t.client_id = c.id
            WHERE 1=1
        """
        params = []

        if request.args.get('project'):
            query += " AND t.project = %s"
            params.append(request.args.get('project'))

        if request.args.get('status'):
            status_filter = request.args.get('status')
            if status_filter == 'not_completed':
                # Filter for all statuses except completed
                query += " AND t.status != 'completed'"
            else:
                query += " AND t.status = %s"
                params.append(status_filter)

        if request.args.get('priority'):
            query += " AND t.priority = %s"
            params.append(request.args.get('priority'))

        if request.args.get('selected'):
            # Filter for selected tasks only
            query += " AND t.selected = TRUE"

        query += " ORDER BY FIELD(t.priority, 'critical', 'high', 'medium', 'low'), t.created_at DESC"

        cursor.execute(query, params)
        tasks = cursor.fetchall()

        cursor.close()
        conn.close()

        return jsonify({'success': True, 'tasks': tasks})

    except Exception as e:
        return jsonify({'success': False, 'error': str(e)}), 500

@app.route('/api/tasks/<int:task_id>', methods=['GET'])
def get_task(task_id):
    """Get a single task by ID"""
    try:
        conn = get_db_connection()
        cursor = conn.cursor()

        cursor.execute("SELECT * FROM tasks WHERE id = %s", (task_id,))
        task = cursor.fetchone()

        cursor.close()
        conn.close()

        if task:
            return jsonify({'success': True, 'task': task})
        else:
            return jsonify({'success': False, 'error': 'Task not found'}), 404

    except Exception as e:
        return jsonify({'success': False, 'error': str(e)}), 500

@app.route('/api/tasks', methods=['POST'])
def create_task():
    """Create a new task"""
    try:
        data = request.json

        # Validate required fields
        required = ['title', 'project']
        for field in required:
            if field not in data or not data[field]:
                return jsonify({'success': False, 'error': f'Missing required field: {field}'}), 400

        conn = get_db_connection()
        cursor = conn.cursor()

        query = """
            INSERT INTO tasks (title, description, project, status, priority, notes)
            VALUES (%s, %s, %s, %s, %s, %s)
        """

        cursor.execute(query, (
            data['title'],
            data.get('description', ''),
            data['project'],
            data.get('status', 'planned'),
            data.get('priority', 'medium'),
            data.get('notes', '')
        ))

        conn.commit()
        task_id = cursor.lastrowid

        cursor.close()
        conn.close()

        return jsonify({'success': True, 'task_id': task_id, 'message': 'Task created successfully'})

    except Exception as e:
        return jsonify({'success': False, 'error': str(e)}), 500

@app.route('/api/tasks/<int:task_id>', methods=['PUT'])
def update_task(task_id):
    """Update an existing task"""
    try:
        data = request.json

        conn = get_db_connection()
        cursor = conn.cursor()

        # Build update query dynamically
        fields = []
        values = []

        allowed_fields = ['title', 'description', 'project', 'client_id', 'status', 'priority', 'notes']

        for field in allowed_fields:
            if field in data:
                fields.append(f"{field} = %s")
                values.append(data[field])

        if not fields:
            return jsonify({'success': False, 'error': 'No fields to update'}), 400

        values.append(task_id)
        query = f"UPDATE tasks SET {', '.join(fields)} WHERE id = %s"

        cursor.execute(query, values)
        conn.commit()

        cursor.close()
        conn.close()

        return jsonify({'success': True, 'message': 'Task updated successfully'})

    except Exception as e:
        return jsonify({'success': False, 'error': str(e)}), 500

@app.route('/api/tasks/<int:task_id>', methods=['DELETE'])
def delete_task(task_id):
    """Delete a task"""
    try:
        conn = get_db_connection()
        cursor = conn.cursor()

        cursor.execute("DELETE FROM tasks WHERE id = %s", (task_id,))
        conn.commit()

        cursor.close()
        conn.close()

        return jsonify({'success': True, 'message': 'Task deleted successfully'})

    except Exception as e:
        return jsonify({'success': False, 'error': str(e)}), 500

@app.route('/api/tasks/<int:task_id>/toggle-selected', methods=['POST'])
def toggle_task_selected(task_id):
    """Toggle the selected status of a task"""
    try:
        conn = get_db_connection()
        cursor = conn.cursor()

        # Get current selected status
        cursor.execute("SELECT selected FROM tasks WHERE id = %s", (task_id,))
        task = cursor.fetchone()

        if not task:
            return jsonify({'success': False, 'error': 'Task not found'}), 404

        # Toggle the status
        new_status = not task['selected']
        cursor.execute("UPDATE tasks SET selected = %s WHERE id = %s", (new_status, task_id))
        conn.commit()

        cursor.close()
        conn.close()

        return jsonify({'success': True, 'selected': new_status})

    except Exception as e:
        return jsonify({'success': False, 'error': str(e)}), 500

# Task Steps Endpoints
@app.route('/api/tasks/<int:task_id>/steps', methods=['GET'])
def get_task_steps(task_id):
    """Get all steps for a specific task"""
    try:
        conn = get_db_connection()
        cursor = conn.cursor()

        cursor.execute("""
            SELECT id, task_id, title, description, status, sort_order, created_at, updated_at
            FROM task_steps
            WHERE task_id = %s
            ORDER BY sort_order ASC
        """, (task_id,))

        steps = cursor.fetchall()

        cursor.close()
        conn.close()

        return jsonify({'success': True, 'steps': steps})

    except Exception as e:
        return jsonify({'success': False, 'error': str(e)}), 500

@app.route('/api/tasks/<int:task_id>/steps', methods=['POST'])
def create_task_step(task_id):
    """Create a new step for a task"""
    try:
        data = request.json

        # Validate required fields
        if not data.get('title'):
            return jsonify({'success': False, 'error': 'Title is required'}), 400

        conn = get_db_connection()
        cursor = conn.cursor()

        # Get the next sort_order value
        cursor.execute("SELECT COALESCE(MAX(sort_order), 0) + 1 FROM task_steps WHERE task_id = %s", (task_id,))
        next_sort_order = cursor.fetchone()['COALESCE(MAX(sort_order), 0) + 1']

        # Insert the new step
        cursor.execute("""
            INSERT INTO task_steps (task_id, title, description, status, sort_order)
            VALUES (%s, %s, %s, %s, %s)
        """, (
            task_id,
            data['title'],
            data.get('description', ''),
            data.get('status', 'pending'),
            next_sort_order
        ))

        step_id = cursor.lastrowid
        conn.commit()

        cursor.close()
        conn.close()

        return jsonify({'success': True, 'id': step_id})

    except Exception as e:
        return jsonify({'success': False, 'error': str(e)}), 500

@app.route('/api/steps/<int:step_id>', methods=['PUT'])
def update_task_step(step_id):
    """Update a task step"""
    try:
        data = request.json
        conn = get_db_connection()
        cursor = conn.cursor()

        # Build the UPDATE query dynamically based on provided fields
        allowed_fields = ['title', 'description', 'status', 'sort_order']
        updates = []
        values = []

        for field in allowed_fields:
            if field in data:
                updates.append(f"{field} = %s")
                values.append(data[field])

        if not updates:
            return jsonify({'success': False, 'error': 'No valid fields to update'}), 400

        values.append(step_id)
        query = f"UPDATE task_steps SET {', '.join(updates)} WHERE id = %s"

        cursor.execute(query, values)
        conn.commit()

        cursor.close()
        conn.close()

        return jsonify({'success': True})

    except Exception as e:
        return jsonify({'success': False, 'error': str(e)}), 500

@app.route('/api/steps/<int:step_id>', methods=['DELETE'])
def delete_task_step(step_id):
    """Delete a task step"""
    try:
        conn = get_db_connection()
        cursor = conn.cursor()

        cursor.execute("DELETE FROM task_steps WHERE id = %s", (step_id,))
        conn.commit()

        cursor.close()
        conn.close()

        return jsonify({'success': True})

    except Exception as e:
        return jsonify({'success': False, 'error': str(e)}), 500

# Daily To-Dos Endpoint
@app.route('/api/todos/daily', methods=['GET'])
def get_daily_todos():
    """Get all unfinished to-dos from active tasks, grouped by project"""
    try:
        conn = get_db_connection()
        cursor = conn.cursor()

        # Get all tasks that are not planned and not completed
        cursor.execute("""
            SELECT t.id, t.title, t.priority, t.status, t.project, p.name as project_name
            FROM tasks t
            LEFT JOIN projects p ON t.project = p.code
            WHERE t.status NOT IN ('planned', 'completed')
            ORDER BY
                FIELD(t.priority, 'critical', 'high', 'medium', 'low'),
                t.created_at ASC
        """)
        tasks = cursor.fetchall()

        # Get all incomplete steps for these tasks
        task_ids = [task['id'] for task in tasks]
        if not task_ids:
            cursor.close()
            conn.close()
            return jsonify({'success': True, 'projects': []})

        placeholders = ','.join(['%s'] * len(task_ids))
        cursor.execute(f"""
            SELECT id, task_id, title, description, status, sort_order
            FROM task_steps
            WHERE task_id IN ({placeholders})
            AND status != 'completed'
            ORDER BY task_id, sort_order
        """, task_ids)
        steps = cursor.fetchall()

        cursor.close()
        conn.close()

        # Group steps by task
        steps_by_task = {}
        for step in steps:
            task_id = step['task_id']
            if task_id not in steps_by_task:
                steps_by_task[task_id] = []
            steps_by_task[task_id].append({
                'id': step['id'],
                'title': step['title'],
                'description': step['description'],
                'status': step['status']
            })

        # Group tasks by project
        projects_dict = {}
        for task in tasks:
            # Only include tasks that have incomplete steps
            if task['id'] not in steps_by_task:
                continue

            project_code = task['project']
            if project_code not in projects_dict:
                projects_dict[project_code] = {
                    'code': project_code,
                    'name': task['project_name'] or project_code,
                    'tasks': []
                }

            projects_dict[project_code]['tasks'].append({
                'id': task['id'],
                'title': task['title'],
                'priority': task['priority'],
                'status': task['status'],
                'todos': steps_by_task[task['id']]
            })

        # Convert to list
        projects = list(projects_dict.values())

        return jsonify({'success': True, 'projects': projects})

    except Exception as e:
        return jsonify({'success': False, 'error': str(e)}), 500

# Task Import Endpoint
@app.route('/api/import', methods=['POST'])
def import_tasks():
    """Import tasks from JSON data"""
    try:
        data = request.json

        # Validate required fields
        if not data.get('target_project'):
            return jsonify({'success': False, 'error': 'target_project is required'}), 400

        if not data.get('tasks') or not isinstance(data['tasks'], list):
            return jsonify({'success': False, 'error': 'tasks array is required'}), 400

        conn = get_db_connection()
        cursor = conn.cursor()

        # Get or create project
        project_code = data['target_project'].upper()
        cursor.execute("SELECT id, code FROM projects WHERE code = %s", (project_code,))
        project = cursor.fetchone()

        if not project:
            # Create project if it doesn't exist
            cursor.execute(
                "SELECT MAX(sort_order) as max_order FROM projects"
            )
            result = cursor.fetchone()
            next_order = (result['max_order'] or 0) + 1

            cursor.execute(
                "INSERT INTO projects (code, name, sort_order) VALUES (%s, %s, %s)",
                (project_code, project_code.replace('_', ' ').title(), next_order)
            )
            conn.commit()
            project_id = cursor.lastrowid
        else:
            project_id = project['id']

        # Import tasks
        imported_count = 0
        skipped_count = 0
        imported_tasks = []

        for task_data in data['tasks']:
            # Validate required task fields
            if not task_data.get('title'):
                skipped_count += 1
                continue

            # Check for duplicates by title within the project
            cursor.execute(
                "SELECT id FROM tasks WHERE title = %s AND project = %s",
                (task_data['title'], project_code)
            )

            if cursor.fetchone():
                skipped_count += 1
                continue

            # Insert task
            query = """
                INSERT INTO tasks (title, description, project, status, priority, notes)
                VALUES (%s, %s, %s, %s, %s, %s)
            """

            cursor.execute(query, (
                task_data['title'],
                task_data.get('description', ''),
                project_code,
                task_data.get('status', 'planned'),
                task_data.get('priority', 'medium'),
                task_data.get('notes', '')
            ))

            task_id = cursor.lastrowid
            imported_count += 1

            imported_tasks.append({
                'id': task_id,
                'title': task_data['title']
            })

        conn.commit()
        cursor.close()
        conn.close()

        return jsonify({
            'success': True,
            'message': f'Import completed: {imported_count} tasks imported, {skipped_count} skipped (duplicates)',
            'imported_count': imported_count,
            'skipped_count': skipped_count,
            'imported_tasks': imported_tasks
        })

    except Exception as e:
        return jsonify({'success': False, 'error': str(e)}), 500

# ===== TIME TRACKING ENDPOINTS =====

@app.route('/api/tasks/<int:task_id>/time', methods=['GET'])
def get_task_time_entries(task_id):
    """Get all time entries for a task"""
    try:
        conn = get_db_connection()
        cursor = conn.cursor()

        cursor.execute("""
            SELECT id, task_id, hours, billable, date, notes, created_at, updated_at
            FROM time_entries
            WHERE task_id = %s
            ORDER BY date DESC, created_at DESC
        """, (task_id,))

        entries = cursor.fetchall()

        # Calculate totals
        total_hours = sum(e['hours'] for e in entries)
        billable_hours = sum(e['hours'] for e in entries if e['billable'])

        cursor.close()
        conn.close()

        return jsonify({
            'success': True,
            'entries': entries,
            'total_hours': float(total_hours),
            'billable_hours': float(billable_hours)
        })

    except Exception as e:
        return jsonify({'success': False, 'error': str(e)}), 500

@app.route('/api/tasks/<int:task_id>/time', methods=['POST'])
def add_time_entry(task_id):
    """Add a time entry for a task"""
    try:
        data = request.get_json()

        # Validation
        if 'hours' not in data or 'date' not in data:
            return jsonify({'success': False, 'error': 'Hours and date are required'}), 400

        hours = float(data['hours'])
        if hours <= 0:
            return jsonify({'success': False, 'error': 'Hours must be greater than 0'}), 400

        billable = data.get('billable', True)
        notes = data.get('notes', '')
        date = data['date']

        conn = get_db_connection()
        cursor = conn.cursor()

        # If billable, get the task's assigned client
        client_name = None
        if billable:
            cursor.execute("""
                SELECT c.name
                FROM tasks t
                LEFT JOIN clients c ON t.client_id = c.id
                WHERE t.id = %s
            """, (task_id,))
            result = cursor.fetchone()
            if result and result['name']:
                client_name = result['name']

        cursor.execute("""
            INSERT INTO time_entries (task_id, hours, billable, date, notes, client_name)
            VALUES (%s, %s, %s, %s, %s, %s)
        """, (task_id, hours, billable, date, notes, client_name))

        entry_id = cursor.lastrowid
        conn.commit()
        cursor.close()
        conn.close()

        return jsonify({
            'success': True,
            'entry_id': entry_id,
            'message': 'Time entry added successfully'
        })

    except Exception as e:
        return jsonify({'success': False, 'error': str(e)}), 500

@app.route('/api/time/<int:entry_id>', methods=['PUT'])
def update_time_entry(entry_id):
    """Update a time entry"""
    try:
        data = request.get_json()

        allowed_fields = ['hours', 'billable', 'date', 'notes', 'client_name']
        update_fields = []
        params = []

        for field in allowed_fields:
            if field in data:
                update_fields.append(f"{field} = %s")
                params.append(data[field])

        if not update_fields:
            return jsonify({'success': False, 'error': 'No fields to update'}), 400

        params.append(entry_id)

        conn = get_db_connection()
        cursor = conn.cursor()

        sql = f"UPDATE time_entries SET {', '.join(update_fields)} WHERE id = %s"
        cursor.execute(sql, params)

        conn.commit()
        cursor.close()
        conn.close()

        return jsonify({'success': True, 'message': 'Time entry updated'})

    except Exception as e:
        return jsonify({'success': False, 'error': str(e)}), 500

@app.route('/api/time/<int:entry_id>', methods=['DELETE'])
def delete_time_entry(entry_id):
    """Delete a time entry"""
    try:
        conn = get_db_connection()
        cursor = conn.cursor()

        cursor.execute("DELETE FROM time_entries WHERE id = %s", (entry_id,))

        conn.commit()
        cursor.close()
        conn.close()

        return jsonify({'success': True, 'message': 'Time entry deleted'})

    except Exception as e:
        return jsonify({'success': False, 'error': str(e)}), 500

@app.route('/api/tasks/<int:task_id>/time/update-client', methods=['POST'])
def update_task_time_entries_client(task_id):
    """Update client_name for all time entries of a task that have no client"""
    try:
        data = request.get_json()
        client_name = data.get('client_name')

        if not client_name:
            return jsonify({'success': False, 'error': 'client_name is required'}), 400

        conn = get_db_connection()
        cursor = conn.cursor()

        # Update time entries with no client_name for this task
        cursor.execute("""
            UPDATE time_entries
            SET client_name = %s
            WHERE task_id = %s AND (client_name IS NULL OR client_name = '' OR client_name = 'No Client')
        """, (client_name, task_id))

        updated_count = cursor.rowcount
        conn.commit()
        cursor.close()
        conn.close()

        return jsonify({
            'success': True,
            'message': f'Updated {updated_count} time entries',
            'updated_count': updated_count
        })

    except Exception as e:
        return jsonify({'success': False, 'error': str(e)}), 500

@app.route('/api/time-tracking/summary', methods=['GET'])
def get_time_tracking_summary():
    """Get time tracking summary grouped by month and client"""
    try:
        conn = get_db_connection()
        cursor = conn.cursor()

        # Get all time entries with task details
        cursor.execute("""
            SELECT
                te.id,
                te.task_id,
                te.hours,
                te.billable,
                te.date,
                te.notes,
                te.client_name,
                t.title as task_title,
                t.project,
                p.name as project_name
            FROM time_entries te
            JOIN tasks t ON te.task_id = t.id
            LEFT JOIN projects p ON t.project = p.code
            ORDER BY te.date DESC
        """)

        entries = cursor.fetchall()

        cursor.close()
        conn.close()

        # Group by month, then by client, then by billable/non-billable
        months = {}
        for entry in entries:
            # Extract year-month from date
            date = entry['date']
            if isinstance(date, str):
                from datetime import datetime
                date = datetime.strptime(date, '%Y-%m-%d').date()

            month_key = date.strftime('%Y-%m')
            month_label = date.strftime('%B %Y')
            client_name = entry['client_name'] or 'No Client'
            billable = bool(entry['billable'])

            if month_key not in months:
                months[month_key] = {
                    'key': month_key,
                    'label': month_label,
                    'clients': {},
                    'total_hours': 0,
                    'billable_hours': 0
                }

            if client_name not in months[month_key]['clients']:
                months[month_key]['clients'][client_name] = {
                    'name': client_name,
                    'billable': {
                        'tasks': {},  # Changed from 'entries' to 'tasks'
                        'total_hours': 0
                    },
                    'non_billable': {
                        'tasks': {},  # Changed from 'entries' to 'tasks'
                        'total_hours': 0
                    },
                    'total_hours': 0,
                    'billable_hours': 0
                }

            hours = float(entry['hours'])
            task_id = entry['task_id']

            # Group by task within billable or non-billable section
            if billable:
                section = months[month_key]['clients'][client_name]['billable']
                if task_id not in section['tasks']:
                    section['tasks'][task_id] = {
                        'task_id': task_id,
                        'task_title': entry['task_title'],
                        'project': entry['project'],
                        'project_name': entry['project_name'],
                        'total_hours': 0,
                        'entry_count': 0
                    }
                section['tasks'][task_id]['total_hours'] += hours
                section['tasks'][task_id]['entry_count'] += 1
                section['total_hours'] += hours
                months[month_key]['clients'][client_name]['billable_hours'] += hours
                months[month_key]['billable_hours'] += hours
            else:
                section = months[month_key]['clients'][client_name]['non_billable']
                if task_id not in section['tasks']:
                    section['tasks'][task_id] = {
                        'task_id': task_id,
                        'task_title': entry['task_title'],
                        'project': entry['project'],
                        'project_name': entry['project_name'],
                        'total_hours': 0,
                        'entry_count': 0
                    }
                section['tasks'][task_id]['total_hours'] += hours
                section['tasks'][task_id]['entry_count'] += 1
                section['total_hours'] += hours

            months[month_key]['clients'][client_name]['total_hours'] += hours
            months[month_key]['total_hours'] += hours

        # Convert tasks dict to list and clients dict to list for each month
        for month in months.values():
            for client in month['clients'].values():
                # Convert tasks dict to list sorted by task title
                client['billable']['tasks'] = sorted(client['billable']['tasks'].values(), key=lambda x: x['task_title'])
                client['non_billable']['tasks'] = sorted(client['non_billable']['tasks'].values(), key=lambda x: x['task_title'])
            month['clients'] = sorted(month['clients'].values(), key=lambda x: x['name'])

        # Convert to list and sort by month (descending)
        summary = sorted(months.values(), key=lambda x: x['key'], reverse=True)

        return jsonify({'success': True, 'summary': summary})

    except Exception as e:
        return jsonify({'success': False, 'error': str(e)}), 500

@app.route('/api/time-tracking/pdf', methods=['GET'])
def generate_time_tracking_pdf():
    """Generate PDF report for time tracking summary"""
    try:
        client_filter = request.args.get('client', '')
        range_filter = request.args.get('range', 'all')

        conn = get_db_connection()
        cursor = conn.cursor()

        # Build query based on range filter
        query = """
            SELECT
                te.id,
                te.task_id,
                te.hours,
                te.billable,
                te.date,
                te.notes,
                te.client_name,
                t.title as task_title,
                t.project,
                p.name as project_name
            FROM time_entries te
            JOIN tasks t ON te.task_id = t.id
            JOIN projects p ON t.project = p.code
        """

        # Add date filter for current month if requested
        if range_filter == 'current-month':
            from datetime import datetime
            current_year = datetime.now().year
            current_month = datetime.now().month
            query += f" WHERE YEAR(te.date) = {current_year} AND MONTH(te.date) = {current_month}"

        query += " ORDER BY te.date DESC"

        # Get time entries
        cursor.execute(query)
        entries = cursor.fetchall()

        cursor.close()
        conn.close()

        # Helper function to round to quarter hour
        def round_to_quarter_hour(hours):
            if hours < 0.0167:  # Less than 1 minute
                return 0
            return round(hours * 4) / 4

        # Group by month and client
        months = {}
        for entry in entries:
            entry_client = entry['client_name'] if entry['client_name'] else 'No Client'

            # Apply client filter if specified
            if client_filter and entry_client != client_filter:
                continue

            date_obj = entry['date'] if isinstance(entry['date'], datetime) else datetime.strptime(str(entry['date']), '%Y-%m-%d')
            month_key = date_obj.strftime('%Y-%m')
            month_label = date_obj.strftime('%B %Y')

            if month_key not in months:
                months[month_key] = {
                    'key': month_key,
                    'label': month_label,
                    'clients': {},
                    'total_hours': 0,
                    'billable_hours': 0
                }

            if entry_client not in months[month_key]['clients']:
                months[month_key]['clients'][entry_client] = {
                    'name': entry_client,
                    'billable': {'entries': [], 'total_hours': 0},
                    'non_billable': {'entries': [], 'total_hours': 0},
                    'total_hours': 0,
                    'billable_hours': 0
                }

            client_data = months[month_key]['clients'][entry_client]
            hours = float(entry['hours'])

            entry_data = {
                'date': date_obj.strftime('%Y-%m-%d'),
                'task_title': entry['task_title'],
                'project_name': entry['project_name'],
                'hours': hours,
                'notes': entry['notes'] or ''
            }

            if entry['billable']:
                client_data['billable']['entries'].append(entry_data)
                client_data['billable']['total_hours'] += hours
                client_data['billable_hours'] += hours
                months[month_key]['billable_hours'] += hours
            else:
                client_data['non_billable']['entries'].append(entry_data)
                client_data['non_billable']['total_hours'] += hours

            client_data['total_hours'] += hours
            months[month_key]['total_hours'] += hours

        # Convert to list and sort
        summary = sorted(months.values(), key=lambda x: x['key'], reverse=True)
        for month in summary:
            month['clients'] = sorted(month['clients'].values(), key=lambda x: x['name'])

        # Generate PDF
        buffer = BytesIO()
        doc = SimpleDocTemplate(buffer, pagesize=landscape(letter), topMargin=0.5*inch, bottomMargin=0.5*inch)
        elements = []
        styles = getSampleStyleSheet()

        # Monthly details - each month on a new page
        for month_index, month in enumerate(summary):
            # Title with client filter if applicable
            if month_index == 0:
                title_text = f"Time Tracking Summary{' - ' + client_filter if client_filter else ''}"
                title = Paragraph(title_text, styles['Title'])
                elements.append(title)
                elements.append(Spacer(1, 0.2*inch))

            # Month header
            month_header = Paragraph(f"<b>{month['label']}</b>", styles['Heading1'])
            elements.append(month_header)
            elements.append(Spacer(1, 0.1*inch))

            month_rounded = 0
            for client in month['clients']:
                for entry in client['billable']['entries'] + client['non_billable']['entries']:
                    month_rounded += round_to_quarter_hour(entry['hours'])

            # Month summary
            month_summary = [
                ['Total', 'Billable', 'Rounded'],
                [f"{month['total_hours']:.2f}h", f"{month['billable_hours']:.2f}h", f"{month_rounded:.2f}h"]
            ]
            month_table = Table(month_summary, colWidths=[2.5*inch, 2.5*inch, 2.5*inch])
            month_table.setStyle(TableStyle([
                ('BACKGROUND', (0, 0), (-1, 0), colors.lightblue),
                ('ALIGN', (0, 0), (-1, -1), 'CENTER'),
                ('FONTNAME', (0, 0), (-1, 0), 'Helvetica-Bold'),
                ('FONTSIZE', (0, 0), (-1, -1), 10),
                ('GRID', (0, 0), (-1, -1), 1, colors.black)
            ]))
            elements.append(month_table)
            elements.append(Spacer(1, 0.2*inch))

            # Client details
            for client_index, client in enumerate(month['clients']):
                # Add visual separator before each client (except the first)
                if client_index > 0:
                    # Add horizontal line separator
                    separator_data = [[''] * 5]
                    separator_table = Table(separator_data, colWidths=[1.2*inch, 4*inch, 2.5*inch, 0.8*inch, 0.8*inch])
                    separator_table.setStyle(TableStyle([
                        ('LINEABOVE', (0, 0), (-1, 0), 3, colors.darkblue),
                        ('TOPPADDING', (0, 0), (-1, 0), 0.2*inch),
                        ('BOTTOMPADDING', (0, 0), (-1, 0), 0.1*inch),
                    ]))
                    elements.append(separator_table)

                # Build client section elements that should stay together
                client_elements = []

                client_rounded = sum(round_to_quarter_hour(e['hours'])
                                    for e in client['billable']['entries'] + client['non_billable']['entries'])

                # Create a more prominent client header with background
                client_header_data = [[f"{client['name']} - {client['total_hours']:.2f}h ({client_rounded:.2f}h rounded)"]]
                client_header_table = Table(client_header_data, colWidths=[9.3*inch])
                client_header_table.setStyle(TableStyle([
                    ('BACKGROUND', (0, 0), (-1, -1), colors.HexColor('#4A90E2')),
                    ('TEXTCOLOR', (0, 0), (-1, -1), colors.whitesmoke),
                    ('ALIGN', (0, 0), (-1, -1), 'LEFT'),
                    ('FONTNAME', (0, 0), (-1, -1), 'Helvetica-Bold'),
                    ('FONTSIZE', (0, 0), (-1, -1), 12),
                    ('LEFTPADDING', (0, 0), (-1, -1), 12),
                    ('TOPPADDING', (0, 0), (-1, -1), 8),
                    ('BOTTOMPADDING', (0, 0), (-1, -1), 8),
                ]))
                client_elements.append(client_header_table)
                client_elements.append(Spacer(1, 0.1*inch))

                # Billable entries
                if client['billable']['entries']:
                    billable_header = Paragraph("<b>Billable</b>", styles['Heading4'])
                    client_elements.append(billable_header)

                    billable_data = [['Date', 'Task', 'Project', 'Hours', 'Rounded']]
                    for entry in client['billable']['entries']:
                        rounded = round_to_quarter_hour(entry['hours'])
                        billable_data.append([
                            entry['date'],
                            entry['task_title'][:50] + ('...' if len(entry['task_title']) > 50 else ''),
                            entry['project_name'],
                            f"{entry['hours']:.2f}",
                            f"{rounded:.2f}"
                        ])

                    billable_table = Table(billable_data, colWidths=[1.2*inch, 4*inch, 2.5*inch, 0.8*inch, 0.8*inch])
                    billable_table.setStyle(TableStyle([
                        ('BACKGROUND', (0, 0), (-1, 0), colors.lightgreen),
                        ('TEXTCOLOR', (0, 0), (-1, 0), colors.black),
                        ('ALIGN', (0, 0), (-1, -1), 'LEFT'),
                        ('ALIGN', (3, 0), (4, -1), 'CENTER'),
                        ('FONTNAME', (0, 0), (-1, 0), 'Helvetica-Bold'),
                        ('FONTSIZE', (0, 0), (-1, -1), 9),
                        ('GRID', (0, 0), (-1, -1), 0.5, colors.grey),
                        ('VALIGN', (0, 0), (-1, -1), 'TOP')
                    ]))
                    client_elements.append(billable_table)
                    client_elements.append(Spacer(1, 0.1*inch))

                # Non-billable entries
                if client['non_billable']['entries']:
                    non_billable_header = Paragraph("<b>Non-Billable</b>", styles['Heading4'])
                    client_elements.append(non_billable_header)

                    non_billable_data = [['Date', 'Task', 'Project', 'Hours', 'Rounded']]
                    for entry in client['non_billable']['entries']:
                        rounded = round_to_quarter_hour(entry['hours'])
                        non_billable_data.append([
                            entry['date'],
                            entry['task_title'][:50] + ('...' if len(entry['task_title']) > 50 else ''),
                            entry['project_name'],
                            f"{entry['hours']:.2f}",
                            f"{rounded:.2f}"
                        ])

                    non_billable_table = Table(non_billable_data, colWidths=[1.2*inch, 4*inch, 2.5*inch, 0.8*inch, 0.8*inch])
                    non_billable_table.setStyle(TableStyle([
                        ('BACKGROUND', (0, 0), (-1, 0), colors.lightgrey),
                        ('TEXTCOLOR', (0, 0), (-1, 0), colors.black),
                        ('ALIGN', (0, 0), (-1, -1), 'LEFT'),
                        ('ALIGN', (3, 0), (4, -1), 'CENTER'),
                        ('FONTNAME', (0, 0), (-1, 0), 'Helvetica-Bold'),
                        ('FONTSIZE', (0, 0), (-1, -1), 9),
                        ('GRID', (0, 0), (-1, -1), 0.5, colors.grey),
                        ('VALIGN', (0, 0), (-1, -1), 'TOP')
                    ]))
                    client_elements.append(non_billable_table)
                    client_elements.append(Spacer(1, 0.1*inch))

                client_elements.append(Spacer(1, 0.2*inch))

                # Wrap client section in KeepTogether to prevent orphaned headers
                elements.append(KeepTogether(client_elements))

            # Add page break after each month except the last
            if month_index < len(summary) - 1:
                elements.append(PageBreak())

        # Build PDF
        doc.build(elements)
        buffer.seek(0)

        # Determine filename
        from datetime import datetime
        filename_parts = ['time_tracking']

        if range_filter == 'current-month':
            current_month = datetime.now().strftime('%Y-%m')
            filename_parts.append(current_month)

        if client_filter:
            filename_parts.append(client_filter.replace(' ', '_'))

        filename = '_'.join(filename_parts) + '.pdf'

        return send_file(
            buffer,
            mimetype='application/pdf',
            as_attachment=True,
            download_name=filename
        )

    except Exception as e:
        return jsonify({'success': False, 'error': str(e)}), 500

# ===== WORK NOTES / ACTIVITY LOG ROUTES =====

@app.route('/api/work-notes', methods=['POST'])
def add_work_note():
    """Add a work note for a task"""
    try:
        data = request.get_json()
        task_id = data.get('task_id')
        note = data.get('note', '').strip()

        if not task_id:
            return jsonify({'success': False, 'error': 'Task ID is required'}), 400

        if not note:
            return jsonify({'success': False, 'error': 'Note cannot be empty'}), 400

        conn = get_db_connection()
        cursor = conn.cursor()

        # Store current time in UTC
        utc_now = datetime.utcnow()

        cursor.execute("""
            INSERT INTO work_notes (task_id, note, logged_at)
            VALUES (%s, %s, %s)
        """, (task_id, note, utc_now))

        conn.commit()
        note_id = cursor.lastrowid

        cursor.close()
        conn.close()

        return jsonify({
            'success': True,
            'message': 'Work note added successfully',
            'note_id': note_id
        })

    except Exception as e:
        return jsonify({'success': False, 'error': str(e)}), 500

@app.route('/api/work-notes/<int:note_id>', methods=['PUT'])
def update_work_note(note_id):
    """Update a work note"""
    try:
        data = request.get_json()
        note = data.get('note', '').strip()

        if not note:
            return jsonify({'success': False, 'error': 'Note cannot be empty'}), 400

        conn = get_db_connection()
        cursor = conn.cursor()

        cursor.execute("""
            UPDATE work_notes
            SET note = %s
            WHERE id = %s
        """, (note, note_id))

        conn.commit()

        if cursor.rowcount == 0:
            cursor.close()
            conn.close()
            return jsonify({'success': False, 'error': 'Note not found'}), 404

        cursor.close()
        conn.close()

        return jsonify({
            'success': True,
            'message': 'Work note updated successfully'
        })

    except Exception as e:
        return jsonify({'success': False, 'error': str(e)}), 500

@app.route('/api/work-notes/<int:note_id>', methods=['DELETE'])
def delete_work_note(note_id):
    """Delete a work note"""
    try:
        conn = get_db_connection()
        cursor = conn.cursor()

        cursor.execute("DELETE FROM work_notes WHERE id = %s", (note_id,))
        conn.commit()

        if cursor.rowcount == 0:
            cursor.close()
            conn.close()
            return jsonify({'success': False, 'error': 'Note not found'}), 404

        cursor.close()
        conn.close()

        return jsonify({
            'success': True,
            'message': 'Work note deleted successfully'
        })

    except Exception as e:
        return jsonify({'success': False, 'error': str(e)}), 500

@app.route('/api/work-notes/daily', methods=['GET'])
def get_daily_work_notes():
    """Get work notes and time entries for a specific date, grouped by client and task"""
    try:
        # Get date parameter (default to today in user timezone)
        date_str = request.args.get('date')
        if not date_str:
            date_str = user_now().strftime('%Y-%m-%d')

        # Convert user date to UTC range for filtering
        # User's "2025-12-25" means "2025-12-25 00:00:00 to 23:59:59 in their timezone"
        start_utc = to_utc(date_str)  # 00:00:00 in user TZ -> UTC
        end_utc = to_utc(date_str, '11:59:59 PM')  # 23:59:59 in user TZ -> UTC

        conn = get_db_connection()
        cursor = conn.cursor()

        # Get all time entries for the date with task and client info
        cursor.execute("""
            SELECT
                te.id as entry_id,
                te.task_id,
                te.hours,
                te.billable,
                te.date,
                te.client_name,
                t.title as task_title,
                t.project,
                p.name as project_name,
                c.id as client_id,
                c.name as client_name_from_task
            FROM time_entries te
            JOIN tasks t ON te.task_id = t.id
            LEFT JOIN projects p ON t.project = p.code
            LEFT JOIN clients c ON t.client_id = c.id
            WHERE te.date = %s
            ORDER BY te.task_id, te.created_at
        """, (date_str,))

        time_entries = cursor.fetchall()

        # Get all work notes for the date (using UTC range)
        cursor.execute("""
            SELECT
                wn.id,
                wn.task_id,
                wn.note,
                wn.logged_at,
                t.title as task_title
            FROM work_notes wn
            JOIN tasks t ON wn.task_id = t.id
            WHERE wn.logged_at >= %s AND wn.logged_at <= %s
            ORDER BY wn.task_id, wn.logged_at
        """, (start_utc, end_utc))

        work_notes = cursor.fetchall()

        cursor.close()

        # Group data by client -> task
        summary = {}

        for entry in time_entries:
            # Determine client name (prefer from time entry, fallback to task client)
            client_name = entry['client_name'] or entry['client_name_from_task'] or 'No Client'
            task_id = entry['task_id']

            if client_name not in summary:
                summary[client_name] = {
                    'total_hours': 0,
                    'billable_hours': 0,
                    'non_billable_hours': 0,
                    'tasks': {}
                }

            if task_id not in summary[client_name]['tasks']:
                summary[client_name]['tasks'][task_id] = {
                    'task_title': entry['task_title'],
                    'project': entry['project'],
                    'project_name': entry['project_name'],
                    'total_hours': 0,
                    'billable_hours': 0,
                    'non_billable_hours': 0,
                    'notes': []
                }

            # Add hours
            summary[client_name]['total_hours'] += entry['hours']
            summary[client_name]['tasks'][task_id]['total_hours'] += entry['hours']

            if entry['billable']:
                summary[client_name]['billable_hours'] += entry['hours']
                summary[client_name]['tasks'][task_id]['billable_hours'] += entry['hours']
            else:
                summary[client_name]['non_billable_hours'] += entry['hours']
                summary[client_name]['tasks'][task_id]['non_billable_hours'] += entry['hours']

        # Add work notes to tasks
        for note in work_notes:
            task_id = note['task_id']
            # Convert UTC timestamp to user timezone
            user_time = from_utc(note['logged_at'])

            # Find which client this task belongs to
            found = False
            for client_name, client_data in summary.items():
                if task_id in client_data['tasks']:
                    client_data['tasks'][task_id]['notes'].append({
                        'note_id': note['id'],
                        'time': user_time.strftime('%I:%M %p'),
                        'note': note['note']
                    })
                    found = True
                    break

            # If note doesn't have a time entry, we need to get the client from the task
            if not found:
                cursor = conn.cursor()
                cursor.execute("""
                    SELECT c.name as client_name
                    FROM tasks t
                    LEFT JOIN clients c ON t.client_id = c.id
                    WHERE t.id = %s
                """, (task_id,))
                task_client = cursor.fetchone()
                cursor.close()

                client_name = task_client['client_name'] if task_client and task_client['client_name'] else 'No Client'

                # Create client and task entries if they don't exist
                if client_name not in summary:
                    summary[client_name] = {
                        'total_hours': 0,
                        'billable_hours': 0,
                        'non_billable_hours': 0,
                        'tasks': {}
                    }

                if task_id not in summary[client_name]['tasks']:
                    summary[client_name]['tasks'][task_id] = {
                        'task_title': note['task_title'],
                        'project': '',
                        'project_name': '',
                        'total_hours': 0,
                        'billable_hours': 0,
                        'non_billable_hours': 0,
                        'notes': []
                    }

                summary[client_name]['tasks'][task_id]['notes'].append({
                    'note_id': note['id'],
                    'time': user_time.strftime('%I:%M %p'),
                    'note': note['note']
                })

        conn.close()

        return jsonify({
            'success': True,
            'date': date_str,
            'summary': summary
        })

    except Exception as e:
        return jsonify({'success': False, 'error': str(e)}), 500

@app.route('/api/work-notes/daily/markdown', methods=['GET'])
def get_daily_markdown():
    """Get daily summary in markdown format"""
    try:
        date_str = request.args.get('date')
        if not date_str:
            date_str = user_now().strftime('%Y-%m-%d')

        # Convert user date to UTC range for filtering
        start_utc = to_utc(date_str)
        end_utc = to_utc(date_str, '11:59:59 PM')

        # Get the summary data
        conn = get_db_connection()
        cursor = conn.cursor()

        # Get all time entries for the date with task and client info
        cursor.execute("""
            SELECT
                te.id as entry_id,
                te.task_id,
                te.hours,
                te.billable,
                te.date,
                te.client_name,
                t.title as task_title,
                t.project,
                p.name as project_name,
                c.id as client_id,
                c.name as client_name_from_task
            FROM time_entries te
            JOIN tasks t ON te.task_id = t.id
            LEFT JOIN projects p ON t.project = p.code
            LEFT JOIN clients c ON t.client_id = c.id
            WHERE te.date = %s
            ORDER BY te.task_id, te.created_at
        """, (date_str,))

        time_entries = cursor.fetchall()

        # Get all work notes for the date (using UTC range)
        cursor.execute("""
            SELECT
                wn.id,
                wn.task_id,
                wn.note,
                wn.logged_at,
                t.title as task_title
            FROM work_notes wn
            JOIN tasks t ON wn.task_id = t.id
            WHERE wn.logged_at >= %s AND wn.logged_at <= %s
            ORDER BY wn.task_id, wn.logged_at
        """, (start_utc, end_utc))

        work_notes = cursor.fetchall()

        cursor.close()
        conn.close()

        # Build markdown
        md = f"# Daily Work Summary - {datetime.strptime(date_str, '%Y-%m-%d').strftime('%B %d, %Y')}\n\n"

        # Group data
        summary = {}

        for entry in time_entries:
            client_name = entry['client_name'] or entry['client_name_from_task'] or 'No Client'
            task_id = entry['task_id']

            if client_name not in summary:
                summary[client_name] = {
                    'total_hours': 0,
                    'billable_hours': 0,
                    'non_billable_hours': 0,
                    'tasks': {}
                }

            if task_id not in summary[client_name]['tasks']:
                task_display = entry['task_title']
                if entry['project_name']:
                    task_display += f" ({entry['project_name']})"

                summary[client_name]['tasks'][task_id] = {
                    'task_display': task_display,
                    'total_hours': 0,
                    'billable_hours': 0,
                    'non_billable_hours': 0,
                    'notes': []
                }

            summary[client_name]['total_hours'] += entry['hours']
            summary[client_name]['tasks'][task_id]['total_hours'] += entry['hours']

            if entry['billable']:
                summary[client_name]['billable_hours'] += entry['hours']
                summary[client_name]['tasks'][task_id]['billable_hours'] += entry['hours']
            else:
                summary[client_name]['non_billable_hours'] += entry['hours']
                summary[client_name]['tasks'][task_id]['non_billable_hours'] += entry['hours']

        # Add notes
        for note in work_notes:
            task_id = note['task_id']
            for client_name, client_data in summary.items():
                if task_id in client_data['tasks']:
                    client_data['tasks'][task_id]['notes'].append({
                        'time': note['logged_at'].strftime('%I:%M %p'),
                        'note': note['note']
                    })
                    break

        # Generate markdown
        grand_total = 0
        grand_billable = 0
        grand_non_billable = 0

        for client_name in sorted(summary.keys()):
            client_data = summary[client_name]
            md += f"## Client: {client_name}\n"
            md += f"**Total: {client_data['total_hours']:.2f}h ({client_data['billable_hours']:.2f}h billable, {client_data['non_billable_hours']:.2f}h non-billable)**\n\n"

            for task_id, task_data in client_data['tasks'].items():
                md += f"### Task: {task_data['task_display']}\n"
                if task_data['billable_hours'] > 0 and task_data['non_billable_hours'] > 0:
                    md += f"**Time: {task_data['total_hours']:.2f}h ({task_data['billable_hours']:.2f}h billable, {task_data['non_billable_hours']:.2f}h non-billable)**\n"
                elif task_data['billable_hours'] > 0:
                    md += f"**Time: {task_data['total_hours']:.2f}h (billable)**\n"
                else:
                    md += f"**Time: {task_data['total_hours']:.2f}h (non-billable)**\n"

                if task_data['notes']:
                    for note in task_data['notes']:
                        md += f"- {note['time']}: {note['note']}\n"
                else:
                    md += "- No activity notes logged\n"
                md += "\n"

            grand_total += client_data['total_hours']
            grand_billable += client_data['billable_hours']
            grand_non_billable += client_data['non_billable_hours']

        md += "---\n"
        md += f"**Grand Total: {grand_total:.2f}h ({grand_billable:.2f}h billable, {grand_non_billable:.2f}h non-billable)**\n"

        return jsonify({
            'success': True,
            'date': date_str,
            'markdown': md
        })

    except Exception as e:
        return jsonify({'success': False, 'error': str(e)}), 500

@app.route('/api/work-notes/daily/markdown', methods=['POST'])
def save_daily_markdown():
    """Parse and save edited daily markdown summary"""
    try:
        data = request.get_json()
        date_str = data.get('date')
        markdown = data.get('markdown', '')

        if not date_str:
            return jsonify({'success': False, 'error': 'Date is required'}), 400

        conn = get_db_connection()
        cursor = conn.cursor()

        # Parse the markdown to extract notes
        # Format: ### Task Title (Project)\n- **HH:MM AM/PM** - Note text
        import re

        # Get all tasks for mapping titles to IDs
        cursor.execute("SELECT id, title FROM tasks")
        tasks_map = {task['title']: task['id'] for task in cursor.fetchall()}

        # Convert user date to UTC range
        start_utc = to_utc(date_str)
        end_utc = to_utc(date_str, '11:59:59 PM')

        # Delete all existing notes for this date (using UTC range)
        cursor.execute("""
            DELETE FROM work_notes
            WHERE logged_at >= %s AND logged_at <= %s
        """, (start_utc, end_utc))

        # Parse markdown by sections
        lines = markdown.split('\n')
        current_task_title = None
        current_task_id = None
        notes_added = 0

        for line in lines:
            # Match task header: ### Task Title (Project) or ### Task Title
            task_match = re.match(r'^###\s+(.+?)(?:\s+\([^)]+\))?$', line)
            if task_match:
                current_task_title = task_match.group(1).strip()
                current_task_id = tasks_map.get(current_task_title)
                continue

            # Match note line: - **HH:MM AM/PM** - Note text
            note_match = re.match(r'^-\s+\*\*(\d{1,2}:\d{2}\s+[AP]M)\*\*\s+-\s+(.+)$', line)
            if note_match and current_task_id:
                time_str = note_match.group(1)
                note_text = note_match.group(2).strip()

                # Convert user timezone to UTC
                logged_at_utc = to_utc(date_str, time_str)

                # Insert the note
                cursor.execute("""
                    INSERT INTO work_notes (task_id, note, logged_at)
                    VALUES (%s, %s, %s)
                """, (current_task_id, note_text, logged_at_utc))
                notes_added += 1

        conn.commit()
        cursor.close()
        conn.close()

        return jsonify({
            'success': True,
            'message': f'Successfully saved {notes_added} notes',
            'notes_count': notes_added
        })

    except Exception as e:
        return jsonify({'success': False, 'error': str(e)}), 500

@app.route('/api/work-notes/daily/markdown/client', methods=['POST'])
def save_client_markdown():
    """Parse and save edited client-specific markdown summary"""
    try:
        data = request.get_json()
        date_str = data.get('date')
        client_name = data.get('client')
        markdown = data.get('markdown', '')

        if not date_str:
            return jsonify({'success': False, 'error': 'Date is required'}), 400
        if not client_name:
            return jsonify({'success': False, 'error': 'Client is required'}), 400

        conn = get_db_connection()
        cursor = conn.cursor()

        # Parse the markdown to extract notes
        # Format: ### Task Title (Project)\n- **HH:MM AM/PM** - Note text
        import re

        # Get all tasks for mapping titles to IDs
        cursor.execute("SELECT id, title FROM tasks")
        tasks_map = {task['title']: task['id'] for task in cursor.fetchall()}

        # Get task IDs for this client
        cursor.execute("""
            SELECT t.id
            FROM tasks t
            LEFT JOIN clients c ON t.client_id = c.id
            WHERE c.name = %s OR (c.name IS NULL AND %s = 'No Client')
        """, (client_name, client_name))
        client_task_ids = [row['id'] for row in cursor.fetchall()]

        if not client_task_ids:
            conn.close()
            return jsonify({'success': True, 'message': 'No tasks found for this client', 'notes_count': 0})

        # Convert user date to UTC range
        start_utc = to_utc(date_str)
        end_utc = to_utc(date_str, '11:59:59 PM')

        # BACKUP: Save current notes to history before deleting
        placeholders = ','.join(['%s'] * len(client_task_ids))
        cursor.execute(f"""
            SELECT id, task_id, note, logged_at
            FROM work_notes
            WHERE logged_at >= %s AND logged_at <= %s
            AND task_id IN ({placeholders})
            ORDER BY logged_at
        """, [start_utc, end_utc] + client_task_ids)
        existing_notes = cursor.fetchall()

        if existing_notes:
            import json
            # Store notes as JSON for easy restoration
            notes_backup = []
            for note in existing_notes:
                notes_backup.append({
                    'id': note['id'],
                    'task_id': note['task_id'],
                    'note': note['note'],
                    'logged_at': note['logged_at'].strftime('%Y-%m-%d %H:%M:%S')
                })

            cursor.execute("""
                INSERT INTO work_notes_history (client_name, date, notes_json)
                VALUES (%s, %s, %s)
            """, (client_name, date_str, json.dumps(notes_backup)))

        # Delete existing notes for this client's tasks on this date (using UTC range)
        cursor.execute(f"""
            DELETE FROM work_notes
            WHERE logged_at >= %s AND logged_at <= %s
            AND task_id IN ({placeholders})
        """, [start_utc, end_utc] + client_task_ids)

        # Parse markdown by sections
        lines = markdown.split('\n')
        current_task_title = None
        current_task_id = None
        notes_added = 0

        for line in lines:
            # Match task header: ### Task Title (Project) or ### Task Title
            task_match = re.match(r'^###\s+(.+?)(?:\s+\([^)]+\))?$', line)
            if task_match:
                current_task_title = task_match.group(1).strip()
                current_task_id = tasks_map.get(current_task_title)

                # Only process if task belongs to current client
                if current_task_id not in client_task_ids:
                    current_task_id = None
                continue

            # Match note line: - **HH:MM AM/PM** - Note text
            note_match = re.match(r'^-\s+\*\*(\d{1,2}:\d{2}\s+[AP]M)\*\*\s+-\s+(.+)$', line)
            if note_match and current_task_id:
                time_str = note_match.group(1)
                note_text = note_match.group(2).strip()

                # Convert user timezone to UTC
                logged_at_utc = to_utc(date_str, time_str)

                # Insert the note
                cursor.execute("""
                    INSERT INTO work_notes (task_id, note, logged_at)
                    VALUES (%s, %s, %s)
                """, (current_task_id, note_text, logged_at_utc))
                notes_added += 1

        conn.commit()
        cursor.close()
        conn.close()

        return jsonify({
            'success': True,
            'message': f'Successfully saved {notes_added} notes for {client_name}',
            'notes_count': notes_added
        })

    except Exception as e:
        return jsonify({'success': False, 'error': str(e)}), 500

@app.route('/api/work-notes/daily/markdown/client/has-undo', methods=['GET'])
def check_undo_available():
    """Check if undo is available for a specific client and date"""
    try:
        date_str = request.args.get('date')
        client_name = request.args.get('client')

        if not date_str or not client_name:
            return jsonify({'success': False, 'has_undo': False})

        conn = get_db_connection()
        cursor = conn.cursor()

        cursor.execute("""
            SELECT COUNT(*) as count
            FROM work_notes_history
            WHERE client_name = %s AND date = %s
        """, (client_name, date_str))

        result = cursor.fetchone()
        cursor.close()
        conn.close()

        return jsonify({
            'success': True,
            'has_undo': result['count'] > 0
        })

    except Exception as e:
        return jsonify({'success': False, 'has_undo': False, 'error': str(e)})

@app.route('/api/work-notes/daily/markdown/client/undo', methods=['POST'])
def undo_client_markdown():
    """Undo the last save for a specific client and date"""
    try:
        data = request.get_json()
        date_str = data.get('date')
        client_name = data.get('client')

        if not date_str:
            return jsonify({'success': False, 'error': 'Date is required'}), 400
        if not client_name:
            return jsonify({'success': False, 'error': 'Client is required'}), 400

        conn = get_db_connection()
        cursor = conn.cursor()

        # Get the most recent backup for this client and date
        cursor.execute("""
            SELECT id, notes_json, backup_timestamp
            FROM work_notes_history
            WHERE client_name = %s AND date = %s
            ORDER BY backup_timestamp DESC
            LIMIT 1
        """, (client_name, date_str))

        backup = cursor.fetchone()

        if not backup:
            conn.close()
            return jsonify({'success': False, 'error': 'No backup found to restore'}), 404

        import json
        notes_backup = json.loads(backup['notes_json'])

        # Get task IDs for this client
        cursor.execute("""
            SELECT t.id
            FROM tasks t
            LEFT JOIN clients c ON t.client_id = c.id
            WHERE c.name = %s OR (c.name IS NULL AND %s = 'No Client')
        """, (client_name, client_name))
        client_task_ids = [row['id'] for row in cursor.fetchall()]

        if not client_task_ids:
            conn.close()
            return jsonify({'success': False, 'error': 'No tasks found for this client'}), 404

        # Convert user date to UTC range
        start_utc = to_utc(date_str)
        end_utc = to_utc(date_str, '11:59:59 PM')

        # Delete current notes for this client's tasks on this date (using UTC range)
        placeholders = ','.join(['%s'] * len(client_task_ids))
        cursor.execute(f"""
            DELETE FROM work_notes
            WHERE logged_at >= %s AND logged_at <= %s
            AND task_id IN ({placeholders})
        """, [start_utc, end_utc] + client_task_ids)

        # Restore notes from backup
        notes_restored = 0
        for note in notes_backup:
            cursor.execute("""
                INSERT INTO work_notes (task_id, note, logged_at)
                VALUES (%s, %s, %s)
            """, (note['task_id'], note['note'], note['logged_at']))
            notes_restored += 1

        # Delete the backup record since we've used it
        cursor.execute("DELETE FROM work_notes_history WHERE id = %s", (backup['id'],))

        conn.commit()
        cursor.close()
        conn.close()

        return jsonify({
            'success': True,
            'message': f'Successfully restored {notes_restored} notes from {backup["backup_timestamp"].strftime("%I:%M %p")}',
            'notes_count': notes_restored
        })

    except Exception as e:
        return jsonify({'success': False, 'error': str(e)}), 500

# ===== DAILY NOTES ROUTES =====

@app.route('/api/daily-notes', methods=['GET'])
def get_daily_notes():
    """Get daily notes for a specific client and date"""
    try:
        client_name = request.args.get('client')
        date_str = request.args.get('date')

        if not client_name or not date_str:
            return jsonify({'success': False, 'error': 'Client and date are required'}), 400

        conn = get_db_connection()
        cursor = conn.cursor()

        cursor.execute("""
            SELECT notes FROM daily_notes
            WHERE client_name = %s AND date = %s
        """, (client_name, date_str))

        result = cursor.fetchone()
        cursor.close()
        conn.close()

        notes = result['notes'] if result else ''

        return jsonify({
            'success': True,
            'notes': notes
        })

    except Exception as e:
        return jsonify({'success': False, 'error': str(e)}), 500

@app.route('/api/daily-notes', methods=['POST'])
def save_daily_notes():
    """Save daily notes for a specific client and date"""
    try:
        data = request.get_json()
        client_name = data.get('client')
        date_str = data.get('date')
        notes = data.get('notes', '')

        if not client_name or not date_str:
            return jsonify({'success': False, 'error': 'Client and date are required'}), 400

        conn = get_db_connection()
        cursor = conn.cursor()

        # Insert or update daily notes
        cursor.execute("""
            INSERT INTO daily_notes (client_name, date, notes)
            VALUES (%s, %s, %s)
            ON DUPLICATE KEY UPDATE notes = %s, updated_at = CURRENT_TIMESTAMP
        """, (client_name, date_str, notes, notes))

        conn.commit()
        cursor.close()
        conn.close()

        return jsonify({
            'success': True,
            'message': 'Daily notes saved successfully'
        })

    except Exception as e:
        return jsonify({'success': False, 'error': str(e)}), 500

# ===== BACKUP & RESTORE ROUTES =====

@app.route('/api/backup/database/create', methods=['POST'])
def create_database_backup():
    """Create a backup of the database"""
    try:
        # Create backup directory if it doesn't exist
        os.makedirs(BACKUP_DB_DIR, exist_ok=True)

        # Generate timestamp
        timestamp = datetime.now().strftime('%Y%m%d_%H%M%S')
        backup_file = os.path.join(BACKUP_DB_DIR, f"{DB_CONFIG['database']}_{timestamp}.sql")

        # Run mysqldump
        cmd = [
            MYSQLDUMP_PATH,
            '-u', DB_CONFIG['user'],
            f"-p{DB_CONFIG['password']}",
            DB_CONFIG['database']
        ]

        with open(backup_file, 'w') as f:
            result = subprocess.run(cmd, stdout=f, stderr=subprocess.PIPE, text=True)

        if result.returncode != 0:
            return jsonify({'success': False, 'error': f'Backup failed: {result.stderr}'}), 500

        # Compress the backup
        subprocess.run(['gzip', backup_file])
        compressed_file = f"{backup_file}.gz"

        # Get file size
        file_size = os.path.getsize(compressed_file)
        file_size_mb = round(file_size / (1024 * 1024), 2)

        # Create restore script
        create_db_restore_script(timestamp)

        return jsonify({
            'success': True,
            'message': f'Database backup created successfully',
            'filename': os.path.basename(compressed_file),
            'size_mb': file_size_mb,
            'timestamp': timestamp
        })

    except Exception as e:
        return jsonify({'success': False, 'error': str(e)}), 500

@app.route('/api/backup/database/list', methods=['GET'])
def list_database_backups():
    """List all available database backups"""
    try:
        if not os.path.exists(BACKUP_DB_DIR):
            return jsonify({'success': True, 'backups': []})

        backups = []
        for file in os.listdir(BACKUP_DB_DIR):
            if file.endswith('.sql.gz'):
                file_path = os.path.join(BACKUP_DB_DIR, file)
                stat = os.stat(file_path)
                backups.append({
                    'filename': file,
                    'size_mb': round(stat.st_size / (1024 * 1024), 2),
                    'created': datetime.fromtimestamp(stat.st_mtime).strftime('%Y-%m-%d %H:%M:%S'),
                    'timestamp': stat.st_mtime
                })

        # Sort by timestamp, newest first
        backups.sort(key=lambda x: x['timestamp'], reverse=True)

        return jsonify({'success': True, 'backups': backups})

    except Exception as e:
        return jsonify({'success': False, 'error': str(e)}), 500

@app.route('/api/backup/database/restore', methods=['POST'])
def restore_database_backup():
    """Restore database from a backup"""
    try:
        data = request.get_json()
        filename = data.get('filename')

        if not filename:
            return jsonify({'success': False, 'error': 'No filename provided'}), 400

        backup_file = os.path.join(BACKUP_DB_DIR, filename)

        if not os.path.exists(backup_file):
            return jsonify({'success': False, 'error': 'Backup file not found'}), 404

        # Decompress and restore
        cmd = f"gunzip -c '{backup_file}' | {MYSQL_PATH} -u {DB_CONFIG['user']} -p{DB_CONFIG['password']} {DB_CONFIG['database']}"

        result = subprocess.run(cmd, shell=True, stderr=subprocess.PIPE, text=True)

        if result.returncode != 0:
            return jsonify({'success': False, 'error': f'Restore failed: {result.stderr}'}), 500

        return jsonify({
            'success': True,
            'message': f'Database restored successfully from {filename}'
        })

    except Exception as e:
        return jsonify({'success': False, 'error': str(e)}), 500

@app.route('/api/backup/database/delete', methods=['DELETE'])
def delete_database_backup():
    """Delete a database backup file"""
    try:
        data = request.get_json()
        filename = data.get('filename')

        if not filename:
            return jsonify({'success': False, 'error': 'No filename provided'}), 400

        backup_file = os.path.join(BACKUP_DB_DIR, filename)

        if not os.path.exists(backup_file):
            return jsonify({'success': False, 'error': 'Backup file not found'}), 404

        os.remove(backup_file)

        return jsonify({
            'success': True,
            'message': f'Backup {filename} deleted successfully'
        })

    except Exception as e:
        return jsonify({'success': False, 'error': str(e)}), 500

@app.route('/api/backup/database/delete-batch', methods=['DELETE'])
def delete_database_backups_batch():
    """Delete multiple database backup files"""
    try:
        data = request.get_json()
        filenames = data.get('filenames', [])

        if not filenames or not isinstance(filenames, list):
            return jsonify({'success': False, 'error': 'No filenames provided'}), 400

        deleted = []
        errors = []

        for filename in filenames:
            try:
                backup_file = os.path.join(BACKUP_DB_DIR, filename)
                if os.path.exists(backup_file):
                    os.remove(backup_file)
                    deleted.append(filename)
                else:
                    errors.append(f'{filename} (not found)')
            except Exception as e:
                errors.append(f'{filename} ({str(e)})')

        message = f'Deleted {len(deleted)} backup(s)'
        if errors:
            message += f', failed: {len(errors)}'

        return jsonify({
            'success': True,
            'message': message,
            'deleted': deleted,
            'errors': errors
        })

    except Exception as e:
        return jsonify({'success': False, 'error': str(e)}), 500

@app.route('/api/backup/database/cleanup', methods=['DELETE'])
def cleanup_database_backups():
    """Delete all database backups except the last 3 most recent"""
    try:
        if not os.path.exists(BACKUP_DB_DIR):
            return jsonify({'success': True, 'message': 'No backups to clean up', 'deleted': 0})

        # Get all database backups
        backups = []
        for file in os.listdir(BACKUP_DB_DIR):
            if file.endswith('.sql.gz'):
                file_path = os.path.join(BACKUP_DB_DIR, file)
                stat = os.stat(file_path)
                backups.append({
                    'filename': file,
                    'timestamp': stat.st_mtime
                })

        # Sort by timestamp, newest first
        backups.sort(key=lambda x: x['timestamp'], reverse=True)

        # Keep only the last 3, delete the rest
        deleted = []
        errors = []

        for backup in backups[3:]:  # Skip first 3 (most recent)
            try:
                backup_file = os.path.join(BACKUP_DB_DIR, backup['filename'])
                os.remove(backup_file)
                deleted.append(backup['filename'])
            except Exception as e:
                errors.append(f"{backup['filename']} ({str(e)})")

        message = f'Deleted {len(deleted)} old backup(s), keeping the 3 most recent'
        if errors:
            message += f', failed: {len(errors)}'

        return jsonify({
            'success': True,
            'message': message,
            'deleted': deleted,
            'errors': errors,
            'kept': len(backups[:3])
        })

    except Exception as e:
        return jsonify({'success': False, 'error': str(e)}), 500

@app.route('/api/backup/database/download/<filename>', methods=['GET'])
def download_database_backup(filename):
    """Download a database backup file"""
    try:
        backup_file = os.path.join(BACKUP_DB_DIR, filename)

        if not os.path.exists(backup_file):
            return jsonify({'success': False, 'error': 'Backup file not found'}), 404

        return send_file(
            backup_file,
            mimetype='application/gzip',
            as_attachment=True,
            download_name=filename
        )

    except Exception as e:
        return jsonify({'success': False, 'error': str(e)}), 500

# ===== APPLICATION BACKUP ROUTES =====

@app.route('/api/backup/application/create', methods=['POST'])
def create_application_backup():
    """Create a backup of the application code"""
    try:
        import tarfile
        import shutil

        # Create backup directory if it doesn't exist
        os.makedirs(BACKUP_APP_DIR, exist_ok=True)

        # Generate timestamp
        timestamp = datetime.now().strftime('%Y%m%d_%H%M%S')
        backup_file = os.path.join(BACKUP_APP_DIR, f"DaveProjectTracker_app_{timestamp}.tar.gz")

        # Create tarball, excluding certain directories
        with tarfile.open(backup_file, 'w:gz') as tar:
            # Add files but exclude __pycache__, .pyc, .git, etc.
            def filter_func(tarinfo):
                exclude_patterns = ['__pycache__', '.pyc', '.git', '.DS_Store', '*.pyc']
                for pattern in exclude_patterns:
                    if pattern in tarinfo.name:
                        return None
                return tarinfo

            tar.add(APP_DIR, arcname=os.path.basename(APP_DIR), filter=filter_func)

        # Get file size
        file_size = os.path.getsize(backup_file)
        file_size_mb = round(file_size / (1024 * 1024), 2)

        # Create restore script
        create_app_restore_script(timestamp)

        return jsonify({
            'success': True,
            'message': f'Application backup created successfully',
            'filename': os.path.basename(backup_file),
            'size_mb': file_size_mb,
            'timestamp': timestamp
        })

    except Exception as e:
        return jsonify({'success': False, 'error': str(e)}), 500

@app.route('/api/backup/application/list', methods=['GET'])
def list_application_backups():
    """List all available application backups"""
    try:
        if not os.path.exists(BACKUP_APP_DIR):
            return jsonify({'success': True, 'backups': []})

        backups = []
        for file in os.listdir(BACKUP_APP_DIR):
            if file.endswith('.tar.gz'):
                file_path = os.path.join(BACKUP_APP_DIR, file)
                stat = os.stat(file_path)
                backups.append({
                    'filename': file,
                    'size_mb': round(stat.st_size / (1024 * 1024), 2),
                    'created': datetime.fromtimestamp(stat.st_mtime).strftime('%Y-%m-%d %H:%M:%S'),
                    'timestamp': stat.st_mtime
                })

        # Sort by timestamp, newest first
        backups.sort(key=lambda x: x['timestamp'], reverse=True)

        return jsonify({'success': True, 'backups': backups})

    except Exception as e:
        return jsonify({'success': False, 'error': str(e)}), 500

@app.route('/api/backup/application/delete', methods=['DELETE'])
def delete_application_backup():
    """Delete an application backup file"""
    try:
        data = request.get_json()
        filename = data.get('filename')

        if not filename:
            return jsonify({'success': False, 'error': 'No filename provided'}), 400

        backup_file = os.path.join(BACKUP_APP_DIR, filename)

        if not os.path.exists(backup_file):
            return jsonify({'success': False, 'error': 'Backup file not found'}), 404

        os.remove(backup_file)

        # Also remove restore script if it exists
        script_name = filename.replace('.tar.gz', '_restore.sh')
        script_path = os.path.join(BACKUP_APP_DIR, script_name)
        if os.path.exists(script_path):
            os.remove(script_path)

        return jsonify({
            'success': True,
            'message': f'Application backup {filename} deleted successfully'
        })

    except Exception as e:
        return jsonify({'success': False, 'error': str(e)}), 500

@app.route('/api/backup/application/delete-batch', methods=['DELETE'])
def delete_application_backups_batch():
    """Delete multiple application backup files"""
    try:
        data = request.get_json()
        filenames = data.get('filenames', [])

        if not filenames or not isinstance(filenames, list):
            return jsonify({'success': False, 'error': 'No filenames provided'}), 400

        deleted = []
        errors = []

        for filename in filenames:
            try:
                backup_file = os.path.join(BACKUP_APP_DIR, filename)
                if os.path.exists(backup_file):
                    os.remove(backup_file)

                    # Also remove restore script if it exists
                    script_name = filename.replace('.tar.gz', '_restore.sh')
                    script_path = os.path.join(BACKUP_APP_DIR, script_name)
                    if os.path.exists(script_path):
                        os.remove(script_path)

                    deleted.append(filename)
                else:
                    errors.append(f'{filename} (not found)')
            except Exception as e:
                errors.append(f'{filename} ({str(e)})')

        message = f'Deleted {len(deleted)} backup(s)'
        if errors:
            message += f', failed: {len(errors)}'

        return jsonify({
            'success': True,
            'message': message,
            'deleted': deleted,
            'errors': errors
        })

    except Exception as e:
        return jsonify({'success': False, 'error': str(e)}), 500

@app.route('/api/backup/application/cleanup', methods=['DELETE'])
def cleanup_application_backups():
    """Delete all application backups except the last 3 most recent"""
    try:
        if not os.path.exists(BACKUP_APP_DIR):
            return jsonify({'success': True, 'message': 'No backups to clean up', 'deleted': 0})

        # Get all application backups
        backups = []
        for file in os.listdir(BACKUP_APP_DIR):
            if file.endswith('.tar.gz'):
                file_path = os.path.join(BACKUP_APP_DIR, file)
                stat = os.stat(file_path)
                backups.append({
                    'filename': file,
                    'timestamp': stat.st_mtime
                })

        # Sort by timestamp, newest first
        backups.sort(key=lambda x: x['timestamp'], reverse=True)

        # Keep only the last 3, delete the rest
        deleted = []
        errors = []

        for backup in backups[3:]:  # Skip first 3 (most recent)
            try:
                backup_file = os.path.join(BACKUP_APP_DIR, backup['filename'])
                os.remove(backup_file)

                # Also remove restore script if it exists
                script_name = backup['filename'].replace('.tar.gz', '_restore.sh')
                script_path = os.path.join(BACKUP_APP_DIR, script_name)
                if os.path.exists(script_path):
                    os.remove(script_path)

                deleted.append(backup['filename'])
            except Exception as e:
                errors.append(f"{backup['filename']} ({str(e)})")

        message = f'Deleted {len(deleted)} old backup(s), keeping the 3 most recent'
        if errors:
            message += f', failed: {len(errors)}'

        return jsonify({
            'success': True,
            'message': message,
            'deleted': deleted,
            'errors': errors,
            'kept': len(backups[:3])
        })

    except Exception as e:
        return jsonify({'success': False, 'error': str(e)}), 500

@app.route('/api/backup/application/download/<filename>', methods=['GET'])
def download_application_backup(filename):
    """Download an application backup file"""
    try:
        backup_file = os.path.join(BACKUP_APP_DIR, filename)

        if not os.path.exists(backup_file):
            return jsonify({'success': False, 'error': 'Backup file not found'}), 404

        return send_file(
            backup_file,
            mimetype='application/gzip',
            as_attachment=True,
            download_name=filename
        )

    except Exception as e:
        return jsonify({'success': False, 'error': str(e)}), 500

@app.route('/api/backup/application/restore', methods=['POST'])
def restore_application_backup():
    """Restore application from a backup"""
    try:
        data = request.get_json()
        filename = data.get('filename')

        if not filename:
            return jsonify({'success': False, 'error': 'No filename provided'}), 400

        backup_file = os.path.join(BACKUP_APP_DIR, filename)

        if not os.path.exists(backup_file):
            return jsonify({'success': False, 'error': 'Backup file not found'}), 404

        # Extract to application directory
        cmd = f"tar -xzf '{backup_file}' -C '{APP_DIR}'"

        result = subprocess.run(cmd, shell=True, stderr=subprocess.PIPE, text=True)

        if result.returncode != 0:
            return jsonify({'success': False, 'error': f'Restore failed: {result.stderr}'}), 500

        return jsonify({
            'success': True,
            'message': f'Application restored successfully from {filename}'
        })

    except Exception as e:
        return jsonify({'success': False, 'error': str(e)}), 500

@app.route('/api/backup/restore', methods=['POST'])
def restore_backups():
    """Atomic restore of database and/or application with auto-restart"""
    try:
        import sys
        import threading

        data = request.get_json()
        db_filename = data.get('database')
        app_filename = data.get('application')

        if not db_filename and not app_filename:
            return jsonify({'success': False, 'error': 'No backups selected'}), 400

        def do_restore_and_restart():
            """Run restore operations and restart the application"""
            try:
                # Wait a moment for the response to be sent
                import time
                time.sleep(1)

                # Restore database first (if selected)
                if db_filename:
                    db_backup_file = os.path.join(BACKUP_DB_DIR, db_filename)
                    if not os.path.exists(db_backup_file):
                        print(f"ERROR: Database backup file not found: {db_backup_file}", file=sys.stderr)
                        return

                    cmd = f"gunzip -c '{db_backup_file}' | {MYSQL_PATH} -u {DB_CONFIG['user']} -p{DB_CONFIG['password']} {DB_CONFIG['database']}"
                    result = subprocess.run(cmd, shell=True, stderr=subprocess.PIPE, text=True)

                    if result.returncode != 0:
                        print(f"ERROR: Database restore failed: {result.stderr}", file=sys.stderr)
                        return

                    print(f"Database restored from {db_filename}")

                # Restore application second (if selected)
                if app_filename:
                    app_backup_file = os.path.join(BACKUP_APP_DIR, app_filename)
                    if not os.path.exists(app_backup_file):
                        print(f"ERROR: Application backup file not found: {app_backup_file}", file=sys.stderr)
                        return

                    cmd = f"tar -xzf '{app_backup_file}' -C '{APP_DIR}'"
                    result = subprocess.run(cmd, shell=True, stderr=subprocess.PIPE, text=True)

                    if result.returncode != 0:
                        print(f"ERROR: Application restore failed: {result.stderr}", file=sys.stderr)
                        return

                    print(f"Application restored from {app_filename}")

                # Restart the application
                print("Restarting application...")
                os.execv(sys.executable, [sys.executable] + sys.argv)

            except Exception as e:
                print(f"ERROR during restore: {e}", file=sys.stderr)

        # Start restore in background thread
        thread = threading.Thread(target=do_restore_and_restart, daemon=True)
        thread.start()

        return jsonify({
            'success': True,
            'message': 'Restore initiated. Application will restart automatically.'
        })

    except Exception as e:
        return jsonify({'success': False, 'error': str(e)}), 500

# ===== RESTORE SCRIPT CREATION =====

def create_db_restore_script(timestamp):
    """Create a shell script to restore a database backup"""
    script_path = os.path.join(BACKUP_DB_DIR, f'restore_db_{timestamp}.sh')
    backup_filename = f"{DB_CONFIG['database']}_{timestamp}.sql.gz"

    script_content = f"""#!/bin/bash
# Database Restore Script
# Generated: {datetime.now().strftime('%Y-%m-%d %H:%M:%S')}
# Backup file: {backup_filename}

BACKUP_FILE="{os.path.join(BACKUP_DB_DIR, backup_filename)}"
DB_NAME="{DB_CONFIG['database']}"
DB_USER="{DB_CONFIG['user']}"
DB_PASSWORD="{DB_CONFIG['password']}"
MYSQL_PATH="{MYSQL_PATH}"

echo "======================================"
echo "Database Restore Script"
echo "======================================"
echo "Backup file: $BACKUP_FILE"
echo "Database: $DB_NAME"
echo ""

if [ ! -f "$BACKUP_FILE" ]; then
    echo "ERROR: Backup file not found!"
    exit 1
fi

echo "WARNING: This will OVERWRITE the current database!"
echo "Press Ctrl+C to cancel, or Enter to continue..."
read

echo "Restoring database..."
gunzip -c "$BACKUP_FILE" | "$MYSQL_PATH" -u "$DB_USER" -p"$DB_PASSWORD" "$DB_NAME"

if [ $? -eq 0 ]; then
    echo ""
    echo "✓ Database restored successfully!"
else
    echo ""
    echo "✗ Database restore failed!"
    exit 1
fi
"""

    with open(script_path, 'w') as f:
        f.write(script_content)

    os.chmod(script_path, 0o755)
    return script_path

def create_app_restore_script(timestamp):
    """Create a shell script to restore an application backup"""
    script_path = os.path.join(BACKUP_APP_DIR, f'restore_app_{timestamp}.sh')
    backup_filename = f"DaveProjectTracker_app_{timestamp}.tar.gz"

    script_content = f"""#!/bin/bash
# Application Restore Script
# Generated: {datetime.now().strftime('%Y-%m-%d %H:%M:%S')}
# Backup file: {backup_filename}

BACKUP_FILE="{os.path.join(BACKUP_APP_DIR, backup_filename)}"
APP_PARENT_DIR="{os.path.dirname(APP_DIR)}"

echo "======================================"
echo "Application Restore Script"
echo "======================================"
echo "Backup file: $BACKUP_FILE"
echo "Restore to: $APP_PARENT_DIR"
echo ""

if [ ! -f "$BACKUP_FILE" ]; then
    echo "ERROR: Backup file not found!"
    exit 1
fi

echo "WARNING: This will OVERWRITE the current application!"
echo "The application will be stopped during restore."
echo "Press Ctrl+C to cancel, or Enter to continue..."
read

# Stop the application
echo "Stopping application..."
lsof -ti:5001 | xargs kill -9 2>/dev/null
sleep 2

# Extract the backup
echo "Restoring application files..."
cd "$APP_PARENT_DIR"
tar -xzf "$BACKUP_FILE"

if [ $? -eq 0 ]; then
    echo ""
    echo "✓ Application restored successfully!"
    echo ""
    echo "To start the application, run:"
    echo "  cd {APP_DIR}"
    echo "  python3 app.py"
else
    echo ""
    echo "✗ Application restore failed!"
    exit 1
fi
"""

    with open(script_path, 'w') as f:
        f.write(script_content)

    os.chmod(script_path, 0o755)
    return script_path

if __name__ == '__main__':
    app.run(debug=True, port=5001)

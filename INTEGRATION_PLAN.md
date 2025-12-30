# GMS Integration Plan - Multi-User Task Tracker

## Overview
Transform the Task Tracker into a multi-user application integrated with the Gym Management System (GMS), allowing Shapefitness staff to track their individual tasks while sharing common resources.

## Architecture Decisions

### Authentication
- **Method**: Session-based authentication using cookies (matches GMS)
- **Integration**: Shared session store between GMS and Task Tracker
- **Flow**: User logs into GMS → clicks Task Tracker menu → session validated → user data loaded

### Data Model
- **Shared Resources**: Projects, Subprojects, Clients (all staff see same resources)
- **User-Isolated**: Tasks, Task Steps, Time Entries (each user sees only their own)
- **Rationale**: Staff work on common projects (GMS, DOOR_CONTROLLER) and clients (Shapefitness) but track individual tasks

### Deployment
- **Location**: Same server as GMS
- **Access**: Separate Flask app running on different port (e.g., GMS on 5000, Tracker on 5001)
- **Integration**: GMS menu item opens tracker in new tab

---

## Implementation Phases

### Phase 1: Database Schema Updates

#### 1.1 Create Users Table
```sql
CREATE TABLE users (
    id INT AUTO_INCREMENT PRIMARY KEY,
    gms_user_id INT NOT NULL UNIQUE COMMENT 'Reference to GMS members.id',
    username VARCHAR(100) NOT NULL,
    email VARCHAR(255),
    full_name VARCHAR(200),
    role ENUM('developer', 'staff', 'admin') DEFAULT 'staff' COMMENT 'User role determines UI/field visibility',
    employer_client_id INT NULL COMMENT 'Default client for staff users (their employer)',
    active BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    FOREIGN KEY (employer_client_id) REFERENCES clients(id) ON DELETE SET NULL,
    INDEX idx_gms_user (gms_user_id),
    INDEX idx_username (username),
    INDEX idx_role (role)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
```

**User Roles**:
- **developer**: Full access to all fields (Type, Environment, Target Revision, multiple clients)
- **staff**: Simplified view (tasks + time tracking only, employer client auto-assigned)
- **admin**: Full access + can manage users and view all data

#### 1.2 Modify Tasks Table
```sql
-- Add user_id to tasks
ALTER TABLE tasks
ADD COLUMN user_id INT NOT NULL AFTER id,
ADD FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
ADD INDEX idx_user_id (user_id);

-- All task queries will filter by user_id
-- time_entries and task_steps inherit user isolation through tasks FK
```

#### 1.3 Projects & Clients Remain Shared
- No changes needed to `projects`, `subprojects`, or `clients` tables
- All users see the same projects and clients
- Consider adding `created_by` field for audit trail (optional)

#### 1.4 User Preferences Table (Optional)
```sql
CREATE TABLE user_preferences (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    preference_key VARCHAR(100) NOT NULL,
    preference_value TEXT,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    UNIQUE KEY unique_user_pref (user_id, preference_key)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
```

---

### Phase 2: Authentication & Session Integration

#### 2.1 Session Sharing Options

**Option A: Shared Session Store (Recommended)**
- Both GMS and Tracker use same session storage (Redis or database)
- Tracker reads GMS session to get user info
- Simplest and most secure approach

**Implementation:**
```python
# In app.py
from flask_session import Session
import redis

# Configure session to use Redis (same as GMS)
app.config['SESSION_TYPE'] = 'redis'
app.config['SESSION_REDIS'] = redis.from_url('redis://localhost:6379')
app.config['SESSION_COOKIE_NAME'] = 'gms_session'  # Same cookie name as GMS
app.config['SESSION_COOKIE_DOMAIN'] = '.yourdomain.com'  # Share across subdomains
Session(app)
```

**Option B: Token-Based Authentication**
- GMS generates secure token when opening Tracker
- Token passed via URL parameter
- Tracker validates token with GMS API
- More complex but more flexible

#### 2.2 User Context Middleware
```python
from functools import wraps
from flask import session, redirect, url_for

def login_required(f):
    @wraps(f)
    def decorated_function(*args, **kwargs):
        if 'user_id' not in session:
            return redirect('/login-required')

        # Load user from database
        g.current_user = get_user_by_id(session['user_id'])

        if not g.current_user:
            return redirect('/login-required')

        return f(*args, **kwargs)
    return decorated_function

# Apply to all API routes
@app.route('/api/tasks', methods=['GET'])
@login_required
def get_tasks():
    # Automatically filtered by g.current_user.id
    ...
```

#### 2.3 GMS Integration Points

**In GMS (CodeIgniter/PHP):**
```php
// Add menu item
<li>
    <a href="http://localhost:5001" target="_blank">
        <i class="bi bi-list-check"></i> Task Tracker
    </a>
</li>

// Or embed user info in URL (if using token-based)
$tracker_url = "http://localhost:5001?token=" . generate_tracker_token($user_id);
```

---

### Phase 3: Application Code Updates

#### 3.1 Modify All Task Queries
```python
# Before (current)
cursor.execute("SELECT * FROM tasks WHERE project = %s", (project,))

# After (multi-user)
cursor.execute("""
    SELECT * FROM tasks
    WHERE user_id = %s AND project = %s
""", (g.current_user.id, project))
```

#### 3.2 Auto-populate user_id on Task Creation
```python
@app.route('/api/tasks', methods=['POST'])
@login_required
def create_task():
    data = request.json

    cursor.execute("""
        INSERT INTO tasks (user_id, title, description, project, ...)
        VALUES (%s, %s, %s, %s, ...)
    """, (g.current_user.id, data['title'], ...))
```

#### 3.3 Time Tracking Summary - User Filtering
```python
# Filter time entries by user
cursor.execute("""
    SELECT te.*, t.title, t.project
    FROM time_entries te
    JOIN tasks t ON te.task_id = t.id
    WHERE t.user_id = %s
    ORDER BY te.date DESC
""", (g.current_user.id,))
```

#### 3.4 Add User Context to UI
```html
<!-- In templates/index.html -->
<nav class="navbar navbar-expand-lg navbar-dark bg-primary">
    <div class="container-fluid">
        <span class="navbar-brand">Dave's Project Tracker</span>
        <span class="navbar-text text-white">
            <i class="bi bi-person-circle"></i> {{ current_user.full_name }}
        </span>
    </div>
</nav>
```

---

### Phase 4: Deployment & Configuration

#### 4.1 Production Configuration
```python
# config.py - New file for environment-based config
import os

class Config:
    SECRET_KEY = os.environ.get('SECRET_KEY') or 'dev-secret-key'
    DB_HOST = os.environ.get('DB_HOST', 'localhost')
    DB_USER = os.environ.get('DB_USER', 'greaterebiz')
    DB_PASSWORD = os.environ.get('DB_PASSWORD')
    DB_NAME = 'DavesProjectTracker'
    SESSION_TYPE = 'redis'
    SESSION_REDIS_URL = os.environ.get('REDIS_URL', 'redis://localhost:6379')

class DevelopmentConfig(Config):
    DEBUG = True

class ProductionConfig(Config):
    DEBUG = False
```

#### 4.2 Systemd Service (Linux Server)
```ini
# /etc/systemd/system/task-tracker.service
[Unit]
Description=Task Tracker Flask Application
After=network.target

[Service]
User=www-data
WorkingDirectory=/var/www/task-tracker
Environment="PATH=/var/www/task-tracker/venv/bin"
Environment="FLASK_ENV=production"
ExecStart=/var/www/task-tracker/venv/bin/python3 app.py

[Install]
WantedBy=multi-user.target
```

#### 4.3 Nginx Reverse Proxy
```nginx
# /etc/nginx/sites-available/task-tracker
server {
    listen 80;
    server_name tracker.shapefitness.com;

    location / {
        proxy_pass http://127.0.0.1:5001;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;

        # Important: Forward session cookies
        proxy_pass_header Set-Cookie;
        proxy_cookie_domain localhost .shapefitness.com;
    }
}
```

---

### Phase 5: Data Migration

#### 5.1 Create Admin/Default User
```sql
-- Create default user for existing data
INSERT INTO users (gms_user_id, username, full_name, email)
VALUES (1, 'dave', 'Dave (Admin)', 'dave@shapefitness.com');

-- Assign all existing tasks to this user
UPDATE tasks SET user_id = 1;
```

#### 5.2 Import GMS Users
```python
# migration_script.py
def sync_gms_users():
    """Import users from GMS database"""
    gms_conn = pymysql.connect(
        host='localhost',
        user='greaterebiz',
        password='...',
        database='GymManagementSystem',  # Your GMS DB name
        cursorclass=pymysql.cursors.DictCursor
    )

    tracker_conn = get_db_connection()

    gms_cursor = gms_conn.cursor()
    tracker_cursor = tracker_conn.cursor()

    # Get active staff from GMS
    gms_cursor.execute("""
        SELECT id, username, email, full_name
        FROM members
        WHERE role = 'staff' AND active = 1
    """)

    for user in gms_cursor.fetchall():
        tracker_cursor.execute("""
            INSERT INTO users (gms_user_id, username, email, full_name)
            VALUES (%s, %s, %s, %s)
            ON DUPLICATE KEY UPDATE
                username = VALUES(username),
                email = VALUES(email),
                full_name = VALUES(full_name)
        """, (user['id'], user['username'], user['email'], user['full_name']))

    tracker_conn.commit()
    print(f"Synced {len(users)} users from GMS")
```

---

## Implementation Checklist

### Phase 1: Database (1-2 days)
- [ ] Create `users` table
- [ ] Add `user_id` to `tasks` table with FK
- [ ] Create migration script for existing data
- [ ] Test database changes locally

### Phase 2: Authentication (2-3 days)
- [ ] Set up Redis for session storage (if not already used by GMS)
- [ ] Configure Flask-Session with same settings as GMS
- [ ] Create `@login_required` decorator
- [ ] Implement user context loading (g.current_user)
- [ ] Create login/logout endpoints (or session validation)
- [ ] Test session sharing with GMS

### Phase 3: Application Updates (3-5 days)
- [ ] Update all task queries to filter by user_id
- [ ] Update all task creation to include user_id
- [ ] Update time tracking queries for user filtering
- [ ] Add user display to navbar
- [ ] Update quick-edit functions for user context
- [ ] Test all features with multiple test users

### Phase 4: UI/UX Updates (1-2 days)
- [ ] Add user info display in header
- [ ] Remove user-specific config (if any)
- [ ] Update welcome/empty states for multi-user context
- [ ] Test responsiveness and usability

### Phase 5: Deployment (2-3 days)
- [ ] Create production config file
- [ ] Set up virtual environment on server
- [ ] Configure Nginx reverse proxy
- [ ] Set up systemd service
- [ ] Configure SSL certificate (Let's Encrypt)
- [ ] Test deployment and GMS integration
- [ ] User acceptance testing with staff

### Phase 6: GMS Integration (1-2 days)
- [ ] Add menu item in GMS
- [ ] Test session sharing in production
- [ ] Train staff on new system
- [ ] Monitor for issues

---

## Estimated Timeline
- **Total Development**: 10-17 days
- **Testing & Refinement**: 3-5 days
- **Deployment & Training**: 2-3 days
- **TOTAL**: 15-25 days (3-5 weeks)

---

## Security Considerations

1. **Session Security**
   - Use HTTPS only (no HTTP)
   - Set secure, httpOnly, sameSite flags on cookies
   - Implement CSRF protection

2. **Data Isolation**
   - Always filter queries by user_id
   - Prevent users from accessing other users' data
   - Add server-side validation for all user actions

3. **Input Validation**
   - Sanitize all user inputs
   - Use parameterized queries (already in place)
   - Validate file uploads (if any)

4. **Audit Trail**
   - Consider adding `created_by`, `updated_by` fields
   - Log important actions (task creation, time tracking)

---

## Future Enhancements

1. **Admin Dashboard**
   - View all users' tasks and time
   - Generate company-wide reports
   - Manage projects and clients

2. **Team Features**
   - Assign tasks to other users
   - Shared task boards
   - Team time tracking summaries

3. **Notifications**
   - Email reminders for overdue tasks
   - Weekly time tracking summaries
   - Task status change notifications

4. **Mobile App**
   - Native mobile apps for iOS/Android
   - Or responsive PWA (Progressive Web App)

---

## Questions to Answer Before Starting

1. **GMS Database Schema**
   - What is the exact table/field structure for users in GMS?
   - How are sessions stored (database, Redis, files)?
   - What is the session cookie name?

2. **Server Environment**
   - What OS is the GMS server running?
   - Is Redis available/installable?
   - What is the server's public domain?

3. **Access Control**
   - Should all staff have access or only certain roles?
   - Are there any permission levels needed (admin vs. regular user)?

4. **Data Retention**
   - How long should time tracking data be kept?
   - Any archival requirements?

---

## Next Steps

1. **Review this plan** and provide feedback
2. **Answer the questions** in the section above
3. **Set up development environment** for testing multi-user
4. **Begin Phase 1** (Database changes) in a development branch
5. **Test incrementally** after each phase

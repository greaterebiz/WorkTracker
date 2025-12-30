# ProjectTracker Multi-User Transformation Plan

## Overview

Transform the current single-user Dave's Project Tracker into a multi-user web application called **ProjectTracker** with:
- User authentication (username/password + Google OAuth)
- Role-based access control (Read-Only, User, Admin)
- Task ownership and collaboration
- Commenting system
- Deployed at: `copelandsfitness.us/ProjectTracker`

---

## Phase 1: Database Schema Changes

### New Tables

#### 1. `users` Table
```sql
CREATE TABLE users (
    id INT PRIMARY KEY AUTO_INCREMENT,
    username VARCHAR(100) UNIQUE NOT NULL,
    email VARCHAR(255) UNIQUE NOT NULL,
    recovery_email VARCHAR(255) NOT NULL,       -- Required for account recovery and verification
    password_hash VARCHAR(255),                 -- NULL for OAuth-only users
    google_id VARCHAR(255) UNIQUE,              -- NULL for local-only users
    first_name VARCHAR(100) NOT NULL,
    last_name VARCHAR(100) NOT NULL,
    profile_picture VARCHAR(500),               -- URL to profile image (from Google or uploaded)
    role ENUM('read_only', 'user', 'admin') DEFAULT 'user',
    active BOOLEAN DEFAULT FALSE,               -- FALSE until email verified (or admin activates)
    email_verified BOOLEAN DEFAULT FALSE,       -- TRUE when email verification complete
    email_verification_token VARCHAR(255),      -- Token for email verification
    email_verification_expires DATETIME,        -- Verification token expiration (24 hours)
    password_reset_token VARCHAR(255),          -- For password recovery
    password_reset_expires DATETIME,            -- Reset token expiration (1 hour)
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    last_login DATETIME,
    INDEX idx_email (email),
    INDEX idx_recovery_email (recovery_email),
    INDEX idx_google_id (google_id),
    INDEX idx_verification_token (email_verification_token),
    INDEX idx_reset_token (password_reset_token)
);
```

**Important Notes:**
- `recovery_email` is REQUIRED for all users (even OAuth users)
- `active` defaults to FALSE - account inactive until email verified
- `email_verified` tracks verification status
- OAuth users (Google) are automatically verified and activated (email already verified by Google)
- Local registration users must click email verification link before they can login

**Roles Explained:**
- **read_only**: Can view all tasks, cannot edit anything
- **user**: Can create/edit own tasks, view others' tasks, add comments
- **admin**: Full access - can view/edit anyone's tasks, create tasks for any user, manage users, backup/restore, delete anything

#### 2. `task_comments` Table
```sql
CREATE TABLE task_comments (
    id INT PRIMARY KEY AUTO_INCREMENT,
    task_id INT NOT NULL,
    user_id INT NOT NULL,
    comment TEXT NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    FOREIGN KEY (task_id) REFERENCES tasks(id) ON DELETE CASCADE,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    INDEX idx_task_id (task_id),
    INDEX idx_created_at (created_at)
);
```

#### 3. `sessions` Table (for session management)
```sql
CREATE TABLE sessions (
    id VARCHAR(255) PRIMARY KEY,
    user_id INT NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    expires_at DATETIME NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    INDEX idx_expires_at (expires_at)
);
```

#### 4. `user_activity_log` Table (audit trail)
```sql
CREATE TABLE user_activity_log (
    id INT PRIMARY KEY AUTO_INCREMENT,
    user_id INT NOT NULL,
    action VARCHAR(50) NOT NULL,           -- 'login', 'create_task', 'edit_task', etc.
    entity_type VARCHAR(50),               -- 'task', 'project', 'client', etc.
    entity_id INT,
    details TEXT,                          -- JSON with additional context
    ip_address VARCHAR(45),
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    INDEX idx_user_action (user_id, action),
    INDEX idx_created_at (created_at)
);
```

### Modified Tables

#### Update `tasks` Table
```sql
ALTER TABLE tasks
    ADD COLUMN created_by INT NOT NULL,
    ADD COLUMN assigned_to INT,                -- NULL = unassigned
    ADD COLUMN is_shared BOOLEAN DEFAULT FALSE, -- TRUE = visible to all users
    ADD FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE RESTRICT,
    ADD FOREIGN KEY (assigned_to) REFERENCES users(id) ON DELETE SET NULL,
    ADD INDEX idx_created_by (created_by),
    ADD INDEX idx_assigned_to (assigned_to);
```

#### Update `time_entries` Table
```sql
ALTER TABLE time_entries
    ADD COLUMN logged_by INT NOT NULL,
    ADD FOREIGN KEY (logged_by) REFERENCES users(id) ON DELETE RESTRICT,
    ADD INDEX idx_logged_by (logged_by);
```

#### Update `work_notes` Table
```sql
ALTER TABLE work_notes
    ADD COLUMN user_id INT NOT NULL,
    ADD FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE RESTRICT,
    ADD INDEX idx_user_id (user_id);
```

---

## Phase 2: Backend Architecture Changes

### 2.1 Dependencies to Add

Update `requirements.txt`:
```
Flask==3.0.0
pymysql==1.1.0
reportlab==4.0.7
pytz==2024.1
Flask-Login==0.6.3              # Session management
bcrypt==4.1.2                   # Password hashing
google-auth==2.25.2             # Google OAuth
google-auth-oauthlib==1.2.0     # Google OAuth helpers
google-auth-httplib2==0.2.0     # Google OAuth HTTP
python-dotenv==1.0.0            # Environment variables
Flask-Mail==0.9.1               # Email sending for password reset
itsdangerous==2.1.2             # Secure token generation
```

### 2.2 Authentication System

#### File: `auth.py` (new)
```python
from flask_login import LoginManager, UserMixin
from werkzeug.security import generate_password_hash, check_password_hash
import secrets

class User(UserMixin):
    def __init__(self, id, username, email, role, full_name):
        self.id = id
        self.username = username
        self.email = email
        self.role = role
        self.full_name = full_name

    def has_permission(self, permission):
        """Check if user has specific permission"""
        permissions = {
            'read_only': ['view_tasks', 'view_projects', 'view_clients'],
            'user': ['view_tasks', 'view_projects', 'view_clients',
                    'create_task', 'edit_own_task', 'delete_own_task',
                    'log_time', 'add_comment'],
            'admin': ['*']  # All permissions
        }
        return permission in permissions.get(self.role, []) or '*' in permissions.get(self.role, [])

def init_auth(app):
    """Initialize authentication"""
    login_manager = LoginManager()
    login_manager.init_app(app)
    login_manager.login_view = 'login'

    @login_manager.user_loader
    def load_user(user_id):
        # Load user from database
        pass

    return login_manager
```

#### File: `oauth.py` (new)
```python
from google.oauth2 import id_token
from google.auth.transport import requests
import os

GOOGLE_CLIENT_ID = os.getenv('GOOGLE_CLIENT_ID')

def verify_google_token(token):
    """Verify Google OAuth token and return user info"""
    try:
        idinfo = id_token.verify_oauth2_token(
            token, requests.Request(), GOOGLE_CLIENT_ID)

        # Parse name into first and last
        full_name = idinfo.get('name', '')
        name_parts = full_name.split(' ', 1)
        first_name = name_parts[0] if name_parts else ''
        last_name = name_parts[1] if len(name_parts) > 1 else ''

        return {
            'google_id': idinfo['sub'],
            'email': idinfo['email'],
            'first_name': first_name,
            'last_name': last_name,
            'full_name': full_name,
            'picture': idinfo.get('picture', '')
        }
    except ValueError:
        return None
```

#### File: `email_service.py` (new)
```python
from flask_mail import Mail, Message
from itsdangerous import URLSafeTimedSerializer
import os

mail = Mail()

def init_mail(app):
    """Initialize email service"""
    app.config['MAIL_SERVER'] = os.getenv('MAIL_SERVER', 'smtp.gmail.com')
    app.config['MAIL_PORT'] = int(os.getenv('MAIL_PORT', 587))
    app.config['MAIL_USE_TLS'] = os.getenv('MAIL_USE_TLS', 'true').lower() == 'true'
    app.config['MAIL_USERNAME'] = os.getenv('MAIL_USERNAME')
    app.config['MAIL_PASSWORD'] = os.getenv('MAIL_PASSWORD')
    app.config['MAIL_DEFAULT_SENDER'] = os.getenv('MAIL_DEFAULT_SENDER', 'noreply@copelandsfitness.us')
    mail.init_app(app)
    return mail

def generate_reset_token(email, secret_key, expires_sec=3600):
    """Generate password reset token (valid for 1 hour)"""
    serializer = URLSafeTimedSerializer(secret_key)
    return serializer.dumps(email, salt='password-reset-salt')

def verify_reset_token(token, secret_key, max_age=3600):
    """Verify password reset token"""
    serializer = URLSafeTimedSerializer(secret_key)
    try:
        email = serializer.loads(token, salt='password-reset-salt', max_age=max_age)
        return email
    except:
        return None

def send_email_verification(recovery_email, first_name, verification_token):
    """Send email verification link"""
    verify_url = f"{os.getenv('APP_URL')}/verify-email?token={verification_token}"

    msg = Message(
        subject='ProjectTracker - Verify Your Email Address',
        recipients=[recovery_email],
        html=f"""
        <html>
        <body>
            <h2>Welcome to ProjectTracker!</h2>
            <p>Hi {first_name},</p>
            <p>Thank you for registering with ProjectTracker.</p>
            <p>Please verify your email address by clicking the link below:</p>
            <p><a href="{verify_url}" style="padding: 10px 20px; background-color: #28a745; color: white; text-decoration: none; border-radius: 5px;">Verify Email Address</a></p>
            <p>Or copy and paste this link into your browser:</p>
            <p>{verify_url}</p>
            <p>This link will expire in 24 hours.</p>
            <p>Once verified, you'll be able to log in and start using ProjectTracker.</p>
            <br>
            <p>Thanks,<br>ProjectTracker Team</p>
        </body>
        </html>
        """
    )
    mail.send(msg)

def send_password_reset_email(recovery_email, first_name, reset_token):
    """Send password reset email"""
    reset_url = f"{os.getenv('APP_URL')}/reset-password?token={reset_token}"

    msg = Message(
        subject='ProjectTracker - Password Reset Request',
        recipients=[recovery_email],
        html=f"""
        <html>
        <body>
            <h2>Password Reset Request</h2>
            <p>Hi {first_name},</p>
            <p>You requested to reset your password for ProjectTracker.</p>
            <p>Click the link below to reset your password:</p>
            <p><a href="{reset_url}" style="padding: 10px 20px; background-color: #007bff; color: white; text-decoration: none; border-radius: 5px;">Reset Password</a></p>
            <p>Or copy and paste this link into your browser:</p>
            <p>{reset_url}</p>
            <p>This link will expire in 1 hour.</p>
            <p>If you didn't request this, please ignore this email.</p>
            <br>
            <p>Thanks,<br>ProjectTracker Team</p>
        </body>
        </html>
        """
    )
    mail.send(msg)
```

### 2.3 Authorization Middleware

#### File: `permissions.py` (new)
```python
from functools import wraps
from flask import jsonify, abort
from flask_login import current_user

def permission_required(permission):
    """Decorator to check if user has required permission"""
    def decorator(f):
        @wraps(f)
        def decorated_function(*args, **kwargs):
            if not current_user.is_authenticated:
                return jsonify({'success': False, 'error': 'Authentication required'}), 401

            if not current_user.has_permission(permission):
                return jsonify({'success': False, 'error': 'Insufficient permissions'}), 403

            return f(*args, **kwargs)
        return decorated_function
    return decorator

def can_edit_task(task_id):
    """Check if current user can edit a specific task"""
    if current_user.role == 'admin':
        return True

    # Get task from database
    task = get_task(task_id)

    # User can edit if they created it or are assigned to it
    return task['created_by'] == current_user.id or task['assigned_to'] == current_user.id

def can_delete_task(task_id):
    """Check if current user can delete a specific task"""
    if current_user.role == 'admin':
        return True

    task = get_task(task_id)
    # Only creator or admin can delete
    return task['created_by'] == current_user.id
```

### 2.4 New API Endpoints

#### Authentication Endpoints
```python
# Local authentication
POST /api/auth/register          # Register new user (username/password) - sends verification email
POST /api/auth/login             # Login with username/password (fails if not verified/active)
POST /api/auth/logout            # Logout
GET  /api/auth/me                # Get current user info

# Email verification
GET  /api/auth/verify-email/<token>       # Verify email with token (activates account)
POST /api/auth/resend-verification        # Resend verification email

# Password recovery
POST /api/auth/forgot-password            # Request password reset email
POST /api/auth/reset-password             # Reset password with token
GET  /api/auth/verify-reset-token/<token> # Verify reset token is valid

# Google OAuth
POST /api/auth/google/register   # Register new user with Google (auto-verified, needs recovery email)
POST /api/auth/google/login      # Login with Google token
GET  /api/auth/google/callback   # OAuth callback

# User management (admin only)
GET  /api/users                      # List all users
GET  /api/users/<id>                 # Get specific user details
POST /api/users                      # Create user (admin creates for others, auto-activated)
PUT  /api/users/<id>                 # Update user (role, active status, name, email)
DELETE /api/users/<id>               # Delete user permanently
PUT  /api/users/<id>/activate        # Activate user (bypass email verification)
PUT  /api/users/<id>/deactivate      # Deactivate user (prevent login)
GET  /api/users/<id>/tasks           # Get all tasks for specific user (admin only)
POST /api/users/<id>/tasks           # Create task for specific user (admin only)
```

#### Task Collaboration Endpoints
```python
GET  /api/tasks/<id>/comments         # Get all comments for task
POST /api/tasks/<id>/comments         # Add comment
PUT  /api/comments/<id>               # Edit own comment
DELETE /api/comments/<id>             # Delete own comment

POST /api/tasks/<id>/assign           # Assign task to user
POST /api/tasks/<id>/share            # Share task with team
```

#### Activity Log Endpoints
```python
GET  /api/activity                    # Get activity log (admin only)
GET  /api/activity/my                 # Get current user's activity
```

---

## Phase 3: Frontend UI Changes

### 3.1 New Pages

#### Login/Registration Page (`templates/login.html`)
- Clean, modern design with tabs or toggle
- **Login Tab:**
  - Username/password fields
  - "Login" button
  - "Forgot password?" link
  - "Resend verification email" link
  - Divider with "OR"
  - "Login with Google" button (Google OAuth)
  - Error messages for inactive/unverified accounts
- **Register Tab:**
  - First name, Last name (required)
  - Username, Password, Confirm Password (required)
  - Email (for login/display)
  - Recovery Email (required - where verification link sent)
  - "Register" button
  - Shows message: "Check your email to verify your account"
  - Divider with "OR"
  - "Register with Google" button (Google OAuth - still needs recovery email)
- Responsive design
- Show validation errors inline
- Password strength indicator

**Registration Flow:**
- **Local (username/password):** User fills form → Account created (inactive) → Verification email sent → User clicks link → Account activated → Can login
- **Google OAuth:** User clicks "Register with Google" → Google login → Prompted for recovery email → Account created (auto-verified and activated) → Redirect to app

#### Email Verification Page (`templates/verify_email.html`)
- Automatic verification when page loads (reads token from URL)
- Success message: "Email verified! You can now log in."
- Error message if token expired/invalid: "Verification link expired. Request a new one."
- "Resend Verification Email" button
- "Go to Login" button

#### Password Reset Pages
**Forgot Password (`templates/forgot_password.html`):**
- Recovery email input field
- "Send Reset Link" button
- Success message: "Check your email for reset link"
- Link back to login

**Reset Password (`templates/reset_password.html`):**
- New password field
- Confirm password field
- Password strength indicator
- "Reset Password" button
- Token validation (show error if expired/invalid)
- Success: redirect to login with message

#### User Management Page (`templates/users.html`) - Admin Only
- **User List:**
  - Table showing: Name, Email, Recovery Email, Role, Status, Email Verified, Last Login
  - Search/filter by name or email
  - Filter by role (All, Admin, User, Read-Only)
  - Filter by status (All, Active, Inactive, Pending Verification)
  - Status badges:
    - Green: Active & Verified
    - Yellow: Active but Not Verified
    - Red: Inactive
- **Add User Button** - Opens modal (admin-created users are auto-activated)
- **User Actions:**
  - Edit user (pencil icon) - change name, role, email, recovery email
  - View tasks (eye icon) - see all tasks for this user
  - Activate/Deactivate toggle
  - Delete user (trash icon with confirmation)
  - Reset password (if local auth)
  - Manually verify email (for admin override)
- **Create Task for User:**
  - When viewing user's tasks, "New Task for [Name]" button
  - Pre-fills "Created by" as admin, "Assigned to" as the user
- **Bulk Actions:**
  - Select multiple users
  - Activate selected
  - Deactivate selected
  - Delete selected

### 3.2 UI Modifications

#### Navigation Bar
- Add user menu (top right)
  - Profile picture/avatar
  - Username display
  - "My Profile" link
  - "Logout" button
- Admin-only: "Users" menu item

#### Task Cards
- Show "Created by" information
- Show "Assigned to" (if assigned)
- Display share status (shared icon)
- Comments count badge

#### Task Edit Modal
- Add "Assign to" dropdown (list of users)
- Add "Share with team" checkbox
- Comments section at bottom
  - Show existing comments
  - Add new comment field
  - Edit/delete own comments

#### Filters
- Add "My Tasks" filter (tasks I created)
- Add "Assigned to Me" filter
- Add "Unassigned" filter
- Add "Created by" filter (dropdown of users - admin sees all users, regular users see only themselves)
- Add "View as User" filter (admin only - see tasks from a specific user's perspective)

### 3.3 Role-Based UI

**Read-Only Users:**
- No "New Task" button
- No edit/delete icons
- No timer controls
- View-only mode for everything

**Regular Users:**
- Can create tasks
- Can edit own tasks
- Can comment on any task
- Can log time on own tasks

**Admins:**
- All user capabilities
- View any user's tasks
- Create tasks for any user
- Edit any task
- Delete any task
- Access user management
- View activity logs
- Perform backup/restore operations (users cannot access backup page)

---

## Phase 4: Security Considerations

### 4.1 Password Security
- Use bcrypt for password hashing (cost factor: 12)
- Enforce password requirements:
  - Minimum 8 characters
  - At least one uppercase letter
  - At least one number
  - At least one special character

### 4.2 Session Security
- Secure session cookies (HttpOnly, Secure, SameSite)
- Session timeout: 24 hours of inactivity
- Automatic session cleanup (delete expired sessions daily)

### 4.3 OAuth Security
- Validate Google tokens on server-side
- Store Google client secret in environment variables
- Use HTTPS in production (required for OAuth)

### 4.4 API Security
- CSRF protection on all POST/PUT/DELETE endpoints
- Rate limiting on login attempts (max 5 per minute)
- SQL injection prevention (parameterized queries - already in place)
- XSS prevention (escape user input - add to frontend)

### 4.5 Data Privacy
- Users can only see:
  - Own tasks (unless shared)
  - Shared tasks
  - All tasks if admin
- Audit logging for sensitive operations
- IP address logging for login attempts

---

## Phase 5: Deployment Architecture

### 5.1 Production Environment

#### Server Requirements
- **Web Server**: Nginx (reverse proxy)
- **App Server**: Gunicorn (WSGI server for Flask)
- **Database**: MySQL 8.0+
- **SSL**: Let's Encrypt certificate
- **OS**: Ubuntu 22.04 LTS or similar

#### Directory Structure
```
/var/www/copelandsfitness.us/ProjectTracker/
├── app/
│   ├── app.py
│   ├── auth.py
│   ├── oauth.py
│   ├── permissions.py
│   ├── templates/
│   ├── static/
│   └── requirements.txt
├── venv/                    # Python virtual environment
├── logs/
│   ├── access.log
│   ├── error.log
│   └── app.log
├── backups/
├── .env                     # Environment variables
└── gunicorn_config.py
```

#### Environment Variables (`.env`)
```bash
# Flask
FLASK_ENV=production
SECRET_KEY=<generated-secret-key>

# Database
DB_HOST=localhost
DB_PORT=3306
DB_NAME=ProjectTracker
DB_USER=projecttracker_user
DB_PASSWORD=<secure-password>

# Google OAuth
GOOGLE_CLIENT_ID=<your-client-id>
GOOGLE_CLIENT_SECRET=<your-client-secret>
OAUTH_REDIRECT_URI=https://copelandsfitness.us/ProjectTracker/auth/google/callback

# Email (for verification and password reset)
MAIL_SERVER=smtp.gmail.com
MAIL_PORT=587
MAIL_USE_TLS=true
MAIL_USERNAME=greaterebiz@gmail.com
MAIL_PASSWORD=<gmail-app-password>
MAIL_DEFAULT_SENDER=greaterebiz@gmail.com

# Application
APP_URL=https://copelandsfitness.us/ProjectTracker
REGISTRATION_ENABLED=true               # Allow user self-registration (both OAuth and local)
OAUTH_REGISTRATION_ENABLED=true         # Allow Google OAuth registration
LOCAL_REGISTRATION_ENABLED=true         # Allow username/password registration
REQUIRE_EMAIL_VERIFICATION=true         # REQUIRED: Users must verify email before login (OAuth auto-verified)

# Session
SESSION_LIFETIME_HOURS=24
PASSWORD_RESET_TOKEN_HOURS=1
EMAIL_VERIFICATION_TOKEN_HOURS=24       # Email verification link expires in 24 hours
```

### 5.2 Nginx Configuration

#### File: `/etc/nginx/sites-available/projecttracker`
```nginx
server {
    listen 80;
    server_name copelandsfitness.us;

    # Redirect to HTTPS
    return 301 https://$server_name$request_uri;
}

server {
    listen 443 ssl http2;
    server_name copelandsfitness.us;

    # SSL Configuration
    ssl_certificate /etc/letsencrypt/live/copelandsfitness.us/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/copelandsfitness.us/privkey.pem;

    # ProjectTracker Application
    location /ProjectTracker {
        alias /var/www/copelandsfitness.us/ProjectTracker/app/static;
        try_files $uri @projecttracker;
    }

    location @projecttracker {
        proxy_pass http://127.0.0.1:8001;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;

        # WebSocket support (if adding real-time features later)
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
    }

    # Increase upload size for backups/imports
    client_max_body_size 50M;

    # Logging
    access_log /var/log/nginx/projecttracker_access.log;
    error_log /var/log/nginx/projecttracker_error.log;
}
```

### 5.3 Gunicorn Configuration

#### File: `gunicorn_config.py`
```python
import multiprocessing

bind = "127.0.0.1:8001"
workers = multiprocessing.cpu_count() * 2 + 1
worker_class = "sync"
timeout = 120
keepalive = 5

# Logging
accesslog = "/var/www/copelandsfitness.us/ProjectTracker/logs/access.log"
errorlog = "/var/www/copelandsfitness.us/ProjectTracker/logs/error.log"
loglevel = "info"

# Process naming
proc_name = "projecttracker"

# Security
limit_request_line = 4094
limit_request_fields = 100
```

### 5.4 Systemd Service

#### File: `/etc/systemd/system/projecttracker.service`
```ini
[Unit]
Description=ProjectTracker Gunicorn Application
After=network.target mysql.service

[Service]
Type=notify
User=www-data
Group=www-data
WorkingDirectory=/var/www/copelandsfitness.us/ProjectTracker/app
Environment="PATH=/var/www/copelandsfitness.us/ProjectTracker/venv/bin"
EnvironmentFile=/var/www/copelandsfitness.us/ProjectTracker/.env
ExecStart=/var/www/copelandsfitness.us/ProjectTracker/venv/bin/gunicorn \
    --config /var/www/copelandsfitness.us/ProjectTracker/gunicorn_config.py \
    app:app
ExecReload=/bin/kill -s HUP $MAINPID
KillMode=mixed
TimeoutStopSec=5
PrivateTmp=true
Restart=on-failure

[Install]
WantedBy=multi-user.target
```

---

## Phase 6: Migration Strategy

### 6.1 Data Migration from Current App

#### Script: `migrate_to_multiuser.py`
```python
"""
Migrate single-user data to multi-user schema
- Create initial admin user
- Assign all existing tasks to admin
- Assign all time entries to admin
- Assign all work notes to admin
"""

import pymysql
from werkzeug.security import generate_password_hash

# Initial admin credentials (CONFIRMED)
ADMIN_USERNAME = 'greaterebiz'
ADMIN_PASSWORD = 'alphabeta1'  # Will be hashed
ADMIN_EMAIL = 'greaterebiz@gmail.com'
ADMIN_RECOVERY_EMAIL = 'greaterebiz@gmail.com'
ADMIN_FIRST_NAME = 'Dave'  # Update with actual first name
ADMIN_LAST_NAME = 'Admin'  # Update with actual last name

# Steps:
# 1. Create admin user (id=1)
#    - username: greaterebiz
#    - password_hash: bcrypt hash of 'alphabeta1'
#    - email: greaterebiz@gmail.com
#    - recovery_email: greaterebiz@gmail.com
#    - role: admin
#    - active: TRUE
#    - email_verified: TRUE
# 2. Update all tasks: SET created_by=1, assigned_to=NULL
# 3. Update all time_entries: SET logged_by=1
# 4. Update all work_notes: SET user_id=1
```

### 6.2 Rollback Plan
- Keep full database backup before migration
- Keep current application running during initial deployment
- Test multi-user app on staging URL first
- Gradual cutover with monitoring

---

## Phase 7: Implementation Timeline

### Week 1: Database & Backend Foundation
- [ ] Create new database: `ProjectTracker`
- [ ] Create database migration scripts
- [ ] Implement `users`, `sessions`, `task_comments` tables
- [ ] Update existing tables with user relationships
- [ ] Create `auth.py` and `oauth.py` modules
- [ ] Set up Google OAuth credentials

### Week 2: Authentication & Authorization
- [ ] Implement login/logout endpoints
- [ ] Implement email verification system
- [ ] Implement Google OAuth flow
- [ ] Create session management
- [ ] Build `permissions.py` middleware
- [ ] Update all existing API endpoints with auth checks
- [ ] Create user management API endpoints
- [ ] Create initial admin user setup script

### Week 3: Frontend - Login & User Management
- [ ] Create login/registration page UI
- [ ] Create email verification page
- [ ] Create forgot/reset password pages
- [ ] Implement Google Sign-In button
- [ ] Create user management page (admin)
- [ ] Update navigation with user menu
- [ ] Add role-based UI hiding/showing
- [ ] Add "resend verification" functionality

### Week 4: Frontend - Task Collaboration
- [ ] Add "Assigned to" field to task forms
- [ ] Add "Share" functionality
- [ ] Implement comments UI
- [ ] Add user filters
- [ ] Update task cards with ownership info

### Week 5: Testing & Deployment Prep
- [ ] Write test cases for auth flows
- [ ] Test all permission combinations
- [ ] Security audit
- [ ] Performance testing with multiple users
- [ ] Set up staging environment

### Week 6: Deployment & Migration
- [ ] Set up production server
- [ ] Configure Nginx and SSL
- [ ] Set up Gmail App Password for email sending
- [ ] Configure DNS for copelandsfitness.us
- [ ] Deploy application
- [ ] Migrate data from old app
- [ ] Create initial admin user (greaterebiz)
- [ ] Test email verification flow
- [ ] Test Google OAuth registration
- [ ] Monitor and fix issues

---

## Phase 8: Post-Launch Enhancements

### Future Features (Optional)
1. **Email Notifications**
   - Task assignments
   - Comment mentions
   - Daily/weekly summaries

2. **Real-time Collaboration**
   - WebSocket for live updates
   - See who's viewing a task
   - Live comment updates

3. **Advanced Reporting**
   - Time tracking by user
   - User productivity reports
   - Client billing summaries by user

4. **File Attachments**
   - Upload files to tasks
   - Image attachments in comments

5. **API for Integrations**
   - REST API documentation
   - API keys for external apps
   - Webhooks for events

6. **Mobile App**
   - React Native or Flutter app
   - Push notifications

---

## Phase 9: User Onboarding

### Initial Setup Checklist
1. Admin creates Google OAuth credentials
2. Admin sets up first user account
3. Admin invites team members
4. Team members log in with Google or create accounts
5. Admin assigns roles
6. Admin creates initial projects and clients
7. Users start creating tasks

### Documentation Needed
- [ ] Admin guide (user management, deployment)
- [ ] Developer guide (local setup, API docs)
- [ ] Updated user manual (multi-user features)
- [ ] Security best practices guide

---

## Cost Considerations

### Development Time
- Estimated: 6 weeks full-time or 12 weeks part-time
- Complexity: Medium-High

### Infrastructure Costs (Monthly)
- VPS hosting: $10-20/month (DigitalOcean, Linode, etc.)
- Domain: Already owned (copelandsfitness.us)
- SSL certificate: Free (Let's Encrypt)
- Database: Included with VPS
- Google OAuth: Free (up to reasonable usage)
- **Total: ~$10-20/month**

### Maintenance
- Security updates: Monthly
- Backup monitoring: Weekly
- User support: As needed
- Feature updates: Quarterly

---

## Risk Assessment

### Technical Risks
| Risk | Impact | Mitigation |
|------|--------|------------|
| OAuth integration issues | High | Test thoroughly, have username/password fallback |
| Data migration errors | High | Multiple backups, test migrations in staging |
| Performance with many users | Medium | Proper indexing, connection pooling, caching |
| Security vulnerabilities | High | Security audit, follow OWASP guidelines |

### Business Risks
| Risk | Impact | Mitigation |
|------|--------|------------|
| User adoption resistance | Medium | Training, gradual rollout |
| Data loss during migration | High | Multiple backups, rollback plan |
| Downtime during deployment | Low | Deploy during off-hours, staging first |

---

## Success Metrics

### Technical Metrics
- Page load time < 2 seconds
- API response time < 500ms
- 99.9% uptime
- Zero security breaches

### User Metrics
- 80%+ user adoption within 30 days
- Average 5+ sessions per user per week
- < 5% login failures
- Positive user feedback

---

## Decision Points

### ✓ ALL Requirements Confirmed:

1. **✓ Email Verification (NEW REQUIREMENT):**
   - **CONFIRMED**: All users must verify email address before login
   - Recovery email required during registration
   - Verification link sent to recovery email (expires in 24 hours)
   - Account is inactive until email verified
   - Google OAuth users are auto-verified (Google already verified their email)
   - Admin can manually verify/activate any user
   - Users can request new verification email if expired

2. **✓ Registration Policy:**
   - **CONFIRMED**: Allow self-registration via both Google OAuth and username/password
   - Users can register themselves (must verify email to activate)
   - Admin can manually create users (auto-activated, no verification needed)

3. **✓ Password Reset:**
   - **CONFIRMED**: Email-based password reset
   - Reset link sent to recovery email
   - Token expires after 1 hour

4. **✓ User Names:**
   - **CONFIRMED**: First name and last name are required fields
   - Collected during registration
   - Displayed throughout app (e.g., "Created by John Smith")

5. **✓ Admin Capabilities:**
   - **CONFIRMED**: Admin can add/remove/edit all user accounts
   - Admin can enable/disable any user account
   - Admin can view any user's tasks
   - Admin can create tasks for any user
   - Only admin can access backup/restore functionality
   - Admin can manually verify users (bypass email verification)

6. **✓ Task Visibility:**
   - **CONFIRMED**: All users see all tasks by default
   - Promotes collaboration and transparency

7. **✓ Google OAuth:**
   - **CONFIRMED**: Yes, users can register with Gmail (Google OAuth)
   - Optional registration method alongside username/password
   - OAuth users still need to provide recovery email
   - OAuth users are auto-verified and activated

8. **✓ Existing Data:**
   - **CONFIRMED**: Keep all existing data and assign to initial admin user

9. **✓ Initial Admin User:**
   - **CONFIRMED**:
     - Username: `greaterebiz`
     - Password: `alphabeta1`
     - Email: `greaterebiz@gmail.com`
     - Recovery Email: `greaterebiz@gmail.com`
     - Auto-activated and verified

10. **✓ Default User Role:**
    - **CONFIRMED**: New self-registered users default to "user" role

11. **✓ Email Configuration:**
    - **CONFIRMED**: Use greaterebiz@gmail.com as sender
    - Requires Gmail App Password (not regular password)
    - Used for verification emails and password resets

---

## Next Steps

**All requirements confirmed! Ready to begin implementation.**

1. **Set up Gmail App Password**
   - Go to Google Account → Security → 2-Step Verification → App Passwords
   - Generate app password for "Mail" on "Other device"
   - Save the 16-character password for .env file

2. **Set up Google OAuth Credentials**
   - Go to Google Cloud Console (console.cloud.google.com)
   - Create project or use existing
   - Enable Google+ API
   - Create OAuth 2.0 credentials
   - Add authorized redirect URI: `https://copelandsfitness.us/ProjectTracker/auth/google/callback`
   - Save Client ID and Client Secret for .env file

3. **Choose Deployment Timeline**
   - Pick start date for development
   - 6-week implementation plan
   - Week 1-2: Backend
   - Week 3-4: Frontend
   - Week 5: Testing
   - Week 6: Deployment

4. **Set up Development Environment**
   - Create new database: ProjectTracker
   - Install dependencies
   - Create .env file with all credentials
   - Test email sending locally

5. **Begin Phase 1: Database Changes**
   - Create migration scripts
   - Add new tables (users, sessions, comments, etc.)
   - Update existing tables
   - Create initial admin user
   - Migrate existing data

---

## Appendix: Sample User Roles Matrix

| Feature | Read-Only | User | Admin |
|---------|-----------|------|-------|
| View all tasks | ✓ | ✓ | ✓ |
| Create own task | ✗ | ✓ | ✓ |
| Create task for any user | ✗ | ✗ | ✓ |
| Edit own task | ✗ | ✓ | ✓ |
| Edit any task | ✗ | ✗ | ✓ |
| Delete own task | ✗ | ✓ | ✓ |
| Delete any task | ✗ | ✗ | ✓ |
| Add comment | ✗ | ✓ | ✓ |
| Edit own comment | ✗ | ✓ | ✓ |
| Delete any comment | ✗ | ✗ | ✓ |
| Log time (own tasks) | ✗ | ✓ | ✓ |
| Log time (any task) | ✗ | ✗ | ✓ |
| Assign tasks to others | ✗ | ✗ | ✓ |
| View user list | ✗ | ✗ | ✓ |
| Manage users | ✗ | ✗ | ✓ |
| View any user's tasks | ✗ | ✗ | ✓ |
| View activity log | ✗ | Own only | All users |
| Manage projects | ✗ | ✗ | ✓ |
| Manage clients | ✗ | ✗ | ✓ |
| Export reports (own data) | ✗ | ✓ | ✓ |
| Export reports (any user) | ✗ | ✗ | ✓ |
| Backup/restore | ✗ | ✗ | ✓ |
| Reset own password | ✓ | ✓ | ✓ |
| Reset any user's password | ✗ | ✗ | ✓ |

---

**End of Plan**

*Ready to proceed? Let's discuss the decision points and begin implementation!*

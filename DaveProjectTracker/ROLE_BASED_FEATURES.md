# Role-Based Feature Configuration

## Overview
Different user types have different needs. The Task Tracker will adapt the UI and required fields based on user role.

---

## User Roles

### 1. Developer Role
**Use Case**: Software developers tracking technical tasks across multiple projects and clients

**Visible Fields**:
- ✅ Title, Description, Notes
- ✅ Project, Subproject
- ✅ **Client** (can select from all clients)
- ✅ **Type** (Feature, Bug, Enhancement, Documentation, Refactor)
- ✅ **Environment** (dev, staging, live)
- ✅ **Target Revision** (version number)
- ✅ Status, Priority
- ✅ Task Steps
- ✅ Time Tracking (billable/non-billable)

**Behavior**:
- All fields available in task form
- Client selection required
- Can create/edit projects and clients
- Full reporting access

---

### 2. Staff Role
**Use Case**: Shapefitness staff tracking work tasks and time for their employer

**Visible Fields**:
- ✅ Title, Description, Notes
- ✅ Project, Subproject (limited to relevant projects)
- ✅ Status, Priority
- ✅ Task Steps
- ✅ Time Tracking (always billable to employer)

**Hidden/Auto-Filled Fields**:
- 🔒 **Client**: Auto-set to employer (Shapefitness) - not editable
- 🔒 **Type**: Auto-set to "Task" (hidden field)
- 🔒 **Environment**: Auto-set to "live" (hidden field)
- 🔒 **Target Revision**: Empty (hidden field)

**Behavior**:
- Simplified task form (no developer-specific fields)
- Client always = employer, no selection needed
- Time tracking always billable (to employer)
- Limited to viewing own projects
- Cannot create/edit projects or clients (admin only)

---

### 3. Admin Role (Future)
**Use Case**: Managers who need oversight and reporting

**Capabilities**:
- All developer features
- View all users' tasks and time
- Generate company-wide reports
- Manage users, projects, and clients
- System configuration

---

## Database Implementation

### User Table with Role
```sql
CREATE TABLE users (
    id INT AUTO_INCREMENT PRIMARY KEY,
    gms_user_id INT NOT NULL UNIQUE,
    username VARCHAR(100) NOT NULL,
    email VARCHAR(255),
    full_name VARCHAR(200),
    role ENUM('developer', 'staff', 'admin') DEFAULT 'staff',
    employer_client_id INT NULL COMMENT 'For staff: their employer client',
    active BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    FOREIGN KEY (employer_client_id) REFERENCES clients(id) ON DELETE SET NULL,
    INDEX idx_role (role)
) ENGINE=InnoDB;
```

**Example Data**:
```sql
-- Developer user (Dave)
INSERT INTO users (gms_user_id, username, full_name, role, employer_client_id)
VALUES (1, 'dave', 'Dave (Developer)', 'developer', NULL);

-- Staff user (Shapefitness employee)
INSERT INTO users (gms_user_id, username, full_name, role, employer_client_id)
VALUES (101, 'jsmith', 'Jane Smith', 'staff', 2);  -- 2 = Shapefitness client_id
```

---

## Backend Implementation

### Task Creation - Role-Based Defaults

```python
@app.route('/api/tasks', methods=['POST'])
@login_required
def create_task():
    data = request.json
    user = g.current_user

    # Auto-populate fields based on user role
    if user.role == 'staff':
        # Staff users: auto-set developer-specific fields
        client_id = user.employer_client_id  # Always employer
        task_type = 'task'  # Generic type
        environment = 'live'  # Default to live
        target_revision = ''  # Not used

        # Validate employer_client_id is set
        if not client_id:
            return jsonify({
                'success': False,
                'error': 'Your account is not configured with an employer client. Contact admin.'
            }), 400

    elif user.role == 'developer':
        # Developer users: require client selection
        client_id = data.get('client_id')
        if not client_id:
            return jsonify({
                'success': False,
                'error': 'Client selection is required'
            }), 400

        task_type = data.get('type', 'task')
        environment = data.get('target_environment', 'dev')
        target_revision = data.get('target_revision', '')

    else:
        return jsonify({'success': False, 'error': 'Invalid user role'}), 403

    # Insert task
    cursor.execute("""
        INSERT INTO tasks (
            user_id, title, description, project, subproject_id,
            client_id, type, target_environment, target_revision,
            status, priority, notes
        )
        VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
    """, (
        user.id,
        data['title'],
        data.get('description', ''),
        data['project'],
        data.get('subproject_id'),
        client_id,
        task_type,
        environment,
        target_revision,
        data.get('status', 'planned'),
        data.get('priority', 'medium'),
        data.get('notes', '')
    ))

    conn.commit()
    return jsonify({'success': True, 'task_id': cursor.lastrowid})
```

### User Context Endpoint
```python
@app.route('/api/user/context', methods=['GET'])
@login_required
def get_user_context():
    """Return user info and role-based configuration"""
    user = g.current_user

    # Get employer client info if staff
    employer_client = None
    if user.role == 'staff' and user.employer_client_id:
        cursor.execute("SELECT id, name FROM clients WHERE id = %s", (user.employer_client_id,))
        employer_client = cursor.fetchone()

    return jsonify({
        'success': True,
        'user': {
            'id': user.id,
            'username': user.username,
            'full_name': user.full_name,
            'email': user.email,
            'role': user.role
        },
        'config': {
            'show_type_field': user.role == 'developer',
            'show_environment_field': user.role == 'developer',
            'show_target_revision_field': user.role == 'developer',
            'show_client_selector': user.role == 'developer',
            'employer_client': employer_client,
            'time_always_billable': user.role == 'staff'
        }
    })
```

---

## Frontend Implementation

### Dynamic Form Rendering

```javascript
// Load user context on page load
let userConfig = {};

document.addEventListener('DOMContentLoaded', function() {
    fetch('/api/user/context')
        .then(response => response.json())
        .then(data => {
            if (data.success) {
                userConfig = data.config;
                displayUserInfo(data.user);
                configureUIForRole();
            }
        });
});

function configureUIForRole() {
    // Hide/show fields based on role
    if (!userConfig.show_type_field) {
        document.getElementById('taskTypeRow').style.display = 'none';
    }

    if (!userConfig.show_environment_field) {
        document.getElementById('taskEnvironmentRow').style.display = 'none';
    }

    if (!userConfig.show_target_revision_field) {
        document.getElementById('taskRevisionRow').style.display = 'none';
    }

    if (!userConfig.show_client_selector) {
        // Hide client selector and show employer name
        document.getElementById('taskClientRow').style.display = 'none';

        // Display employer client info
        if (userConfig.employer_client) {
            const infoDiv = document.createElement('div');
            infoDiv.className = 'alert alert-info mb-3';
            infoDiv.innerHTML = `
                <i class="bi bi-building"></i>
                <strong>Employer:</strong> ${userConfig.employer_client.name}
                <small class="d-block">All time tracked will be billed to this client</small>
            `;
            document.getElementById('clientInfoContainer').appendChild(infoDiv);
        }
    }
}

function showCreateModal() {
    document.getElementById('modalTitle').textContent = 'New Task';
    document.getElementById('taskForm').reset();
    document.getElementById('taskId').value = '';

    // Set defaults based on role
    if (userConfig.role === 'staff') {
        // Staff defaults (hidden fields still need values)
        document.getElementById('taskType').value = 'task';
        document.getElementById('taskEnvironment').value = 'live';
        document.getElementById('taskRevision').value = '';
    }

    taskModal.show();
}
```

### Simplified Task Card for Staff

```javascript
function createTaskCard(task) {
    const user = g.currentUser;

    // Simplified card for staff users
    if (user.role === 'staff') {
        return `
            <div class="task-card" data-task-id="${task.id}">
                <div class="task-header">
                    <div class="task-title">${escapeHtml(task.title)}</div>
                </div>

                <div class="task-location mb-2">
                    <span class="badge bg-dark">${task.project_name}</span>
                    ${task.subproject_name ? `<span class="badge bg-secondary">${task.subproject_name}</span>` : ''}
                </div>

                <div class="task-badges">
                    <span class="badge status-${task.status}">${task.status}</span>
                    <span class="badge priority-${task.priority}">${task.priority}</span>
                </div>

                ${task.description ? `<div class="task-description">${escapeHtml(task.description)}</div>` : ''}

                <!-- Timer and Actions -->
                <div class="timer-controls">...</div>
                <div class="task-actions">...</div>
            </div>
        `;
    }

    // Full card for developers (existing implementation)
    return createDeveloperTaskCard(task);
}
```

---

## UI Layouts Comparison

### Developer View (Full Features)
```
┌─────────────────────────────────────────────┐
│ New Task                                  × │
├─────────────────────────────────────────────┤
│ Title: *                                    │
│ Description:                                │
│ Project: * [Dropdown]                       │
│ Subproject: [Dropdown]                      │
│ Client: * [Dropdown - All Clients]          │
│ Type: * [Feature/Bug/Enhancement/...]       │
│ Environment: * [dev/staging/live]           │
│ Target Revision: [v7.5.10]                  │
│ Status: [planned/in_progress/...]           │
│ Priority: [critical/high/medium/low]        │
│ Notes:                                      │
│                                             │
│           [Cancel]  [Save Task]             │
└─────────────────────────────────────────────┘
```

### Staff View (Simplified)
```
┌─────────────────────────────────────────────┐
│ New Task                                  × │
├─────────────────────────────────────────────┤
│ ℹ️ Employer: Shapefitness                   │
│   All time tracked will be billed to this  │
│   client                                    │
│                                             │
│ Title: *                                    │
│ Description:                                │
│ Project: * [Dropdown]                       │
│ Subproject: [Dropdown]                      │
│ Status: [planned/in_progress/...]           │
│ Priority: [critical/high/medium/low]        │
│ Notes:                                      │
│                                             │
│           [Cancel]  [Save Task]             │
└─────────────────────────────────────────────┘
```

---

## Timer Behavior by Role

### Developer
- Two buttons: "Start Billable" / "Start Non-billable"
- Can track non-billable time for personal learning, admin work, etc.
- Client already selected on task

### Staff
- Single button: "Start Timer"
- All time automatically billable (to employer)
- Simpler UI, less decision-making

```javascript
function renderTimerControls(taskId, user) {
    if (user.role === 'staff') {
        // Single timer button for staff
        return `
            <button class="btn btn-success w-100" onclick="startTimer(${taskId}, true)">
                <i class="bi bi-play-fill"></i> Start Timer
            </button>
        `;
    } else {
        // Billable/Non-billable options for developers
        return `
            <div class="d-flex gap-2">
                <button class="btn btn-success flex-grow-1" onclick="startTimer(${taskId}, true)">
                    <i class="bi bi-play-fill"></i> Billable
                </button>
                <button class="btn btn-secondary flex-grow-1" onclick="startTimer(${taskId}, false)">
                    <i class="bi bi-play-fill"></i> Non-billable
                </button>
            </div>
        `;
    }
}
```

---

## Migration Strategy

### Setting Up Roles

```sql
-- Create Dave as developer
UPDATE users SET role = 'developer', employer_client_id = NULL
WHERE username = 'dave';

-- Create staff users with Shapefitness as employer
-- First, ensure Shapefitness client exists
INSERT INTO clients (name, active) VALUES ('Shapefitness', TRUE);
-- Let's say this creates id = 1

-- Import staff from GMS and set employer
INSERT INTO users (gms_user_id, username, full_name, email, role, employer_client_id)
SELECT id, username, full_name, email, 'staff', 1
FROM gms_database.members
WHERE role = 'staff' AND active = 1;
```

---

## Configuration Management

### Admin Interface (Future)
Admins should be able to:
- Assign user roles
- Set employer_client_id for staff users
- Toggle feature visibility per role
- Create custom roles with specific permissions

### User Preferences (Optional)
Allow developers to hide fields they don't use:
```sql
-- User preference to hide certain fields
INSERT INTO user_preferences (user_id, preference_key, preference_value)
VALUES (1, 'hide_target_revision', 'true');
```

---

## Benefits of This Approach

1. **Simplified UX for Staff**
   - Less overwhelming, faster task creation
   - No confusion about technical fields
   - Automatic client assignment = fewer errors

2. **Full Power for Developers**
   - All existing functionality preserved
   - Detailed tracking for technical work
   - Multiple client support

3. **Scalable**
   - Easy to add new roles (contractor, manager, etc.)
   - Per-role feature flags
   - Configurable field visibility

4. **Data Integrity**
   - Required fields enforced by role
   - No orphaned/misconfigured data
   - Consistent client assignment for staff

---

## Implementation Checklist

### Database
- [ ] Add `role` field to users table
- [ ] Add `employer_client_id` to users table
- [ ] Set Dave's role to 'developer'
- [ ] Create/verify Shapefitness client record
- [ ] Set staff users' employer_client_id

### Backend
- [ ] Create `/api/user/context` endpoint
- [ ] Update task creation with role-based defaults
- [ ] Update task queries to respect role permissions
- [ ] Add role validation to all endpoints

### Frontend
- [ ] Fetch user config on page load
- [ ] Implement `configureUIForRole()` function
- [ ] Create simplified task card for staff
- [ ] Update timer controls for staff (single button)
- [ ] Hide developer fields for staff users
- [ ] Show employer info for staff users

### Testing
- [ ] Test as developer user (all features)
- [ ] Test as staff user (simplified UI)
- [ ] Test role switching
- [ ] Test data isolation per role

---

## Next Steps

1. Review and approve this role-based approach
2. Confirm Shapefitness as the employer client
3. Determine which GMS users should be "staff" vs "developer"
4. Begin database changes

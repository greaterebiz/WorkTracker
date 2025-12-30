# Dave's Project Tracker

A Flask-based web application for tracking development tasks across GMS, Door Controller, and Chrome Extension projects.

## Quick Start

### 1. Install Dependencies

```bash
cd ~/Applications/DaveProjectTracker
pip3 install -r requirements.txt
```

### 2. Run the Application

```bash
python3 app.py
```

### 3. Access the App

Open your browser and go to: **http://localhost:5001**

## Features

### Task Management
- ✅ Create, edit, and delete tasks
- ✅ Multi-step task breakdown with progress tracking
- ✅ Filter by project, status, environment, and priority
- ✅ Track tasks for dev, staging, or live environments
- ✅ Target revision tracking (e.g., v7.5.10)
- ✅ Notes and detailed descriptions
- ✅ **Bulk import tasks from JSON files**

### Project Organization
- ✅ Hierarchical project and subproject structure
- ✅ Quick-add projects/subprojects from task form
- ✅ Configuration page for managing projects
- ✅ Project descriptions for context
- ✅ **Dynamic project creation via import**

### Task Steps
- ✅ Break tasks into actionable steps
- ✅ Track step status (pending, in progress, completed)
- ✅ Visual progress indicators on task cards
- ✅ Inline step status updates

### UI/UX
- ✅ Beautiful, responsive UI with Bootstrap 5
- ✅ Real-time updates without page refresh
- ✅ Color-coded badges for visual organization
- ✅ Modal-based editing

## Database

The app connects to MySQL database: **DavesProjectTracker**
- Host: localhost:3306
- User: greaterebiz
- Database already created and configured

## Projects

- **GMS** - Gym Management System
- **DOOR_CONTROLLER** - Raspberry Pi door controller
- **CHROME_EXTENSION** - Browser tab management

## Task Types

- Feature
- Bug
- Enhancement
- Documentation
- Refactor

## Importing Tasks

Import tasks in bulk from JSON files via the Configuration page:

1. Navigate to **Configuration** → **Import Tasks**
2. Upload a JSON file with task definitions
3. Preview tasks before importing
4. Confirm import

**Example JSON format:**
```json
{
  "import_version": "1.0",
  "target_project": "PROJECT_CODE",
  "target_subproject": "subproject_name",
  "tasks": [
    {
      "title": "Task Title",
      "description": "Description",
      "type": "feature",
      "priority": "high",
      "status": "planned",
      "environment": "dev",
      "target_revision": "v1.0",
      "steps": [
        {"description": "Step 1", "status": "pending"}
      ]
    }
  ]
}
```

See `example_import.json` for a complete example.

## Stopping the App

Press `Ctrl+C` in the terminal where the app is running.

## Version Control

The project is tracked with Git:

```bash
# View commit history
git log

# Check current status
git status

# Create a new commit
git add .
git commit -m "Description of changes"

# View changes
git diff
```

### Branching Strategy
- **main** - Stable release version
- Create feature branches for new features: `git checkout -b feature/feature-name`

## Future Enhancements

- Access from anywhere (setup port forwarding or deploy to server)
- Git integration (track commits/branches)
- Time tracking
- Task dependencies
- Email notifications

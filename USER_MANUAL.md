# Project Tracker - User Manual

**A Simple Guide for Managing Your Work**

Welcome! This guide will help you get the most out of your Project Tracker application. No technical knowledge required!

---

## Table of Contents

1. [What is Project Tracker?](#what-is-project-tracker)
2. [Getting Started](#getting-started)
3. [Managing Tasks](#managing-tasks)
4. [Daily To-Dos](#daily-to-dos)
5. [Tracking Your Time](#tracking-your-time)
6. [Daily Work Summary](#daily-work-summary)
7. [Projects and Clients](#projects-and-clients)
8. [Backup Your Data](#backup-your-data)
9. [Tips and Tricks](#tips-and-tricks)

---

## What is Project Tracker?

Project Tracker is a tool that helps you:
- **Organize your work** into projects and tasks
- **Track time** spent on different activities
- **Remember what you did** each day
- **Manage client work** and billing hours
- **Keep daily to-do lists** in one place

Think of it as a digital notebook that helps you stay organized and remember how you spend your time.

---

## Getting Started

### Opening the Application

1. Open your web browser (Chrome, Safari, Firefox, etc.)
2. Go to: `http://localhost:5001`
3. You'll see the main Tasks page

### The Navigation Menu

On the left side, you'll see a menu with these options:

- **Tasks** - Your main work items
- **Daily To-Dos** - Today's checklist
- **Daily Summary** - What you worked on each day
- **Time Tracking** - Hours worked and billing
- **Configuration** - Settings and project setup
- **Backup** - Save your data
- **Features** - Overview of capabilities

Click any menu item to switch between pages.

---

## Managing Tasks

### What is a Task?

A task is any piece of work you need to do. Examples:
- "Update website homepage"
- "Fix bug in login system"
- "Write quarterly report"
- "Call client about project scope"

### Creating a New Task

1. Click the green **"New Task"** button (top right)
2. Fill in the details:
   - **Title** (required) - What is this task?
   - **Description** - More details about the task
   - **Project** (required) - Which project does this belong to?
   - **Client** (required) - Who is this work for?
   - **Status** - Where is this task at?
     - *Planned* - Haven't started yet
     - *In Progress* - Currently working on it
     - *Completed* - All done!
     - *On Hold* - Paused for now
     - *Cancelled* - Not doing this anymore
   - **Priority** - How urgent is this?
     - *Critical* - Drop everything!
     - *High* - Very important
     - *Medium* - Normal priority
     - *Low* - Can wait
   - **Notes** - Any additional information

3. Click **"Save Task"**

### Breaking Tasks into To-Dos

Large tasks can be broken down into smaller steps called "To-Dos":

1. When creating or editing a task, look at the **To-Do List** section on the right
2. Click **"Add To-Do"**
3. Enter:
   - **Title** - What needs to be done?
   - **Description** (optional) - More details
4. Click **"Add"**

Each to-do can be checked off as you complete it!

### Viewing Your Tasks

**Filter by View:**
- **All Tasks** - Everything
- **Selected** - Tasks you've starred for focus
- **Planned** - Not started yet
- **In Progress** - Currently working on
- **Completed** - Finished tasks
- **On Hold** - Paused tasks
- **Cancelled** - Abandoned tasks

**Filter by Project or Priority:**
- Use the dropdown menus at the top
- Click **"Clear"** to reset filters

### Quick Actions on Tasks

Each task card has shortcuts you can click:

- **Star icon** - Mark as "Selected" to focus on it
- **Priority badge** - Click to quickly change priority
- **Status badge** - Click to quickly change status
- **Project name** - Click to filter by that project
- **Pencil icon** - Edit full task details
- **Timer icon** - Start tracking time
- **Trash icon** - Delete the task

---

## Daily To-Dos

This is your daily checklist - all the uncompleted to-dos from all your active tasks in one place.

### Viewing Daily To-Dos

1. Click **"Daily To-Dos"** in the left menu
2. You'll see all unchecked to-dos organized by project

### Completing To-Dos

- **Check the box** - Marks it as complete (it disappears from the list)
- **Uncheck the box** - Reopens it (shows up again)

### Filtering To-Dos

Use the **Priority** filter at the top to focus on:
- Critical items only
- High priority items
- etc.

### Task Stats

At the top, you'll see:
- **Total uncompleted to-dos** across all tasks
- **Active tasks** that have uncompleted to-dos

---

## Tracking Your Time

### Why Track Time?

Time tracking helps you:
- Remember how long things actually take
- Bill clients accurately
- See where your time goes
- Plan better for future work

### Starting a Timer

1. Find the task you want to work on
2. Click the **timer icon** (clock symbol)
3. The timer starts automatically
4. Your time is saved every few minutes (so you won't lose it if your computer crashes)

**Note:** You must assign a client to the task before you can start a timer.

### Stopping a Timer

1. Click the **stop button** on the running timer
2. The total time is saved to the task

### Manually Logging Time

If you forgot to use the timer, you can manually add time:

1. Edit the task (click pencil icon)
2. In the **Time Tracking** section, click **"Log Time"**
3. Enter:
   - **Hours** (you can use decimals like 2.5 for 2 hours 30 minutes)
   - **Date** - When did you do this work?
   - **Billable** - Should the client be charged? (checked = yes)
   - **Notes** - What did you work on?
4. Click **"Add"**

### Editing Time Entries

1. Edit the task
2. Find the time entry in the list
3. Click the **pencil icon** next to it
4. Change any details
5. Click **"Save"**

### Viewing Time Reports

1. Click **"Time Tracking"** in the left menu
2. You'll see a summary organized by:
   - **Month**
   - **Client**
   - **Billable vs. Non-billable hours**

**Filter options:**
- Select a specific client
- Choose "Current Month" or "All Time"

### Exporting to PDF

1. Go to Time Tracking page
2. Set your filters (client, date range)
3. Click **"Export to PDF"**
4. A professional report downloads that you can send to clients or keep for records

---

## Daily Work Summary

This is your daily log - what you worked on each day across all tasks and clients.

### Logging Your Activity

There are two ways to log what you're working on:

**Method 1: From the Tasks page**

1. Click on a task card to select it
2. The **Activity Log** panel appears on the right
3. Type what you're working on
4. Click **"Log Activity"**

**Method 2: From the Daily Summary page**

1. Click **"Daily Summary"** in the left menu
2. Click **"Add Activity"**
3. Fill in:
   - **Task** (optional) - Which task is this for?
   - **Client** - Who is this work for?
   - **What did you work on?** - Description
4. Click **"Save"**

### Viewing Your Daily Activity

1. Go to **Daily Summary** page
2. Select a date using the date picker
3. You'll see everything you logged for that day

### Generating Daily Reports

You can create a formatted summary of your day:

**For All Clients:**
1. Click **"Generate Markdown"**
2. A formatted text appears that you can copy
3. Use this for status updates or daily reports

**For One Client:**
1. Choose a client from the dropdown
2. Click **"Generate for Client"**
3. Get a client-specific summary

**Undo Feature:**
If you generated a report by mistake, click **"Undo Last Generation"** to restore your original notes.

### Daily Notes (Summary Per Client)

At the bottom, you can add a summary note for each client:

1. Type your end-of-day summary
2. Click **"Save"**
3. This is separate from individual activity logs - it's your overall daily summary for that client

---

## Projects and Clients

### Managing Projects

**What is a Project?**
A project is a collection of related tasks. Examples:
- "Website Redesign"
- "Marketing Campaign"
- "Product Launch"

**Creating a New Project:**

1. Go to **Configuration** page
2. Find the **Projects** section
3. Click **"Add Project"**
4. Fill in:
   - **Code** - Short identifier (like "WEBSITE" or "MARKETING")
     - Use UPPERCASE and underscores only
   - **Name** - Full project name
   - **Description** - What is this project about?
   - **Default Client** (optional) - If all tasks in this project are for one client
5. Click **"Add Project"**

**Editing a Project:**
- Click the **pencil icon** next to the project
- Make changes
- Click **"Save"**

**Activating/Deactivating:**
- Click the **toggle switch** to activate or deactivate
- Inactive projects are hidden from the task creation dropdown

### Managing Clients

**What is a Client?**
A client is who you're doing work for. Could be:
- A customer or company
- A department in your organization
- A personal project (you can have a "Personal" client)

**Creating a New Client:**

1. Go to **Configuration** page
2. Find the **Clients** section
3. Click **"Add Client"**
4. Enter the client name
5. Click **"Add Client"**

**Editing a Client:**
- Click the **pencil icon**
- Change the name
- Click **"Save"**

**Activating/Deactivating:**
- Click the **toggle switch**
- Inactive clients are hidden from dropdowns

---

## Backup Your Data

**Important:** Regular backups protect your work!

### Types of Backups

1. **Database Backup** - All your tasks, time entries, and notes
2. **Application Backup** - The program files (less important for users)

### Creating a Backup

1. Go to **Backup & Restore** page
2. Click **"Backup Database"** (green button)
3. A backup file is created automatically
4. Backups are saved to: `~/Backups/DaveProjectTracker/database/`

**How often should I backup?**
- Daily if you're actively using it
- Weekly if occasional use
- Before making any big changes

### Viewing Backups

On the Backup page, you'll see a table showing:
- **Backup File** - The filename with date/time
- **Created** - When it was created
- **Size** - How big the file is
- **Actions** - What you can do with it

### Downloading a Backup

1. Find the backup in the list
2. Click **"Download"**
3. Save it somewhere safe (like cloud storage or external drive)

### Restoring from a Backup

**Warning:** This will replace all current data with the backup data!

1. Select the radio button next to the backup you want to restore
2. Scroll down to **"Restore Selected Backups"** section
3. Click **"Restore Selected"**
4. Confirm you want to proceed
5. The system will restore your data

### Cleaning Up Old Backups

To save disk space:

1. Click **"Clean Up Old"** button
2. This keeps the 3 most recent backups and deletes the rest
3. Or, select specific backups and click **"Delete Selected"**

---

## Tips and Tricks

### Staying Organized

1. **Use meaningful task titles** - "Update homepage" is better than "Work on website"
2. **Break large tasks into to-dos** - Easier to track progress
3. **Update task status regularly** - Helps you see what's actually in progress
4. **Use priorities wisely** - Not everything can be critical!
5. **Log activity as you work** - Don't wait until end of day

### Time Tracking Best Practices

1. **Start the timer when you begin working** - Don't forget!
2. **Stop the timer when you take breaks** - For accurate tracking
3. **Add notes to time entries** - "What did I do?" is helpful later
4. **Mark billable/non-billable correctly** - Important for client billing
5. **Review time reports monthly** - Catch any mistakes early

### Using the "Selected" Feature

The star icon lets you mark tasks as "Selected":

- Use this for **today's focus tasks**
- Click "Selected" view to see only starred tasks
- Great for daily planning
- Click "Clear All Selected" to start fresh each day

### Quick Edits

You can quickly change status, priority, or project without opening the full edit form:
- Click the colored badge on a task card
- Select new value from dropdown
- Done!

### Keyboard Shortcuts

- **Click task title** - Opens edit modal
- **Click project name** - Filters by that project
- **Spacebar** when editing - Useful for checking to-dos

### Working with Filters

Combine filters for powerful views:
- **Project = "WEBSITE"** + **Status = "In Progress"** = "What website tasks am I working on?"
- **Priority = "High"** + **View = "Planned"** = "What high-priority work should I start?"
- **Click "Clear"** to remove all filters

### Daily Workflow Suggestion

**Morning:**
1. Review tasks and mark 3-5 as "Selected" for today
2. Check "Daily To-Dos" for quick wins
3. Start timer on first task

**During the day:**
4. Log activity notes as you work
5. Check off to-dos as you complete them
6. Update task status when things change

**End of day:**
7. Stop any running timers
8. Review "Daily Summary" to see what you accomplished
9. Plan tomorrow by marking new tasks as "Selected"

### Configuration Settings

**Timezone Setting:**
1. Go to Configuration → Settings tab
2. Select your timezone
3. This ensures all dates and times are correct for your location
4. Important if you travel or work with people in other timezones

---

## Getting Help

### Common Questions

**Q: I started a timer but closed my browser. Is my time lost?**
A: No! The timer auto-saves every few minutes. When you reopen the page, it will resume.

**Q: Can I have the same task in multiple projects?**
A: No, each task belongs to one project. Create separate tasks if needed.

**Q: What happens if I delete a project?**
A: You can't delete a project if it has tasks. You must delete or reassign the tasks first.

**Q: Can I export my tasks to Excel?**
A: Not directly, but you can export time tracking to PDF. For full data export, ask a technical person to help with a database backup.

**Q: How do I bill a client?**
A: Use the Time Tracking page, filter by client, export to PDF, and send that report.

**Q: What's the difference between a to-do and a task?**
A: A task is a larger piece of work. To-dos are the smaller steps within a task.

**Q: Why can't I start a timer?**
A: Make sure the task has a client assigned. Timers require a client for billing purposes.

### Need Technical Help?

If something isn't working:
1. Try refreshing your browser (F5 or Cmd+R)
2. Check that you're at `http://localhost:5001`
3. Make sure you saved your changes before closing modals
4. Check your internet connection (even though this runs locally, some features may need it)

### Reporting Problems

If you find a bug or have a suggestion, note:
- What you were trying to do
- What happened instead
- What browser you're using
- Any error messages you saw

---

## Appendix: Glossary

**Task** - A piece of work that needs to be done

**To-Do / Step** - A smaller item within a task

**Project** - A collection of related tasks

**Client** - Who the work is for

**Status** - Where a task is in its lifecycle (Planned, In Progress, etc.)

**Priority** - How urgent/important a task is

**Billable** - Time that should be charged to a client

**Timer** - Automatic time tracking while you work

**Activity Log** - Notes about what you're working on

**Selected** - Starred/focused tasks for today

**Backup** - A saved copy of all your data

**UTC** - Universal time standard (the app uses this internally, but shows times in your timezone)

---

## Final Tips

1. **Be consistent** - Use the app daily for best results
2. **Keep it simple** - Don't over-organize
3. **Backup regularly** - Protect your data
4. **Experiment** - Try different workflows to find what works for you
5. **Make it yours** - Adapt these suggestions to your needs

Happy tracking! 🎯

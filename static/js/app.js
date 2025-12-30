let taskModal;
let projectsData = {};
let clientsData = [];
let quickAddProjectModal;
let currentViewMode = 'all'; // 'all' or 'selected'

document.addEventListener('DOMContentLoaded', function() {
    taskModal = new bootstrap.Modal(document.getElementById('taskModal'));
    quickAddProjectModal = new bootstrap.Modal(document.getElementById('quickAddProjectModal'));

    // Reload tasks when modal closes to update step progress
    document.getElementById('taskModal').addEventListener('hidden.bs.modal', function () {
        loadTasks();
    });

    // Load initial data, then restore filters and load tasks
    Promise.all([loadProjects(), loadClients()]).then(() => {
        // Restore saved filter settings after dropdowns are populated
        restoreFilterSettings();

        // Update view buttons based on restored view mode, then load tasks
        switchView(currentViewMode);

        // Load and apply activity log visibility setting
        loadActivityLogSetting();
    });
});

// Load projects from API
function loadProjects() {
    return fetch('/api/projects')
        .then(response => response.json())
        .then(data => {
            if (data.success) {
                projectsData = {};
                const projectSelect = document.getElementById('taskProject');
                const filterSelect = document.getElementById('filterProject');

                projectSelect.innerHTML = '<option value="">Select Project</option>';
                filterSelect.innerHTML = '<option value="">All Projects</option>';

                data.projects.forEach(project => {
                    // Store project data for later use
                    projectsData[project.code] = project;

                    // Add to task modal dropdown
                    const option = document.createElement('option');
                    option.value = project.code;
                    option.textContent = project.name;
                    option.dataset.description = project.description;
                    projectSelect.appendChild(option);

                    // Add to filter dropdown
                    const filterOption = document.createElement('option');
                    filterOption.value = project.code;
                    filterOption.textContent = project.name;
                    filterSelect.appendChild(filterOption);
                });
            }
        })
        .catch(error => {
            showError('Error loading projects: ' + error);
        });
}

// Load clients from API
function loadClients() {
    return fetch('/api/clients')
        .then(response => response.json())
        .then(data => {
            if (data.success) {
                clientsData = data.clients;

                // Populate client dropdown in task modal if it exists
                const clientSelect = document.getElementById('taskClient');
                if (clientSelect) {
                    clientSelect.innerHTML = '<option value="">Select Client</option>';
                    data.clients.forEach(client => {
                        if (client.active) {
                            const option = document.createElement('option');
                            option.value = client.id;
                            option.textContent = client.name;
                            clientSelect.appendChild(option);
                        }
                    });
                }
            }
        })
        .catch(error => {
            showError('Error loading clients: ' + error);
        });
}

// Load tasks with current filters
function loadTasks() {
    const project = document.getElementById('filterProject').value;
    const priority = document.getElementById('filterPriority').value;

    // Save current filter settings to localStorage
    saveFilterSettings();

    const params = new URLSearchParams();
    if (project) params.append('project', project);
    if (priority) params.append('priority', priority);

    // Handle view mode specific filters
    if (currentViewMode === 'selected') {
        params.append('selected', 'true');
    } else if (currentViewMode === 'planned' || currentViewMode === 'in_progress' ||
               currentViewMode === 'completed' || currentViewMode === 'on_hold' ||
               currentViewMode === 'cancelled') {
        // Status-specific view
        params.append('status', currentViewMode);
    }
    // 'all' view mode doesn't add any status filter

    const url = `/api/tasks?${params.toString()}`;

    fetch(url)
        .then(response => response.json())
        .then(data => {
            if (data.success) {
                displayTasks(data.tasks);
            } else {
                showError('Failed to load tasks: ' + data.error);
            }
        })
        .catch(error => {
            showError('Error loading tasks: ' + error);
        });
}

// Display tasks in the UI
function displayTasks(tasks) {
    const container = document.getElementById('tasksContainer');
    const countBadge = document.getElementById('taskCount');

    countBadge.textContent = `${tasks.length} task${tasks.length !== 1 ? 's' : ''}`;

    if (tasks.length === 0) {
        container.innerHTML = `
            <div class="empty-state">
                <i class="bi bi-inbox"></i>
                <h4>No tasks found</h4>
                <p>Create a new task or adjust your filters</p>
            </div>
        `;
        return;
    }

    // In 'all' view, sort completed tasks to the end
    if (currentViewMode === 'all') {
        tasks.sort((a, b) => {
            if (a.status === 'completed' && b.status !== 'completed') return 1;
            if (a.status !== 'completed' && b.status === 'completed') return -1;
            return 0;
        });
    }

    container.innerHTML = tasks.map(task => createTaskCard(task)).join('');

    // Load step progress and time tracking for each task
    tasks.forEach(task => {
        // Load steps
        fetch(`/api/tasks/${task.id}/steps`)
            .then(response => response.json())
            .then(data => {
                if (data.success && data.steps.length > 0) {
                    updateStepProgress(task.id, data.steps);
                }
            })
            .catch(error => {
                console.error(`Error loading steps for task ${task.id}:`, error);
            });

        // Load time tracking
        fetch(`/api/tasks/${task.id}/time`)
            .then(response => response.json())
            .then(data => {
                if (data.success && data.total_hours > 0) {
                    updateTimeDisplay(task.id, data.total_hours, data.billable_hours);
                }
            })
            .catch(error => {
                console.error(`Error loading time for task ${task.id}:`, error);
            });
    });

    // Restore any active timers after tasks are rendered
    Object.keys(activeTimers).forEach(taskId => {
        restoreTimerUI(parseInt(taskId));
    });

    // Restart timer updates if there are active timers
    if (Object.keys(activeTimers).length > 0) {
        startTimerUpdates();
    }

    // Update activity note card visibility
    updateActivityNoteCard();
}

// Update step progress display on task card
function updateStepProgress(taskId, steps) {
    const progressElement = document.getElementById(`task-step-progress-${taskId}`);
    if (!progressElement) return;

    const totalSteps = steps.length;
    const completedSteps = steps.filter(step => step.status === 'completed').length;

    if (totalSteps > 0) {
        progressElement.innerHTML = ` | <i class="bi bi-list-check"></i> To-Dos: ${completedSteps}/${totalSteps}`;
    } else {
        progressElement.innerHTML = '';
    }
}

// Create HTML for a task card
function createTaskCard(task) {
    const priorityClass = `priority-${task.priority}`;
    const statusClass = `status-${task.status}`;
    const projectClass = `project-${task.project}`;

    const statusText = task.status.replace('_', ' ').replace(/\b\w/g, l => l.toUpperCase());
    const priorityText = task.priority.charAt(0).toUpperCase() + task.priority.slice(1);
    const projectText = task.project_name || task.project.replace('_', ' ');

    const starIcon = task.selected ? 'bi-star-fill text-warning' : 'bi-star';

    return `
        <div class="task-card" data-task-id="${task.id}" data-client-id="${task.client_id || ''}" data-client-name="${escapeHtml(task.client_name || '')}">
            <div class="task-header">
                <div class="task-title">${escapeHtml(task.title)}</div>
                <button class="btn btn-sm btn-link p-0" onclick="toggleTaskSelection(${task.id}, event)" title="Toggle selection">
                    <i class="bi ${starIcon}" id="star-icon-${task.id}" style="font-size: 1.2rem;"></i>
                </button>
            </div>

            <div class="task-location mb-2">
                <span class="badge bg-dark badge-clickable" onclick="quickEditProject(${task.id}, '${task.project}', event)" title="Click to change project"><i class="bi bi-folder"></i> ${projectText}</span>
                ${task.client_name ? `<span class="badge bg-info badge-clickable" onclick="quickEditClient(${task.id}, ${task.client_id}, event)" title="Click to change client"><i class="bi bi-person-circle"></i> ${escapeHtml(task.client_name)}</span>` : `<span class="badge bg-secondary badge-clickable" onclick="quickEditClient(${task.id}, null, event)" title="Click to assign client"><i class="bi bi-plus-circle"></i> Add Client</span>`}
            </div>

            <div class="task-badges">
                <span class="badge ${statusClass} badge-clickable" onclick="quickEditStatus(${task.id}, '${task.status}', event)" title="Click to change status">${statusText}</span>
                <span class="badge ${priorityClass} badge-clickable" onclick="quickEditPriority(${task.id}, '${task.priority}', event)" title="Click to change priority">${priorityText}</span>
            </div>

            ${task.description ? `<div class="task-description">${escapeHtml(task.description)}</div>` : ''}

            ${task.notes ? `<div class="task-notes"><small><strong>Notes:</strong> ${escapeHtml(task.notes)}</small></div>` : ''}

            <div class="task-meta">
                <i class="bi bi-clock"></i> Created: ${formatDate(task.created_at)}
                ${task.updated_at !== task.created_at ? ` | Updated: ${formatDate(task.updated_at)}` : ''}
                <span id="task-time-display-${task.id}"></span>
                <span id="task-step-progress-${task.id}"></span>
            </div>

            <!-- Timer Controls -->
            <div class="timer-controls mb-3 mt-auto">
                <div id="timer-display-${task.id}" class="timer-display mb-2" style="display: none;">
                    <i class="bi bi-stopwatch"></i>
                    <strong id="timer-elapsed-${task.id}">00:00:00</strong>
                    <span id="timer-billable-badge-${task.id}" class="badge"></span>
                </div>
                <div id="timer-start-buttons-${task.id}" class="d-flex gap-2">
                    <button class="btn btn-sm btn-success flex-grow-1" onclick="startTimer(${task.id}, true)">
                        <i class="bi bi-play-fill"></i> Start Billable
                    </button>
                    <button class="btn btn-sm btn-secondary flex-grow-1" onclick="startTimer(${task.id}, false)">
                        <i class="bi bi-play-fill"></i> Start Non-billable
                    </button>
                </div>
                <button id="timer-stop-${task.id}" class="btn btn-sm btn-warning w-100" onclick="stopTimer(${task.id})" style="display: none;">
                    <i class="bi bi-stop-fill"></i> Stop Timer
                </button>
            </div>

            <div class="task-actions">
                <button class="btn btn-sm btn-primary btn-sm-action" onclick="editTask(${task.id})">
                    <i class="bi bi-pencil"></i> Edit
                </button>
                <button class="btn btn-sm btn-danger btn-sm-action" onclick="deleteTask(${task.id})">
                    <i class="bi bi-trash"></i> Delete
                </button>
            </div>
        </div>
    `;
}

// Show create modal
function showCreateModal() {
    document.getElementById('modalTitle').textContent = 'New Task';
    document.getElementById('taskForm').reset();
    document.getElementById('taskId').value = '';
    document.getElementById('taskStepsList').innerHTML = '<small class="text-muted">Save the task first to add steps</small>';
    document.getElementById('timeEntriesList').innerHTML = '<small class="text-muted">Save the task first to log time</small>';
    document.getElementById('timeSummary').style.display = 'none';
    currentTaskIdForSteps = null;
    currentTaskIdForTime = null;
    taskModal.show();
}

// Edit task
function editTask(taskId) {
    fetch(`/api/tasks/${taskId}`)
        .then(response => response.json())
        .then(data => {
            if (data.success) {
                const task = data.task;
                document.getElementById('modalTitle').textContent = 'Edit Task';
                document.getElementById('taskId').value = task.id;
                document.getElementById('taskTitle').value = task.title;
                document.getElementById('taskDescription').value = task.description || '';
                document.getElementById('taskProject').value = task.project;
                document.getElementById('taskClient').value = task.client_id || '';
                document.getElementById('taskStatus').value = task.status;
                document.getElementById('taskPriority').value = task.priority;
                document.getElementById('taskNotes').value = task.notes || '';

                // Load steps (to-dos)
                loadSteps(task.id);

                // Load time entries
                loadTimeEntries(task.id);

                taskModal.show();
            } else {
                showError('Failed to load task: ' + data.error);
            }
        })
        .catch(error => {
            showError('Error loading task: ' + error);
        });
}

// Save task (create or update)
function saveTask() {
    const taskId = document.getElementById('taskId').value;

    const clientValue = document.getElementById('taskClient').value;
    const newClientId = clientValue ? parseInt(clientValue) : null;

    // Validate that a client is selected
    if (!newClientId) {
        alert('Please select a client for this task.\n\nClient selection is required to properly track billable time.');
        return;
    }

    const taskData = {
        title: document.getElementById('taskTitle').value,
        description: document.getElementById('taskDescription').value,
        project: document.getElementById('taskProject').value,
        client_id: newClientId,
        status: document.getElementById('taskStatus').value,
        priority: document.getElementById('taskPriority').value,
        notes: document.getElementById('taskNotes').value
    };

    const url = taskId ? `/api/tasks/${taskId}` : '/api/tasks';
    const method = taskId ? 'PUT' : 'POST';

    fetch(url, {
        method: method,
        headers: {
            'Content-Type': 'application/json'
        },
        body: JSON.stringify(taskData)
    })
    .then(response => response.json())
    .then(data => {
        if (data.success) {
            // If we're updating a task and a client was selected, update any time entries without client
            if (taskId && newClientId) {
                // Get the client name from the dropdown
                const clientSelect = document.getElementById('taskClient');
                const clientName = clientSelect.options[clientSelect.selectedIndex].text;

                // Update time entries for this task that have no client
                fetch(`/api/tasks/${taskId}/time/update-client`, {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json'
                    },
                    body: JSON.stringify({ client_name: clientName })
                })
                .then(response => response.json())
                .then(updateData => {
                    if (updateData.success && updateData.updated_count > 0) {
                        showSuccess(`Task updated successfully. ${updateData.updated_count} time entries updated with client "${clientName}".`);
                    } else {
                        showSuccess('Task updated successfully');
                    }
                    taskModal.hide();
                    loadTasks();
                })
                .catch(error => {
                    console.error('Error updating time entries:', error);
                    showSuccess('Task updated successfully (but time entries may not have been updated)');
                    taskModal.hide();
                    loadTasks();
                });
            } else {
                taskModal.hide();
                loadTasks();
                showSuccess(taskId ? 'Task updated successfully' : 'Task created successfully');
            }
        } else {
            showError('Failed to save task: ' + data.error);
        }
    })
    .catch(error => {
        showError('Error saving task: ' + error);
    });
}

// Delete task
function deleteTask(taskId) {
    if (!confirm('Are you sure you want to delete this task?')) {
        return;
    }

    fetch(`/api/tasks/${taskId}`, {
        method: 'DELETE',
        headers: {
            'Content-Type': 'application/json'
        },
        body: JSON.stringify({})
    })
    .then(response => response.json())
    .then(data => {
        if (data.success) {
            loadTasks();
            showSuccess('Task deleted successfully');
        } else {
            showError('Failed to delete task: ' + data.error);
        }
    })
    .catch(error => {
        showError('Error deleting task: ' + error);
    });
}

// Clear all filters
function clearFilters() {
    document.getElementById('filterProject').value = '';
    document.getElementById('filterPriority').value = '';
    localStorage.removeItem('tasksFilterSettings');
    loadTasks();
}

// Switch between different views
function switchView(viewMode) {
    currentViewMode = viewMode;

    // Update button states - remove active from all buttons
    const buttons = {
        all: document.getElementById('viewAllBtn'),
        selected: document.getElementById('viewSelectedBtn'),
        planned: document.getElementById('viewPlannedBtn'),
        in_progress: document.getElementById('viewInProgressBtn'),
        completed: document.getElementById('viewCompletedBtn'),
        on_hold: document.getElementById('viewOnHoldBtn'),
        cancelled: document.getElementById('viewCancelledBtn')
    };

    // Remove active class from all buttons
    Object.values(buttons).forEach(btn => {
        if (btn) btn.classList.remove('active');
    });

    // Add active class to the selected button
    if (buttons[viewMode]) {
        buttons[viewMode].classList.add('active');
    }

    // Reload tasks with the new view filter
    loadTasks();
}

// Toggle task selection status
function toggleTaskSelection(taskId, event) {
    // Prevent event from bubbling
    if (event) {
        event.stopPropagation();
    }

    fetch(`/api/tasks/${taskId}/toggle-selected`, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json'
        }
    })
    .then(response => response.json())
    .then(data => {
        if (data.success) {
            // Update the star icon
            const starIcon = document.getElementById(`star-icon-${taskId}`);
            if (starIcon) {
                if (data.selected) {
                    starIcon.className = 'bi bi-star-fill text-warning';
                } else {
                    starIcon.className = 'bi bi-star';
                }
            }

            // If we're in selected view and task was unselected, reload to remove it
            if (currentViewMode === 'selected' && !data.selected) {
                setTimeout(() => loadTasks(), 300);
            }
        } else {
            showError('Failed to update selection: ' + data.error);
        }
    })
    .catch(error => {
        showError('Error toggling selection: ' + error);
    });
}

// Clear all selected tasks
function clearAllSelected() {
    if (!confirm('Clear all selected tasks?')) {
        return;
    }

    // Fetch all selected tasks
    fetch('/api/tasks?selected=true')
        .then(response => response.json())
        .then(data => {
            if (data.success && data.tasks.length > 0) {
                // Unselect each task
                const promises = data.tasks.map(task =>
                    fetch(`/api/tasks/${task.id}/toggle-selected`, {
                        method: 'POST',
                        headers: {
                            'Content-Type': 'application/json'
                        }
                    })
                );

                Promise.all(promises)
                    .then(() => {
                        // Reload tasks after all are cleared
                        loadTasks();
                    })
                    .catch(error => {
                        showError('Error clearing selections: ' + error);
                    });
            } else if (data.tasks.length === 0) {
                alert('No tasks are currently selected.');
            }
        })
        .catch(error => {
            showError('Error fetching selected tasks: ' + error);
        });
}

// Quick edit badge functions
function quickEditStatus(taskId, currentStatus, event) {
    event.stopPropagation();

    const options = [
        { value: 'planned', label: 'Planned' },
        { value: 'in_progress', label: 'In Progress' },
        { value: 'completed', label: 'Completed' },
        { value: 'on_hold', label: 'On Hold' },
        { value: 'cancelled', label: 'Cancelled' }
    ];

    showQuickEditDropdown(event.target, options, currentStatus, (newValue) => {
        updateTaskField(taskId, 'status', newValue);
    });
}

function quickEditPriority(taskId, currentPriority, event) {
    event.stopPropagation();

    const options = [
        { value: 'low', label: 'Low' },
        { value: 'medium', label: 'Medium' },
        { value: 'high', label: 'High' },
        { value: 'critical', label: 'Critical' }
    ];

    showQuickEditDropdown(event.target, options, currentPriority, (newValue) => {
        updateTaskField(taskId, 'priority', newValue);
    });
}

function quickEditProject(taskId, currentProject, event) {
    event.stopPropagation();

    // Build options from projectsData
    const options = Object.keys(projectsData).map(code => ({
        value: code,
        label: projectsData[code].name
    }));

    showQuickEditDropdown(event.target, options, currentProject, (newValue) => {
        updateTaskField(taskId, 'project', newValue);
    });
}


function quickEditClient(taskId, currentClientId, event) {
    event.stopPropagation();

    const options = [
        { value: '', label: 'None' }
    ];

    clientsData.forEach(client => {
        if (client.active) {
            options.push({
                value: client.id.toString(),
                label: client.name
            });
        }
    });

    const currentValue = currentClientId ? currentClientId.toString() : '';

    showQuickEditDropdown(event.target, options, currentValue, (newValue) => {
        updateTaskField(taskId, 'client_id', newValue === '' ? null : parseInt(newValue));
    });
}

function showQuickEditDropdown(targetElement, options, currentValue, onSelect) {
    // Remove any existing dropdowns
    const existingDropdown = document.querySelector('.quick-edit-dropdown');
    if (existingDropdown) {
        existingDropdown.remove();
    }

    // Create dropdown
    const dropdown = document.createElement('select');
    dropdown.className = 'form-select form-select-sm quick-edit-dropdown';
    dropdown.style.position = 'absolute';
    dropdown.style.zIndex = '1000';
    dropdown.style.width = '150px';
    dropdown.style.fontSize = '0.8rem';

    // Add options
    options.forEach(opt => {
        const option = document.createElement('option');
        option.value = opt.value;
        option.textContent = opt.label;
        if (opt.value === currentValue) {
            option.selected = true;
        }
        dropdown.appendChild(option);
    });

    // Position dropdown near the badge
    const rect = targetElement.getBoundingClientRect();
    dropdown.style.left = rect.left + 'px';
    dropdown.style.top = (rect.bottom + 5) + 'px';

    // Handle selection
    dropdown.addEventListener('change', () => {
        const newValue = dropdown.value;
        if (newValue !== currentValue) {
            onSelect(newValue);
        }
        dropdown.remove();
    });

    // Handle click outside
    dropdown.addEventListener('blur', () => {
        setTimeout(() => dropdown.remove(), 200);
    });

    // Add to page and focus
    document.body.appendChild(dropdown);
    dropdown.focus();
}

function showQuickEditTextInput(targetElement, currentValue, placeholder, onSave) {
    // Remove any existing inputs/dropdowns
    const existingInput = document.querySelector('.quick-edit-text-input');
    if (existingInput) {
        existingInput.remove();
    }

    // Create text input
    const input = document.createElement('input');
    input.type = 'text';
    input.className = 'form-control form-control-sm quick-edit-text-input';
    input.value = currentValue || '';
    input.placeholder = placeholder;
    input.style.position = 'absolute';
    input.style.zIndex = '1000';
    input.style.width = '150px';
    input.style.fontSize = '0.8rem';

    // Position input near the badge
    const rect = targetElement.getBoundingClientRect();
    input.style.left = rect.left + 'px';
    input.style.top = (rect.bottom + 5) + 'px';

    // Handle Enter key to save
    input.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
            e.preventDefault();
            const newValue = input.value.trim();
            onSave(newValue);
            input.remove();
        } else if (e.key === 'Escape') {
            input.remove();
        }
    });

    // Handle blur to save
    input.addEventListener('blur', () => {
        setTimeout(() => {
            const newValue = input.value.trim();
            if (newValue !== currentValue) {
                onSave(newValue);
            }
            input.remove();
        }, 200);
    });

    // Add to page and focus
    document.body.appendChild(input);
    input.focus();
    input.select();
}

function updateTaskField(taskId, field, value, additionalFields = {}) {
    const data = { [field]: value, ...additionalFields };

    fetch(`/api/tasks/${taskId}`, {
        method: 'PUT',
        headers: {
            'Content-Type': 'application/json'
        },
        body: JSON.stringify(data)
    })
    .then(response => response.json())
    .then(data => {
        if (data.success) {
            // If we updated client_id and a client was selected, update time entries
            if (field === 'client_id' && value) {
                // Find the client name from clientsData
                const client = clientsData.find(c => c.id === value);
                if (client) {
                    fetch(`/api/tasks/${taskId}/time/update-client`, {
                        method: 'POST',
                        headers: {
                            'Content-Type': 'application/json'
                        },
                        body: JSON.stringify({ client_name: client.name })
                    })
                    .then(response => response.json())
                    .then(updateData => {
                        if (updateData.success && updateData.updated_count > 0) {
                            showSuccess(`Client updated. ${updateData.updated_count} time entries updated with client "${client.name}".`);
                        }
                        loadTasks();
                    })
                    .catch(error => {
                        console.error('Error updating time entries:', error);
                        loadTasks();
                    });
                } else {
                    loadTasks();
                }
            } else {
                // Reload tasks to reflect the change
                loadTasks();
            }
        } else {
            showError('Failed to update: ' + data.error);
        }
    })
    .catch(error => {
        showError('Error updating task: ' + error);
    });
}

// Utility functions
function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}

function formatDate(dateString) {
    const date = new Date(dateString);
    return date.toLocaleString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
    });
}

function showError(message) {
    alert('Error: ' + message);
}

function showSuccess(message) {
    // Simple success notification
    const toast = document.createElement('div');
    toast.className = 'position-fixed top-0 end-0 p-3';
    toast.style.zIndex = '9999';
    toast.innerHTML = `
        <div class="toast show" role="alert">
            <div class="toast-header bg-success text-white">
                <strong class="me-auto">Success</strong>
                <button type="button" class="btn-close btn-close-white" onclick="this.parentElement.parentElement.parentElement.remove()"></button>
            </div>
            <div class="toast-body">${message}</div>
        </div>
    `;
    document.body.appendChild(toast);

    setTimeout(() => {
        toast.remove();
    }, 3000);
}

// Quick Add Project Modal
function showQuickAddProject() {
    document.getElementById('quickProjectForm').reset();
    quickAddProjectModal.show();
}

function saveQuickProject() {
    const code = document.getElementById('quickProjectCode').value.trim();
    const name = document.getElementById('quickProjectName').value.trim();
    const description = document.getElementById('quickProjectDescription').value.trim();

    if (!code || !name) {
        showError('Code and name are required');
        return;
    }

    const projectData = {
        code: code.toUpperCase(),
        name: name,
        description: description
    };

    fetch('/api/projects', {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json'
        },
        body: JSON.stringify(projectData)
    })
    .then(response => response.json())
    .then(data => {
        if (data.success) {
            quickAddProjectModal.hide();
            loadProjects(); // Reload projects dropdown

            // Select the newly created project
            setTimeout(() => {
                document.getElementById('taskProject').value = code.toUpperCase();
            }, 200);

            showSuccess('Project created successfully');
        } else {
            showError('Failed to create project: ' + data.error);
        }
    })
    .catch(error => {
        showError('Error creating project: ' + error);
    });
}

// ===== TO-DO LIST (TASK STEPS) FUNCTIONS =====

let currentTaskIdForSteps = null;

function loadSteps(taskId) {
    currentTaskIdForSteps = taskId;
    fetch(`/api/tasks/${taskId}/steps`)
        .then(response => response.json())
        .then(data => {
            if (data.success) {
                displaySteps(data.steps);
            } else {
                showError('Failed to load to-dos: ' + data.error);
            }
        })
        .catch(error => {
            showError('Error loading to-dos: ' + error);
        });
}

function displaySteps(steps) {
    const container = document.getElementById('taskStepsList');

    if (!steps || steps.length === 0) {
        container.innerHTML = '<small class="text-muted">No to-dos yet. Click "Add To-Do" to create one.</small>';
        return;
    }

    container.innerHTML = steps.map(step => `
        <div class="d-flex align-items-start gap-2 mb-2 p-2 border rounded" id="step-${step.id}">
            <input type="checkbox"
                   class="form-check-input mt-1"
                   style="width: 20px; height: 20px; cursor: pointer;"
                   ${step.status === 'completed' ? 'checked' : ''}
                   onchange="toggleStepCompletion(${step.id}, this.checked)"
                   id="step-checkbox-${step.id}">
            <div class="flex-grow-1">
                <div class="${step.status === 'completed' ? 'text-decoration-line-through text-muted' : ''}" id="step-title-${step.id}">
                    ${escapeHtml(step.title)}
                </div>
                ${step.description ? `<small class="text-muted">${escapeHtml(step.description)}</small>` : ''}
            </div>
            <button type="button" class="btn btn-sm btn-link text-danger p-0" onclick="deleteStep(${step.id})" title="Delete to-do">
                <i class="bi bi-trash"></i>
            </button>
        </div>
    `).join('');
}

function showAddStepForm() {
    const form = document.getElementById('addStepForm');
    form.style.display = 'block';
    document.getElementById('newStepTitle').focus();
}

function cancelAddStep() {
    document.getElementById('addStepForm').style.display = 'none';
    document.getElementById('newStepTitle').value = '';
    document.getElementById('newStepDescription').value = '';
}

function saveNewStep() {
    const title = document.getElementById('newStepTitle').value.trim();
    const description = document.getElementById('newStepDescription').value.trim();

    if (!title) {
        showError('Please enter a to-do title');
        return;
    }

    if (!currentTaskIdForSteps) {
        showError('Please save the task first before adding to-dos');
        return;
    }

    const stepData = { title, description, status: 'pending' };

    fetch(`/api/tasks/${currentTaskIdForSteps}/steps`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(stepData)
    })
    .then(response => response.json())
    .then(data => {
        if (data.success) {
            document.getElementById('newStepTitle').value = '';
            document.getElementById('newStepDescription').value = '';
            // Keep form visible for quick successive additions
            loadSteps(currentTaskIdForSteps);
            showSuccess('To-do added successfully');
            // Refocus for quick successive additions
            document.getElementById('newStepTitle').focus();
        } else {
            showError('Failed to add to-do: ' + data.error);
        }
    })
    .catch(error => {
        showError('Error adding to-do: ' + error);
    });
}

function toggleStepCompletion(stepId, isChecked) {
    const newStatus = isChecked ? 'completed' : 'pending';

    fetch(`/api/steps/${stepId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: newStatus })
    })
    .then(response => response.json())
    .then(data => {
        if (data.success) {
            loadSteps(currentTaskIdForSteps);
        } else {
            // Revert checkbox on failure
            document.getElementById(`step-checkbox-${stepId}`).checked = !isChecked;
            showError('Failed to update to-do: ' + data.error);
        }
    })
    .catch(error => {
        // Revert checkbox on error
        document.getElementById(`step-checkbox-${stepId}`).checked = !isChecked;
        showError('Error updating to-do: ' + error);
    });
}

function deleteStep(stepId) {
    if (!confirm('Are you sure you want to delete this to-do?')) {
        return;
    }

    fetch(`/api/steps/${stepId}`, {
        method: 'DELETE'
    })
    .then(response => response.json())
    .then(data => {
        if (data.success) {
            loadSteps(currentTaskIdForSteps);
            showSuccess('To-do deleted successfully');
        } else {
            showError('Failed to delete to-do: ' + data.error);
        }
    })
    .catch(error => {
        showError('Error deleting to-do: ' + error);
    });
}

// ===== TIME TRACKING FUNCTIONS =====

let currentTaskIdForTime = null;

function loadTimeEntries(taskId) {
    currentTaskIdForTime = taskId;
    fetch(`/api/tasks/${taskId}/time`)
        .then(response => response.json())
        .then(data => {
            if (data.success) {
                displayTimeEntries(data.entries, data.total_hours, data.billable_hours);
            } else {
                showError('Failed to load time entries: ' + data.error);
            }
        })
        .catch(error => {
            showError('Error loading time entries: ' + error);
        });
}

function displayTimeEntries(entries, totalHours, billableHours) {
    const container = document.getElementById('timeEntriesList');
    const summary = document.getElementById('timeSummary');

    // Update summary
    if (entries.length > 0) {
        summary.style.display = 'block';
        document.getElementById('totalHours').textContent = totalHours.toFixed(2);
        document.getElementById('billableHours').textContent = billableHours.toFixed(2);
    } else {
        summary.style.display = 'none';
    }

    // Display entries
    if (entries.length === 0) {
        container.innerHTML = '<small class="text-muted">No time entries yet</small>';
        return;
    }

    container.innerHTML = entries.map(entry => createTimeEntryHtml(entry)).join('');
}

function createTimeEntryHtml(entry) {
    const date = new Date(entry.date);
    const dateStr = date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
    const billableClass = entry.billable ? 'text-success' : 'text-muted';
    const billableIcon = entry.billable ? 'cash-coin' : 'dash-circle';
    const billableText = entry.billable ? 'Billable' : 'Non-billable';

    return `
        <div id="time-entry-${entry.id}" class="d-flex align-items-center justify-content-between mb-2 p-2 border rounded" style="font-size: 0.85rem;">
            <div class="flex-grow-1">
                <div class="d-flex align-items-center gap-2">
                    <i class="bi bi-${billableIcon} ${billableClass}"></i>
                    <strong>${entry.hours}h</strong>
                    <span class="text-muted">${dateStr}</span>
                    <span class="badge ${entry.billable ? 'bg-success' : 'bg-secondary'}">${billableText}</span>
                </div>
                ${entry.notes ? `<small class="text-muted ms-4">${escapeHtml(entry.notes)}</small>` : ''}
            </div>
            <div class="d-flex gap-1">
                <button type="button" class="btn btn-outline-primary btn-sm" onclick="editTimeEntry(${entry.id}, ${entry.hours}, '${entry.date}', ${entry.billable}, '${escapeHtml(entry.notes || '')}')">
                    <i class="bi bi-pencil"></i>
                </button>
                <button type="button" class="btn btn-outline-danger btn-sm" onclick="deleteTimeEntry(${entry.id})">
                    <i class="bi bi-trash"></i>
                </button>
            </div>
        </div>
    `;
}

function showAddTimeForm() {
    const form = document.getElementById('addTimeForm');
    form.style.display = 'block';

    // Set default date to today
    const today = new Date().toISOString().split('T')[0];
    document.getElementById('newTimeDate').value = today;

    document.getElementById('newTimeHours').focus();
}

function cancelAddTime() {
    document.getElementById('addTimeForm').style.display = 'none';
    document.getElementById('newTimeHours').value = '';
    document.getElementById('newTimeDate').value = '';
    document.getElementById('newTimeBillable').checked = true;
    document.getElementById('newTimeNotes').value = '';
}

function saveNewTimeEntry() {
    const hours = parseFloat(document.getElementById('newTimeHours').value);
    const date = document.getElementById('newTimeDate').value;
    const billable = document.getElementById('newTimeBillable').checked;
    const notes = document.getElementById('newTimeNotes').value.trim();

    if (!hours || hours <= 0) {
        showError('Please enter valid hours (greater than 0)');
        return;
    }

    if (!date) {
        showError('Please select a date');
        return;
    }

    if (!currentTaskIdForTime) {
        showError('Please save the task first before adding time');
        return;
    }

    const timeData = { hours, date, billable, notes };

    fetch(`/api/tasks/${currentTaskIdForTime}/time`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(timeData)
    })
    .then(response => response.json())
    .then(data => {
        if (data.success) {
            document.getElementById('newTimeHours').value = '';
            document.getElementById('newTimeNotes').value = '';
            // Keep form visible and date/billable settings
            loadTimeEntries(currentTaskIdForTime);
            showSuccess('Time entry added successfully');
            // Refocus for quick successive additions
            document.getElementById('newTimeHours').focus();
        } else {
            showError('Failed to add time entry: ' + data.error);
        }
    })
    .catch(error => {
        showError('Error adding time entry: ' + error);
    });
}

function deleteTimeEntry(entryId) {
    if (!confirm('Are you sure you want to delete this time entry?')) {
        return;
    }

    fetch(`/api/time/${entryId}`, {
        method: 'DELETE'
    })
    .then(response => response.json())
    .then(data => {
        if (data.success) {
            loadTimeEntries(currentTaskIdForTime);
            showSuccess('Time entry deleted successfully');
        } else {
            showError('Failed to delete time entry: ' + data.error);
        }
    })
    .catch(error => {
        showError('Error deleting time entry: ' + error);
    });
}

function editTimeEntry(entryId, hours, date, billable, notes) {
    const entryDiv = document.getElementById(`time-entry-${entryId}`);
    if (!entryDiv) return;

    // Create inline edit form
    const dateObj = new Date(date);
    const dateStr = dateObj.toISOString().split('T')[0];

    const stepSize = (1 / TIME_ROUNDING_FACTOR).toFixed(2); // e.g., 0.25 for quarter-hour

    entryDiv.innerHTML = `
        <div class="flex-grow-1">
            <div class="row g-2">
                <div class="col-3">
                    <input type="number" class="form-control form-control-sm" id="edit-hours-${entryId}" value="${hours}" step="${stepSize}" min="0.01">
                </div>
                <div class="col-4">
                    <input type="date" class="form-control form-control-sm" id="edit-date-${entryId}" value="${dateStr}">
                </div>
                <div class="col-5">
                    <select class="form-select form-select-sm" id="edit-billable-${entryId}">
                        <option value="true" ${billable ? 'selected' : ''}>Billable</option>
                        <option value="false" ${!billable ? 'selected' : ''}>Non-billable</option>
                    </select>
                </div>
                <div class="col-12">
                    <input type="text" class="form-control form-control-sm" id="edit-notes-${entryId}" value="${notes}" placeholder="Notes">
                </div>
            </div>
        </div>
        <div class="d-flex gap-1">
            <button type="button" class="btn btn-success btn-sm" onclick="saveTimeEntryEdit(${entryId})">
                <i class="bi bi-check-lg"></i>
            </button>
            <button type="button" class="btn btn-secondary btn-sm" onclick="loadTimeEntries(${currentTaskIdForTime})">
                <i class="bi bi-x-lg"></i>
            </button>
        </div>
    `;
}

function saveTimeEntryEdit(entryId) {
    const hours = parseFloat(document.getElementById(`edit-hours-${entryId}`).value);
    const date = document.getElementById(`edit-date-${entryId}`).value;
    const billable = document.getElementById(`edit-billable-${entryId}`).value === 'true';
    const notes = document.getElementById(`edit-notes-${entryId}`).value.trim();

    if (!hours || hours <= 0) {
        showError('Please enter valid hours (greater than 0)');
        return;
    }

    if (!date) {
        showError('Please select a date');
        return;
    }

    const timeData = { hours, date, billable, notes };

    fetch(`/api/time/${entryId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(timeData)
    })
    .then(response => response.json())
    .then(data => {
        if (data.success) {
            loadTimeEntries(currentTaskIdForTime);
            showSuccess('Time entry updated successfully');
        } else {
            showError('Failed to update time entry: ' + data.error);
        }
    })
    .catch(error => {
        showError('Error updating time entry: ' + error);
    });
}

function updateTimeDisplay(taskId, totalHours, billableHours) {
    const displayEl = document.getElementById(`task-time-display-${taskId}`);
    if (displayEl) {
        displayEl.innerHTML = ` | <i class="bi bi-clock-history"></i> Time: <strong>${totalHours.toFixed(2)}h</strong> (${billableHours.toFixed(2)}h billable)`;
    }
}

// ===== TIMER FUNCTIONALITY =====

let activeTimers = {};
let timerInterval = null;
let autoSaveInterval = null;
let timerHistory = []; // Track all timer start/stop events for accurate time distribution
let activityLogAlwaysVisible = true; // Setting to keep activity log visible even when no timers active

// Multi-timer configuration
const MAX_CONCURRENT_TIMERS = 3; // Maximum number of timers that can run simultaneously

// Time rounding configuration
// Change TIME_ROUNDING_FACTOR to adjust time granularity across the entire app
// Examples: 4 = quarter-hour (15 min), 2 = half-hour (30 min), 6 = tenth-hour (10 min)
const TIME_ROUNDING_FACTOR = 4; // Quarter-hour rounding (1/4 hour = 15 minutes)
const ROUNDING_INTERVAL_MINUTES = 60 / TIME_ROUNDING_FACTOR; // 15 minutes for quarter-hour
// Auto-save interval: save every 1 minute to minimize data loss
const AUTO_SAVE_INTERVAL = 60 * 1000; // 1 minute in milliseconds

// Load activity log visibility setting from server
function loadActivityLogSetting() {
    fetch('/api/config')
        .then(response => response.json())
        .then(data => {
            if (data.success && data.config.activity_log_always_visible !== undefined) {
                activityLogAlwaysVisible = data.config.activity_log_always_visible === 'true';
                console.log('[Settings] Activity log always visible:', activityLogAlwaysVisible);
                // Apply the setting immediately
                updateActivityNoteCard();
            }
        })
        .catch(error => {
            console.warn('Error loading activity log setting:', error);
        });
}

// Helper function to add work note to activity log
function addWorkNote(taskId, noteText) {
    // Get task title from DOM
    const taskCard = document.querySelector(`[data-task-id="${taskId}"]`);
    let taskTitle = 'Unknown Task';

    if (taskCard) {
        const titleElement = taskCard.querySelector('.task-title');
        if (titleElement) {
            taskTitle = titleElement.textContent.trim();
        }
    }

    // Prepend task title to note
    const fullNote = `[${taskTitle}] ${noteText}`;

    fetch('/api/work-notes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            task_id: taskId,
            note: fullNote
        })
    })
    .then(response => response.json())
    .then(data => {
        if (data.success) {
            console.log(`[Activity Log] Note saved: ${fullNote}`);
            // Small delay to ensure database commit completes
            setTimeout(() => {
                console.log('[Activity Log] Refreshing display...');
                // Get any active timer or use null
                const activeTaskIds = Object.keys(activeTimers);
                const refreshTaskId = activeTaskIds.length > 0 ? parseInt(activeTaskIds[0]) : null;
                loadRecentNotes(refreshTaskId);
            }, 100);
        } else {
            console.warn('Failed to log activity note:', data.error);
        }
    })
    .catch(error => {
        console.warn('Error logging activity note:', error);
    });
}

// Load active timers from localStorage on page load
function loadActiveTimers() {
    const saved = localStorage.getItem('activeTimers');
    const savedHistory = localStorage.getItem('timerHistory');

    if (saved) {
        activeTimers = JSON.parse(saved);
        // Restore timer UI for all active timers
        Object.keys(activeTimers).forEach(taskId => {
            restoreTimerUI(parseInt(taskId));
        });
        startTimerUpdates();
        startAutoSave();
        updateActivityNoteCard();
    }

    if (savedHistory) {
        timerHistory = JSON.parse(savedHistory);
        console.log('[Multi-Timer] Loaded timer history:', timerHistory.length, 'events');
    }
}

function saveActiveTimers() {
    localStorage.setItem('activeTimers', JSON.stringify(activeTimers));
    localStorage.setItem('timerHistory', JSON.stringify(timerHistory));
}

// ===== MULTI-TIMER TIME DISTRIBUTION =====

/**
 * Add an event to timer history (start or stop)
 */
function addTimerHistoryEvent(event, taskId) {
    const now = Date.now();
    const activeTimerIds = Object.keys(activeTimers).map(id => parseInt(id));

    timerHistory.push({
        timestamp: now,
        activeTimerIds: activeTimerIds,
        event: event, // 'start' or 'stop'
        affectedTaskId: taskId
    });

    console.log(`[Multi-Timer] ${event.toUpperCase()} event for task ${taskId}. Active timers: ${activeTimerIds.length}`);
    saveActiveTimers(); // Save history to localStorage
}

/**
 * Calculate distributed time for a specific timer
 * Time is split evenly among all active timers during each time segment
 */
function calculateDistributedTime(taskId, fromTime, toTime) {
    if (timerHistory.length === 0) {
        // No history - simple calculation (backward compatibility)
        const elapsed = toTime - fromTime;
        return elapsed / (1000 * 60 * 60); // Convert to hours
    }

    // Build time segments from history
    const segments = [];
    let currentSegmentStart = fromTime;

    // Add all history events that fall within our time range
    const relevantEvents = timerHistory.filter(event =>
        event.timestamp >= fromTime && event.timestamp <= toTime
    );

    // Process each event to create segments
    for (const event of relevantEvents) {
        if (event.timestamp > currentSegmentStart) {
            // Get active timer count for this segment
            const activeCount = getActiveTimerCountAt(currentSegmentStart);
            if (activeCount > 0) {
                segments.push({
                    start: currentSegmentStart,
                    end: event.timestamp,
                    activeCount: activeCount,
                    wasTimerActive: wasTimerActiveAt(taskId, currentSegmentStart)
                });
            }
            currentSegmentStart = event.timestamp;
        }
    }

    // Add final segment from last event to toTime
    const finalActiveCount = getActiveTimerCountAt(currentSegmentStart);
    if (finalActiveCount > 0 && currentSegmentStart < toTime) {
        segments.push({
            start: currentSegmentStart,
            end: toTime,
            activeCount: finalActiveCount,
            wasTimerActive: wasTimerActiveAt(taskId, currentSegmentStart)
        });
    }

    // Calculate total distributed time
    let totalHours = 0;
    for (const segment of segments) {
        if (segment.wasTimerActive) {
            const segmentDuration = segment.end - segment.start; // milliseconds
            const segmentHours = segmentDuration / (1000 * 60 * 60);
            const distributedHours = segmentHours / segment.activeCount; // Split evenly
            totalHours += distributedHours;

            console.log(`[Multi-Timer] Segment: ${new Date(segment.start).toLocaleTimeString()} - ${new Date(segment.end).toLocaleTimeString()}, Duration: ${segmentHours.toFixed(2)}h, Split ${segment.activeCount} ways, Task gets: ${distributedHours.toFixed(2)}h`);
        }
    }

    console.log(`[Multi-Timer] Total distributed time for task ${taskId}: ${totalHours.toFixed(2)}h`);
    return totalHours;
}

/**
 * Get number of active timers at a specific timestamp
 */
function getActiveTimerCountAt(timestamp) {
    // Find the most recent history event before or at this timestamp
    let activeIds = [];

    for (const event of timerHistory) {
        if (event.timestamp <= timestamp) {
            activeIds = event.activeTimerIds;
        } else {
            break;
        }
    }

    return activeIds.length;
}

/**
 * Check if a specific timer was active at a given timestamp
 */
function wasTimerActiveAt(taskId, timestamp) {
    // Find the most recent history event before or at this timestamp
    for (let i = timerHistory.length - 1; i >= 0; i--) {
        const event = timerHistory[i];
        if (event.timestamp <= timestamp) {
            return event.activeTimerIds.includes(taskId);
        }
    }

    // If no history, check if timer is currently active
    return activeTimers[taskId] !== undefined;
}

/**
 * Get current split ratio as a percentage
 */
function getCurrentSplitRatio() {
    const activeCount = Object.keys(activeTimers).length;
    if (activeCount === 0) return 0;
    return Math.round(100 / activeCount);
}

// ===== END MULTI-TIMER TIME DISTRIBUTION =====

function startTimer(taskId, billable) {
    // Check if task has a client assigned
    const taskCard = document.querySelector(`[data-task-id="${taskId}"]`);
    const clientId = taskCard ? taskCard.dataset.clientId : null;

    if (!clientId) {
        alert('Please select a client for this task before starting the timer.\n\nClick on "Add Client" badge or edit the task to assign a client.');
        return;
    }

    const today = new Date().toISOString().split('T')[0];

    // Get task title from the card
    let taskTitle = 'Active Task';
    if (taskCard) {
        const titleElement = taskCard.querySelector('.task-title');
        if (titleElement) {
            taskTitle = titleElement.textContent.trim();
            console.log('[startTimer] Extracted task title:', taskTitle);
        } else {
            console.warn('[startTimer] No .task-title element found in task card');
        }
    } else {
        console.warn('[startTimer] Task card not found for taskId:', taskId);
    }

    // First, check if there's already a time entry for today with matching billable status
    fetch(`/api/tasks/${taskId}/time`)
        .then(response => response.json())
        .then(data => {
            if (!data.success) {
                throw new Error(data.error || 'Failed to fetch time entries');
            }

            // Look for an existing entry for today with matching billable status
            const existingEntry = data.entries.find(entry =>
                entry.date === today && entry.billable === billable
            );

            if (existingEntry) {
                // Use existing entry - accumulate to it
                activeTimers[taskId] = {
                    startTime: Date.now(),
                    taskId: taskId,
                    taskTitle: taskTitle,
                    billable: billable,
                    timeEntryId: existingEntry.id,
                    initialHours: existingEntry.hours, // Track existing hours
                    lastSaveTime: Date.now()
                };
                addTimerHistoryEvent('start', taskId); // Track in history
                saveActiveTimers();
                startTimerUI(taskId, billable);

                const splitRatio = getCurrentSplitRatio();
                const activeCount = Object.keys(activeTimers).length;
                const message = activeCount > 1
                    ? `Timer started (${billable ? 'Billable' : 'Non-billable'}) - split ${activeCount} ways (${splitRatio}% each)`
                    : `Timer started (${billable ? 'Billable' : 'Non-billable'})`;
                showSuccess(message);
            } else {
                // Create new time entry
                const timeData = {
                    hours: 0.01,
                    date: today,
                    billable: billable,
                    notes: 'Timer in progress...'
                };

                return fetch(`/api/tasks/${taskId}/time`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(timeData)
                })
                .then(response => response.json())
                .then(data => {
                    if (data.success) {
                        activeTimers[taskId] = {
                            startTime: Date.now(),
                            taskId: taskId,
                            taskTitle: taskTitle,
                            billable: billable,
                            timeEntryId: data.time_entry_id,
                            initialHours: 0, // New entry starts at 0
                            lastSaveTime: Date.now()
                        };
                        addTimerHistoryEvent('start', taskId); // Track in history
                        saveActiveTimers();
                        startTimerUI(taskId, billable);

                        const splitRatio = getCurrentSplitRatio();
                        const activeCount = Object.keys(activeTimers).length;
                        const message = activeCount > 1
                            ? `Timer started (${billable ? 'Billable' : 'Non-billable'}) - split ${activeCount} ways (${splitRatio}% each)`
                            : `Timer started (${billable ? 'Billable' : 'Non-billable'})`;
                        showSuccess(message);

                        // Log to activity log
                        const logMessage = activeCount > 1
                            ? `Started ${billable ? 'billable' : 'non-billable'} timer (split ${activeCount} ways)`
                            : `Started ${billable ? 'billable' : 'non-billable'} timer`;
                        addWorkNote(taskId, logMessage);
                    } else {
                        showError('Failed to create time entry: ' + data.error);
                    }
                });
            }
        })
        .catch(error => {
            showError('Error starting timer: ' + error);
        });
}

function startTimerUI(taskId, billable) {
    // Update UI
    const startButtons = document.getElementById(`timer-start-buttons-${taskId}`);
    const stopBtn = document.getElementById(`timer-stop-${taskId}`);
    const display = document.getElementById(`timer-display-${taskId}`);
    const badge = document.getElementById(`timer-billable-badge-${taskId}`);
    const card = document.querySelector(`[data-task-id="${taskId}"]`);

    if (startButtons) startButtons.style.display = 'none';
    if (stopBtn) stopBtn.style.display = 'block';
    if (display) display.style.display = 'block';
    if (card) card.classList.add('timer-active');

    // Show billable badge
    if (badge) {
        badge.className = billable ? 'badge bg-success ms-2' : 'badge bg-secondary ms-2';
        badge.textContent = billable ? 'Billable' : 'Non-billable';
    }

    // Start updating all timers if not already running
    startTimerUpdates();

    // Start auto-save if not already running
    startAutoSave();

    // Update activity note card
    updateActivityNoteCard();
}

function stopTimer(taskId) {
    if (!activeTimers[taskId]) return;

    const timerData = activeTimers[taskId];

    // Calculate distributed time (split among all active timers)
    const elapsedHours = calculateDistributedTime(parseInt(taskId), timerData.startTime, Date.now());

    // Add elapsed time to initial hours (if accumulating to existing entry)
    const initialHours = timerData.initialHours || 0;
    const totalHours = parseFloat((initialHours + elapsedHours).toFixed(2));
    const billableText = timerData.billable ? 'billable' : 'non-billable';

    // Check if this is an old timer without timeEntryId
    if (!timerData.timeEntryId) {
        // If time is too short, don't create an entry at all
        if (totalHours < 0.01) {
            // Log to activity log (silent, no success message)
            addWorkNote(taskId, 'Stopped timer - duration too short, no time logged');
            loadTasks();
        } else {
            // Old timer - create a new entry (legacy behavior)
            const today = new Date().toISOString().split('T')[0];
            const timeData = {
                hours: totalHours,
                date: today,
                billable: timerData.billable,
                notes: 'Auto-logged from timer'
            };

            fetch(`/api/tasks/${taskId}/time`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(timeData)
            })
            .then(response => response.json())
            .then(data => {
                if (data.success) {
                    const activeCount = Object.keys(activeTimers).length;
                    const splitInfo = activeCount > 1 ? ` (split ${activeCount} ways during session)` : '';

                    // Only show success message if time is significant (> 0.01 hours = ~36 seconds)
                    if (totalHours > 0.01) {
                        showSuccess(`Timer stopped. Logged ${totalHours} hours (${billableText})${splitInfo}`);
                    }

                    // Log to activity log
                    const logMessage = activeCount > 1
                        ? `Stopped timer - logged ${totalHours}h ${billableText} (split ${activeCount} ways)`
                        : `Stopped timer - logged ${totalHours}h ${billableText}`;
                    addWorkNote(taskId, logMessage);

                    loadTasks();
                } else {
                    // Suppress error if it's about hours being too short
                    if (!data.error.includes('greater than 0')) {
                        showError('Failed to log time: ' + data.error);
                    }
                }
            })
            .catch(error => {
                showError('Error logging time: ' + error);
            });
        }
    } else {
        // If time is too short (< 0.01 hours), delete the entry instead of updating
        if (totalHours < 0.01) {
            fetch(`/api/time/${timerData.timeEntryId}`, {
                method: 'DELETE'
            })
            .then(response => response.json())
            .then(data => {
                if (data.success) {
                    // Log to activity log (silent, no success message)
                    addWorkNote(taskId, 'Stopped timer - duration too short, no time logged');
                    loadTasks();
                } else {
                    console.warn('Failed to delete short time entry:', data.error);
                    loadTasks();
                }
            })
            .catch(error => {
                console.warn('Error deleting short time entry:', error);
                loadTasks();
            });
        } else {
            // Update the existing entry with total hours
            const timeData = {
                hours: totalHours,
                notes: '' // Clear the "Timer in progress..." note
            };

            fetch(`/api/time/${timerData.timeEntryId}`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(timeData)
            })
            .then(response => response.json())
            .then(data => {
                if (data.success) {
                    const activeCount = Object.keys(activeTimers).length; // Count before we removed this timer
                    const splitInfo = activeCount > 1 ? ` (split ${activeCount} ways during session)` : '';

                    // Only show success message if time is significant (> 0.01 hours = ~36 seconds)
                    if (totalHours > 0.01) {
                        const message = initialHours > 0
                            ? `Timer stopped. Total: ${totalHours} hours (${elapsedHours.toFixed(2)}h this session${splitInfo} + ${initialHours}h previous)`
                            : `Timer stopped. Logged ${totalHours} hours (${billableText})${splitInfo}`;
                        showSuccess(message);
                    }

                    // Log to activity log
                    const logMessage = activeCount > 1
                        ? `Stopped timer - logged ${totalHours}h ${billableText} (split ${activeCount} ways)`
                        : `Stopped timer - logged ${totalHours}h ${billableText}`;
                    addWorkNote(taskId, logMessage);

                    loadTasks();
                } else {
                    // Suppress error if it's about hours being too short
                    if (!data.error.includes('greater than 0')) {
                        showError('Failed to update time entry: ' + data.error);
                    }
                }
            })
            .catch(error => {
                showError('Error stopping timer: ' + error);
            });
        }
    }

    // Record stop event in timer history BEFORE removing from activeTimers
    addTimerHistoryEvent('stop', taskId);

    // Remove from active timers
    delete activeTimers[taskId];
    saveActiveTimers();

    // Update UI
    const startButtons = document.getElementById(`timer-start-buttons-${taskId}`);
    const stopBtn = document.getElementById(`timer-stop-${taskId}`);
    const display = document.getElementById(`timer-display-${taskId}`);
    const card = document.querySelector(`[data-task-id="${taskId}"]`);

    if (startButtons) startButtons.style.display = 'flex';
    if (stopBtn) stopBtn.style.display = 'none';
    if (display) display.style.display = 'none';
    if (card) card.classList.remove('timer-active');

    // Stop intervals if no more active timers
    if (Object.keys(activeTimers).length === 0) {
        if (timerInterval) {
            clearInterval(timerInterval);
            timerInterval = null;
        }
        if (autoSaveInterval) {
            clearInterval(autoSaveInterval);
            autoSaveInterval = null;
        }
    }

    // Update activity note card
    updateActivityNoteCard();
}

function restoreTimerUI(taskId) {
    const startButtons = document.getElementById(`timer-start-buttons-${taskId}`);
    const stopBtn = document.getElementById(`timer-stop-${taskId}`);
    const display = document.getElementById(`timer-display-${taskId}`);
    const badge = document.getElementById(`timer-billable-badge-${taskId}`);
    const card = document.querySelector(`[data-task-id="${taskId}"]`);
    const billable = activeTimers[taskId] ? activeTimers[taskId].billable : true;

    if (startButtons) startButtons.style.display = 'none';
    if (stopBtn) stopBtn.style.display = 'block';
    if (display) display.style.display = 'block';
    if (card) card.classList.add('timer-active');

    // Restore billable badge
    if (badge) {
        badge.className = billable ? 'badge bg-success ms-2' : 'badge bg-secondary ms-2';
        badge.textContent = billable ? 'Billable' : 'Non-billable';
    }
}

function startTimerUpdates() {
    if (timerInterval) return; // Already running

    timerInterval = setInterval(() => {
        Object.keys(activeTimers).forEach(taskId => {
            updateTimerDisplay(parseInt(taskId));
        });
    }, 1000);
}

function updateTimerDisplay(taskId) {
    if (!activeTimers[taskId]) return;

    const elapsed = Date.now() - activeTimers[taskId].startTime;
    const hours = Math.floor(elapsed / (1000 * 60 * 60));
    const minutes = Math.floor((elapsed % (1000 * 60 * 60)) / (1000 * 60));
    const seconds = Math.floor((elapsed % (1000 * 60)) / 1000);

    const timeStr = `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;

    const elapsedEl = document.getElementById(`timer-elapsed-${taskId}`);
    if (elapsedEl) {
        elapsedEl.textContent = timeStr;
    }
}

function startAutoSave() {
    if (autoSaveInterval) return; // Already running

    autoSaveInterval = setInterval(() => {
        autoSaveTimers();
    }, AUTO_SAVE_INTERVAL);
}

function autoSaveTimers() {
    Object.keys(activeTimers).forEach(taskId => {
        const timerData = activeTimers[taskId];

        // Skip if this timer doesn't have a timeEntryId (old timer from before code update)
        if (!timerData.timeEntryId) {
            console.warn(`Timer for task ${taskId} has no timeEntryId - skipping auto-save. Please stop and restart this timer.`);
            return;
        }

        // Calculate distributed time (split among all active timers)
        const elapsedHours = calculateDistributedTime(parseInt(taskId), timerData.startTime, Date.now());

        // Add elapsed time to initial hours (if accumulating to existing entry)
        const initialHours = timerData.initialHours || 0;
        const totalHours = parseFloat((initialHours + elapsedHours).toFixed(2));

        // Update the time entry
        const timeData = {
            hours: totalHours,
            notes: 'Timer in progress...'
        };

        fetch(`/api/time/${timerData.timeEntryId}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(timeData)
        })
        .then(response => response.json())
        .then(data => {
            if (data.success) {
                console.log(`Auto-saved timer for task ${taskId}: ${totalHours} hours (${elapsedHours}h elapsed + ${initialHours}h initial)`);
                // Update last save time
                activeTimers[taskId].lastSaveTime = Date.now();
                saveActiveTimers();
            } else {
                console.error(`Failed to auto-save timer for task ${taskId}:`, data.error);
            }
        })
        .catch(error => {
            console.error(`Error auto-saving timer for task ${taskId}:`, error);
        });
    });
}

// Update activity note card visibility
function updateActivityNoteCard() {
    const activeTaskIds = Object.keys(activeTimers);
    const card = document.getElementById('activityNoteCard');
    const titleEl = document.getElementById('activeTaskTitle');
    const tasksSection = document.getElementById('tasksSection');

    if (!card || !titleEl || !tasksSection) return; // Elements not loaded yet

    if (activeTaskIds.length > 0) {
        const taskId = activeTaskIds[0]; // Get the first (and should be only) active timer

        // Get task name from the timer data or from the card
        const taskCard = document.querySelector(`[data-task-id="${taskId}"]`);
        let taskTitle = activeTimers[taskId].taskTitle || 'Active Task';
        console.log('[updateActivityNoteCard] Initial taskTitle from activeTimers:', taskTitle);

        if (taskCard) {
            const titleElement = taskCard.querySelector('.task-title');
            if (titleElement) {
                taskTitle = titleElement.textContent.trim();
                console.log('[updateActivityNoteCard] Updated taskTitle from card:', taskTitle);
                // Store it in activeTimers for future use
                activeTimers[taskId].taskTitle = taskTitle;
                saveActiveTimers();
            } else {
                console.warn('[updateActivityNoteCard] No .task-title found in task card');
            }
        } else {
            console.warn('[updateActivityNoteCard] Task card not found for taskId:', taskId);
        }

        console.log('[updateActivityNoteCard] Final taskTitle to display:', taskTitle);
        titleEl.textContent = taskTitle;
        card.style.display = 'block';
        tasksSection.className = 'col-md-9';

        // Load recent notes for this task
        loadRecentNotes(taskId);
    } else {
        // No active timers - check if activity log should stay visible
        if (activityLogAlwaysVisible) {
            titleEl.textContent = 'No Active Timer';
            card.style.display = 'block';
            tasksSection.className = 'col-md-9';
            // Load all recent notes (not tied to a specific task)
            loadRecentNotes(null);
        } else {
            card.style.display = 'none';
            tasksSection.className = 'col-md-12';
        }
    }
}

// Load recent notes for the active task
function loadRecentNotes(taskId) {
    // Get today's date from server in user's configured timezone
    fetch('/api/current-datetime')
        .then(response => response.json())
        .then(dateData => {
            const today = dateData.success ? dateData.date : new Date().toISOString().split('T')[0];
            console.log('[Activity Log] Fetching notes for date:', today);
            return fetch(`/api/work-notes/daily?date=${today}`);
        })
        .then(response => response.json())
        .then(data => {
            console.log('[Activity Log] API response:', data);
            if (data.success) {
                console.log('[Activity Log] Summary object:', data.summary);
                displayRecentNotes(taskId, data.summary);
            } else {
                console.error('[Activity Log] API returned error:', data.error);
            }
        })
        .catch(error => {
            console.error('Error loading recent notes:', error);
        });
}

// Display recent notes in the activity log panel
function displayRecentNotes(taskId, summary) {
    const container = document.getElementById('recentNotes');
    if (!container) return;

    console.log('[Activity Log] displayRecentNotes called with summary:', summary);

    let allNotes = [];

    // Collect ALL notes from ALL tasks (not just the active task)
    for (const clientName in summary) {
        console.log('[Activity Log] Processing client:', clientName);
        const client = summary[clientName];
        console.log('[Activity Log] Client data:', client);

        if (client.tasks) {
            console.log('[Activity Log] Client has tasks:', Object.keys(client.tasks));
            for (const tid in client.tasks) {
                const task = client.tasks[tid];
                console.log('[Activity Log] Task', tid, 'has notes:', task.notes);
                const taskNotes = task.notes || [];
                console.log('[Activity Log] Adding', taskNotes.length, 'notes from task', tid);
                allNotes = allNotes.concat(taskNotes);
            }
        } else {
            console.log('[Activity Log] Client has no tasks property');
        }
    }

    console.log('[Activity Log] Total notes collected:', allNotes.length);
    console.log('[Activity Log] All notes array:', allNotes);

    if (allNotes.length === 0) {
        container.innerHTML = '<div class="text-muted small text-center py-3"><i class="bi bi-clock-history"></i><br>No activity logged yet today</div>';
        return;
    }

    // Sort by note_id (newest first) - note_id is auto-incrementing primary key
    allNotes.sort((a, b) => b.note_id - a.note_id);

    // Display notes newest first
    const notesHtml = allNotes.map(note => {
        console.log('[Activity Log] Formatting note:', note);
        return `
        <div class="mb-2 pb-2 border-bottom">
            <div class="text-muted small">${note.time}</div>
            <div>${escapeHtml(note.note)}</div>
        </div>
    `;
    }).join('');

    console.log('[Activity Log] Generated HTML length:', notesHtml.length);
    console.log('[Activity Log] Setting innerHTML on container:', container);
    container.innerHTML = notesHtml;
    console.log('[Activity Log] Container innerHTML after set:', container.innerHTML.substring(0, 200));
    console.log('[Activity Log] Display updated with', allNotes.length, 'notes');
}

// Log activity note
function logActivity() {
    const activeTaskIds = Object.keys(activeTimers);

    if (activeTaskIds.length === 0) {
        showError('No timer is currently running');
        return;
    }

    const taskId = parseInt(activeTaskIds[0]);
    const noteText = document.getElementById('activityNote').value.trim();

    if (!noteText) {
        showError('Please enter a note');
        return;
    }

    fetch('/api/work-notes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            task_id: taskId,
            note: noteText
        })
    })
    .then(response => response.json())
    .then(data => {
        if (data.success) {
            showSuccess('Activity logged successfully');
            document.getElementById('activityNote').value = ''; // Clear the textarea
            // Reload recent notes to show the new note
            loadRecentNotes(taskId);
        } else {
            showError('Failed to log activity: ' + data.error);
        }
    })
    .catch(error => {
        showError('Error logging activity: ' + error);
    });
}

// Save filter settings to localStorage
function saveFilterSettings() {
    const settings = {
        project: document.getElementById('filterProject').value,
        priority: document.getElementById('filterPriority').value,
        viewMode: currentViewMode
    };

    localStorage.setItem('tasksFilterSettings', JSON.stringify(settings));
}

// Restore filter settings from localStorage
function restoreFilterSettings() {
    const savedSettings = localStorage.getItem('tasksFilterSettings');

    if (savedSettings) {
        try {
            const settings = JSON.parse(savedSettings);

            // Restore filter dropdowns
            if (settings.project) {
                const projectSelect = document.getElementById('filterProject');
                if (projectSelect) projectSelect.value = settings.project;
            }

            if (settings.priority) {
                const prioritySelect = document.getElementById('filterPriority');
                if (prioritySelect) prioritySelect.value = settings.priority;
            }

            // Restore view mode
            if (settings.viewMode) {
                currentViewMode = settings.viewMode;
                // The view buttons will be updated when switchView is called after page load
            }
        } catch (e) {
            console.error('Error restoring filter settings:', e);
        }
    }
}

// Initialize timers when page loads
document.addEventListener('DOMContentLoaded', function() {
    // Delay slightly to ensure task cards are rendered first
    setTimeout(loadActiveTimers, 500);
});

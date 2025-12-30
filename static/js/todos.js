let allTodos = [];
let filteredTodos = [];

document.addEventListener('DOMContentLoaded', function() {
    // Restore saved filter settings
    restoreFilterSettings();

    loadTodos();

    // Event delegation for todo title clicks
    document.addEventListener('click', function(e) {
        if (e.target.classList.contains('todo-title')) {
            const todoId = parseInt(e.target.dataset.todoId);
            const currentTitle = e.target.dataset.todoTitle;
            startEditTodo(todoId);
        }
    });
});

function loadTodos() {
    fetch('/api/todos/daily')
        .then(response => response.json())
        .then(data => {
            if (data.success) {
                allTodos = data.projects;
                filterTodos();
            } else {
                showError('Failed to load todos: ' + data.error);
            }
        })
        .catch(error => {
            showError('Error loading todos: ' + error);
        });
}

function filterTodos() {
    const priorityFilter = document.getElementById('filterPriority').value;

    // Save filter settings to localStorage
    saveFilterSettings();

    filteredTodos = JSON.parse(JSON.stringify(allTodos)); // Deep copy

    // Apply priority filter
    filteredTodos = filteredTodos.map(project => {
        const filteredTasks = project.tasks.map(task => {
            // Filter by priority
            if (priorityFilter !== 'all' && task.priority !== priorityFilter) {
                return null;
            }

            return task;
        }).filter(task => task !== null);

        if (filteredTasks.length === 0) {
            return null;
        }

        return {
            ...project,
            tasks: filteredTasks
        };
    }).filter(project => project !== null);

    displayTodos(filteredTodos);
}

function displayTodos(projects) {
    const container = document.getElementById('todosContainer');

    if (projects.length === 0) {
        container.innerHTML = `
            <div class="empty-state">
                <i class="bi bi-check-circle"></i>
                <h4>All caught up!</h4>
                <p>No unfinished to-dos found. Great work!</p>
                <button class="btn btn-primary mt-3" onclick="window.location.href='/'">
                    <i class="bi bi-plus-circle"></i> Create New Task
                </button>
            </div>
        `;
        updateStats(0, 0);
        return;
    }

    let totalTodos = 0;
    let totalTasks = 0;

    let html = '';
    projects.forEach(project => {
        html += createProjectSection(project);
        project.tasks.forEach(task => {
            totalTasks++;
            totalTodos += task.todos.length;
        });
    });

    container.innerHTML = html;
    updateStats(totalTodos, totalTasks);
}

function createProjectSection(project) {
    const totalTodos = project.tasks.reduce((sum, task) => sum + task.todos.length, 0);

    return `
        <div class="project-section" data-project="${project.code}">
            <div class="project-header">
                <div class="d-flex justify-content-between align-items-center">
                    <h4 class="mb-0">
                        <i class="bi bi-folder"></i> ${escapeHtml(project.name)}
                    </h4>
                    <div class="d-flex gap-2">
                        <span class="stats-badge">
                            ${totalTodos} to-do${totalTodos !== 1 ? 's' : ''}
                        </span>
                        <span class="stats-badge">
                            ${project.tasks.length} task${project.tasks.length !== 1 ? 's' : ''}
                        </span>
                    </div>
                </div>
            </div>

            <div class="project-tasks">
                ${project.tasks.map(task => createTaskSection(task)).join('')}
            </div>
        </div>
    `;
}

function createTaskSection(task) {
    const statusClass = `status-${task.status}`;
    const priorityClass = `priority-${task.priority}`;
    const statusText = task.status.replace('_', ' ').replace(/\b\w/g, l => l.toUpperCase());
    const priorityText = task.priority.charAt(0).toUpperCase() + task.priority.slice(1);

    return `
        <div class="task-section mb-4" data-task-id="${task.id}">
            <div class="task-header">
                <div class="d-flex justify-content-between align-items-start">
                    <div>
                        <h6 class="mb-1">
                            <a href="/?task=${task.id}" class="text-decoration-none text-dark">
                                ${escapeHtml(task.title)}
                            </a>
                        </h6>
                        ${task.subproject_name ? `<small class="text-muted"><i class="bi bi-diagram-3"></i> ${escapeHtml(task.subproject_name)}</small>` : ''}
                    </div>
                    <div class="d-flex gap-2 align-items-center ms-3">
                        <button class="btn btn-sm btn-outline-primary" onclick="showAddTodoForm(${task.id})" title="Add To-Do">
                            <i class="bi bi-plus-circle"></i> Add To-Do
                        </button>
                        <span class="badge ${statusClass}">${statusText}</span>
                        <span class="badge ${priorityClass}">${priorityText}</span>
                        <span class="badge bg-secondary">${task.todos.length} to-do${task.todos.length !== 1 ? 's' : ''}</span>
                    </div>
                </div>
            </div>

            <div id="add-todo-form-${task.id}" class="card mb-2" style="display: none;">
                <div class="card-body">
                    <input type="text" class="form-control form-control-sm mb-2" id="new-todo-title-${task.id}" placeholder="To-do item">
                    <textarea class="form-control form-control-sm mb-2" id="new-todo-desc-${task.id}" placeholder="Description (optional)" rows="2"></textarea>
                    <div class="d-flex gap-2">
                        <button type="button" class="btn btn-sm btn-success" onclick="saveNewTodo(${task.id})">
                            <i class="bi bi-check"></i> Add
                        </button>
                        <button type="button" class="btn btn-sm btn-secondary" onclick="cancelAddTodo(${task.id})">
                            <i class="bi bi-x"></i> Cancel
                        </button>
                    </div>
                </div>
            </div>

            <div class="todos-list">
                ${task.todos.map(todo => createTodoItem(todo, task.id)).join('')}
            </div>
        </div>
    `;
}

function createTodoItem(todo, taskId) {
    const isCompleted = todo.status === 'completed';

    return `
        <div class="todo-item" data-todo-id="${todo.id}">
            <div class="d-flex align-items-start gap-3">
                <div class="form-check">
                    <input
                        class="form-check-input todo-checkbox"
                        type="checkbox"
                        id="todo-${todo.id}"
                        ${isCompleted ? 'checked' : ''}
                        onchange="toggleTodoStatus(${todo.id}, ${taskId}, this.checked)"
                    >
                </div>
                <div class="flex-grow-1">
                    <div class="todo-title ${isCompleted ? 'text-decoration-line-through text-muted' : ''}"
                         id="todo-title-${todo.id}"
                         data-todo-id="${todo.id}"
                         data-todo-title="${escapeHtml(todo.title)}"
                         style="cursor: pointer;">
                        ${escapeHtml(todo.title)}
                    </div>
                    ${todo.description ? `<div class="todo-description">${escapeHtml(todo.description)}</div>` : ''}
                </div>
            </div>
        </div>
    `;
}

function toggleTodoStatus(todoId, taskId, isChecked) {
    const newStatus = isChecked ? 'completed' : 'pending';

    fetch(`/api/steps/${todoId}`, {
        method: 'PUT',
        headers: {
            'Content-Type': 'application/json'
        },
        body: JSON.stringify({ status: newStatus })
    })
    .then(response => response.json())
    .then(data => {
        if (data.success) {
            // Reload todos to update counts and remove completed items
            loadTodos();
        } else {
            showError('Failed to update todo: ' + data.error);
            // Revert checkbox
            document.getElementById(`todo-${todoId}`).checked = !isChecked;
        }
    })
    .catch(error => {
        showError('Error updating todo: ' + error);
        // Revert checkbox
        document.getElementById(`todo-${todoId}`).checked = !isChecked;
    });
}

function updateStats(totalTodos, totalTasks) {
    document.getElementById('totalTodos').textContent = `${totalTodos} to-do${totalTodos !== 1 ? 's' : ''}`;
    document.getElementById('totalTasks').textContent = `${totalTasks} task${totalTasks !== 1 ? 's' : ''}`;
}

function clearFilters() {
    document.getElementById('filterPriority').value = 'all';
    filterTodos();
}

function refreshTodos() {
    document.getElementById('todosContainer').innerHTML = `
        <div class="text-center p-5">
            <div class="spinner-border text-primary" role="status">
                <span class="visually-hidden">Loading...</span>
            </div>
            <p class="text-muted mt-3">Refreshing...</p>
        </div>
    `;
    loadTodos();
}

function escapeHtml(text) {
    if (!text) return '';
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}

function showError(message) {
    const container = document.getElementById('todosContainer');
    container.innerHTML = `
        <div class="alert alert-danger">
            <i class="bi bi-exclamation-triangle"></i> ${escapeHtml(message)}
        </div>
    `;
}

function startEditTodo(todoId) {
    const titleElement = document.getElementById(`todo-title-${todoId}`);
    const currentTitle = titleElement.dataset.todoTitle;
    const originalHTML = titleElement.innerHTML;
    const originalClasses = titleElement.className;

    // Create inline edit form
    titleElement.innerHTML = `
        <div class="d-flex gap-2 align-items-center">
            <input
                type="text"
                class="form-control form-control-sm"
                id="edit-title-${todoId}"
                value="${currentTitle}"
                style="flex: 1;"
            >
            <button class="btn btn-sm btn-success" onclick="saveTodoEdit(${todoId})">
                <i class="bi bi-check"></i>
            </button>
            <button class="btn btn-sm btn-secondary" onclick="cancelTodoEdit(${todoId})">
                <i class="bi bi-x"></i>
            </button>
        </div>
    `;

    // Store original content for cancel
    titleElement.dataset.originalHtml = originalHTML;
    titleElement.dataset.originalClasses = originalClasses;

    // Focus the input
    const input = document.getElementById(`edit-title-${todoId}`);
    input.focus();
    input.select();

    // Allow Enter to save, Escape to cancel
    input.addEventListener('keydown', function(e) {
        if (e.key === 'Enter') {
            saveTodoEdit(todoId);
        } else if (e.key === 'Escape') {
            cancelTodoEdit(todoId);
        }
    });
}

function saveTodoEdit(todoId) {
    const input = document.getElementById(`edit-title-${todoId}`);
    const newTitle = input.value.trim();

    if (!newTitle) {
        alert('To-do title cannot be empty');
        return;
    }

    fetch(`/api/steps/${todoId}`, {
        method: 'PUT',
        headers: {
            'Content-Type': 'application/json'
        },
        body: JSON.stringify({ title: newTitle })
    })
    .then(response => response.json())
    .then(data => {
        if (data.success) {
            // Reload todos to reflect the change
            loadTodos();
        } else {
            showError('Failed to update to-do: ' + data.error);
            cancelTodoEdit(todoId);
        }
    })
    .catch(error => {
        showError('Error updating to-do: ' + error);
        cancelTodoEdit(todoId);
    });
}

function cancelTodoEdit(todoId) {
    const titleElement = document.getElementById(`todo-title-${todoId}`);
    const originalHTML = titleElement.dataset.originalHtml;
    const originalClasses = titleElement.dataset.originalClasses;

    titleElement.innerHTML = originalHTML;
    titleElement.className = originalClasses;

    // Clean up temporary data attributes
    delete titleElement.dataset.originalHtml;
    delete titleElement.dataset.originalClasses;
}

function saveFilterSettings() {
    const priorityFilter = document.getElementById('filterPriority').value;

    const settings = {
        priority: priorityFilter
    };

    localStorage.setItem('todosFilterSettings', JSON.stringify(settings));
}

function restoreFilterSettings() {
    const savedSettings = localStorage.getItem('todosFilterSettings');

    if (savedSettings) {
        try {
            const settings = JSON.parse(savedSettings);

            // Restore priority filter
            if (settings.priority) {
                const prioritySelect = document.getElementById('filterPriority');
                if (prioritySelect) {
                    prioritySelect.value = settings.priority;
                }
            }
        } catch (e) {
            console.error('Error restoring filter settings:', e);
        }
    }
}

function showAddTodoForm(taskId) {
    const form = document.getElementById(`add-todo-form-${taskId}`);
    form.style.display = 'block';

    // Focus the input
    const input = document.getElementById(`new-todo-title-${taskId}`);
    input.focus();
}

function cancelAddTodo(taskId) {
    const form = document.getElementById(`add-todo-form-${taskId}`);
    const titleInput = document.getElementById(`new-todo-title-${taskId}`);
    const descInput = document.getElementById(`new-todo-desc-${taskId}`);

    // Clear inputs
    titleInput.value = '';
    descInput.value = '';

    // Hide form
    form.style.display = 'none';
}

function saveNewTodo(taskId) {
    const titleInput = document.getElementById(`new-todo-title-${taskId}`);
    const descInput = document.getElementById(`new-todo-desc-${taskId}`);

    const title = titleInput.value.trim();
    const description = descInput.value.trim();

    if (!title) {
        alert('Please enter a to-do item');
        return;
    }

    const data = {
        title: title,
        description: description,
        status: 'pending'
    };

    fetch(`/api/tasks/${taskId}/steps`, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json'
        },
        body: JSON.stringify(data)
    })
    .then(response => response.json())
    .then(data => {
        if (data.success) {
            // Clear and hide form
            cancelAddTodo(taskId);

            // Reload todos to show the new one
            loadTodos();
        } else {
            showError('Failed to add to-do: ' + data.error);
        }
    })
    .catch(error => {
        showError('Error adding to-do: ' + error);
    });
}

let editProjectModal;
let editSubprojectModal;
let addProjectModal;
let addSubprojectModal;
let editClientModal;
let addClientModal;

document.addEventListener('DOMContentLoaded', function() {
    editProjectModal = new bootstrap.Modal(document.getElementById('editProjectModal'));
    editSubprojectModal = new bootstrap.Modal(document.getElementById('editSubprojectModal'));
    addProjectModal = new bootstrap.Modal(document.getElementById('addProjectModal'));
    addSubprojectModal = new bootstrap.Modal(document.getElementById('addSubprojectModal'));
    editClientModal = new bootstrap.Modal(document.getElementById('editClientModal'));
    addClientModal = new bootstrap.Modal(document.getElementById('addClientModal'));

    loadProjects();
    loadTimezones();
    loadCurrentConfig();
});

function loadProjects() {
    fetch('/api/projects')
        .then(response => response.json())
        .then(data => {
            if (data.success) {
                displayProjects(data.projects);
            } else {
                showError('Failed to load projects: ' + data.error);
            }
        })
        .catch(error => {
            showError('Error loading projects: ' + error);
        });
}

function displayProjects(projects) {
    const container = document.getElementById('projectsList');

    if (projects.length === 0) {
        container.innerHTML = '<div class="alert alert-info">No projects found. Click "Add Project" to create one.</div>';
        return;
    }

    container.innerHTML = projects.map(project => createProjectCard(project)).join('');
}

function createProjectCard(project) {
    const subprojectsHtml = project.subprojects && project.subprojects.length > 0
        ? project.subprojects.map(sp => `
            <div class="d-flex justify-content-between align-items-center p-2 border-bottom">
                <div>
                    <strong>${escapeHtml(sp.name)}</strong>
                    <small class="text-muted d-block">Code: ${escapeHtml(sp.code)}</small>
                    ${sp.description ? `<small class="text-muted">${escapeHtml(sp.description)}</small>` : ''}
                </div>
                <div>
                    <button class="btn btn-sm btn-outline-primary" onclick="editSubproject(${sp.id}, '${escapeHtml(sp.code)}', '${escapeHtml(sp.name)}', '${escapeHtml(sp.description || '')}', ${project.id})">
                        <i class="bi bi-pencil"></i>
                    </button>
                    <button class="btn btn-sm btn-outline-danger" onclick="deleteSubproject(${sp.id}, '${escapeHtml(sp.name)}')">
                        <i class="bi bi-trash"></i>
                    </button>
                </div>
            </div>
        `).join('')
        : '<div class="p-2 text-muted">No subprojects</div>';

    return `
        <div class="card mb-3">
            <div class="card-header d-flex justify-content-between align-items-center bg-light">
                <div>
                    <h5 class="mb-0">${escapeHtml(project.name)}</h5>
                    <small class="text-muted">Code: ${escapeHtml(project.code)}</small>
                    ${project.billable_client ? `<br><span class="badge bg-info mt-1"><i class="bi bi-person-circle"></i> Bills to: ${escapeHtml(project.billable_client)}</span>` : '<br><span class="badge bg-secondary mt-1">No billable client</span>'}
                </div>
                <div>
                    <button class="btn btn-sm btn-success" onclick="showAddSubprojectModal(${project.id}, '${escapeHtml(project.name)}')">
                        <i class="bi bi-plus-circle"></i> Add Subproject
                    </button>
                    <button class="btn btn-sm btn-outline-primary" onclick="editProject(${project.id}, '${escapeHtml(project.code)}', '${escapeHtml(project.name)}', '${escapeHtml(project.description || '')}', '${escapeHtml(project.billable_client || '')}')">
                        <i class="bi bi-pencil"></i>
                    </button>
                    <button class="btn btn-sm btn-outline-danger" onclick="deleteProject(${project.id}, '${escapeHtml(project.name)}')">
                        <i class="bi bi-trash"></i>
                    </button>
                </div>
            </div>
            <div class="card-body">
                ${project.description ? `<p class="card-text text-muted mb-3">${escapeHtml(project.description)}</p>` : ''}
                <h6>Subprojects:</h6>
                <div class="border rounded">
                    ${subprojectsHtml}
                </div>
            </div>
        </div>
    `;
}

// Project CRUD
function showAddProjectModal() {
    document.getElementById('addProjectForm').reset();
    addProjectModal.show();
}

function saveAddProject() {
    const code = document.getElementById('addProjectCode').value.trim();
    const name = document.getElementById('addProjectName').value.trim();
    const description = document.getElementById('addProjectDescription').value.trim();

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
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(projectData)
    })
    .then(response => response.json())
    .then(data => {
        if (data.success) {
            addProjectModal.hide();
            loadProjects();
            showSuccess('Project created successfully');
        } else {
            showError('Failed to create project: ' + data.error);
        }
    })
    .catch(error => {
        showError('Error creating project: ' + error);
    });
}

function editProject(id, code, name, description) {
    document.getElementById('editProjectId').value = id;
    document.getElementById('editProjectCode').value = code;
    document.getElementById('editProjectName').value = name;
    document.getElementById('editProjectDescription').value = description;
    editProjectModal.show();
}

function saveEditProject() {
    const id = document.getElementById('editProjectId').value;
    const name = document.getElementById('editProjectName').value.trim();
    const description = document.getElementById('editProjectDescription').value.trim();

    if (!name) {
        showError('Name is required');
        return;
    }

    const projectData = { name, description };

    fetch(`/api/projects/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(projectData)
    })
    .then(response => response.json())
    .then(data => {
        if (data.success) {
            editProjectModal.hide();
            loadProjects();
            showSuccess('Project updated successfully');
        } else {
            showError('Failed to update project: ' + data.error);
        }
    })
    .catch(error => {
        showError('Error updating project: ' + error);
    });
}

function deleteProject(id, name) {
    if (!confirm(`Are you sure you want to delete the project "${name}"?\n\nThis will also delete all its subprojects.`)) {
        return;
    }

    fetch(`/api/projects/${id}`, {
        method: 'DELETE'
    })
    .then(response => response.json())
    .then(data => {
        if (data.success) {
            loadProjects();
            showSuccess('Project deleted successfully');
        } else {
            showError('Failed to delete project: ' + data.error);
        }
    })
    .catch(error => {
        showError('Error deleting project: ' + error);
    });
}

// Subproject CRUD
function showAddSubprojectModal(projectId, projectName) {
    document.getElementById('addSubprojectForm').reset();
    document.getElementById('addSubprojectProjectId').value = projectId;
    document.getElementById('addSubprojectParent').value = projectName;
    addSubprojectModal.show();
}

function saveAddSubproject() {
    const projectId = document.getElementById('addSubprojectProjectId').value;
    const code = document.getElementById('addSubprojectCode').value.trim();
    const name = document.getElementById('addSubprojectName').value.trim();
    const description = document.getElementById('addSubprojectDescription').value.trim();

    if (!code || !name) {
        showError('Code and name are required');
        return;
    }

    const subprojectData = {
        project_id: parseInt(projectId),
        code: code.toLowerCase(),
        name: name,
        description: description
    };

    fetch('/api/subprojects', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(subprojectData)
    })
    .then(response => response.json())
    .then(data => {
        if (data.success) {
            addSubprojectModal.hide();
            loadProjects();
            showSuccess('Subproject created successfully');
        } else {
            showError('Failed to create subproject: ' + data.error);
        }
    })
    .catch(error => {
        showError('Error creating subproject: ' + error);
    });
}

function editSubproject(id, code, name, description, projectId) {
    document.getElementById('editSubprojectId').value = id;
    document.getElementById('editSubprojectProjectId').value = projectId;
    document.getElementById('editSubprojectCode').value = code;
    document.getElementById('editSubprojectName').value = name;
    document.getElementById('editSubprojectDescription').value = description;
    editSubprojectModal.show();
}

function saveEditSubproject() {
    const id = document.getElementById('editSubprojectId').value;
    const name = document.getElementById('editSubprojectName').value.trim();
    const description = document.getElementById('editSubprojectDescription').value.trim();

    if (!name) {
        showError('Name is required');
        return;
    }

    const subprojectData = { name, description };

    fetch(`/api/subprojects/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(subprojectData)
    })
    .then(response => response.json())
    .then(data => {
        if (data.success) {
            editSubprojectModal.hide();
            loadProjects();
            showSuccess('Subproject updated successfully');
        } else {
            showError('Failed to update subproject: ' + data.error);
        }
    })
    .catch(error => {
        showError('Error updating subproject: ' + error);
    });
}

function deleteSubproject(id, name) {
    if (!confirm(`Are you sure you want to delete the subproject "${name}"?`)) {
        return;
    }

    fetch(`/api/subprojects/${id}`, {
        method: 'DELETE'
    })
    .then(response => response.json())
    .then(data => {
        if (data.success) {
            loadProjects();
            showSuccess('Subproject deleted successfully');
        } else {
            showError('Failed to delete subproject: ' + data.error);
        }
    })
    .catch(error => {
        showError('Error deleting subproject: ' + error);
    });
}

// Utility functions
function escapeHtml(text) {
    if (!text) return '';
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}

function showError(message) {
    alert('Error: ' + message);
}

function showSuccess(message) {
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

function showSettingsTab(event) {
    event.preventDefault();
    document.getElementById('settingsTab').style.display = 'block';
    document.getElementById('projectsTab').style.display = 'none';
    document.getElementById('clientsTab').style.display = 'none';
    document.getElementById('importTab').style.display = 'none';
    document.getElementById('backupTab').style.display = 'none';

    // Update active state
    document.querySelectorAll('.list-group-item').forEach(item => {
        item.classList.remove('active');
    });
    event.target.closest('.list-group-item').classList.add('active');
}

function showProjectsTab(event) {
    event.preventDefault();
    document.getElementById('settingsTab').style.display = 'none';
    document.getElementById('projectsTab').style.display = 'block';
    document.getElementById('clientsTab').style.display = 'none';
    document.getElementById('importTab').style.display = 'none';
    document.getElementById('backupTab').style.display = 'none';

    // Update active state
    document.querySelectorAll('.list-group-item').forEach(item => {
        item.classList.remove('active');
    });
    event.target.closest('.list-group-item').classList.add('active');
}

function showClientsTab(event) {
    event.preventDefault();
    document.getElementById('settingsTab').style.display = 'none';
    document.getElementById('projectsTab').style.display = 'none';
    document.getElementById('clientsTab').style.display = 'block';
    document.getElementById('importTab').style.display = 'none';
    document.getElementById('backupTab').style.display = 'none';

    // Update active state
    document.querySelectorAll('.list-group-item').forEach(item => {
        item.classList.remove('active');
    });
    event.target.closest('.list-group-item').classList.add('active');

    loadClientsConfig();
}

function showImportTab(event) {
    event.preventDefault();
    document.getElementById('settingsTab').style.display = 'none';
    document.getElementById('projectsTab').style.display = 'none';
    document.getElementById('clientsTab').style.display = 'none';
    document.getElementById('importTab').style.display = 'block';
    document.getElementById('backupTab').style.display = 'none';

    // Update active state
    document.querySelectorAll('.list-group-item').forEach(item => {
        item.classList.remove('active');
    });
    event.target.closest('.list-group-item').classList.add('active');
}

function showBackupTab(event) {
    event.preventDefault();
    document.getElementById('settingsTab').style.display = 'none';
    document.getElementById('projectsTab').style.display = 'none';
    document.getElementById('clientsTab').style.display = 'none';
    document.getElementById('importTab').style.display = 'none';
    document.getElementById('backupTab').style.display = 'block';

    // Update active state
    document.querySelectorAll('.list-group-item').forEach(item => {
        item.classList.remove('active');
    });
    event.target.closest('.list-group-item').classList.add('active');

    // Load backups when tab is shown
    loadDatabaseBackups();
    loadApplicationBackups();
}

// Import functionality
let importData = null;

function handleFileSelect(event) {
    const file = event.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = function(e) {
        try {
            importData = JSON.parse(e.target.result);
            showImportPreview(importData);
        } catch (error) {
            showError('Invalid JSON file: ' + error.message);
            document.getElementById('importFile').value = '';
        }
    };
    reader.readAsText(file);
}

function showImportPreview(data) {
    if (!data.target_project || !data.tasks || !Array.isArray(data.tasks)) {
        showError('Invalid import format. Missing required fields: target_project or tasks.');
        return;
    }

    document.getElementById('previewProject').textContent = data.target_project;
    document.getElementById('previewSubproject').textContent = data.target_subproject || '(None)';
    document.getElementById('previewTaskCount').textContent = data.tasks.length;

    // Show task list preview
    const taskListHtml = data.tasks.map((task, index) => `
        <div class="card mb-2">
            <div class="card-body p-3">
                <h6 class="mb-1">${index + 1}. ${escapeHtml(task.title || 'Untitled')}</h6>
                <div class="text-muted small">
                    <span class="badge bg-primary">${escapeHtml(task.type || 'feature')}</span>
                    <span class="badge bg-${getPriorityColor(task.priority)}">${escapeHtml(task.priority || 'medium')}</span>
                    <span class="badge bg-secondary">${escapeHtml(task.status || 'planned')}</span>
                    <span class="badge bg-info">${escapeHtml(task.environment || 'dev')}</span>
                    ${task.target_revision ? `<span class="badge bg-dark">${escapeHtml(task.target_revision)}</span>` : ''}
                </div>
                ${task.description ? `<p class="mb-2 mt-2 small">${escapeHtml(task.description)}</p>` : ''}
                ${task.steps && task.steps.length > 0 ? `
                    <div class="mt-2">
                        <strong class="small">Steps (${task.steps.length}):</strong>
                        <ul class="small mb-0 mt-1">
                            ${task.steps.map(step => `<li>${escapeHtml(step.description || '')}</li>`).join('')}
                        </ul>
                    </div>
                ` : ''}
            </div>
        </div>
    `).join('');

    document.getElementById('previewTaskList').innerHTML = taskListHtml;
    document.getElementById('importPreview').style.display = 'block';
    document.getElementById('importResult').style.display = 'none';
}

function getPriorityColor(priority) {
    const colors = {
        'critical': 'danger',
        'high': 'warning',
        'medium': 'info',
        'low': 'secondary'
    };
    return colors[priority] || 'info';
}

function confirmImport() {
    if (!importData) {
        showError('No import data available');
        return;
    }

    // Show loading state
    const importButton = event.target;
    const originalText = importButton.innerHTML;
    importButton.disabled = true;
    importButton.innerHTML = '<span class="spinner-border spinner-border-sm me-2"></span>Importing...';

    fetch('/api/import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(importData)
    })
    .then(response => response.json())
    .then(data => {
        importButton.disabled = false;
        importButton.innerHTML = originalText;

        if (data.success) {
            document.getElementById('importPreview').style.display = 'none';
            document.getElementById('importResult').style.display = 'block';
            document.getElementById('importResult').innerHTML = `
                <div class="alert alert-success">
                    <h5 class="alert-heading"><i class="bi bi-check-circle"></i> Import Successful!</h5>
                    <p class="mb-0">${data.message}</p>
                    <hr>
                    <ul class="mb-0">
                        <li>Imported: ${data.imported_count} tasks</li>
                        <li>Skipped: ${data.skipped_count} duplicates</li>
                    </ul>
                    <div class="mt-3">
                        <a href="/" class="btn btn-primary">View Tasks</a>
                        <button class="btn btn-secondary" onclick="resetImport()">Import Another File</button>
                    </div>
                </div>
            `;

            // Clear file input
            document.getElementById('importFile').value = '';
            importData = null;

            // Reload projects in case new ones were created
            loadProjects();
        } else {
            showError('Import failed: ' + data.error);
        }
    })
    .catch(error => {
        importButton.disabled = false;
        importButton.innerHTML = originalText;
        showError('Error during import: ' + error);
    });
}

function cancelImport() {
    document.getElementById('importPreview').style.display = 'none';
    document.getElementById('importFile').value = '';
    importData = null;
}

function resetImport() {
    document.getElementById('importResult').style.display = 'none';
    document.getElementById('importFile').value = '';
    importData = null;
}

// Client CRUD
function loadClientsConfig() {
    fetch('/api/clients')
        .then(response => response.json())
        .then(data => {
            if (data.success) {
                displayClients(data.clients);
            } else {
                showError('Failed to load clients: ' + data.error);
            }
        })
        .catch(error => {
            showError('Error loading clients: ' + error);
        });
}

function displayClients(clients) {
    const container = document.getElementById('clientsList');

    if (clients.length === 0) {
        container.innerHTML = '<div class="alert alert-info">No clients found. Click "Add Client" to create one.</div>';
        return;
    }

    container.innerHTML = clients.map(client => createClientCard(client)).join('');
}

function createClientCard(client) {
    const statusBadge = client.active
        ? '<span class="badge bg-success">Active</span>'
        : '<span class="badge bg-secondary">Inactive</span>';

    return `
        <div class="card mb-3">
            <div class="card-body d-flex justify-content-between align-items-center">
                <div>
                    <h5 class="mb-1">${escapeHtml(client.name)}</h5>
                    ${statusBadge}
                </div>
                <div>
                    <button class="btn btn-sm btn-outline-primary" onclick="editClient(${client.id}, '${escapeHtml(client.name)}', ${client.active})">
                        <i class="bi bi-pencil"></i> Edit
                    </button>
                    <button class="btn btn-sm btn-outline-danger" onclick="deleteClient(${client.id}, '${escapeHtml(client.name)}')">
                        <i class="bi bi-trash"></i> Delete
                    </button>
                </div>
            </div>
        </div>
    `;
}

function showAddClientModal() {
    document.getElementById('addClientForm').reset();
    addClientModal.show();
}

function saveAddClient() {
    const name = document.getElementById('addClientName').value.trim();

    if (!name) {
        showError('Client name is required');
        return;
    }

    const clientData = { name };

    fetch('/api/clients', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(clientData)
    })
    .then(response => response.json())
    .then(data => {
        if (data.success) {
            addClientModal.hide();
            loadClientsConfig();
            showSuccess('Client created successfully');
        } else {
            showError('Failed to create client: ' + data.error);
        }
    })
    .catch(error => {
        showError('Error creating client: ' + error);
    });
}

function editClient(id, name, active) {
    document.getElementById('editClientId').value = id;
    document.getElementById('editClientName').value = name;
    document.getElementById('editClientActive').checked = active;
    editClientModal.show();
}

function saveEditClient() {
    const id = document.getElementById('editClientId').value;
    const name = document.getElementById('editClientName').value.trim();
    const active = document.getElementById('editClientActive').checked;

    if (!name) {
        showError('Client name is required');
        return;
    }

    const clientData = { name, active };

    fetch(`/api/clients/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(clientData)
    })
    .then(response => response.json())
    .then(data => {
        if (data.success) {
            editClientModal.hide();
            loadClientsConfig();
            showSuccess('Client updated successfully');
        } else {
            showError('Failed to update client: ' + data.error);
        }
    })
    .catch(error => {
        showError('Error updating client: ' + error);
    });
}

function deleteClient(id, name) {
    if (!confirm(`Are you sure you want to delete the client "${name}"?\n\nThis may affect tasks assigned to this client.`)) {
        return;
    }

    fetch(`/api/clients/${id}`, {
        method: 'DELETE'
    })
    .then(response => response.json())
    .then(data => {
        if (data.success) {
            loadClientsConfig();
            showSuccess('Client deleted successfully');
        } else {
            showError('Failed to delete client: ' + data.error);
        }
    })
    .catch(error => {
        showError('Error deleting client: ' + error);
    });
}

// ===== BACKUP & RESTORE FUNCTIONALITY =====

// Database Backups
function createDatabaseBackup() {
    const statusDiv = document.getElementById('dbBackupStatus');
    statusDiv.innerHTML = '<div class="spinner-border spinner-border-sm" role="status"></div> Creating database backup...';

    fetch('/api/backup/database/create', {
        method: 'POST'
    })
    .then(response => response.json())
    .then(data => {
        if (data.success) {
            statusDiv.innerHTML = `<div class="alert alert-success">
                <i class="bi bi-check-circle"></i> Database backup created successfully!<br>
                <small>File: ${data.filename} (${data.size_mb} MB)</small>
            </div>`;
            loadDatabaseBackups();
        } else {
            statusDiv.innerHTML = `<div class="alert alert-danger">
                <i class="bi bi-exclamation-circle"></i> ${data.error}
            </div>`;
        }
    })
    .catch(error => {
        statusDiv.innerHTML = `<div class="alert alert-danger">
            <i class="bi bi-exclamation-circle"></i> Error: ${error}
        </div>`;
    });
}

function loadDatabaseBackups() {
    const listDiv = document.getElementById('dbBackupsList');
    listDiv.innerHTML = '<div class="text-center text-muted"><div class="spinner-border spinner-border-sm" role="status"></div> Loading...</div>';

    fetch('/api/backup/database/list')
        .then(response => response.json())
        .then(data => {
            if (data.success) {
                displayDatabaseBackups(data.backups);
            } else {
                listDiv.innerHTML = `<div class="alert alert-danger">${data.error}</div>`;
            }
        })
        .catch(error => {
            listDiv.innerHTML = `<div class="alert alert-danger">Error: ${error}</div>`;
        });
}

function displayDatabaseBackups(backups) {
    const listDiv = document.getElementById('dbBackupsList');

    if (backups.length === 0) {
        listDiv.innerHTML = '<div class="alert alert-info">No database backups found.</div>';
        return;
    }

    const table = `
        <table class="table table-sm table-hover">
            <thead>
                <tr>
                    <th>Backup File</th>
                    <th>Created</th>
                    <th>Size</th>
                    <th>Actions</th>
                </tr>
            </thead>
            <tbody>
                ${backups.map(backup => `
                    <tr>
                        <td><code class="small">${backup.filename}</code></td>
                        <td class="small">${backup.created}</td>
                        <td class="small">${backup.size_mb} MB</td>
                        <td>
                            <div class="btn-group btn-group-sm" role="group">
                                <a href="/api/backup/database/download/${backup.filename}" class="btn btn-outline-primary" title="Download">
                                    <i class="bi bi-download"></i>
                                </a>
                                <button class="btn btn-outline-danger" onclick="deleteDatabaseBackup('${backup.filename}')" title="Delete">
                                    <i class="bi bi-trash"></i>
                                </button>
                            </div>
                        </td>
                    </tr>
                `).join('')}
            </tbody>
        </table>
    `;

    listDiv.innerHTML = table;
}

function deleteDatabaseBackup(filename) {
    if (!confirm(`Delete database backup?\n\n${filename}\n\nThis cannot be undone.`)) {
        return;
    }

    fetch('/api/backup/database/delete', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ filename: filename })
    })
    .then(response => response.json())
    .then(data => {
        if (data.success) {
            showSuccess(data.message);
            loadDatabaseBackups();
        } else {
            showError(data.error);
        }
    })
    .catch(error => {
        showError('Error: ' + error);
    });
}

// Application Backups
function createApplicationBackup() {
    const statusDiv = document.getElementById('appBackupStatus');
    statusDiv.innerHTML = '<div class="spinner-border spinner-border-sm" role="status"></div> Creating application backup...';

    fetch('/api/backup/application/create', {
        method: 'POST'
    })
    .then(response => response.json())
    .then(data => {
        if (data.success) {
            statusDiv.innerHTML = `<div class="alert alert-success">
                <i class="bi bi-check-circle"></i> Application backup created successfully!<br>
                <small>File: ${data.filename} (${data.size_mb} MB)</small>
            </div>`;
            loadApplicationBackups();
        } else {
            statusDiv.innerHTML = `<div class="alert alert-danger">
                <i class="bi bi-exclamation-circle"></i> ${data.error}
            </div>`;
        }
    })
    .catch(error => {
        statusDiv.innerHTML = `<div class="alert alert-danger">
            <i class="bi bi-exclamation-circle"></i> Error: ${error}
        </div>`;
    });
}

function loadApplicationBackups() {
    const listDiv = document.getElementById('appBackupsList');
    listDiv.innerHTML = '<div class="text-center text-muted"><div class="spinner-border spinner-border-sm" role="status"></div> Loading...</div>';

    fetch('/api/backup/application/list')
        .then(response => response.json())
        .then(data => {
            if (data.success) {
                displayApplicationBackups(data.backups);
            } else {
                listDiv.innerHTML = `<div class="alert alert-danger">${data.error}</div>`;
            }
        })
        .catch(error => {
            listDiv.innerHTML = `<div class="alert alert-danger">Error: ${error}</div>`;
        });
}

function displayApplicationBackups(backups) {
    const listDiv = document.getElementById('appBackupsList');

    if (backups.length === 0) {
        listDiv.innerHTML = '<div class="alert alert-info">No application backups found.</div>';
        return;
    }

    const table = `
        <table class="table table-sm table-hover">
            <thead>
                <tr>
                    <th>Backup File</th>
                    <th>Created</th>
                    <th>Size</th>
                    <th>Actions</th>
                </tr>
            </thead>
            <tbody>
                ${backups.map(backup => `
                    <tr>
                        <td><code class="small">${backup.filename}</code></td>
                        <td class="small">${backup.created}</td>
                        <td class="small">${backup.size_mb} MB</td>
                        <td>
                            <div class="btn-group btn-group-sm" role="group">
                                <a href="/api/backup/application/download/${backup.filename}" class="btn btn-outline-primary" title="Download">
                                    <i class="bi bi-download"></i>
                                </a>
                                <button class="btn btn-outline-danger" onclick="deleteApplicationBackup('${backup.filename}')" title="Delete">
                                    <i class="bi bi-trash"></i>
                                </button>
                            </div>
                        </td>
                    </tr>
                `).join('')}
            </tbody>
        </table>
    `;

    listDiv.innerHTML = table;
}

function deleteApplicationBackup(filename) {
    if (!confirm(`Delete application backup?\n\n${filename}\n\nThis cannot be undone.`)) {
        return;
    }

    fetch('/api/backup/application/delete', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ filename: filename })
    })
    .then(response => response.json())
    .then(data => {
        if (data.success) {
            showSuccess(data.message);
            loadApplicationBackups();
        } else {
            showError(data.error);
        }
    })
    .catch(error => {
        showError('Error: ' + error);
    });
}

// Timezone configuration functions
function loadTimezones() {
    fetch('/api/timezones')
        .then(response => response.json())
        .then(data => {
            if (data.success) {
                const select = document.getElementById('timezoneSelect');
                select.innerHTML = data.timezones.map(tz =>
                    `<option value="${tz.value}">${tz.label}</option>`
                ).join('');
                
                // Update the select with current timezone after loading config
                loadCurrentConfig();
            }
        })
        .catch(error => {
            console.error('Error loading timezones:', error);
        });
}

function loadCurrentConfig() {
    fetch('/api/config')
        .then(response => response.json())
        .then(data => {
            if (data.success && data.config.user_timezone) {
                document.getElementById('timezoneSelect').value = data.config.user_timezone;
                updateCurrentTimeDisplay();
            }
        })
        .catch(error => {
            console.error('Error loading config:', error);
        });
}

function saveTimezone() {
    const timezone = document.getElementById('timezoneSelect').value;
    
    if (!timezone) {
        showError('Please select a timezone');
        return;
    }
    
    fetch('/api/config/user_timezone', {
        method: 'PUT',
        headers: {
            'Content-Type': 'application/json'
        },
        body: JSON.stringify({ value: timezone })
    })
    .then(response => response.json())
    .then(data => {
        if (data.success) {
            showSuccess('Timezone updated successfully');
            updateCurrentTimeDisplay();
        } else {
            showError('Failed to update timezone: ' + data.error);
        }
    })
    .catch(error => {
        showError('Error updating timezone: ' + error);
    });
}

function updateCurrentTimeDisplay() {
    const timezone = document.getElementById('timezoneSelect').value;
    const currentTimeDisplay = document.getElementById('currentTimeDisplay');
    const currentTimeValue = document.getElementById('currentTimeValue');
    
    if (!timezone) {
        currentTimeDisplay.style.display = 'none';
        return;
    }
    
    // Show current time in selected timezone
    try {
        const now = new Date();
        const options = {
            timeZone: timezone,
            year: 'numeric',
            month: 'long',
            day: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit',
            timeZoneName: 'short'
        };
        
        currentTimeValue.textContent = now.toLocaleString('en-US', options);
        currentTimeDisplay.style.display = 'block';
    } catch (error) {
        console.error('Error displaying time:', error);
        currentTimeDisplay.style.display = 'none';
    }
}

// Add event listener to timezone select to update time display
document.addEventListener('DOMContentLoaded', function() {
    const timezoneSelect = document.getElementById('timezoneSelect');
    if (timezoneSelect) {
        timezoneSelect.addEventListener('change', updateCurrentTimeDisplay);
    }
});

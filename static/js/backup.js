// Backup & Restore JavaScript

// Track selected backups for restore (single selection)
let selectedDatabaseBackup = null;
let selectedApplicationBackup = null;

// Track selected backups for deletion (multiple selection)
let selectedDatabaseBackupsForDeletion = new Set();
let selectedApplicationBackupsForDeletion = new Set();

// Load backups when page loads
document.addEventListener('DOMContentLoaded', function() {
    loadDatabaseBackups();
    loadApplicationBackups();
});

// === ALERT FUNCTIONS ===

function showAlert(message, type = 'info') {
    const alertContainer = document.getElementById('alertContainer');
    const alert = document.createElement('div');
    alert.className = `alert alert-${type} alert-dismissible fade show`;
    alert.role = 'alert';
    alert.innerHTML = `
        ${message}
        <button type="button" class="btn-close" data-bs-dismiss="alert"></button>
    `;
    alertContainer.appendChild(alert);

    // Auto-dismiss after 5 seconds
    setTimeout(() => {
        alert.classList.remove('show');
        setTimeout(() => alert.remove(), 150);
    }, 5000);
}

// === DATABASE BACKUP FUNCTIONS ===

function loadDatabaseBackups() {
    fetch('/api/backup/database/list')
        .then(response => response.json())
        .then(data => {
            if (data.success) {
                displayDatabaseBackups(data.backups);
            } else {
                showAlert('Failed to load database backups: ' + data.error, 'danger');
            }
        })
        .catch(error => {
            showAlert('Error loading database backups: ' + error, 'danger');
        });
}

function displayDatabaseBackups(backups) {
    const tbody = document.getElementById('databaseBackupsList');

    if (backups.length === 0) {
        tbody.innerHTML = '<tr><td colspan="5" class="text-center text-muted">No backups found</td></tr>';
        return;
    }

    tbody.innerHTML = backups.map(backup => `
        <tr>
            <td class="text-center">
                <div class="d-flex flex-column align-items-center gap-1">
                    <input type="checkbox" class="form-check-input" value="${backup.filename}"
                           onchange="toggleDatabaseBackupSelection('${backup.filename}', this.checked)"
                           style="width: 18px; height: 18px; cursor: pointer;" title="Select for deletion">
                    <input type="radio" name="databaseBackup" value="${backup.filename}"
                           onchange="selectDatabaseBackup('${backup.filename}')"
                           style="width: 18px; height: 18px; cursor: pointer;" title="Select for restore">
                </div>
            </td>
            <td><code>${backup.filename}</code></td>
            <td>${new Date(backup.created).toLocaleString()}</td>
            <td>${formatFileSize(backup.size)}</td>
            <td>
                <button class="btn btn-sm btn-success" onclick="downloadBackup('database', '${backup.filename}')" title="Download">
                    <i class="bi bi-download"></i>
                </button>
                <button class="btn btn-sm btn-danger" onclick="deleteBackup('database', '${backup.filename}')" title="Delete">
                    <i class="bi bi-trash"></i>
                </button>
            </td>
        </tr>
    `).join('');
}

function createDatabaseBackup() {
    if (!confirm('Create a new database backup?')) {
        return;
    }

    showAlert('Creating database backup...', 'info');

    fetch('/api/backup/database/create', {
        method: 'POST'
    })
        .then(response => response.json())
        .then(data => {
            if (data.success) {
                showAlert(data.message, 'success');
                loadDatabaseBackups();
            } else {
                showAlert('Backup failed: ' + data.error, 'danger');
            }
        })
        .catch(error => {
            showAlert('Error creating backup: ' + error, 'danger');
        });
}

// === SELECTION FUNCTIONS ===

function selectDatabaseBackup(filename) {
    selectedDatabaseBackup = filename;
    updateRestoreButton();
}

function selectApplicationBackup(filename) {
    selectedApplicationBackup = filename;
    updateRestoreButton();
}

function updateRestoreButton() {
    const button = document.getElementById('restoreButton');
    const hasSelection = selectedDatabaseBackup !== null || selectedApplicationBackup !== null;
    button.disabled = !hasSelection;
}

// === RESTORE SELECTED BACKUPS ===

function restoreSelectedBackups() {
    if (!selectedDatabaseBackup && !selectedApplicationBackup) {
        showAlert('Please select at least one backup to restore', 'warning');
        return;
    }

    let message = '⚠️ WARNING ⚠️\n\nThis will REPLACE:\n';
    if (selectedDatabaseBackup) {
        message += `\n• DATABASE from: ${selectedDatabaseBackup}`;
    }
    if (selectedApplicationBackup) {
        message += `\n• APPLICATION from: ${selectedApplicationBackup}`;
    }
    message += '\n\nAll current data/code will be LOST if you haven\'t created a recent backup.';
    message += '\n\nThe application will automatically restart after restore completes.';
    message += '\n\nAre you absolutely sure?';

    if (!confirm(message)) {
        return;
    }

    showAlert('Restoring selected backups... Application will restart automatically.', 'warning');

    fetch('/api/backup/restore', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            database: selectedDatabaseBackup,
            application: selectedApplicationBackup
        })
    })
        .then(response => response.json())
        .then(data => {
            if (data.success) {
                showAlert('✅ Restore initiated! Application is restarting...', 'success');
                // Poll for server to come back online
                setTimeout(() => checkServerStatus(), 3000);
            } else {
                showAlert('Restore failed: ' + data.error, 'danger');
            }
        })
        .catch(error => {
            showAlert('Restore initiated. Waiting for server restart...', 'info');
            // Server might have stopped, wait and check status
            setTimeout(() => checkServerStatus(), 3000);
        });
}

function checkServerStatus() {
    fetch('/api/projects')
        .then(() => {
            showAlert('✅ Application restarted successfully! Reloading page...', 'success');
            setTimeout(() => window.location.reload(), 2000);
        })
        .catch(() => {
            // Server still down, check again
            setTimeout(() => checkServerStatus(), 2000);
        });
}

// === APPLICATION BACKUP FUNCTIONS ===

function loadApplicationBackups() {
    fetch('/api/backup/application/list')
        .then(response => response.json())
        .then(data => {
            if (data.success) {
                displayApplicationBackups(data.backups);
            } else {
                showAlert('Failed to load application backups: ' + data.error, 'danger');
            }
        })
        .catch(error => {
            showAlert('Error loading application backups: ' + error, 'danger');
        });
}

function displayApplicationBackups(backups) {
    const tbody = document.getElementById('applicationBackupsList');

    if (backups.length === 0) {
        tbody.innerHTML = '<tr><td colspan="5" class="text-center text-muted">No backups found</td></tr>';
        return;
    }

    tbody.innerHTML = backups.map(backup => `
        <tr>
            <td class="text-center">
                <div class="d-flex flex-column align-items-center gap-1">
                    <input type="checkbox" class="form-check-input" value="${backup.filename}"
                           onchange="toggleApplicationBackupSelection('${backup.filename}', this.checked)"
                           style="width: 18px; height: 18px; cursor: pointer;" title="Select for deletion">
                    <input type="radio" name="applicationBackup" value="${backup.filename}"
                           onchange="selectApplicationBackup('${backup.filename}')"
                           style="width: 18px; height: 18px; cursor: pointer;" title="Select for restore">
                </div>
            </td>
            <td><code>${backup.filename}</code></td>
            <td>${new Date(backup.created).toLocaleString()}</td>
            <td>${formatFileSize(backup.size)}</td>
            <td>
                <button class="btn btn-sm btn-success" onclick="downloadBackup('application', '${backup.filename}')" title="Download">
                    <i class="bi bi-download"></i>
                </button>
                <button class="btn btn-sm btn-danger" onclick="deleteBackup('application', '${backup.filename}')" title="Delete">
                    <i class="bi bi-trash"></i>
                </button>
            </td>
        </tr>
    `).join('');
}

function createApplicationBackup() {
    if (!confirm('Create a new application backup?')) {
        return;
    }

    showAlert('Creating application backup...', 'info');

    fetch('/api/backup/application/create', {
        method: 'POST'
    })
        .then(response => response.json())
        .then(data => {
            if (data.success) {
                showAlert(data.message, 'success');
                loadApplicationBackups();
            } else {
                showAlert('Backup failed: ' + data.error, 'danger');
            }
        })
        .catch(error => {
            showAlert('Error creating backup: ' + error, 'danger');
        });
}

// === SHARED FUNCTIONS ===

function downloadBackup(type, filename) {
    window.location.href = `/api/backup/${type}/download/${encodeURIComponent(filename)}`;
}

function deleteBackup(type, filename) {
    if (!confirm(`Are you sure you want to delete this backup?\n\n${filename}\n\nThis action cannot be undone.`)) {
        return;
    }

    fetch(`/api/backup/${type}/delete`, {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ filename: filename })
    })
        .then(response => response.json())
        .then(data => {
            if (data.success) {
                showAlert(data.message, 'success');
                if (type === 'database') {
                    loadDatabaseBackups();
                } else {
                    loadApplicationBackups();
                }
            } else {
                showAlert('Delete failed: ' + data.error, 'danger');
            }
        })
        .catch(error => {
            showAlert('Error deleting backup: ' + error, 'danger');
        });
}

// === MULTIPLE SELECTION FUNCTIONS ===

function toggleDatabaseBackupSelection(filename, isChecked) {
    if (isChecked) {
        selectedDatabaseBackupsForDeletion.add(filename);
    } else {
        selectedDatabaseBackupsForDeletion.delete(filename);
    }
    updateDeleteButtons();
}

function toggleApplicationBackupSelection(filename, isChecked) {
    if (isChecked) {
        selectedApplicationBackupsForDeletion.add(filename);
    } else {
        selectedApplicationBackupsForDeletion.delete(filename);
    }
    updateDeleteButtons();
}

function updateDeleteButtons() {
    const dbButton = document.getElementById('deleteSelectedDbButton');
    const appButton = document.getElementById('deleteSelectedAppButton');

    if (dbButton) {
        dbButton.disabled = selectedDatabaseBackupsForDeletion.size === 0;
    }
    if (appButton) {
        appButton.disabled = selectedApplicationBackupsForDeletion.size === 0;
    }
}

function deleteSelectedBackups(type) {
    const selectedSet = type === 'database' ? selectedDatabaseBackupsForDeletion : selectedApplicationBackupsForDeletion;
    const filenames = Array.from(selectedSet);

    if (filenames.length === 0) {
        showAlert('No backups selected', 'warning');
        return;
    }

    const message = `Are you sure you want to delete ${filenames.length} backup(s)?\n\n${filenames.join('\n')}\n\nThis action cannot be undone.`;

    if (!confirm(message)) {
        return;
    }

    showAlert(`Deleting ${filenames.length} backup(s)...`, 'info');

    fetch(`/api/backup/${type}/delete-batch`, {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ filenames: filenames })
    })
        .then(response => response.json())
        .then(data => {
            if (data.success) {
                let message = data.message;
                if (data.errors && data.errors.length > 0) {
                    message += '\n\nErrors: ' + data.errors.join(', ');
                }
                showAlert(message, data.errors && data.errors.length > 0 ? 'warning' : 'success');

                // Clear selection
                if (type === 'database') {
                    selectedDatabaseBackupsForDeletion.clear();
                    loadDatabaseBackups();
                } else {
                    selectedApplicationBackupsForDeletion.clear();
                    loadApplicationBackups();
                }
                updateDeleteButtons();
            } else {
                showAlert('Batch delete failed: ' + data.error, 'danger');
            }
        })
        .catch(error => {
            showAlert('Error deleting backups: ' + error, 'danger');
        });
}

function cleanupOldBackups(type) {
    const typeName = type === 'database' ? 'database' : 'application';
    const message = `⚠️ Clean Up Old Backups\n\nThis will DELETE all ${typeName} backups except the 3 most recent.\n\nThe 3 newest backups will be kept safe.\n\nAre you sure you want to continue?`;

    if (!confirm(message)) {
        return;
    }

    showAlert(`Cleaning up old ${typeName} backups...`, 'info');

    fetch(`/api/backup/${type}/cleanup`, {
        method: 'DELETE'
    })
        .then(response => response.json())
        .then(data => {
            if (data.success) {
                let message = data.message;
                if (data.errors && data.errors.length > 0) {
                    message += '\n\nErrors: ' + data.errors.join(', ');
                }

                // Show success or warning based on errors
                const alertType = data.errors && data.errors.length > 0 ? 'warning' : 'success';
                showAlert(message, alertType);

                // Clear selection and reload
                if (type === 'database') {
                    selectedDatabaseBackupsForDeletion.clear();
                    loadDatabaseBackups();
                } else {
                    selectedApplicationBackupsForDeletion.clear();
                    loadApplicationBackups();
                }
                updateDeleteButtons();
            } else {
                showAlert('Cleanup failed: ' + data.error, 'danger');
            }
        })
        .catch(error => {
            showAlert('Error cleaning up backups: ' + error, 'danger');
        });
}

function formatFileSize(bytes) {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return Math.round(bytes / Math.pow(k, i) * 100) / 100 + ' ' + sizes[i];
}

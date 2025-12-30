let currentClientFilter = 'Shapefitness';  // Default to Shapefitness
let fullSummaryData = [];
let allClients = [];
let taskModal;
let editClientModal;
let showNonBillable = false;  // Hide non-billable by default
let startDateFilter = null;
let endDateFilter = null;

document.addEventListener('DOMContentLoaded', function() {
    taskModal = new bootstrap.Modal(document.getElementById('taskModal'));
    editClientModal = new bootstrap.Modal(document.getElementById('editClientModal'));

    // Populate year dropdown (last 5 years)
    const yearSelect = document.getElementById('filterYear');
    const currentYear = new Date().getFullYear();
    yearSelect.innerHTML = '<option value="">All Years</option>';
    for (let year = currentYear; year >= currentYear - 4; year--) {
        const option = document.createElement('option');
        option.value = year;
        option.textContent = year;
        yearSelect.appendChild(option);
    }

    // Set default to current month and year
    const currentMonth = String(new Date().getMonth() + 1).padStart(2, '0');
    document.getElementById('filterMonth').value = currentMonth;
    document.getElementById('filterYear').value = currentYear;

    // Apply the default date filter
    applyDateFilter();

    loadClients();
    loadTimeSummary();
});

function loadClients() {
    fetch('/api/clients')
        .then(response => response.json())
        .then(data => {
            if (data.success) {
                allClients = data.clients;
                createClientTabs(data.clients);
            }
        })
        .catch(error => {
            console.error('Error loading clients:', error);
        });
}

function createClientTabs(clients) {
    const tabsContainer = document.getElementById('clientTabs');

    // Add client tabs after the "All Clients" button
    clients.forEach(client => {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'btn btn-sm btn-outline-primary';
        button.textContent = client.name;
        button.onclick = () => switchClient(client.name);

        // Mark Shapefitness as active by default
        if (client.name === currentClientFilter) {
            button.classList.add('active');
        }

        tabsContainer.appendChild(button);
    });
}

function switchClient(clientName) {
    currentClientFilter = clientName;

    // Update button states
    const buttons = document.querySelectorAll('#clientTabs button');
    buttons.forEach(btn => {
        btn.classList.remove('active');
        if ((clientName === 'all' && btn.textContent === 'All Clients') ||
            (clientName !== 'all' && btn.textContent === clientName)) {
            btn.classList.add('active');
        }
    });

    // Re-display summary with the new filter
    displayTimeSummary(fullSummaryData);
}

function toggleNonBillable() {
    showNonBillable = document.getElementById('showNonBillable').checked;
    displayTimeSummary(fullSummaryData);
}

function applyDateFilter() {
    const month = document.getElementById('filterMonth').value;
    const year = document.getElementById('filterYear').value;

    // Calculate start and end dates based on selected month/year
    if (month && year) {
        // Specific month and year selected
        const monthNum = parseInt(month);
        const yearNum = parseInt(year);
        startDateFilter = `${year}-${month}-01`;

        // Calculate last day of month
        const lastDay = new Date(yearNum, monthNum, 0).getDate();
        endDateFilter = `${year}-${month}-${String(lastDay).padStart(2, '0')}`;
    } else if (year && !month) {
        // Only year selected - show whole year
        startDateFilter = `${year}-01-01`;
        endDateFilter = `${year}-12-31`;
    } else if (month && !year) {
        // Only month selected - show that month across all years (edge case)
        startDateFilter = null;
        endDateFilter = null;
    } else {
        // No filters - show all
        startDateFilter = null;
        endDateFilter = null;
    }

    displayTimeSummary(fullSummaryData);
}

function loadTimeSummary() {
    fetch('/api/time-tracking/summary')
        .then(response => response.json())
        .then(data => {
            if (data.success) {
                fullSummaryData = data.summary;
                displayTimeSummary(data.summary);
            } else {
                showError('Failed to load time tracking summary: ' + data.error);
            }
        })
        .catch(error => {
            showError('Error loading time tracking summary: ' + error);
        });
}

function roundToQuarterHour(hours) {
    // Ignore times less than 1 minute (0.0167 hours)
    if (hours < 0.0167) {
        return 0;
    }
    // Round to nearest quarter hour (0.25)
    return Math.round(hours * 4) / 4;
}

function displayTimeSummary(summary) {
    const container = document.getElementById('monthsContainer');

    // Filter summary by date range if specified
    let filteredSummary = summary;
    if (startDateFilter && endDateFilter) {
        filteredSummary = summary.filter(month => {
            // Get the month's date range (first day of month to last day of month)
            const [year, monthNum] = month.key.split('-');
            const monthStart = `${year}-${monthNum}-01`;
            const monthEnd = `${year}-${monthNum}-31`; // Approximate, works for filtering

            // Include month if it overlaps with the filter range
            return monthStart <= endDateFilter && monthEnd >= startDateFilter;
        });
    }

    // Filter summary by selected client if needed
    if (currentClientFilter !== 'all') {
        filteredSummary = filteredSummary.map(month => {
            const filteredClients = month.clients.filter(client => client.name === currentClientFilter);
            if (filteredClients.length === 0) return null;

            // Recalculate month totals for filtered clients
            let monthTotal = 0;
            let monthBillable = 0;
            filteredClients.forEach(client => {
                monthTotal += client.total_hours;
                monthBillable += client.billable_hours;
            });

            return {
                ...month,
                clients: filteredClients,
                total_hours: monthTotal,
                billable_hours: monthBillable
            };
        }).filter(month => month !== null);
    }

    // Calculate grand totals
    let grandTotal = 0;
    let grandBillable = 0;
    let grandRounded = 0;

    filteredSummary.forEach(month => {
        grandTotal += month.total_hours;
        grandBillable += month.billable_hours;
        // Calculate rounded total across all clients
        month.clients.forEach(client => {
            client.billable.tasks.forEach(task => {
                grandRounded += roundToQuarterHour(task.total_hours);
            });
            if (showNonBillable) {
                client.non_billable.tasks.forEach(task => {
                    grandRounded += roundToQuarterHour(task.total_hours);
                });
            }
        });
    });

    // Update summary badges
    document.getElementById('totalSummary').textContent = `${grandTotal.toFixed(2)}h total`;
    document.getElementById('billableSummary').textContent = `${grandBillable.toFixed(2)}h billable`;
    document.getElementById('roundedSummary').textContent = `${grandRounded.toFixed(2)}h rounded`;

    if (filteredSummary.length === 0) {
        container.innerHTML = `
            <div class="alert alert-info">
                <i class="bi bi-info-circle"></i> No time entries found${currentClientFilter !== 'all' ? ` for ${currentClientFilter}` : ''}. Start tracking time on your tasks!
            </div>
        `;
        return;
    }

    // Display each month
    container.innerHTML = filteredSummary.map(month => createMonthCard(month)).join('');
}

function createMonthCard(month) {
    const nonBillable = month.total_hours - month.billable_hours;

    // Calculate monthly rounded total
    let monthRounded = 0;
    month.clients.forEach(client => {
        client.billable.tasks.forEach(task => {
            monthRounded += roundToQuarterHour(task.total_hours);
        });
        if (showNonBillable) {
            client.non_billable.tasks.forEach(task => {
                monthRounded += roundToQuarterHour(task.total_hours);
            });
        }
    });

    return `
        <div class="card mb-4">
            <div class="card-header bg-primary text-white">
                <div class="d-flex justify-content-between align-items-center">
                    <h5 class="mb-0">
                        <i class="bi bi-calendar-month"></i> ${month.label}
                    </h5>
                    <div>
                        <span class="badge bg-light text-dark me-2">${month.total_hours.toFixed(2)}h total</span>
                        <span class="badge bg-info me-2">${monthRounded.toFixed(2)}h rounded</span>
                        <span class="badge bg-success">${month.billable_hours.toFixed(2)}h billable</span>
                        ${nonBillable > 0 ? `<span class="badge bg-secondary">${nonBillable.toFixed(2)}h non-billable</span>` : ''}
                    </div>
                </div>
            </div>
            <div class="card-body p-0">
                ${month.clients.map((client, index) => createClientSection(client, index)).join('')}
                <div class="bg-light p-3 border-top">
                    <div class="row">
                        <div class="col text-end"><strong>Month Total:</strong></div>
                        <div class="col-auto" style="width: 120px;"><strong>${month.total_hours.toFixed(2)}h</strong></div>
                        <div class="col-auto" style="width: 120px;"><strong>${monthRounded.toFixed(2)}h (rounded)</strong></div>
                        <div class="col-auto" style="width: 120px;"><strong>${month.billable_hours.toFixed(2)}h (billable)</strong></div>
                    </div>
                </div>
            </div>
        </div>
    `;
}

function createClientSection(client, clientIndex) {
    // Calculate client rounded totals
    let clientBillableRounded = 0;
    let clientNonBillableRounded = 0;

    client.billable.tasks.forEach(task => {
        clientBillableRounded += roundToQuarterHour(task.total_hours);
    });
    client.non_billable.tasks.forEach(task => {
        clientNonBillableRounded += roundToQuarterHour(task.total_hours);
    });

    const clientRounded = clientBillableRounded + clientNonBillableRounded;

    return `
        <div class="client-section">
            ${clientIndex > 0 ? '<div class="border-top border-3 border-primary my-3"></div>' : ''}
            <div class="p-3" style="background-color: #4A90E2; color: white;">
                <h6 class="mb-0"><i class="bi bi-person-circle"></i> ${escapeHtml(client.name)}</h6>
                <span class="ms-3">
                    ${client.total_hours.toFixed(2)}h total |
                    ${clientRounded.toFixed(2)}h rounded |
                    ${client.billable_hours.toFixed(2)}h billable
                </span>
            </div>

            ${client.billable.tasks.length > 0 ? `
            <div class="billable-section">
                <div class="bg-success bg-opacity-10 p-2 border-bottom">
                    <strong class="text-success"><i class="bi bi-check-circle"></i> Billable</strong>
                    <span class="ms-3 text-muted">
                        ${client.billable.total_hours.toFixed(2)}h |
                        ${clientBillableRounded.toFixed(2)}h rounded
                    </span>
                </div>
                <table class="table table-striped table-hover mb-0">
                    <thead class="table-light">
                        <tr>
                            <th>Task</th>
                            <th>Project</th>
                            <th>Hours</th>
                            <th>Rounded</th>
                            <th>Entries</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${client.billable.tasks.map(task => createTaskRow(task, false)).join('')}
                    </tbody>
                </table>
            </div>
            ` : ''}

            ${showNonBillable && client.non_billable.tasks.length > 0 ? `
            <div class="non-billable-section">
                <div class="bg-secondary bg-opacity-10 p-2 border-bottom">
                    <strong class="text-secondary"><i class="bi bi-x-circle"></i> Non-Billable</strong>
                    <span class="ms-3 text-muted">
                        ${client.non_billable.total_hours.toFixed(2)}h |
                        ${clientNonBillableRounded.toFixed(2)}h rounded
                    </span>
                </div>
                <table class="table table-striped table-hover mb-0">
                    <thead class="table-light">
                        <tr>
                            <th>Task</th>
                            <th>Project</th>
                            <th>Hours</th>
                            <th>Rounded</th>
                            <th>Entries</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${client.non_billable.tasks.map(task => createTaskRow(task, false)).join('')}
                    </tbody>
                </table>
            </div>
            ` : ''}

            <div class="bg-light p-2 border-top">
                <strong>${escapeHtml(client.name)} Subtotal:</strong>
                <span class="ms-3">
                    ${client.total_hours.toFixed(2)}h total |
                    ${clientRounded.toFixed(2)}h rounded |
                    ${client.billable_hours.toFixed(2)}h billable
                </span>
            </div>
        </div>
    `;
}

function createTaskRow(task, showBillable = true) {
    const projectText = task.project_name || task.project;
    const fullTaskName = task.subproject_name
        ? `${task.task_title} (${task.subproject_name})`
        : task.task_title;
    const roundedHours = roundToQuarterHour(task.total_hours);

    return `
        <tr data-task-id="${task.task_id}">
            <td>
                <a href="#" class="text-decoration-none" onclick="editTask(${task.task_id}); return false;" title="Edit task">
                    ${escapeHtml(fullTaskName)}
                </a>
            </td>
            <td><span class="badge bg-dark">${escapeHtml(projectText)}</span></td>
            <td><strong>${task.total_hours.toFixed(2)}h</strong></td>
            <td><strong>${roundedHours.toFixed(2)}h</strong></td>
            <td><span class="badge bg-info">${task.entry_count} ${task.entry_count === 1 ? 'entry' : 'entries'}</span></td>
        </tr>
    `;
}

function createEntryRow(entry, showBillable = true) {
    const formattedDate = formatDate(entry.date);
    const projectText = entry.project_name || entry.project;
    const fullTaskName = entry.subproject_name
        ? `${entry.task_title} (${entry.subproject_name})`
        : entry.task_title;
    const roundedHours = roundToQuarterHour(entry.hours);

    return `
        <tr data-entry-id="${entry.id}">
            <td>${formattedDate}</td>
            <td>
                <a href="#" class="text-decoration-none" onclick="editTask(${entry.task_id}); return false;" title="Edit task">
                    ${escapeHtml(fullTaskName)}
                </a>
            </td>
            <td><span class="badge bg-dark">${escapeHtml(projectText)}</span></td>
            <td><strong>${entry.hours.toFixed(2)}h</strong></td>
            <td><strong>${roundedHours.toFixed(2)}h</strong></td>
            ${showBillable ? `
            <td>
                ${entry.billable
                    ? '<span class="badge bg-success"><i class="bi bi-check-circle"></i> Yes</span>'
                    : '<span class="badge bg-secondary"><i class="bi bi-x-circle"></i> No</span>'}
            </td>
            ` : ''}
            <td><small class="text-muted">${entry.notes ? escapeHtml(entry.notes) : '-'}</small></td>
            <td>
                <button class="btn btn-sm btn-outline-primary" onclick="editTimeEntryClient(${entry.id}, '${escapeHtml(entry.client_name).replace(/'/g, "\\'")}'); return false;" title="Change client">
                    <i class="bi bi-pencil"></i>
                </button>
            </td>
        </tr>
    `;
}

function formatDate(dateString) {
    const date = new Date(dateString);
    return date.toLocaleDateString('en-US', {
        weekday: 'short',
        month: 'short',
        day: 'numeric',
        year: 'numeric'
    });
}

function escapeHtml(text) {
    if (!text) return '';
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}

function showError(message) {
    const container = document.getElementById('monthsContainer');
    container.innerHTML = `
        <div class="alert alert-danger">
            <i class="bi bi-exclamation-triangle"></i> ${escapeHtml(message)}
        </div>
    `;
}

function downloadPDF() {
    // Show modal to ask user what to download
    const modal = new bootstrap.Modal(document.getElementById('downloadPDFModal'));
    modal.show();
}

function confirmDownloadPDF(range) {
    const client = currentClientFilter === 'all' ? '' : currentClientFilter;
    const url = `/api/time-tracking/pdf?client=${encodeURIComponent(client)}&range=${range}`;

    // Close modal
    const modal = bootstrap.Modal.getInstance(document.getElementById('downloadPDFModal'));
    modal.hide();

    // Open the PDF in a new tab to download
    window.open(url, '_blank');
}

function editTask(taskId) {
    // Fetch task details
    fetch(`/api/tasks/${taskId}`)
        .then(response => response.json())
        .then(data => {
            if (data.success) {
                const task = data.task;

                // Populate form fields
                document.getElementById('editTaskId').value = task.id;
                document.getElementById('editTaskTitle').value = task.title;
                document.getElementById('editTaskDescription').value = task.description || '';
                document.getElementById('editTaskProject').value = task.project;
                document.getElementById('editTaskType').value = task.type;
                document.getElementById('editTaskPriority').value = task.priority;
                document.getElementById('editTaskStatus').value = task.status;
                document.getElementById('editTaskEnvironment').value = task.target_environment;
                document.getElementById('editTaskRevision').value = task.target_revision || '';
                document.getElementById('editTaskNotes').value = task.notes || '';

                // Show modal
                taskModal.show();
            } else {
                alert('Error loading task: ' + data.error);
            }
        })
        .catch(error => {
            alert('Error loading task: ' + error);
        });
}

function saveTask() {
    const taskId = document.getElementById('editTaskId').value;
    const taskData = {
        title: document.getElementById('editTaskTitle').value,
        description: document.getElementById('editTaskDescription').value,
        project: document.getElementById('editTaskProject').value,
        type: document.getElementById('editTaskType').value,
        priority: document.getElementById('editTaskPriority').value,
        status: document.getElementById('editTaskStatus').value,
        target_environment: document.getElementById('editTaskEnvironment').value,
        target_revision: document.getElementById('editTaskRevision').value,
        notes: document.getElementById('editTaskNotes').value
    };

    fetch(`/api/tasks/${taskId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(taskData)
    })
    .then(response => response.json())
    .then(data => {
        if (data.success) {
            taskModal.hide();
            // Reload the time summary to reflect any changes
            loadTimeSummary();
        } else {
            alert('Error saving task: ' + data.error);
        }
    })
    .catch(error => {
        alert('Error saving task: ' + error);
    });
}

function editTimeEntryClient(entryId, currentClient) {
    // Store the entry ID
    document.getElementById('editEntryId').value = entryId;

    // Populate the client dropdown
    const clientSelect = document.getElementById('editEntryClient');
    clientSelect.innerHTML = '<option value="">No Client</option>';

    allClients.forEach(client => {
        const option = document.createElement('option');
        option.value = client.name;
        option.textContent = client.name;
        if (client.name === currentClient) {
            option.selected = true;
        }
        clientSelect.appendChild(option);
    });

    // Show the modal
    editClientModal.show();
}

function saveTimeEntryClient() {
    const entryId = document.getElementById('editEntryId').value;
    const newClient = document.getElementById('editEntryClient').value;

    // Update the time entry
    fetch(`/api/time/${entryId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ client_name: newClient })
    })
    .then(response => response.json())
    .then(data => {
        if (data.success) {
            editClientModal.hide();
            // Reload the time summary to reflect the changes
            loadTimeSummary();
        } else {
            alert('Error updating client: ' + data.error);
        }
    })
    .catch(error => {
        alert('Error updating client: ' + error);
    });
}

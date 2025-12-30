-- Update schema for Dave's Project Tracker
-- Adds: target_revision, projects, and subprojects

USE DavesProjectTracker;

-- Add target_revision to tasks table
ALTER TABLE tasks ADD COLUMN target_revision VARCHAR(100) DEFAULT NULL AFTER target_environment;

-- Create projects table
CREATE TABLE IF NOT EXISTS projects (
    id INT AUTO_INCREMENT PRIMARY KEY,
    code VARCHAR(50) NOT NULL UNIQUE,
    name VARCHAR(100) NOT NULL,
    description TEXT,
    active BOOLEAN DEFAULT TRUE,
    sort_order INT DEFAULT 0,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    INDEX idx_code (code),
    INDEX idx_active (active)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Create subprojects table
CREATE TABLE IF NOT EXISTS subprojects (
    id INT AUTO_INCREMENT PRIMARY KEY,
    project_id INT NOT NULL,
    code VARCHAR(50) NOT NULL,
    name VARCHAR(100) NOT NULL,
    description TEXT,
    active BOOLEAN DEFAULT TRUE,
    sort_order INT DEFAULT 0,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
    UNIQUE KEY unique_project_code (project_id, code),
    INDEX idx_project_id (project_id),
    INDEX idx_code (code),
    INDEX idx_active (active)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Add subproject_id to tasks table
ALTER TABLE tasks ADD COLUMN subproject_id INT DEFAULT NULL AFTER project;
ALTER TABLE tasks ADD FOREIGN KEY (subproject_id) REFERENCES subprojects(id) ON DELETE SET NULL;

-- Insert default projects
INSERT INTO projects (code, name, description, sort_order) VALUES
('GMS', 'Gym Management System', 'Main PHP/CodeIgniter application for managing gym operations, memberships, billing, and facilities', 1),
('DOOR_CONTROLLER', 'Door Controller System', 'Raspberry Pi based access control system with Python/PHP/C++ components', 2),
('CHROME_EXTENSION', 'Chrome Extension', 'Browser extension for tab management in GMS', 3);

-- Insert default subprojects for Door Controller
INSERT INTO subprojects (project_id, code, name, description, sort_order) VALUES
((SELECT id FROM projects WHERE code = 'DOOR_CONTROLLER'), 'card_reader', 'Card Reader', 'C++ component for reading RFID cards', 1),
((SELECT id FROM projects WHERE code = 'DOOR_CONTROLLER'), 'php_daemon', 'PHP Daemon', 'PHP daemon for processing access events and API communication', 2),
((SELECT id FROM projects WHERE code = 'DOOR_CONTROLLER'), 'python_api', 'Python API', 'Python-based API server for door controller communication', 3),
((SELECT id FROM projects WHERE code = 'DOOR_CONTROLLER'), 'hardware', 'Hardware', 'Raspberry Pi hardware setup and configuration', 4);

-- Insert default subprojects for GMS
INSERT INTO subprojects (project_id, code, name, description, sort_order) VALUES
((SELECT id FROM projects WHERE code = 'GMS'), 'billing', 'Billing System', 'EFT billing, payment processing, and fee management', 1),
((SELECT id FROM projects WHERE code = 'GMS'), 'membership', 'Membership Management', 'Member registration, plans, and lifecycle management', 2),
((SELECT id FROM projects WHERE code = 'GMS'), 'access_control', 'Access Control', 'Integration with door controllers and access management', 3),
((SELECT id FROM projects WHERE code = 'GMS'), 'classes', 'Class Scheduling', 'Class scheduling, registration, and management', 4),
((SELECT id FROM projects WHERE code = 'GMS'), 'reporting', 'Reporting', 'Reports and analytics', 5),
((SELECT id FROM projects WHERE code = 'GMS'), 'facilities', 'Facilities Management', 'Gym location and facility management', 6);

-- Insert default subprojects for Chrome Extension
INSERT INTO subprojects (project_id, code, name, description, sort_order) VALUES
((SELECT id FROM projects WHERE code = 'CHROME_EXTENSION'), 'tab_manager', 'Tab Manager', 'Tab cleanup and management features', 1),
((SELECT id FROM projects WHERE code = 'CHROME_EXTENSION'), 'gms_integration', 'GMS Integration', 'Integration with GMS application', 2);

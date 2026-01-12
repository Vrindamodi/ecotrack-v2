-- EcoTrack V2 Database Schema

-- Institutions table
CREATE TABLE institutions (
    id SERIAL PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    type VARCHAR(50) NOT NULL, -- 'school', 'college', 'corporate'
    location VARCHAR(255),
    contact_email VARCHAR(255) UNIQUE NOT NULL,
    registration_date TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    status VARCHAR(20) DEFAULT 'active'
);

-- Users table (role-based access)
CREATE TABLE users (
    id SERIAL PRIMARY KEY,
    institution_id INT REFERENCES institutions(id) ON DELETE CASCADE,
    email VARCHAR(255) UNIQUE NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    full_name VARCHAR(255) NOT NULL,
    role VARCHAR(50) NOT NULL, -- 'admin', 'data_entry', 'viewer'
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    last_login TIMESTAMP
);

-- Monthly sustainability data
CREATE TABLE monthly_data (
    id SERIAL PRIMARY KEY,
    institution_id INT REFERENCES institutions(id) ON DELETE CASCADE,
    month INT NOT NULL, -- 1-12
    year INT NOT NULL,
    
    -- Energy data (kWh)
    electricity_consumed DECIMAL(10,2),
    renewable_energy_generated DECIMAL(10,2) DEFAULT 0,
    
    -- Water data (liters)
    water_consumed DECIMAL(10,2),
    water_recycled DECIMAL(10,2) DEFAULT 0,
    
    -- Waste data (kg)
    waste_generated DECIMAL(10,2),
    waste_recycled DECIMAL(10,2) DEFAULT 0,
    waste_composted DECIMAL(10,2) DEFAULT 0,
    
    -- Transport data
    fuel_consumed_liters DECIMAL(10,2) DEFAULT 0, -- institutional vehicles
    avg_commute_distance_km DECIMAL(10,2) DEFAULT 0, -- student/employee average
    
    -- Metadata
    submitted_by INT REFERENCES users(id),
    submitted_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    validated BOOLEAN DEFAULT FALSE,
    validation_notes TEXT,
    
    UNIQUE(institution_id, month, year)
);

-- Calculated emissions (auto-generated from monthly_data)
CREATE TABLE emissions (
    id SERIAL PRIMARY KEY,
    monthly_data_id INT REFERENCES monthly_data(id) ON DELETE CASCADE,
    
    -- Emission categories (kg CO2e)
    scope1_direct DECIMAL(10,2), -- fuel combustion
    scope2_indirect DECIMAL(10,2), -- electricity
    scope3_other DECIMAL(10,2), -- waste, commute
    total_emissions DECIMAL(10,2),
    
    calculated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Sustainability scores (trend-based)
CREATE TABLE sustainability_scores (
    id SERIAL PRIMARY KEY,
    institution_id INT REFERENCES institutions(id) ON DELETE CASCADE,
    month INT NOT NULL,
    year INT NOT NULL,
    
    -- Component scores (0-100)
    energy_score DECIMAL(5,2),
    water_score DECIMAL(5,2),
    waste_score DECIMAL(5,2),
    transport_score DECIMAL(5,2),
    
    -- Overall metrics
    overall_score DECIMAL(5,2),
    readiness_level VARCHAR(20), -- 'Bronze', 'Silver', 'Gold'
    trend_direction VARCHAR(10), -- 'improving', 'stable', 'declining'
    
    calculated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    
    UNIQUE(institution_id, month, year)
);

-- Certificates (blockchain-backed)
CREATE TABLE certificates (
    id SERIAL PRIMARY KEY,
    institution_id INT REFERENCES institutions(id) ON DELETE CASCADE,
    certificate_hash VARCHAR(66) UNIQUE NOT NULL, -- blockchain hash
    issue_date TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    valid_from DATE NOT NULL,
    valid_until DATE NOT NULL,
    readiness_level VARCHAR(20) NOT NULL,
    blockchain_tx_hash VARCHAR(66), -- polygon transaction hash
    ipfs_metadata_uri TEXT, -- optional: full report on IPFS
    
    verified BOOLEAN DEFAULT FALSE
);

-- Audit logs (every action tracked)
CREATE TABLE audit_logs (
    id SERIAL PRIMARY KEY,
    user_id INT REFERENCES users(id),
    institution_id INT REFERENCES institutions(id),
    action_type VARCHAR(100) NOT NULL, -- 'data_entry', 'validation', 'certificate_issued'
    entity_type VARCHAR(50), -- 'monthly_data', 'certificate', etc.
    entity_id INT,
    details JSONB, -- flexible metadata
    ip_address VARCHAR(45),
    timestamp TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- AI-generated insights
CREATE TABLE ai_insights (
    id SERIAL PRIMARY KEY,
    institution_id INT REFERENCES institutions(id) ON DELETE CASCADE,
    month INT NOT NULL,
    year INT NOT NULL,
    insight_text TEXT NOT NULL,
    category VARCHAR(50), -- 'energy', 'water', 'waste', 'transport', 'overall'
    generated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Indexes for performance
CREATE INDEX idx_monthly_data_institution ON monthly_data(institution_id, year, month);
CREATE INDEX idx_users_institution ON users(institution_id);
CREATE INDEX idx_audit_logs_institution ON audit_logs(institution_id, timestamp);
CREATE INDEX idx_certificates_institution ON certificates(institution_id);
CREATE INDEX idx_emissions_monthly_data ON emissions(monthly_data_id);
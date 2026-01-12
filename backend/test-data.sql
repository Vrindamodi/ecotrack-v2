-- Test data for EcoTrack V2

-- Insert test institution
INSERT INTO institutions (name, type, location, contact_email)
VALUES 
('Green Valley High School', 'school', 'Mumbai, Maharashtra', 'admin@greenvalley.edu'),
('Tech University', 'college', 'Bangalore, Karnataka', 'sustainability@techuniv.ac.in'),
('EcoTech Corp', 'corporate', 'Delhi NCR', 'esg@ecotech.com');

-- Insert test users (password: 'test123' for all)
-- Password hash for 'test123' using bcrypt with 10 rounds
INSERT INTO users (institution_id, email, password_hash, full_name, role)
VALUES 
(1, 'admin@greenvalley.edu', '$2a$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy', 'John Admin', 'admin'),
(1, 'data@greenvalley.edu', '$2a$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy', 'Sarah Data Entry', 'data_entry'),
(2, 'admin@techuniv.ac.in', '$2a$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy', 'Prof. Ramesh', 'admin'),
(3, 'esg@ecotech.com', '$2a$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy', 'Maya ESG Manager', 'admin');

-- Insert sample monthly data for institution 1 (last 3 months)
INSERT INTO monthly_data (
  institution_id, month, year,
  electricity_consumed, renewable_energy_generated,
  water_consumed, water_recycled,
  waste_generated, waste_recycled, waste_composted,
  fuel_consumed_liters, avg_commute_distance_km,
  submitted_by, validated
) VALUES 
-- November 2024
(1, 11, 2024, 15000, 2000, 500000, 50000, 1200, 300, 200, 500, 8, 1, true),
-- December 2024
(1, 12, 2024, 14500, 2500, 480000, 60000, 1150, 350, 220, 450, 7.5, 1, true),
-- January 2025
(1, 1, 2025, 14000, 3000, 470000, 70000, 1100, 400, 250, 400, 7, 2, true);

-- Calculate and insert emissions for the sample data
-- For monthly_data id 1 (Nov 2024)
INSERT INTO emissions (monthly_data_id, scope1_direct, scope2_indirect, scope3_other, total_emissions)
VALUES (1, 1340.00, 10660.00, 560.96, 12560.96);

-- For monthly_data id 2 (Dec 2024)
INSERT INTO emissions (monthly_data_id, scope1_direct, scope2_indirect, scope3_other, total_emissions)
VALUES (2, 1206.00, 9840.00, 490.90, 11536.90);

-- For monthly_data id 3 (Jan 2025)
INSERT INTO emissions (monthly_data_id, scope1_direct, scope2_indirect, scope3_other, total_emissions)
VALUES (3, 1072.00, 9020.00, 425.84, 10517.84);

-- Insert sample sustainability scores
INSERT INTO sustainability_scores (
  institution_id, month, year,
  energy_score, water_score, waste_score, transport_score,
  overall_score, readiness_level, trend_direction
) VALUES 
(1, 11, 2024, 62.5, 60.0, 58.3, 65.0, 61.5, 'Bronze', 'improving'),
(1, 12, 2024, 65.0, 62.5, 61.7, 67.5, 64.2, 'Silver', 'improving'),
(1, 1, 2025, 68.0, 65.0, 65.0, 70.0, 67.0, 'Silver', 'improving');

-- Insert sample AI insights
INSERT INTO ai_insights (institution_id, month, year, insight_text, category)
VALUES 
(1, 1, 2025, 'Excellent progress! Your renewable energy generation increased by 20% compared to last month. The transition to solar panels is paying off.', 'energy'),
(1, 1, 2025, 'Water recycling improved significantly to 14.9% of total consumption. Consider implementing rainwater harvesting for further gains.', 'water'),
(1, 1, 2025, 'Waste management shows consistent improvement with 59% recovery rate (recycling + composting). Target: reach 70% by Q2.', 'waste');

-- Insert sample audit logs
INSERT INTO audit_logs (user_id, institution_id, action_type, entity_type, entity_id, details)
VALUES 
(1, 1, 'institution_created', 'institution', 1, '{"name": "Green Valley High School"}'),
(1, 1, 'user_registered', 'user', 1, '{"email": "admin@greenvalley.edu"}'),
(2, 1, 'data_entry', 'monthly_data', 3, '{"month": 1, "year": 2025, "validated": true}');

-- Verify data
SELECT 'Institutions created:' as status, COUNT(*) as count FROM institutions;
SELECT 'Users created:' as status, COUNT(*) as count FROM users;
SELECT 'Monthly data entries:' as status, COUNT(*) as count FROM monthly_data;
SELECT 'Emissions calculated:' as status, COUNT(*) as count FROM emissions;
SELECT 'Scores generated:' as status, COUNT(*) as count FROM sustainability_scores;

COMMIT;
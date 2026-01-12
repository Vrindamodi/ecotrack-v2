// backend/routes/data.js
const express = require('express');
const { pool } = require('../server');
const { authenticateToken } = require('./auth');

const router = express.Router();

// Emission calculation factors (kg CO2e per unit)
const EMISSION_FACTORS = {
  electricity_grid: 0.82, // per kWh (India average)
  diesel: 2.68, // per liter
  petrol: 2.31, // per liter
  transport_commute: 0.12 // per km (average mix)
};

// Validation function
function validateMonthlyData(data) {
  const errors = [];
  
  // Check for negative values
  const numericFields = [
    'electricity_consumed', 'renewable_energy_generated',
    'water_consumed', 'water_recycled',
    'waste_generated', 'waste_recycled', 'waste_composted',
    'fuel_consumed_liters', 'avg_commute_distance_km'
  ];
  
  numericFields.forEach(field => {
    if (data[field] !== undefined && data[field] < 0) {
      errors.push(`${field} cannot be negative`);
    }
  });
  
  // Logical checks
  if (data.water_recycled > data.water_consumed) {
    errors.push('Water recycled cannot exceed water consumed');
  }
  
  const totalWasteRecovered = (data.waste_recycled || 0) + (data.waste_composted || 0);
  if (totalWasteRecovered > data.waste_generated) {
    errors.push('Recycled + composted waste cannot exceed total waste generated');
  }
  
  if (data.renewable_energy_generated > data.electricity_consumed * 1.2) {
    errors.push('Renewable energy generated seems unusually high compared to consumption');
  }
  
  return errors;
}

// Calculate emissions from monthly data
function calculateEmissions(data) {
  // Scope 1: Direct emissions from fuel
  const scope1 = (data.fuel_consumed_liters || 0) * EMISSION_FACTORS.diesel;
  
  // Scope 2: Indirect emissions from electricity (grid power only)
  const gridElectricity = Math.max(0, 
    (data.electricity_consumed || 0) - (data.renewable_energy_generated || 0)
  );
  const scope2 = gridElectricity * EMISSION_FACTORS.electricity_grid;
  
  // Scope 3: Waste and commute
  const unrecoveredWaste = (data.waste_generated || 0) - 
    (data.waste_recycled || 0) - (data.waste_composted || 0);
  const wasteEmissions = unrecoveredWaste * 0.5; // simplified factor
  
  const commuteEmissions = (data.avg_commute_distance_km || 0) * 
    EMISSION_FACTORS.transport_commute;
  
  const scope3 = wasteEmissions + commuteEmissions;
  
  return {
    scope1_direct: parseFloat(scope1.toFixed(2)),
    scope2_indirect: parseFloat(scope2.toFixed(2)),
    scope3_other: parseFloat(scope3.toFixed(2)),
    total_emissions: parseFloat((scope1 + scope2 + scope3).toFixed(2))
  };
}

// Submit monthly data
router.post('/monthly', authenticateToken, async (req, res) => {
  const client = await pool.connect();
  
  try {
    const { month, year, ...dataFields } = req.body;
    const institutionId = req.user.institutionId;
    
    // Validation
    if (!month || !year) {
      return res.status(400).json({ error: 'Month and year are required' });
    }
    
    if (month < 1 || month > 12) {
      return res.status(400).json({ error: 'Month must be between 1 and 12' });
    }
    
    // Validate data
    const validationErrors = validateMonthlyData(dataFields);
    const isValid = validationErrors.length === 0;
    
    await client.query('BEGIN');
    
    // Check if data already exists
    const existing = await client.query(
      'SELECT id FROM monthly_data WHERE institution_id = $1 AND month = $2 AND year = $3',
      [institutionId, month, year]
    );
    
    let monthlyDataId;
    
    if (existing.rows.length > 0) {
      // Update existing
      const updateResult = await client.query(
        `UPDATE monthly_data 
         SET electricity_consumed = $1, renewable_energy_generated = $2,
             water_consumed = $3, water_recycled = $4,
             waste_generated = $5, waste_recycled = $6, waste_composted = $7,
             fuel_consumed_liters = $8, avg_commute_distance_km = $9,
             submitted_by = $10, submitted_at = CURRENT_TIMESTAMP,
             validated = $11, validation_notes = $12
         WHERE id = $13
         RETURNING id`,
        [
          dataFields.electricity_consumed, dataFields.renewable_energy_generated || 0,
          dataFields.water_consumed, dataFields.water_recycled || 0,
          dataFields.waste_generated, dataFields.waste_recycled || 0, 
          dataFields.waste_composted || 0,
          dataFields.fuel_consumed_liters || 0, dataFields.avg_commute_distance_km || 0,
          req.user.userId, isValid, 
          isValid ? null : JSON.stringify(validationErrors),
          existing.rows[0].id
        ]
      );
      monthlyDataId = updateResult.rows[0].id;
    } else {
      // Insert new
      const insertResult = await client.query(
        `INSERT INTO monthly_data (
          institution_id, month, year,
          electricity_consumed, renewable_energy_generated,
          water_consumed, water_recycled,
          waste_generated, waste_recycled, waste_composted,
          fuel_consumed_liters, avg_commute_distance_km,
          submitted_by, validated, validation_notes
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15)
         RETURNING id`,
        [
          institutionId, month, year,
          dataFields.electricity_consumed, dataFields.renewable_energy_generated || 0,
          dataFields.water_consumed, dataFields.water_recycled || 0,
          dataFields.waste_generated, dataFields.waste_recycled || 0,
          dataFields.waste_composted || 0,
          dataFields.fuel_consumed_liters || 0, dataFields.avg_commute_distance_km || 0,
          req.user.userId, isValid, 
          isValid ? null : JSON.stringify(validationErrors)
        ]
      );
      monthlyDataId = insertResult.rows[0].id;
    }
    
    // Calculate and store emissions
    const emissions = calculateEmissions(dataFields);
    
    // Delete old emissions if updating
    await client.query('DELETE FROM emissions WHERE monthly_data_id = $1', [monthlyDataId]);
    
    await client.query(
      `INSERT INTO emissions (monthly_data_id, scope1_direct, scope2_indirect, scope3_other, total_emissions)
       VALUES ($1, $2, $3, $4, $5)`,
      [monthlyDataId, emissions.scope1_direct, emissions.scope2_indirect, 
       emissions.scope3_other, emissions.total_emissions]
    );
    
    // Audit log
    await client.query(
      `INSERT INTO audit_logs (user_id, institution_id, action_type, entity_type, entity_id, details)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [req.user.userId, institutionId, 'data_entry', 'monthly_data', monthlyDataId,
       JSON.stringify({ month, year, validated: isValid })]
    );
    
    await client.query('COMMIT');
    
    res.status(201).json({
      message: 'Monthly data saved successfully',
      data_id: monthlyDataId,
      validated: isValid,
      validation_errors: isValid ? [] : validationErrors,
      emissions: emissions
    });
    
  } catch (error) {
    await client.query('ROLLBACK');
    console.error('Data submission error:', error);
    res.status(500).json({ error: 'Failed to save monthly data' });
  } finally {
    client.release();
  }
});

// Get monthly data for institution
router.get('/monthly/:year/:month', authenticateToken, async (req, res) => {
  try {
    const { year, month } = req.params;
    const institutionId = req.user.institutionId;
    
    const result = await pool.query(
      `SELECT md.*, e.scope1_direct, e.scope2_indirect, e.scope3_other, e.total_emissions,
              u.full_name as submitted_by_name
       FROM monthly_data md
       LEFT JOIN emissions e ON md.id = e.monthly_data_id
       LEFT JOIN users u ON md.submitted_by = u.id
       WHERE md.institution_id = $1 AND md.year = $2 AND md.month = $3`,
      [institutionId, year, month]
    );
    
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'No data found for this period' });
    }
    
    res.json({ data: result.rows[0] });
    
  } catch (error) {
    console.error('Get monthly data error:', error);
    res.status(500).json({ error: 'Failed to retrieve data' });
  }
});

// Get all monthly data for institution (with pagination)
router.get('/monthly', authenticateToken, async (req, res) => {
  try {
    const institutionId = req.user.institutionId;
    const limit = parseInt(req.query.limit) || 12;
    const offset = parseInt(req.query.offset) || 0;
    
    const result = await pool.query(
      `SELECT md.id, md.month, md.year, md.validated, md.submitted_at,
              e.total_emissions, u.full_name as submitted_by_name
       FROM monthly_data md
       LEFT JOIN emissions e ON md.id = e.monthly_data_id
       LEFT JOIN users u ON md.submitted_by = u.id
       WHERE md.institution_id = $1
       ORDER BY md.year DESC, md.month DESC
       LIMIT $2 OFFSET $3`,
      [institutionId, limit, offset]
    );
    
    const countResult = await pool.query(
      'SELECT COUNT(*) FROM monthly_data WHERE institution_id = $1',
      [institutionId]
    );
    
    res.json({
      data: result.rows,
      total: parseInt(countResult.rows[0].count),
      limit,
      offset
    });
    
  } catch (error) {
    console.error('Get monthly data list error:', error);
    res.status(500).json({ error: 'Failed to retrieve data' });
  }
});

module.exports = router;
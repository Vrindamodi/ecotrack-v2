// backend/routes/institutions.js
const express = require('express');
const { pool } = require('../server');
const { authenticateToken } = require('./auth');

const router = express.Router();

// Create new institution (public - for onboarding)
router.post('/', async (req, res) => {
  try {
    const { name, type, location, contact_email } = req.body;

    if (!name || !type || !contact_email) {
      return res.status(400).json({ error: 'Missing required fields' });
    }

    // Validate type
    const validTypes = ['school', 'college', 'corporate'];
    if (!validTypes.includes(type)) {
      return res.status(400).json({ 
        error: 'Invalid institution type. Must be: school, college, or corporate' 
      });
    }

    // Check if institution exists
    const existing = await pool.query(
      'SELECT id FROM institutions WHERE contact_email = $1',
      [contact_email]
    );

    if (existing.rows.length > 0) {
      return res.status(409).json({ error: 'Institution already registered' });
    }

    // Create institution
    const result = await pool.query(
      `INSERT INTO institutions (name, type, location, contact_email) 
       VALUES ($1, $2, $3, $4) 
       RETURNING id, name, type, location, contact_email, registration_date`,
      [name, type, location, contact_email]
    );

    res.status(201).json({
      message: 'Institution registered successfully',
      institution: result.rows[0]
    });

  } catch (error) {
    console.error('Institution creation error:', error);
    res.status(500).json({ error: 'Failed to register institution' });
  }
});

// Get institution details (authenticated)
router.get('/:id', authenticateToken, async (req, res) => {
  try {
    const { id } = req.params;

    // Check if user belongs to this institution or is admin
    if (req.user.institutionId !== parseInt(id) && req.user.role !== 'admin') {
      return res.status(403).json({ error: 'Access denied' });
    }

    const result = await pool.query(
      'SELECT * FROM institutions WHERE id = $1',
      [id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Institution not found' });
    }

    res.json({ institution: result.rows[0] });

  } catch (error) {
    console.error('Get institution error:', error);
    res.status(500).json({ error: 'Failed to get institution' });
  }
});

// Get institution dashboard stats
router.get('/:id/stats', authenticateToken, async (req, res) => {
  try {
    const { id } = req.params;

    // Check access
    if (req.user.institutionId !== parseInt(id)) {
      return res.status(403).json({ error: 'Access denied' });
    }

    // Get latest score
    const scoreResult = await pool.query(
      `SELECT overall_score, readiness_level, trend_direction, month, year
       FROM sustainability_scores 
       WHERE institution_id = $1 
       ORDER BY year DESC, month DESC 
       LIMIT 1`,
      [id]
    );

    // Get total data entries
    const dataCount = await pool.query(
      'SELECT COUNT(*) as count FROM monthly_data WHERE institution_id = $1',
      [id]
    );

    // Get certificates count
    const certCount = await pool.query(
      'SELECT COUNT(*) as count FROM certificates WHERE institution_id = $1',
      [id]
    );

    // Get latest emissions
    const emissionsResult = await pool.query(
      `SELECT e.total_emissions, md.month, md.year
       FROM emissions e
       JOIN monthly_data md ON e.monthly_data_id = md.id
       WHERE md.institution_id = $1
       ORDER BY md.year DESC, md.month DESC
       LIMIT 1`,
      [id]
    );

    res.json({
      latest_score: scoreResult.rows[0] || null,
      total_data_entries: parseInt(dataCount.rows[0].count),
      total_certificates: parseInt(certCount.rows[0].count),
      latest_emissions: emissionsResult.rows[0] || null
    });

  } catch (error) {
    console.error('Get stats error:', error);
    res.status(500).json({ error: 'Failed to get statistics' });
  }
});

// List all users in institution (admin only)
router.get('/:id/users', authenticateToken, async (req, res) => {
  try {
    const { id } = req.params;

    // Check if user is admin of this institution
    if (req.user.institutionId !== parseInt(id) || req.user.role !== 'admin') {
      return res.status(403).json({ error: 'Admin access required' });
    }

    const result = await pool.query(
      `SELECT id, email, full_name, role, created_at, last_login 
       FROM users 
       WHERE institution_id = $1 
       ORDER BY created_at DESC`,
      [id]
    );

    res.json({ users: result.rows });

  } catch (error) {
    console.error('Get users error:', error);
    res.status(500).json({ error: 'Failed to get users' });
  }
});

module.exports = router;
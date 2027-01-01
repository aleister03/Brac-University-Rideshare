const express = require('express');
const router = express.Router();
const Vehicle = require('../models/Vehicle');
const { protect } = require('../middleware/auth');
const { isText } = require('../utils/validate');
const { authorize } = require('../middleware/rbac');

// Get my vehicles
router.get('/mine', protect, async (req, res) => {
  try {
    const vehicles = await Vehicle.find({ rider: req.user.id });
    res.json(vehicles);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// Add vehicle
router.post('/', protect, authorize('rider'), async (req, res) => {
  try {
    const { vehicleType, licensePlate } = req.body;
    if (!isText(vehicleType, 40) || !isText(licensePlate, 40)) {
      return res.status(400).json({ message: 'Vehicle type and license plate are required' });
    }
    const vehicle = await Vehicle.create({ vehicleType, licensePlate, rider: req.user.id });
    res.status(201).json(vehicle);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// Update vehicle
router.put('/:id', protect, authorize('rider'), async (req, res) => {
  try {
    const vehicle = await Vehicle.findOne({ _id: req.params.id, rider: req.user.id });
    if (!vehicle) return res.status(404).json({ message: 'Vehicle not found' });

    const { vehicleType, licensePlate } = req.body;
    if ([vehicleType, licensePlate].some((v) => v !== undefined && !isText(v, 40))) {
      return res.status(400).json({ message: 'Invalid vehicle details' });
    }
    if (vehicleType !== undefined) vehicle.vehicleType = vehicleType;
    if (licensePlate !== undefined) vehicle.licensePlate = licensePlate;
    await vehicle.save();

    res.json(vehicle);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// Delete vehicle
router.delete('/:id', protect, async (req, res) => {
  try {
    const vehicle = await Vehicle.findOneAndDelete({ _id: req.params.id, rider: req.user.id });
    if (!vehicle) return res.status(404).json({ message: 'Vehicle not found' });
    res.json({ message: 'Vehicle deleted' });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

module.exports = router;

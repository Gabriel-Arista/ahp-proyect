import express from 'express';
import cors from 'cors';
import * as dotenv from 'dotenv';
import decisionRoutes from './routes/decisionRoutes.js';

// Load environment variables
dotenv.config();

const app = express();
const PORT = process.env.PORT || 5000;

// Middleware configurations
app.use(cors({
  origin: '*', // Allow all origins for dev simplicity
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization']
}));
app.use(express.json());

// Routes registration
app.use('/api/decisions', decisionRoutes);

// Root health check
app.get('/health', (req, res) => {
  res.json({ status: 'ok', service: 'ahp-dashboard-backend' });
});

// Start listening
app.listen(PORT, () => {
  console.log(`Backend server is running on http://localhost:${PORT}`);
});

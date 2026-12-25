import { Router } from 'express';
import { getHealth, getReadiness } from '../../../controllers/health.controller';

const router = Router();

// GET /api/v1/health
router.get('/', getHealth);

// GET /api/v1/health/ready
router.get('/ready', getReadiness);

export default router;

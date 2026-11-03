import { Router } from 'express';
import { getInsights, getOverviewInsights } from '../../../controllers/insights.controller';
import { authenticateUser } from '../../../middlewares/auth.middleware';

const router = Router();

// GET /api/v1/insights/overview - Compact dashboard indicators and actionable insight cards
router.get('/overview', authenticateUser, getOverviewInsights);

// GET /api/v1/insights - Personal spending analytics, item habits, budget, and grounded AI insights
router.get('/', authenticateUser, getInsights);

export default router;

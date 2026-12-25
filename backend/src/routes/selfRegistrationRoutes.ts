import { Router } from 'express';
import { SelfRegistrationController } from '../controllers/selfRegistrationController';
import { authMiddleware } from '../middlewares/authMiddleware';

const selfRegistrationRoutes = Router();
const selfRegistrationController = new SelfRegistrationController();

selfRegistrationRoutes.use(authMiddleware);

selfRegistrationRoutes.get('/config', selfRegistrationController.getConfig);
selfRegistrationRoutes.patch('/config', selfRegistrationController.updateConfig);
selfRegistrationRoutes.post(
  '/config/regenerate-token',
  selfRegistrationController.regenerateToken
);
selfRegistrationRoutes.get('/pending-count', selfRegistrationController.pendingCount);
selfRegistrationRoutes.get('/', selfRegistrationController.index);
selfRegistrationRoutes.post('/:id/approve', selfRegistrationController.approve);
selfRegistrationRoutes.post('/:id/reject', selfRegistrationController.reject);
selfRegistrationRoutes.delete('/:id', selfRegistrationController.delete);

export { selfRegistrationRoutes };

import { Router } from 'express';
import { SelfRegistrationController } from '../controllers/selfRegistrationController';
import { createRateLimiter } from '../middlewares/rateLimitMiddleware';

const publicSelfRegistrationRoutes = Router();
const selfRegistrationController = new SelfRegistrationController();

const statusRateLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  maxRequests: 60,
  message: 'Muitas consultas realizadas. Aguarde alguns minutos e tente novamente.',
});

const submitRateLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  maxRequests: 15,
  message: 'Muitas tentativas de cadastro enviadas. Aguarde alguns minutos e tente novamente.',
});

publicSelfRegistrationRoutes.get(
  '/:token/status',
  statusRateLimiter.middleware,
  selfRegistrationController.publicStatus
);
publicSelfRegistrationRoutes.post(
  '/:token',
  submitRateLimiter.middleware,
  selfRegistrationController.publicSubmit
);

export { publicSelfRegistrationRoutes };

import { Router } from 'express';
import { chatbotController } from '../controllers/chatbot.controller';
import { authMiddleware } from '../middlewares/auth.middleware';

const router = Router();

// Webhook para el bot (público o asegurado por firma del proveedor)
router.post('/message', chatbotController.handleIncomingMessage.bind(chatbotController));

// Historial de interacciones (requiere autenticación para el panel administrativo)
router.get('/history', authMiddleware, chatbotController.getInteractionsHistory.bind(chatbotController));

export default router;

/* ejemplo 
import { Router } from 'express';
import { UserController } from '../../controllers/user/user.controller';

const router = Router();

router.get('/getTotal', UserController.getTotal);
router.get('/', UserController.getAll);
router.post('/register', UserController.register);
router.put('/:id', UserController.update);
router.delete('/:id', UserController.delete);

export default router;

*/

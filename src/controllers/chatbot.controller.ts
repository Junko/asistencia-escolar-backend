import { Request, Response, NextFunction } from 'express';
import { chatbotService } from '../services/chatbot.service';

export class ChatbotController {
  // Manejar el webhook entrante del chatbot (e.g., simulación de mensaje de WhatsApp/Telegram)
  async handleIncomingMessage(req: Request, res: Response, next: NextFunction) {
    try {
      const { phone, message, documentUrl, fileName } = req.body;

      if (!phone || (!message && !documentUrl)) {
        res.status(400).json({ message: 'phone y message/documentUrl son obligatorios' });
        return;
      }

      const result = await chatbotService.handleParentMessage(
        phone,
        message || (documentUrl ? 'Justificación con documento adjunto' : 'Hola'),
        documentUrl,
        fileName
      );
      res.json(result);
    } catch (error: any) {
      res.status(500).json({ message: error.message });
    }
  }

  // Obtener el historial de interacciones del chatbot para el panel del administrador
  async getInteractionsHistory(req: Request, res: Response, next: NextFunction) {
    try {
      const history = await chatbotService.getInteractionsHistory();
      res.json(history);
    } catch (error: any) {
      res.status(500).json({ message: error.message });
    }
  }
}
export const chatbotController = new ChatbotController();

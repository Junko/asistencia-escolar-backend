import { Request, Response, NextFunction } from 'express';
import { authService } from '../services/auth.service';

export class AuthController {
  async login(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await authService.login(req.body);
      res.json(result);
    } catch (error: any) {
      res.status(400).json({ message: error.message });
    }
  }

  async register(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await authService.register(req.body);
      res.status(201).json(result);
    } catch (error: any) {
      res.status(400).json({ message: error.message });
    }
  }
}
export const authController = new AuthController();

/* ejemplo del otro sistema con auth 

import { Request, Response } from 'express';
import { AuthService } from '../../services/auth/auth.service';

const authService = new AuthService();

export class AuthController {
  async login(req: Request, res: Response) {
    const { email, password } = req.body;
    try {
      const { token, rol_id } = await authService.login(email, password);
      res.json({ token, rol_id });
    } catch (error: any) {
      res.status(401).json({ message: error.message || 'Credenciales inválidas' });
    }
  }
}


*/
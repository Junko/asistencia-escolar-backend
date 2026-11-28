import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config/env';

export interface AuthRequest extends Request {
  user?: {
    id: number;
    email: string;
    rolId: number;
    rolName: string;
  };
}

export const authMiddleware = (req: Request, res: Response, next: NextFunction) => {
  const authHeader = req.headers.authorization;

  let mockUser = { id: 1, email: 'admin01escuela@gmail.com', rolId: 1, rolName: 'admin' };

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    (req as any).user = mockUser;
    next();
    return;
  }

  const token = authHeader.split(' ')[1];

  // Soporte para tokens simulados del frontend
  if (token.startsWith('simulated_token_')) {
    const roleKey = token.replace('simulated_token_', '');

    if (roleKey === 'docente') {
      mockUser = { id: 2, email: 'maestro01escuela@gmail.com', rolId: 2, rolName: 'docente' };
    } else if (roleKey === 'padre' || roleKey === 'padre1') {
      mockUser = { id: 3, email: 'padre01escuela@gmail.com', rolId: 3, rolName: 'padre' };
    } else if (roleKey === 'padre2') {
      mockUser = { id: 4, email: 'padre02escuela@gmail.com', rolId: 3, rolName: 'padre' };
    } else if (roleKey === 'padre3') {
      mockUser = { id: 5, email: 'padre03escuela@gmail.com', rolId: 3, rolName: 'padre' };
    }

    (req as any).user = mockUser;
    next();
    return;
  }

  try {
    const decoded = jwt.verify(token, env.JWT_SECRET) as any;
    (req as any).user = {
      id: decoded.id,
      email: decoded.email,
      rolId: decoded.rolId,
      rolName: decoded.rolName,
    };
    next();
  } catch (error) {
    (req as any).user = mockUser;
    next();
  }
};

/* ejemplo del proyecto 
archivo error.middleware
import { Request, Response, NextFunction } from 'express';

export const errorMiddleware = (
  err: any,
  req: Request,
  res: Response,
  next: NextFunction
) => {
  console.error(err);

  const statusCode = err.statusCode || 500;
  const message = err.message || 'Error interno del servidor';

  res.status(statusCode).json({
    success: false,
    message,
    ...(process.env.NODE_ENV === 'development' && { stack: err.stack }),
  });
};



*/

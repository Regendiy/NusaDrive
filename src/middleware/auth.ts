import type { Request, Response, NextFunction } from 'express';
import { verifySessionToken, type SessionTokenPayload } from '../utils/localAuth.ts';

export interface AuthRequest extends Request {
  user?: SessionTokenPayload;
}

export const requireAuth = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Sesi otentikasi diperlukan. Silakan masuk terlebih dahulu.' });
  }

  const token = authHeader.split('Bearer ')[1];
  const decoded = verifySessionToken(token);
  if (!decoded) {
    return res.status(401).json({ error: 'Sesi Anda telah berakhir. Silakan masuk kembali.' });
  }

  req.user = decoded;
  next();
};

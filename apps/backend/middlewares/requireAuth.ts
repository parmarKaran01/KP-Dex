import { fromNodeHeaders } from "better-auth/node";
import { auth } from "../libs/auth"
import type { NextFunction, Request, Response } from "express";

export async function requireAuth (req: Request, res: Response, next: NextFunction){
    try {
        const session = await auth.api.getSession({
          headers: fromNodeHeaders(req.headers),
        });
    
        if (!session) {
          res.status(401).json({
            error: "Unauthorized",
          });
          return;
        }
    
        res.locals.user = session.user;
        res.locals.session = session.session;
    
        next();
      } catch (error) {
        next(error);
      }
}
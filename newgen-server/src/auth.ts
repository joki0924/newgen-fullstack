import type { NextFunction, Request, Response } from "express";
import { randomBytes } from "node:crypto";
import { redis } from "./services.js";
import { User } from "./models.js";

export type AuthRequest = Request & { userId?: string; sessionId?: string };
export async function createSession(userId: string) { const token = randomBytes(32).toString("hex"); await redis.set(`session:${token}`, userId, { EX: 60 * 60 * 24 * 14 }); return token; }
export async function destroySession(token?: string) { if (token) await redis.del(`session:${token}`); }
export async function optionalAuth(req: AuthRequest, _res: Response, next: NextFunction) { const bearer = req.get("authorization")?.replace(/^Bearer\s+/i, ""); const token = bearer || req.cookies?.newgen_session; if (token) { const userId = await redis.get(`session:${token}`); if (userId) { req.userId = userId; req.sessionId = token; } } next(); }
export function requireAuth(req: AuthRequest, res: Response, next: NextFunction) { if (!req.userId) return res.status(401).json({ error: "Authentication required" }); next(); }
export async function requireAdmin(req: AuthRequest, res: Response, next: NextFunction) { if (!req.userId) return res.status(401).json({ error: "Authentication required" }); const user = await User.findById(req.userId).select("role").lean(); if (user?.role !== "admin") return res.status(403).json({ error: "Admin access required" }); next(); }


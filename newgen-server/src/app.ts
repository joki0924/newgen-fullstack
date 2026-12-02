import bcrypt from "bcryptjs";
import cookieParser from "cookie-parser";
import cors from "cors";
import express from "express";
import helmet from "helmet";
import { rateLimit } from "express-rate-limit";
import { z } from "zod";
import { optionalAuth, requireAdmin, requireAuth, createSession, destroySession, type AuthRequest } from "./auth.js";
import { Cart, Order, Product, Resource, Rfq, User, Vendor } from "./models.js";

export const app = express();
app.disable("x-powered-by");
app.use(helmet({ crossOriginResourcePolicy: false }));
app.use(cors({ origin: true, credentials: true }));
app.use(express.json({ limit: "200kb" }));
app.use(cookieParser());
app.use(optionalAuth);

const authLimit = rateLimit({ windowMs: 60_000, limit: 20, standardHeaders: true, legacyHeaders: false });
const asyncRoute = (handler: (req: any, res: any) => Promise<any>) => (req: any, res: any, next: any) => Promise.resolve(handler(req, res)).catch(next);
const pageSchema = z.coerce.number().int().min(1).default(1), limitSchema = z.coerce.number().int().min(1).max(100).default(24);
const pagination = (query: Record<string, unknown>) => { const page = pageSchema.parse(query.page), limit = limitSchema.parse(query.limit); return { page, limit, skip: (page - 1) * limit }; };
const paged = (items: unknown[], total: number, page: number, limit: number) => ({ items, pagination: { page, limit, total, pages: Math.max(1, Math.ceil(total / limit)), hasNext: page * limit < total, hasPrevious: page > 1 } });
const publicUser = (user: any) => ({ id: user.id, name: user.name, email: user.email, company: user.company, role: user.role, emailVerified: user.emailVerified });

app.get("/health", (_req, res) => res.json({ status: "ok", service: "newgen-server", stores: ["mongodb", "redis"] }));

app.get("/api/v1/products", asyncRoute(async (req, res) => {
  const { page, limit, skip } = pagination(req.query), filter: any = { published: true };
  if (req.query.category) filter.category = String(req.query.category);
  if (req.query.vendor) filter.vendorSlug = String(req.query.vendor);
  if (req.query.q) filter.$text = { $search: String(req.query.q) };
  const [items, total] = await Promise.all([Product.find(filter).sort(req.query.q ? { score: { $meta: "textScore" } } : { createdAt: -1 }).skip(skip).limit(limit).lean(), Product.countDocuments(filter)]);
  res.json(paged(items.map((p: any) => ({ ...p, id: p.sku, specs: Object.fromEntries(p.specs.map((s: any) => [s.key, s.value])) })), total, page, limit));
}));
app.get("/api/v1/products/:slug", asyncRoute(async (req, res) => { const p: any = await Product.findOne({ slug: req.params.slug, published: true }).lean(); if (!p) return res.status(404).json({ error: "Product not found" }); res.json({ ...p, id: p.sku, specs: Object.fromEntries(p.specs.map((s: any) => [s.key, s.value])) }); }));
app.get("/api/v1/categories", asyncRoute(async (_req, res) => res.json(await Product.distinct("category", { published: true }))));
app.get("/api/v1/resources", asyncRoute(async (req, res) => { const { page, limit, skip } = pagination(req.query), filter: any = {}; if (req.query.type) filter.type = String(req.query.type); const [items, total] = await Promise.all([Resource.find(filter).sort({ publishedAt: -1 }).skip(skip).limit(limit).lean(), Resource.countDocuments(filter)]); res.json(paged(items, total, page, limit)); }));
app.get("/api/v1/vendors", asyncRoute(async (req, res) => { const { page, limit, skip } = pagination(req.query), filter: any = {}; if (req.query.region) filter.region = String(req.query.region); if (req.query.q) filter.name = { $regex: String(req.query.q).replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), $options: "i" }; const [items, total] = await Promise.all([Vendor.find(filter).sort({ certified: -1, name: 1 }).skip(skip).limit(limit).lean(), Vendor.countDocuments(filter)]); res.json(paged(items, total, page, limit)); }));

const registerSchema = z.object({ name: z.string().min(2).max(80), email: z.email(), password: z.string().min(8).max(128), company: z.string().max(120).optional() });
app.post("/api/v1/auth/register", authLimit, asyncRoute(async (req, res) => { const data = registerSchema.parse(req.body); if (await User.exists({ email: data.email.toLowerCase() })) return res.status(409).json({ error: "Email already registered" }); const user: any = await User.create({ ...data, email: data.email.toLowerCase(), passwordHash: await bcrypt.hash(data.password, 12) }); const token = await createSession(user.id); res.cookie("newgen_session", token, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", maxAge: 14 * 86400000 }); res.status(201).json({ user: publicUser(user), token }); }));
app.post("/api/v1/auth/login", authLimit, asyncRoute(async (req, res) => { const data = z.object({ email: z.email(), password: z.string().min(1) }).parse(req.body); const user: any = await User.findOne({ email: data.email.toLowerCase() }); if (!user || !(await bcrypt.compare(data.password, user.passwordHash))) return res.status(401).json({ error: "Invalid email or password" }); const token = await createSession(user.id); res.cookie("newgen_session", token, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", maxAge: 14 * 86400000 }); res.json({ user: publicUser(user), token }); }));
app.post("/api/v1/auth/logout", asyncRoute(async (req: AuthRequest, res) => { await destroySession(req.sessionId); res.clearCookie("newgen_session"); res.status(204).end(); }));
app.get("/api/v1/auth/me", requireAuth, asyncRoute(async (req: AuthRequest, res) => { const user = await User.findById(req.userId); if (!user) return res.status(404).json({ error: "User not found" }); res.json({ user: publicUser(user) }); }));

app.get("/api/v1/cart", requireAuth, asyncRoute(async (req: AuthRequest, res) => { const cart: any = await Cart.findOneAndUpdate({ userId: req.userId }, { $setOnInsert: { items: [] } }, { upsert: true, returnDocument: "after" }).lean(); const products = await Product.find({ slug: { $in: cart.items.map((x: any) => x.productSlug) } }).lean(); res.json({ items: cart.items.map((item: any) => ({ ...item, product: products.find((p: any) => p.slug === item.productSlug) })) }); }));
app.post("/api/v1/cart/items", requireAuth, asyncRoute(async (req: AuthRequest, res) => { const data = z.object({ productSlug: z.string(), quantity: z.number().int().min(1).max(99).default(1) }).parse(req.body); if (!(await Product.exists({ slug: data.productSlug }))) return res.status(404).json({ error: "Product not found" }); const cart: any = await Cart.findOne({ userId: req.userId }); if (!cart) await Cart.create({ userId: req.userId, items: [data] }); else { const item = cart.items.find((x: any) => x.productSlug === data.productSlug); if (item) item.quantity = Math.min(99, item.quantity + data.quantity); else cart.items.push(data); await cart.save(); } res.status(201).json({ status: "added" }); }));
app.patch("/api/v1/cart/items/:slug", requireAuth, asyncRoute(async (req: AuthRequest, res) => { const { quantity } = z.object({ quantity: z.number().int().min(1).max(99) }).parse(req.body); await Cart.updateOne({ userId: req.userId, "items.productSlug": req.params.slug }, { $set: { "items.$.quantity": quantity } }); res.json({ status: "updated" }); }));
app.delete("/api/v1/cart/items/:slug", requireAuth, asyncRoute(async (req: AuthRequest, res) => { await Cart.updateOne({ userId: req.userId }, { $pull: { items: { productSlug: req.params.slug } } }); res.status(204).end(); }));

const rfqSchema = z.object({ name: z.string().min(2), email: z.email(), company: z.string().min(2), productSlugs: z.array(z.string()).min(1), message: z.string().max(2000).optional() });
app.post("/api/v1/quotes", asyncRoute(async (req: AuthRequest, res) => { const data = rfqSchema.parse(req.body), reference = `RFQ-${Date.now().toString(36).toUpperCase()}`; await Rfq.create({ ...data, userId: req.userId, reference }); res.status(201).json({ id: reference, status: "received" }); }));
app.get("/api/v1/quotes", requireAuth, asyncRoute(async (req: AuthRequest, res) => res.json({ items: await Rfq.find({ userId: req.userId }).sort({ createdAt: -1 }).lean() })));
app.post("/api/v1/orders", requireAuth, asyncRoute(async (req: AuthRequest, res) => { const cart: any = await Cart.findOne({ userId: req.userId }); if (!cart?.items.length) return res.status(400).json({ error: "Cart is empty" }); const products: any[] = await Product.find({ slug: { $in: cart.items.map((i: any) => i.productSlug) } }).lean(); const total = cart.items.reduce((sum: number, i: any) => sum + (products.find(p => p.slug === i.productSlug)?.price ?? 0) * i.quantity, 0), reference = `ORD-${Date.now().toString(36).toUpperCase()}`; const order = await Order.create({ userId: req.userId, reference, items: cart.items, total }); cart.items = []; await cart.save(); res.status(201).json(order); }));
app.get("/api/v1/orders", requireAuth, asyncRoute(async (req: AuthRequest, res) => res.json({ items: await Order.find({ userId: req.userId }).sort({ createdAt: -1 }).lean() })));

app.post("/api/v1/admin/products", requireAdmin, asyncRoute(async (req, res) => { const data = z.object({ sku:z.string().min(2),slug:z.string().min(2),name:z.string().min(2),category:z.string().min(2),vendorSlug:z.string().min(2),summary:z.string(),price:z.number().nullable(),stock:z.number().int().min(0).default(0) }).parse(req.body); const product = await Product.create({ ...data, quoteOnly:data.price===null, specs:[], published:true }); res.status(201).json(product); }));
app.patch("/api/v1/admin/products/:slug", requireAdmin, asyncRoute(async (req,res)=>{const changes=z.object({name:z.string().min(2).optional(),price:z.number().nullable().optional(),stock:z.number().int().min(0).optional(),published:z.boolean().optional()}).parse(req.body);const product=await Product.findOneAndUpdate({slug:req.params.slug},{$set:changes},{returnDocument:"after"});if(!product)return res.status(404).json({error:"Product not found"});res.json(product)}));
app.get("/api/v1/admin/orders", requireAdmin, asyncRoute(async (_req,res)=>res.json({items:await Order.find().sort({createdAt:-1}).limit(200).lean()})));
app.patch("/api/v1/admin/orders/:reference", requireAdmin, asyncRoute(async (req,res)=>{const {status}=z.object({status:z.enum(["submitted","confirmed","processing","shipped","completed","cancelled"])}).parse(req.body);const order=await Order.findOneAndUpdate({reference:req.params.reference},{$set:{status}},{returnDocument:"after"});if(!order)return res.status(404).json({error:"Order not found"});res.json(order)}));
app.get("/api/v1/admin/quotes", requireAdmin, asyncRoute(async (_req,res)=>res.json({items:await Rfq.find().sort({createdAt:-1}).limit(200).lean()})));
app.patch("/api/v1/admin/quotes/:reference", requireAdmin, asyncRoute(async (req,res)=>{const {status}=z.object({status:z.enum(["received","reviewing","quoted","accepted","closed"])}).parse(req.body);const quote=await Rfq.findOneAndUpdate({reference:req.params.reference},{$set:{status}},{returnDocument:"after"});if(!quote)return res.status(404).json({error:"Quote not found"});res.json(quote)}));

app.use((error: any, _req: express.Request, res: express.Response, _next: express.NextFunction) => { if (error instanceof z.ZodError) return res.status(400).json({ error: "Invalid request", details: error.flatten() }); console.error(error); res.status(500).json({ error: "Internal server error" }); });


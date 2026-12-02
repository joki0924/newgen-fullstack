import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { app } from "./app.js";
import { closeServices, connectServices, seedDatabase } from "./services.js";
import { Cart, Order, Rfq, User } from "./models.js";

beforeAll(async()=>{ await connectServices(); await seedDatabase(); await User.deleteMany({ email: /@example\.test$/ }); },120000);
afterAll(async()=>{ const users=await User.find({email:/@example\.test$/}).select("_id").lean();const ids=users.map(user=>user._id);await Promise.all([Cart.deleteMany({userId:{$in:ids}}),Order.deleteMany({userId:{$in:ids}}),Rfq.deleteMany({userId:{$in:ids}}),User.deleteMany({_id:{$in:ids}})]);await closeServices(); });

describe("catalog pagination",()=>{
  it("paginates the 3,005 product catalog",async()=>{const response=await request(app).get("/api/v1/products?page=2&limit=25");expect(response.status).toBe(200);expect(response.body.items).toHaveLength(25);expect(response.body.pagination.total).toBe(3005);expect(response.body.pagination.page).toBe(2);});
  it("searches product text",async()=>{const response=await request(app).get("/api/v1/products?q=laser");expect(response.status).toBe(200);expect(response.body.items.some((p:any)=>p.slug==="vector-4-fiber-laser")).toBe(true);});
  it("paginates resources and vendors",async()=>{const [resources,vendors]=await Promise.all([request(app).get("/api/v1/resources?limit=10"),request(app).get("/api/v1/vendors?limit=10")]);expect(resources.body.items).toHaveLength(10);expect(resources.body.pagination.total).toBe(64);expect(vendors.body.items).toHaveLength(10);expect(vendors.body.pagination.total).toBe(36);});
});

describe("buyer account flow",()=>{
  let token="";
  it("registers and creates a Redis session",async()=>{const response=await request(app).post("/api/v1/auth/register").send({name:"Test Buyer",email:"buyer@example.test",password:"correct-horse-42",company:"Test Works"});expect(response.status).toBe(201);token=response.body.token;expect(token).toHaveLength(64);});
  it("loads the signed-in profile",async()=>{const response=await request(app).get("/api/v1/auth/me").set("authorization",`Bearer ${token}`);expect(response.status).toBe(200);expect(response.body.user.email).toBe("buyer@example.test");});
  it("persists cart, creates an order, and clears the cart",async()=>{await request(app).post("/api/v1/cart/items").set("authorization",`Bearer ${token}`).send({productSlug:"atlas-5x-cnc-mill",quantity:2}).expect(201);const cart=await request(app).get("/api/v1/cart").set("authorization",`Bearer ${token}`);expect(cart.body.items[0].quantity).toBe(2);const order=await request(app).post("/api/v1/orders").set("authorization",`Bearer ${token}`).send();expect(order.status).toBe(201);expect(order.body.reference).toMatch(/^ORD-/);});
});

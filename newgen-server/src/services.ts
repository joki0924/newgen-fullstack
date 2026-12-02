import mongoose from "mongoose";
import { createClient } from "redis";
import { products as featuredProducts } from "./catalog.js";
import { Product, Resource, Vendor } from "./models.js";

export const redis = createClient({ url: process.env.REDIS_URL ?? "redis://127.0.0.1:6379" });
redis.on("error", error => console.error("Redis error", error.message));

const categories = ["Machining", "Turning", "Fabrication", "EDM", "Automation", "Metrology", "Tooling", "Workholding"];
const vendorNames = ["NewGen Systems", "Titan Tooling", "Apex Motion", "Vector Photonics", "Forge Workholding", "Nova Automation"];

export async function connectServices() {
  if (mongoose.connection.readyState === 0) await mongoose.connect(process.env.MONGODB_URI ?? "mongodb://127.0.0.1:27017/newgen");
  if (!redis.isOpen) await redis.connect();
}

export async function seedDatabase() {
  if (await Product.estimatedDocumentCount() === 0) {
    const base = featuredProducts.map((p, index) => ({ sku: p.id, slug: p.slug, name: p.name, category: p.category, vendorSlug: "newgen-systems", summary: p.summary, price: p.price, quoteOnly: p.price === null, badge: p.badge, image: p.image, stock: 4 + index, specs: Object.entries(p.specs).map(([key, value]) => ({ key, value })) }));
    const generated = Array.from({ length: 2999 }, (_, index) => {
      const n = index + 7, category = categories[index % categories.length], vendor = vendorNames[index % vendorNames.length];
      return { sku: `NG-${String(n).padStart(4, "0")}`, slug: `${category.toLowerCase()}-system-${n}`, name: `${category.toUpperCase()} System ${n}`, category, vendorSlug: vendor.toLowerCase().replaceAll(" ", "-"), summary: `Production-ready ${category.toLowerCase()} platform configured for precision manufacturing.`, price: index % 9 === 0 ? null : 18000 + (index % 140) * 1250, quoteOnly: index % 9 === 0, image: "/machines/generic.svg", stock: index % 23, specs: [{ key: "Series", value: `S${(index % 24) + 1}` }, { key: "Lead time", value: `${4 + (index % 12)} weeks` }] };
    });
    await Product.insertMany([...base, ...generated], { ordered: false });
  }
  if (await Vendor.estimatedDocumentCount() === 0) await Vendor.insertMany(Array.from({ length: 36 }, (_, i) => { const root = vendorNames[i % vendorNames.length]; return { slug: `${root.toLowerCase().replaceAll(" ", "-")}-${i + 1}`, name: `${root} ${i + 1}`, specialty: categories[i % categories.length], region: ["North America", "Europe", "Asia Pacific"][i % 3], description: `Certified production partner for ${categories[i % categories.length].toLowerCase()} systems.`, certified: i % 5 !== 0, logo: "/vendor.svg" }; }));
  if (await Resource.estimatedDocumentCount() === 0) await Resource.insertMany(Array.from({ length: 64 }, (_, i) => ({ slug: `resource-${i + 1}`, title: `${["Application guide", "Case study", "Technical brief", "Maintenance guide"][i % 4]} ${i + 1}`, type: ["guide", "case-study", "technical", "service"][i % 4], summary: "Practical production guidance from NewGen applications specialists.", category: categories[i % categories.length], readingMinutes: 4 + (i % 14), publishedAt: new Date(Date.now() - i * 86400000) })));
}

export async function closeServices() {
  if (redis.isOpen) await redis.quit();
  if (mongoose.connection.readyState !== 0) await mongoose.disconnect();
}


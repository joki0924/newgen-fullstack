import mongoose, { Schema } from "mongoose";

const timestamps = { timestamps: true, versionKey: false } as const;

const specSchema = new Schema({ key: { type: String, required: true }, value: { type: String, required: true } }, { _id: false });
const productSchema = new Schema({
  sku: { type: String, unique: true, index: true }, slug: { type: String, unique: true, index: true },
  name: { type: String, required: true, index: true }, category: { type: String, required: true, index: true },
  vendorSlug: { type: String, required: true, index: true }, summary: String, price: Number, quoteOnly: { type: Boolean, default: false },
  badge: String, image: String, stock: { type: Number, default: 0 }, specs: [specSchema], published: { type: Boolean, default: true }
}, timestamps);
productSchema.index({ name: "text", summary: "text", category: "text", sku: "text" });

const userSchema = new Schema({
  name: { type: String, required: true }, email: { type: String, required: true, unique: true, lowercase: true, index: true },
  passwordHash: { type: String, required: true }, company: String, role: { type: String, enum: ["buyer", "admin", "vendor"], default: "buyer" }, emailVerified: { type: Boolean, default: false }
}, timestamps);
const cartItemSchema = new Schema({ productSlug: { type: String, required: true }, quantity: { type: Number, min: 1, max: 99, default: 1 } }, { _id: false });
const cartSchema = new Schema({ userId: { type: Schema.Types.ObjectId, unique: true, index: true }, items: [cartItemSchema] }, timestamps);
const vendorSchema = new Schema({ slug: { type: String, unique: true, index: true }, name: String, specialty: String, region: String, description: String, certified: Boolean, logo: String }, timestamps);
const resourceSchema = new Schema({ slug: { type: String, unique: true, index: true }, title: String, type: { type: String, index: true }, summary: String, category: String, readingMinutes: Number, publishedAt: Date }, timestamps);
const rfqSchema = new Schema({ userId: Schema.Types.ObjectId, name: String, email: String, company: String, message: String, productSlugs: [String], status: { type: String, default: "received" }, reference: { type: String, unique: true } }, timestamps);
const orderSchema = new Schema({ userId: { type: Schema.Types.ObjectId, index: true }, reference: { type: String, unique: true }, items: [cartItemSchema], total: Number, status: { type: String, default: "submitted" } }, timestamps);

export const Product = mongoose.models.Product || mongoose.model("Product", productSchema);
export const User = mongoose.models.User || mongoose.model("User", userSchema);
export const Cart = mongoose.models.Cart || mongoose.model("Cart", cartSchema);
export const Vendor = mongoose.models.Vendor || mongoose.model("Vendor", vendorSchema);
export const Resource = mongoose.models.Resource || mongoose.model("Resource", resourceSchema);
export const Rfq = mongoose.models.Rfq || mongoose.model("Rfq", rfqSchema);
export const Order = mongoose.models.Order || mongoose.model("Order", orderSchema);


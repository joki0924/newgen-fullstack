import type { CartItem, Paged, Product, Resource, User, Vendor } from "./types";
const origin=import.meta.env.VITE_NEWGEN_API_ORIGIN??"";
let token=typeof localStorage!=="undefined"?(localStorage.getItem("newgen_token")??""):"";
const headers=()=>({"content-type":"application/json",...(token?{authorization:`Bearer ${token}`}:{})});
async function json<T>(path:string,init?:RequestInit):Promise<T>{const response=await fetch(`${origin}${path}`,{credentials:"include",...init,headers:{...headers(),...(init?.headers??{})}});if(!response.ok){const body=await response.json().catch(()=>({}));throw new Error(body.error??"Request failed")}return response.status===204?undefined as T:response.json()}
export function setToken(next:string){token=next;if(typeof localStorage!=="undefined"){if(next)localStorage.setItem("newgen_token",next);else localStorage.removeItem("newgen_token")}}
export const getProducts=(params:{page?:number;limit?:number;q?:string;category?:string}={})=>json<Paged<Product>>(`/api/v1/products?${new URLSearchParams(Object.entries(params).filter(([,v])=>v!==undefined&&v!=="").map(([k,v])=>[k,String(v)]))}`);
export const getCategories=()=>json<string[]>("/api/v1/categories");
export const getResources=(page=1)=>json<Paged<Resource>>(`/api/v1/resources?page=${page}&limit=8`);
export const getVendors=(page=1)=>json<Paged<Vendor>>(`/api/v1/vendors?page=${page}&limit=8`);
export const register=(body:{name:string;email:string;password:string;company?:string})=>json<{user:User;token:string}>("/api/v1/auth/register",{method:"POST",body:JSON.stringify(body)});
export const login=(body:{email:string;password:string})=>json<{user:User;token:string}>("/api/v1/auth/login",{method:"POST",body:JSON.stringify(body)});
export const me=()=>json<{user:User}>("/api/v1/auth/me");
export const logout=()=>json<void>("/api/v1/auth/logout",{method:"POST"}).finally(()=>setToken(""));
export const getCart=()=>json<{items:CartItem[]}>("/api/v1/cart");
export const addCartItem=(productSlug:string,quantity=1)=>json<{status:string}>("/api/v1/cart/items",{method:"POST",body:JSON.stringify({productSlug,quantity})});
export const createOrder=()=>json<{reference:string}>("/api/v1/orders",{method:"POST"});
export const getOrders=()=>json<{items:Array<{_id:string;reference:string;total:number;status:string;createdAt:string}>}>("/api/v1/orders");
export const getQuotes=()=>json<{items:Array<{_id:string;reference:string;status:string;productSlugs:string[];createdAt:string}>}>("/api/v1/quotes");
export async function sendQuote(body:unknown):Promise<{id:string}>{return json("/api/v1/quotes",{method:"POST",body:JSON.stringify(body)})}

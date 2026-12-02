import { describe, expect, it } from "vitest";
import { matchesProduct } from "./App";
import type { Product } from "./types";

const product: Product = {id:"NG-1",slug:"atlas",name:"Atlas CNC Mill",category:"Machining",summary:"Five-axis precision",price:1,image:"",specs:{}};

describe("catalog filtering",()=>{
  it("matches search text without case sensitivity",()=>expect(matchesProduct(product,"FIVE-axis","All")).toBe(true));
  it("applies the selected category",()=>expect(matchesProduct(product,"","Turning")).toBe(false));
});

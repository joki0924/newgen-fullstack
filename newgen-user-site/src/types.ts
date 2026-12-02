export type Product={id:string;slug:string;name:string;category:string;summary:string;price:number|null;badge?:string;image:string;specs:Record<string,string>};
export type Pagination={page:number;limit:number;total:number;pages:number;hasNext:boolean;hasPrevious:boolean};
export type Paged<T>={items:T[];pagination:Pagination};
export type Resource={_id:string;slug:string;title:string;type:string;summary:string;category:string;readingMinutes:number;publishedAt:string};
export type Vendor={_id:string;slug:string;name:string;specialty:string;region:string;description:string;certified:boolean;logo:string};
export type User={id:string;name:string;email:string;company?:string;role:"buyer"|"admin"|"vendor";emailVerified:boolean};
export type CartItem={productSlug:string;quantity:number;product:Product};


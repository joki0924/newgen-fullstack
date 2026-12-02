# NewGen Full Stack

An original industrial-equipment commerce platform with a TypeScript API and React storefront.

## Development

```sh
npm install
npm run services:up
npm run dev
```

The API runs on `http://localhost:4000`; the storefront runs on `http://localhost:3000` and proxies `/api` to the API. Copy `.env.example` to `.env` only when local overrides are needed. Paid UI registry credentials are optional and must remain outside Git.

MongoDB stores the 3,005-product catalog, vendors, resources, buyers, carts, RFQs, and orders. Redis stores expiring buyer sessions. The first API start seeds the development catalog and directories idempotently.

Buyer endpoints cover registration, sign-in/out, profile, persistent cart, quote history, and orders. Admin endpoints under `/api/v1/admin` require an authenticated user with the `admin` role and support product, pricing, order, and RFQ operations.

## Checks

```sh
npm run typecheck
npm test
npm run build
```


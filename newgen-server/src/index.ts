import { app } from "./app.js";
import { connectServices, seedDatabase } from "./services.js";
import { closeServices } from "./services.js";
const port = Number(process.env.PORT ?? 4000);
await connectServices();
await seedDatabase();
const server=app.listen(port,"0.0.0.0",()=>console.log(`NewGen API listening on http://0.0.0.0:${port}`));
for(const signal of ["SIGINT","SIGTERM"] as const)process.on(signal,()=>server.close(async()=>{await closeServices();process.exit(0)}));


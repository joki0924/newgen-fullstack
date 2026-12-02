export type Product = {
  id: string; slug: string; name: string; category: string; summary: string;
  price: number | null; badge?: string; image: string; specs: Record<string, string>;
};

const raw: Omit<Product, "id">[] = [
  {slug:"atlas-5x-cnc-mill",name:"ATLAS 5X CNC Mill",category:"Machining",summary:"Five-axis machining center engineered for high-mix precision production.",price:189500,badge:"Flagship",image:"/machines/atlas.svg",specs:{Travel:"760 × 610 × 560 mm",Spindle:"18,000 RPM",Accuracy:"±3 μm",Controller:"NG Motion Pro"}},
  {slug:"forge-260-turning-center",name:"FORGE 260 Turning Center",category:"Turning",summary:"Rigid, thermally stable turning for unattended production cells.",price:126900,image:"/machines/forge.svg",specs:{Swing:"520 mm",Chuck:"260 mm",Spindle:"4,500 RPM",Turret:"12 station"}},
  {slug:"vector-4-fiber-laser",name:"VECTOR 4 Fiber Laser",category:"Fabrication",summary:"High-throughput sheet cutting with intelligent nesting and live monitoring.",price:null,badge:"Request quote",image:"/machines/vector.svg",specs:{Power:"4 kW",Bed:"1500 × 3000 mm",Repeatability:"±0.02 mm",Automation:"Optional tower"}},
  {slug:"pulse-edm-450",name:"PULSE EDM 450",category:"EDM",summary:"Fine-finish die-sinking EDM with adaptive spark control.",price:89900,image:"/machines/pulse.svg",specs:{Tank:"900 × 650 mm",Travel:"450 × 350 × 350 mm",Finish:"Ra 0.1 μm",Electrodes:"16 position"}},
  {slug:"nova-cobot-cell",name:"NOVA Cobot Cell",category:"Automation",summary:"A modular tending cell that deploys across NewGen machines.",price:42900,badge:"Quick deploy",image:"/machines/nova.svg",specs:{Payload:"20 kg",Reach:"1750 mm",Setup:"Under 1 shift",Safety:"Power & force limited"}},
  {slug:"apex-cmm-86",name:"APEX CMM 86",category:"Metrology",summary:"Shop-floor dimensional inspection with temperature compensation.",price:68400,image:"/machines/apex.svg",specs:{Volume:"800 × 600 × 600 mm",MPE:"1.7 + L/350 μm",Probe:"5-axis tactile",Rating:"IP54"}}
];

export const products: Product[] = raw.map((product, index) => ({id:`NG-${String(index + 1).padStart(4,"0")}`,...product}));


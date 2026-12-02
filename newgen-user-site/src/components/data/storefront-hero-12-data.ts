export const routineHeroCopy = {
  eyebrow: 'NewGen production systems',
  headline: { lead: 'Precision that', accent: 'moves industry.' },
  lede: 'Machine tools, automation, and inspection engineered as one accountable production ecosystem. Select a system to compare its defining capability.',
  primaryCta: { label: 'Shop equipment', href: '#equipment' },
  secondaryCta: { label: 'Explore solutions', href: '#solutions' },
  stepHint: 'Select a platform',
  ratingLabel: 'measured service response across 38 regions',
  rating: '24/7',
}

export type RoutineIngredient = { name: string; strength: string }
export type RoutineStep = { id: string; step: number; name: string; role: string; price: string; image: string; imageAlt: string; claim: string; ingredients: RoutineIngredient[] }

const shotSize = 'q=80&w=900&h=1200&fit=crop&auto=format'

export const routineSteps: RoutineStep[] = [
  { id: 'atlas', step: 1, name: 'ATLAS 5X', role: '5-axis machining', price: '$189.5K', image: `https://images.unsplash.com/photo-1565008447742-97f6f38c985c?${shotSize}`, imageAlt: 'Precision industrial machining equipment on a production floor', claim: 'High-mix five-axis machining with thermal compensation and direct-drive dynamics.', ingredients: [{ name: 'Spindle', strength: '18K RPM' }, { name: 'Accuracy', strength: '±3 μm' }] },
  { id: 'forge', step: 2, name: 'FORGE 260', role: 'Production turning', price: '$126.9K', image: `https://images.unsplash.com/photo-1581092160607-ee22621dd758?${shotSize}`, imageAlt: 'Automated turning center in a modern factory', claim: 'Rigid, thermally stable turning engineered for unattended production cells.', ingredients: [{ name: 'Chuck', strength: '260 mm' }, { name: 'Turret', strength: '12 station' }] },
  { id: 'vector', step: 3, name: 'VECTOR 4', role: 'Fiber laser', price: 'RFQ', image: `https://images.unsplash.com/photo-1567789884554-0b844b597180?${shotSize}`, imageAlt: 'Fiber laser cutting equipment working on metal sheet', claim: 'High-throughput sheet cutting with intelligent nesting and live monitoring.', ingredients: [{ name: 'Laser source', strength: '4 kW' }, { name: 'Bed', strength: '3 × 1.5 m' }] },
  { id: 'nova', step: 4, name: 'NOVA CELL', role: 'Automation', price: '$42.9K', image: `https://images.unsplash.com/photo-1561144257-e32e8efc6c4f?${shotSize}`, imageAlt: 'Industrial robot tending a production machine', claim: 'A modular tending cell that deploys across the NewGen equipment family.', ingredients: [{ name: 'Payload', strength: '20 kg' }, { name: 'Reach', strength: '1750 mm' }] },
  { id: 'apex', step: 5, name: 'APEX CMM 86', role: 'Metrology', price: '$68.4K', image: `https://images.unsplash.com/photo-1581092160562-40aa08e78837?${shotSize}`, imageAlt: 'Precision inspection system measuring a manufactured component', claim: 'Shop-floor dimensional inspection with active temperature compensation.', ingredients: [{ name: 'Volume', strength: '800×600' }, { name: 'MPE', strength: '1.7+L/350 μm' }] },
]

export type RoutineProof = { value: string; label: string }
export const routineProof: RoutineProof[] = [
  { value: '±3 μm', label: 'positioning accuracy on the ATLAS platform' },
  { value: '98.7%', label: 'productive uptime in a typical automated shift' },
  { value: '38', label: 'service regions backed by applications specialists' },
]

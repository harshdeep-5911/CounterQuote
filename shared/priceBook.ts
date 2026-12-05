import type { CutoutKind, EdgeProfileId } from './design';

// Sample rates for a mid-priced US stone shop, late 2026. Every shop sets its
// own; these come from published cost guides, picked from the
// middle of each range. Material rates are *installed* prices: slab, fabrication,
// templating and install together, which is how most shops quote per sq ft.

export interface Material {
  id: string;
  name: string;
  family: 'Granite' | 'Quartz' | 'Marble' | 'Quartzite';
  /** Installed price per square foot. */
  pricePerSqFt: number;
  note: string;
  /** Colours for the drawing's stone texture. */
  swatch: { base: string; fleck: string[]; vein?: string };
}

export interface EdgeProfile {
  id: EdgeProfileId;
  name: string;
  /** Upcharge per linear foot of finished edge. 0 = included in the sq ft price. */
  pricePerFt: number;
  note: string;
}

export interface CutoutType {
  kind: CutoutKind;
  name: string;
  price: number;
  /** Size of the hole, to draw it and check it fits: along the run × front-to-back. */
  width: number;
  depth: number;
  /** Sinks get faucet holes; a cooktop or outlet doesn't. */
  takesFaucetHoles: boolean;
  /** One line on what it is, for the picker. */
  description: string;
}

export interface PriceBook {
  materials: Material[];
  edges: EdgeProfile[];
  cutouts: CutoutType[];
  faucetHole: number;
  radiusCorner: number;
  /** Removing and hauling away the old counters, per sq ft. */
  tearOutPerSqFt: number;
  /** Shops won't take a job below this; small vanities usually hit it. */
  minimumJob: number;
  /** Typical usable slab, used only to estimate seams and slab count. */
  slab: { length: number; width: number };
  /** Who the quote comes from; printed on the customer PDF. */
  shop: ShopDetails;
}

export interface ShopDetails {
  name: string;
  phone: string;
  email: string;
  address: string;
  /** How many days a quote stays valid. */
  quoteValidDays: number;
}

export const PRICE_BOOK: PriceBook = {
  materials: [
    { id: 'granite-1', name: 'Granite, Level 1', family: 'Granite', pricePerSqFt: 55, note: 'Common colours, e.g. speckled greys and tans', swatch: { base: '#b9b2a6', fleck: ['#6f675c', '#e7e2d8', '#3e3a35'] } },
    { id: 'granite-2', name: 'Granite, Level 2', family: 'Granite', pricePerSqFt: 72, note: 'More movement, fewer quarries', swatch: { base: '#5c5752', fleck: ['#2b2826', '#a39b90', '#d6cfc4'] } },
    { id: 'granite-3', name: 'Granite, Level 3', family: 'Granite', pricePerSqFt: 95, note: 'Exotic and rare slabs', swatch: { base: '#2c2b30', fleck: ['#8a7a5c', '#5a5560', '#c9b98f'] } },
    { id: 'quartz-1', name: 'Quartz, Group 1', family: 'Quartz', pricePerSqFt: 65, note: 'Solid colours and fine speckle', swatch: { base: '#ecebe7', fleck: ['#c9c6bf', '#dad8d2'] } },
    { id: 'quartz-2', name: 'Quartz, Group 2', family: 'Quartz', pricePerSqFt: 85, note: 'Light veining', swatch: { base: '#f3f2ee', fleck: ['#d8d5cf'], vein: '#b9b4ab' } },
    { id: 'quartz-3', name: 'Quartz, Group 3', family: 'Quartz', pricePerSqFt: 110, note: 'Bold, marble-look veining', swatch: { base: '#f7f6f3', fleck: ['#e2dfda'], vein: '#8f8a83' } },
    { id: 'marble', name: 'Marble (Carrara)', family: 'Marble', pricePerSqFt: 100, note: 'Soft, etches; needs sealing', swatch: { base: '#eeeeec', fleck: ['#d9d9d6'], vein: '#9ea3a8' } },
    { id: 'quartzite', name: 'Quartzite', family: 'Quartzite', pricePerSqFt: 120, note: 'Very hard, slow to cut', swatch: { base: '#e4ddd2', fleck: ['#cfc4b3'], vein: '#a89a85' } },
  ],
  edges: [
    { id: 'eased', name: 'Eased (square)', pricePerFt: 0, note: 'Square, with the sharp edge softened' },
    { id: 'bevel', name: 'Bevel', pricePerFt: 8, note: 'Angled top edge' },
    { id: 'bullnose', name: 'Full bullnose', pricePerFt: 15, note: 'Fully rounded' },
    { id: 'ogee', name: 'Ogee', pricePerFt: 28, note: 'Decorative S-curve' },
    { id: 'mitered', name: 'Mitered (thick look)', pricePerFt: 40, note: 'Second strip glued under the edge' },
  ],
  cutouts: [
    { kind: 'undermount', name: 'Undermount sink', price: 250, width: 30, depth: 17, takesFaucetHoles: true, description: 'Hangs under the stone; the cut edge is polished' },
    { kind: 'dropin', name: 'Drop-in sink', price: 150, width: 33, depth: 19, takesFaucetHoles: true, description: 'Rim sits on top of the stone; rough cut is hidden' },
    { kind: 'farmhouse', name: 'Farmhouse sink', price: 350, width: 33, depth: 19, takesFaucetHoles: true, description: 'Apron-front sink; the stone stops at its front' },
    { kind: 'vanity', name: 'Vanity / bar sink', price: 175, width: 18, depth: 14, takesFaucetHoles: true, description: 'Small oval basin for a bathroom or bar' },
    { kind: 'cooktop', name: 'Cooktop', price: 150, width: 30, depth: 20, takesFaucetHoles: false, description: 'Opening for a drop-in gas or electric cooktop' },
    { kind: 'outlet', name: 'Pop-up outlet', price: 75, width: 4, depth: 4, takesFaucetHoles: false, description: 'Power outlet that pops up out of the counter' },
  ],
  faucetHole: 35,
  radiusCorner: 50,
  tearOutPerSqFt: 10,
  minimumJob: 750,
  slab: { length: 126, width: 63 },
  // Placeholder details (555-01xx numbers are reserved for fiction); the shop edits these.
  shop: {
    name: 'CounterQuote Stone Studio',
    phone: '(555) 010-0199',
    email: 'quotes@example.com',
    address: '100 Quarry Lane, Springfield',
    quoteValidDays: 30,
  },
};

/**
 * What a shop is allowed to change: prices and its own details. Names, sizes
 * and the list of options stay fixed, so a saved rate can never break a design.
 */
export interface RateChanges {
  materials?: { id: string; pricePerSqFt: number }[];
  edges?: { id: string; pricePerFt: number }[];
  cutouts?: { kind: string; price: number }[];
  faucetHole?: number;
  radiusCorner?: number;
  tearOutPerSqFt?: number;
  minimumJob?: number;
  shop?: Partial<ShopDetails>;
}

/** Lays saved rates over the defaults, matching options by id. Unknown ids are ignored. */
export function applyRates(base: PriceBook, changes: RateChanges): PriceBook {
  const priceOf = <T,>(list: T[] | undefined, key: (t: T) => string, value: (t: T) => number) =>
    new Map((list ?? []).map((t) => [key(t), value(t)]));
  const materials = priceOf(changes.materials, (m) => m.id, (m) => m.pricePerSqFt);
  const edges = priceOf(changes.edges, (e) => e.id, (e) => e.pricePerFt);
  const cutouts = priceOf(changes.cutouts, (c) => c.kind, (c) => c.price);
  return {
    ...base,
    materials: base.materials.map((m) => ({ ...m, pricePerSqFt: materials.get(m.id) ?? m.pricePerSqFt })),
    edges: base.edges.map((e) => ({ ...e, pricePerFt: edges.get(e.id) ?? e.pricePerFt })),
    cutouts: base.cutouts.map((c) => ({ ...c, price: cutouts.get(c.kind) ?? c.price })),
    faucetHole: changes.faucetHole ?? base.faucetHole,
    radiusCorner: changes.radiusCorner ?? base.radiusCorner,
    tearOutPerSqFt: changes.tearOutPerSqFt ?? base.tearOutPerSqFt,
    minimumJob: changes.minimumJob ?? base.minimumJob,
    shop: { ...base.shop, ...changes.shop },
  };
}

export const findMaterial = (id: string, book = PRICE_BOOK) => book.materials.find((m) => m.id === id);
export const findEdge = (id: string, book = PRICE_BOOK) => book.edges.find((e) => e.id === id);
export const findCutout = (kind: string, book = PRICE_BOOK) => book.cutouts.find((c) => c.kind === kind);

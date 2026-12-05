import { z } from 'zod';
import { JOB_STATUSES } from '../../shared/jobs';

// Checks what the browser sends before it reaches the database. The shape
// mirrors `Design` in shared/design.ts; the pricing then checks the geometry.

const inches = z.number().finite().min(0).max(1200);

export const designSchema = z.object({
  shape: z.enum(['rect', 'L', 'U']),
  runs: z.array(z.object({ length: inches, depth: inches })).min(1).max(3),
  materialId: z.string().min(1),
  edgeProfile: z.enum(['eased', 'bevel', 'bullnose', 'ogee', 'mitered']),
  walls: z.array(z.boolean()).max(8),
  roundedCorners: z.array(z.boolean()).max(8),
  backsplashHeight: z.number().finite().min(0).max(96),
  cutouts: z
    .array(
      z.object({
        id: z.string().min(1).max(40),
        kind: z.enum(['undermount', 'dropin', 'farmhouse', 'vanity', 'cooktop', 'outlet']),
        run: z.number().int().min(0).max(2),
        faucetHoles: z.number().int().min(0).max(5),
        position: z.number().finite().min(0).max(1200).optional(),
      }),
    )
    .max(12),
  tearOut: z.boolean(),
});

export const jobSchema = z.object({
  customerName: z.string().trim().min(1, 'Customer name is required.').max(120),
  design: designSchema,
  // Optional so an older client's save doesn't wipe them; left out = unchanged.
  status: z.enum(JOB_STATUSES).optional(),
  notes: z.string().max(2000).optional(),
});

// Rates a shop can change. Prices are dollars, never negative, with a sane ceiling.
const price = z.number().finite().min(0).max(100000);

export const rateChangesSchema = z.object({
  materials: z.array(z.object({ id: z.string(), pricePerSqFt: price })).max(50).optional(),
  edges: z.array(z.object({ id: z.string(), pricePerFt: price })).max(50).optional(),
  cutouts: z.array(z.object({ kind: z.string(), price })).max(50).optional(),
  faucetHole: price.optional(),
  radiusCorner: price.optional(),
  tearOutPerSqFt: price.optional(),
  minimumJob: price.optional(),
  shop: z
    .object({
      name: z.string().trim().min(1, 'Shop name is required.').max(80),
      phone: z.string().trim().max(40),
      email: z.string().trim().max(80),
      address: z.string().trim().max(160),
      quoteValidDays: z.number().int().min(1).max(365),
    })
    .partial()
    .optional(),
});

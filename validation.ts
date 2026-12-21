import { z } from 'zod'
import { branches, buildings, roles, types, resources, RULES, pacts, goals, terms } from './config'
import { provinces } from './model'
const name = (min = 2) =>
  z
    .string()
    .trim()
    .min(min)
    .max(24)
    .regex(/^[\p{L}\p{N}][\p{L}\p{N} .’'-]*$/u)
const id = z.number().int().positive().max(2147483647)
const at = z
  .number()
  .int()
  .min(0)
  .max(provinces.length - 1)
const amount = z.number().int().min(1).max(100000000)
const entry = z.strictObject({ resource: z.enum(resources), amount })
export const auth = z.strictObject({
  username: z
    .string()
    .trim()
    .regex(/^[a-zA-Z0-9_-]{3,24}$/)
    .toLowerCase(),
  password: z.string().min(8).max(128),
  display: name().optional(),
  invite: z.string().max(240).optional(),
  adminCode: z.string().max(240).optional(),
})
export const command = z.discriminatedUnion('type', [
  z.strictObject({
    type: z.literal('create'),
    name: name(3),
    capital: name(),
    tag: z.string().regex(/^[A-Z]{2,4}$/),
    color: z.enum(RULES.colors),
    flag: z
      .number()
      .int()
      .min(0)
      .max(RULES.flags.length - 1),
  }),
  z.strictObject({ type: z.literal('build'), at, item: z.enum(buildings) }),
  z.strictObject({ type: z.literal('train'), at, item: z.enum(types) }),
  z.strictObject({ type: z.literal('research'), item: z.enum(branches) }),
  z.strictObject({ type: z.literal('cancel'), id }),
  z.strictObject({ type: z.literal('promote'), id }),
  z.strictObject({ type: z.literal('claim'), at }),
  z.strictObject({ type: z.literal('found'), at, name: name() }),
  z.strictObject({ type: z.literal('specialize'), at, role: z.enum(roles) }),
  z.strictObject({ type: z.literal('move'), id, at }),
  z.strictObject({ type: z.literal('split'), id, item: z.enum(types), name: name() }),
  z.strictObject({ type: z.literal('merge'), id, other: id }),
  z.strictObject({ type: z.literal('rename'), id, name: name() }),
  z.strictObject({ type: z.literal('trade'), to: id, give: entry, want: entry }),
  z.strictObject({ type: z.literal('pact'), to: id, pact: z.enum(pacts) }),
  z.strictObject({ type: z.literal('break'), to: id }),
  z.strictObject({ type: z.literal('answer'), id, accept: z.boolean() }),
  z.strictObject({ type: z.literal('war'), to: id, goal: z.enum(goals) }),
  z.strictObject({
    type: z.literal('peace'),
    to: id,
    warId: id,
    term: z.enum(terms),
    province: at.optional(),
    concede: z.boolean(),
  }),
  z.strictObject({ type: z.literal('read') }),
  z.strictObject({
    type: z.literal('tutorial'),
    step: z.enum(['inspect', 'diplomacy', 'dismiss', 'capital']),
  }),
])
export const envelope = z.strictObject({
  key: z.uuid(),
  version: z.number().int().nonnegative(),
  action: command,
})
export type Command = z.infer<typeof command>
export const adminCommand = z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal('registration'), open: z.boolean() }),
  z.strictObject({ type: z.literal('suspend'), userId: z.uuid(), suspended: z.boolean() }),
  z.strictObject({ type: z.literal('country'), id, name: name(3) }),
  z.strictObject({ type: z.literal('city'), id: at, name: name() }),
  z.strictObject({ type: z.literal('reconcile') }),
  z.strictObject({ type: z.literal('reset'), confirm: z.literal('RESET DEVELOPMENT WORLD') }),
])

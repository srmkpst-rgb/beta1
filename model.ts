import data from './world.json'
import type { Branch, Building, Unit, initial, Cost, roles, goals, pacts, terms, Terrain } from './config'
export const { provinces, zones, coast } = data
export const terrain = (id: number) => provinces[id].terrain as Terrain
export type Stock = typeof initial
export type Levels = Record<Branch, number>
export interface Nation {
  id: number
  name: string
  tag: string
  color: string
  flag: number
  capital: number
  protectedUntil: number
}
export interface Country extends Nation {
  userId: string
  stock: Stock
  carry: Stock
  lastCalculatedAt: number
  lastSeen: number
  tech: Levels
  tutorial: string[]
  version: number
}
export type Land = { id: number; owner: number | null; occupier: number | null; warId: number | null }
export type City = {
  id: number
  countryId: number
  name: string
  population: number
  role: (typeof roles)[number]
  buildings: Partial<Record<Building, number>>
}
export type Job = {
  id: number
  countryId: number
  lane: string
  at: number
  kind: 'build' | 'research' | 'train' | 'claim' | 'found'
  item: string
  level: number
  cost: Cost
  startedAt: number | null
  finishesAt: number | null
  order: number
}
export type Army = {
  id: number
  countryId: number
  name: string
  at: number
  units: Partial<Record<Unit, number>>
  move: null | {
    origin: number
    destination: number
    startedAt: number
    arrivesAt: number
    warId: number | null
  }
  battle: number | null
  org: number
  restedAt: number
}
export type Pact = (typeof pacts)[number]
export type Relation = { id: number; a: number; b: number; kind: Pact | 'Truce'; until: number }
export type Term = (typeof terms)[number]
export type Proposal =
  | { kind: 'Trade'; give: Cost; want: Cost }
  | { kind: 'Pact'; pact: Pact }
  | { kind: 'Call'; warId: number; side: number }
  | { kind: 'Peace'; warId: number; term: Term; province?: number; winner: number }
export type Offer = { id: number; from: number; to: number; expires: number } & Proposal
export type Participant = { countryId: number; side: number; reason: string }
export type War = {
  id: number
  attacker: number
  defender: number
  goal: (typeof goals)[number]
  declared: number
  activeAt: number
  status: 'MOBILIZING' | 'ACTIVE' | 'ENDED'
  participants: Participant[]
  points: number
  settled?: string
}
export type Combat = {
  id: number
  warId: number
  at: number
  attacker: number
  defender: number
  ends: number
  started: number
}
export type Note = { id: number; countryId: number; at: number; text: string; read: boolean }
export type World = {
  serial: number
  clock: number
  open: boolean
  countries: Country[]
  land: Land[]
  cities: City[]
  jobs: Job[]
  armies: Army[]
  offers: Offer[]
  relations: Relation[]
  wars: War[]
  combats: Combat[]
  notes: Note[]
}
export type Economy = {
  generated: number
  used: number
  efficiency: number
  rates: Stock
  sources: { name: string; amount: Cost }[]
  admin: number
  penalty: boolean
}
export type View = {
  now: number
  revision: number
  user: { username: string; display: string; admin: boolean }
  countries: Nation[]
  land: Land[]
  cities: Omit<City, 'buildings' | 'population'>[]
  wars: War[]
  relations: Relation[]
  combats: Combat[]
  me?: Omit<Country, 'userId'>
  recent: War[]
  own: City[]
  jobs: Job[]
  armies: (Army & { supply: number })[]
  offers: Offer[]
  notes: Note[]
  economy?: Economy
}
export type AdminData = {
  users: { id: string; username: string; suspended: boolean; role: string; countryId?: number }[]
  open: boolean
  development: boolean
  events: Note[]
  audit: { action: string; createdAt: string }[]
  jobs: number
}

import 'dotenv/config'
import { PrismaClient } from '@prisma/client'
import { createHash } from 'node:crypto'
import { provinces } from '../shared/model'
const db = new PrismaClient()
const fingerprint = createHash('sha256').update(JSON.stringify(provinces)).digest('hex')
try {
  await db.$transaction(async (tx) => {
    const w = await tx.world.upsert({ where: { id: 1 }, create: { id: 1, fingerprint }, update: {} })
    if (w.fingerprint !== fingerprint)
      throw Error('World changed. Supply a geometry migration before upgrading.')
    await tx.province.createMany({
      data: provinces.map((p) => ({ id: p.id, geometry: p })),
      skipDuplicates: true,
    })
    if ((await tx.province.count()) !== provinces.length) throw Error('Inconsistent world')
  })
  console.log('Verified', provinces.length, 'provinces')
} finally {
  await db.$disconnect()
}

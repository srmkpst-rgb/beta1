import 'dotenv/config'
import { application } from './http'
import { db } from './store'
const { http, io } = await application()
const port = Number(process.env.PORT ?? 3000)
http.listen(port, '0.0.0.0', () => console.log('Sovereign listening on ' + port))
for (const sig of ['SIGTERM', 'SIGINT']) process.once(sig, () => io.close(() => void db.$disconnect()))

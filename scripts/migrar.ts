import { migrar } from '../lib/migrar.js'
import { fecharDb } from '../lib/db.js'

const aplicadas = await migrar()
console.log(aplicadas.length ? `Aplicadas: ${aplicadas.join(', ')}` : 'Banco já está em dia.')
await fecharDb()

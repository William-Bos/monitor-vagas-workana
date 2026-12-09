import { migrar } from '../lib/migrar.js'
import { fecharDb } from '../lib/db.js'
import { rodarRobo } from './robo.js'

try {
  const aplicadas = await migrar()
  if (aplicadas.length) console.log(`Migrações aplicadas: ${aplicadas.join(', ')}`)
  const r = await rodarRobo()
  for (const l of r.leituras) console.log(`${l.status} ${l.fonte.padEnd(8)} ${String(l.vagas).padStart(3)} vagas  ${l.url}`)
  console.log(
    r.primeiraVez
      ? `Primeira execução: ${r.novas} vagas guardadas sem aviso.`
      : `${r.encontradas} lidas, ${r.novas} novas, ${r.notificadas} avisos enviados.`,
  )
} catch (e) {
  console.error((e as Error).message)
  process.exitCode = 1
} finally {
  await fecharDb()
}

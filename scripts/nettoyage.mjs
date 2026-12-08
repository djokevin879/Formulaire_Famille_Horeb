import { neon } from '@neondatabase/serverless'

const sql = neon(process.env.DATABASE_URL)
const r = await sql.query("delete from membres where nom = 'Test' and prenoms = 'Photo Production' returning code")
console.log(`supprimées : ${r.length} (${r.map((x) => x.code).join(', ')})`)
const t = await sql.query('select count(*)::int as n from membres')
console.log(`lignes restantes : ${t[0].n}`)

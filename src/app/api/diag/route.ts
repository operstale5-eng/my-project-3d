// Диагностический эндпоинт: игра POST-ит прогресс загрузки природы,
// лог пишется на диск — читаем напрямую, минуя ненадёжную консоль
import { NextRequest, NextResponse } from 'next/server'
import { appendFileSync } from 'fs'

export async function POST(req: NextRequest) {
  const body = await req.text()
  const line = `[${new Date().toISOString()}] ${body}\n`
  appendFileSync('/tmp/render/diag.log', line)
  return NextResponse.json({ ok: true })
}

export async function GET() {
  return NextResponse.json({ ok: true, note: 'diag endpoint' })
}

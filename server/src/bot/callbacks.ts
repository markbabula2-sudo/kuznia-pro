// callback_data у Telegram обмежена 64 байтами, тому стан діалогу кодуємо коротко
export const RX = {
  service: /^s:(\d+)$/,
  master: /^m:(\d+):(\d+)$/,
  date: /^d:(\d+):(\d+):(\d{4}-\d{2}-\d{2})$/,
  slot: /^t:(\d+):(\d+):(\d{4}-\d{2}-\d{2}):(\d{2})(\d{2})$/,
  cancel: /^c:(\d+)$/,
}

export const cb = {
  service: (s: number) => `s:${s}`,
  master: (s: number, m: number) => `m:${s}:${m}`,
  date: (s: number, m: number, d: string) => `d:${s}:${m}:${d}`,
  slot: (s: number, m: number, d: string, time: string) => `t:${s}:${m}:${d}:${time.replace(':', '')}`,
  cancel: (id: number) => `c:${id}`,
  home: 'home',
  ok: 'ok',
}

export function parseSlot(m: RegExpMatchArray) {
  return { serviceId: +m[1], masterId: +m[2], date: m[3], time: `${m[4]}:${m[5]}` }
}

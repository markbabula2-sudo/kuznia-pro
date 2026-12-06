export const input =
  'w-full rounded-md border border-bone/25 bg-deep px-3 py-2 text-bone outline-none focus:border-brass focus-visible:ring-2 focus-visible:ring-brass'
export const btn =
  'rounded-md bg-brass px-4 py-2 font-semibold text-deep hover:bg-bone disabled:opacity-50 focus-visible:ring-2 focus-visible:ring-bone'
export const btnGhost =
  'rounded-md border border-bone/30 px-3 py-2 text-sm hover:border-brass hover:text-brass disabled:opacity-50 focus-visible:ring-2 focus-visible:ring-brass'
export const card = 'rounded-xl border border-bone/15 bg-panel p-5'
export const money = (cents: number) => `${Math.round(cents / 100).toLocaleString('uk-UA')} грн`

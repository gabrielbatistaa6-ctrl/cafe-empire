/** Valor monetário em centavos inteiros. Nunca usar ponto flutuante para dinheiro. */
export type Cents = number & { readonly __brand: 'Cents' }

export function cents(value: number): Cents {
  if (!Number.isSafeInteger(value)) {
    throw new RangeError(`Valor em centavos deve ser um inteiro seguro: ${value}`)
  }
  return value as Cents
}

export function formatMoney(value: Cents): string {
  const abs = Math.abs(value)
  const units = String(Math.trunc(abs / 100)).replace(/\B(?=(\d{3})+(?!\d))/g, '.')
  const rest = String(abs % 100).padStart(2, '0')
  return `${value < 0 ? '-' : ''}$ ${units},${rest}`
}

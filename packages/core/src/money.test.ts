import { describe, expect, it } from 'vitest'
import { cents, formatMoney } from './money'

describe('money', () => {
  it.each([
    [0, '$ 0,00'],
    [5, '$ 0,05'],
    [1999, '$ 19,99'],
    [123456789, '$ 1.234.567,89'],
    [-2550, '-$ 25,50'],
  ])('formata %i como %s', (value, expected) => {
    expect(formatMoney(cents(value))).toBe(expected)
  })

  it.each([1.5, NaN, Infinity, Number.MAX_SAFE_INTEGER + 1])('recusa %s', (value) => {
    expect(() => cents(value)).toThrow(RangeError)
  })
})

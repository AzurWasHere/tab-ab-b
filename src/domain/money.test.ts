import { describe, expect, it } from 'vitest'
import { CURRENCIES, MAX_AMOUNT, formatAmount, formatNumber, parseNumber, type Locale, type NumberKind } from './money'

const parse = (text: string, locale: Locale = 'en', kind: NumberKind = 'amount') => parseNumber(text, kind, locale)

describe('parseNumber: amounts', () => {
  it.each([
    ['1,234.56', 'en', 123456],
    ['1234.56', 'en', 123456],
    ['1,234,567', 'en', 123456700],
    ['12', 'en', 1200],
    ['0.5', 'en', 50],
    ['.05', 'en', 5],
    [' 7.1 ', 'en', 710],
    ['1.234,56', 'es', 123456],
    ['1234,56', 'es', 123456],
    ['1.234', 'es', 123400],
    ['0,01', 'es', 1],
    ['999,999,999.99', 'en', MAX_AMOUNT],
    ['999.999.999,99', 'es', MAX_AMOUNT],
  ] as const)('reads %s (%s) as %i cents', (text, locale, cents) => {
    expect(parse(text, locale)).toEqual({ ok: true, value: cents })
  })

  it.each([
    ['', 'en', 'empty'],
    ['   ', 'en', 'empty'],
    ['abc', 'en', 'invalid'],
    ['12a', 'en', 'invalid'],
    ['$12', 'en', 'invalid'],
    ['1e5', 'en', 'invalid'],
    ['.', 'en', 'invalid'],
    ['12.', 'en', 'invalid'],
    ['-', 'en', 'invalid'],
    ['1,23.45', 'en', 'invalid'],
    ['1.234,56', 'en', 'invalid'],
    ['1,234.56', 'es', 'invalid'],
    ['0', 'en', 'zero'],
    ['0.00', 'en', 'zero'],
    ['0,00', 'es', 'zero'],
    ['-0', 'en', 'zero'],
    ['-5', 'en', 'negative'],
    ['-1.234,56', 'es', 'negative'],
    ['1.234', 'en', 'too-many-decimals'],
    ['1,234', 'es', 'too-many-decimals'],
    ['0.001', 'en', 'too-many-decimals'],
    ['1,000,000,000', 'en', 'too-large'],
    ['1000000000.00', 'en', 'too-large'],
    ['1.000.000.000', 'es', 'too-large'],
  ] as const)('refuses %j (%s) with %s', (text, locale, error) => {
    expect(parse(text, locale)).toEqual({ ok: false, error })
  })
})

describe('parseNumber: rates, percents, parts', () => {
  it('reads rates in millionths, up to six decimals', () => {
    expect(parse('1.234567', 'en', 'rate')).toEqual({ ok: true, value: 1_234_567 })
    expect(parse('0,5', 'es', 'rate')).toEqual({ ok: true, value: 500_000 })
    expect(parse('4.150,25', 'es', 'rate')).toEqual({ ok: true, value: 4_150_250_000 })
    expect(parse('0.000001', 'en', 'rate')).toEqual({ ok: true, value: 1 })
    expect(parse('1.2345678', 'en', 'rate')).toEqual({ ok: false, error: 'too-many-decimals' })
    expect(parse('0', 'en', 'rate')).toEqual({ ok: false, error: 'zero' })
    expect(parse('-1', 'en', 'rate')).toEqual({ ok: false, error: 'negative' })
    expect(parse('x', 'en', 'rate')).toEqual({ ok: false, error: 'invalid' })
  })

  it('reads percents in hundredths, above 0 and at most 100', () => {
    expect(parse('33.33', 'en', 'percent')).toEqual({ ok: true, value: 3333 })
    expect(parse('12,5', 'es', 'percent')).toEqual({ ok: true, value: 1250 })
    expect(parse('100', 'en', 'percent')).toEqual({ ok: true, value: 10000 })
    expect(parse('100.01', 'en', 'percent')).toEqual({ ok: false, error: 'too-large' })
    expect(parse('33.333', 'en', 'percent')).toEqual({ ok: false, error: 'too-many-decimals' })
    expect(parse('0', 'en', 'percent')).toEqual({ ok: false, error: 'zero' })
  })

  it('reads parts as whole numbers of at least 1', () => {
    expect(parse('3', 'en', 'parts')).toEqual({ ok: true, value: 3 })
    expect(parse('1.5', 'en', 'parts')).toEqual({ ok: false, error: 'too-many-decimals' })
    expect(parse('0', 'en', 'parts')).toEqual({ ok: false, error: 'zero' })
  })
})

describe('formatAmount', () => {
  const format = (...args: Parameters<typeof formatAmount>) => formatAmount(...args).replace(/\s/g, ' ')

  it('formats English with the currency', () => {
    expect(format(123456, 'USD', 'en')).toBe('$1,234.56')
    expect(format(5, 'USD', 'en')).toBe('$0.05')
    expect(format(MAX_AMOUNT, 'GBP', 'en')).toBe('£999,999,999.99')
    expect(format(-1050, 'USD', 'en')).toBe('-$10.50')
  })

  it('formats Spanish with the currency, grouping thousands', () => {
    expect(format(123456, 'EUR', 'es')).toBe('1.234,56 €')
    expect(format(5, 'EUR', 'es')).toBe('0,05 €')
    expect(format(100000000, 'EUR', 'es')).toBe('1.000.000,00 €')
  })
})

describe('CURRENCIES', () => {
  it('lists the two-decimal currencies only', () => {
    expect(CURRENCIES).toHaveLength(19)
    expect(CURRENCIES).toContain('EUR')
    expect(CURRENCIES).not.toContain('JPY')
  })

  it('formats every currency with its cents', () => {
    for (const currency of CURRENCIES) {
      expect(formatAmount(123456, currency, 'en')).toContain('1,234.56')
      expect(formatAmount(123456, currency, 'es')).toContain('1.234,56')
    }
  })
})

describe('formatNumber', () => {
  it.each([
    [123456, 'amount', 'en', '1,234.56'],
    [123456, 'amount', 'es', '1.234,56'],
    [1000, 'amount', 'en', '10.00'],
    [1_085_000, 'rate', 'en', '1.085'],
    [1_000_001, 'rate', 'es', '1,000001'],
    [3334, 'percent', 'es', '33,34'],
    [100_00, 'percent', 'en', '100'],
    [3, 'parts', 'en', '3'],
    [MAX_AMOUNT, 'amount', 'es', '999.999.999,99'],
  ] as const)('%i %s in %s is %s, and parses back', (value, kind, locale, text) => {
    expect(formatNumber(value, kind, locale)).toBe(text)
    expect(parseNumber(text, kind, locale)).toEqual({ ok: true, value })
  })
})

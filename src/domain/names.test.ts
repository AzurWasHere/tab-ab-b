import { describe, expect, it } from 'vitest'
import { normalizeName, sameName } from './names'

describe('names', () => {
  it('trims and collapses whitespace', () => {
    expect(normalizeName('  Trip \t to   Rome \n')).toBe('Trip to Rome')
  })

  it('compares ignoring capitals and extra spaces, not accents', () => {
    expect(sameName('Trip to Rome', '  trip  TO rome ')).toBe(true)
    expect(sameName('José', 'jose')).toBe(false)
    expect(sameName('Ann', 'Anna')).toBe(false)
  })
})

import { describe, expect, it } from 'vitest'
import { compareNames, newId, normalizeName, validateDescription, validateName } from './index.ts'

describe('normalizeName', () => {
  it('trims and collapses inner whitespace, keeping capitals', () => {
    expect(normalizeName('  Mary   Ann\t Lee \n')).toBe('Mary Ann Lee')
  })
})

describe('compareNames', () => {
  it('ignores case', () => {
    expect(['bob', 'Carl', 'Alice'].sort(compareNames)).toEqual(['Alice', 'bob', 'Carl'])
    expect(compareNames('ALICE', 'alice')).toBe(0)
  })
})

describe('validateName', () => {
  const people = [{ id: '1', name: 'Mary Ann' }]

  it('returns the normalized name with the capitals as typed', () => {
    expect(validateName('  Jo   DOE ', people)).toEqual({ ok: true, value: 'Jo DOE' })
  })

  it('rejects blank names', () => {
    expect(validateName(' \t ', people)).toEqual({ ok: false, error: "Name can't be blank." })
  })

  it('allows 50 characters and rejects 51', () => {
    expect(validateName('a'.repeat(50), people).ok).toBe(true)
    expect(validateName('a'.repeat(51), people)).toEqual({
      ok: false,
      error: 'Name must be 50 characters or fewer.',
    })
  })

  it('rejects a name matching someone ignoring case and spacing', () => {
    expect(validateName(' mary    ANN ', people)).toEqual({
      ok: false,
      error: 'There is already someone called "Mary Ann".',
    })
  })
})

describe('validateDescription', () => {
  it('trims, and rejects blank or over 100 characters', () => {
    expect(validateDescription('  Dinner ')).toEqual({ ok: true, value: 'Dinner' })
    expect(validateDescription('   ').ok).toBe(false)
    expect(validateDescription('x'.repeat(100)).ok).toBe(true)
    expect(validateDescription('x'.repeat(101))).toEqual({
      ok: false,
      error: 'Description must be 100 characters or fewer.',
    })
  })
})

describe('newId', () => {
  it('returns distinct 32-hex-digit ids', () => {
    const ids = Array.from({ length: 1000 }, newId)
    expect(ids.every((id) => /^[0-9a-f]{32}$/.test(id))).toBe(true)
    expect(new Set(ids).size).toBe(1000)
  })
})

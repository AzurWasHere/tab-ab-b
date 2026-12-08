import { describe, expect, it } from 'vitest'
import { addDays, addMonths, compareDates, isValidDate, repeatDates, today } from './dates'

describe('isValidDate', () => {
  it('accepts real dates only', () => {
    expect(isValidDate('2024-02-29')).toBe(true)
    expect(isValidDate('2023-02-29')).toBe(false)
    expect(isValidDate('1900-02-29')).toBe(false)
    expect(isValidDate('2000-02-29')).toBe(true)
    expect(isValidDate('2024-04-31')).toBe(false)
    expect(isValidDate('2024-13-01')).toBe(false)
    expect(isValidDate('2024-00-10')).toBe(false)
    expect(isValidDate('2024-1-01')).toBe(false)
    expect(isValidDate('')).toBe(false)
    expect(isValidDate('2024-01-01T00:00')).toBe(false)
  })
})

describe('date maths', () => {
  it('compares', () => {
    expect(['2024-03-01', '2023-12-31', '2024-02-29'].sort(compareDates)).toEqual(['2023-12-31', '2024-02-29', '2024-03-01'])
    expect(compareDates('2024-01-01', '2024-01-01')).toBe(0)
  })

  it('adds days across months, years and leap days', () => {
    expect(addDays('2024-02-28', 1)).toBe('2024-02-29')
    expect(addDays('2023-12-31', 1)).toBe('2024-01-01')
    expect(addDays('2024-03-01', -1)).toBe('2024-02-29')
    expect(addDays('0050-01-01', 7)).toBe('0050-01-08')
  })

  it('adds months, clamping to the last day', () => {
    expect(addMonths('2024-01-31', 1)).toBe('2024-02-29')
    expect(addMonths('2023-01-31', 1)).toBe('2023-02-28')
    expect(addMonths('2024-01-31', 3)).toBe('2024-04-30')
    expect(addMonths('2024-11-15', 2)).toBe('2025-01-15')
    expect(addMonths('2024-01-15', -1)).toBe('2023-12-15')
  })

  it('gives today as the local date', () => {
    expect(today(new Date(2024, 0, 5, 23, 59))).toBe('2024-01-05')
    expect(today(new Date(2024, 0, 5, 0, 1))).toBe('2024-01-05')
  })
})

describe('repeatDates', () => {
  it('lists weekly dates up to today inclusive', () => {
    expect(repeatDates({ every: 'week', start: '2024-01-01' }, '2024-01-22')).toEqual([
      '2024-01-01',
      '2024-01-08',
      '2024-01-15',
      '2024-01-22',
    ])
  })

  it('counts monthly dates from the first date', () => {
    expect(repeatDates({ every: 'month', start: '2024-01-31' }, '2024-05-31')).toEqual([
      '2024-01-31',
      '2024-02-29',
      '2024-03-31',
      '2024-04-30',
      '2024-05-31',
    ])
  })

  it('stops at the end date inclusive', () => {
    expect(repeatDates({ every: 'month', start: '2024-01-10', until: '2024-03-10' }, '2024-12-01')).toEqual([
      '2024-01-10',
      '2024-02-10',
      '2024-03-10',
    ])
    expect(repeatDates({ every: 'week', start: '2024-01-01', until: '2024-01-14' }, '2024-12-01')).toEqual([
      '2024-01-01',
      '2024-01-08',
    ])
  })

  it('lists only dates after a given date', () => {
    expect(repeatDates({ every: 'week', start: '2024-01-01' }, '2024-01-22', '2024-01-08')).toEqual([
      '2024-01-15',
      '2024-01-22',
    ])
    expect(repeatDates({ every: 'week', start: '2024-01-01' }, '2024-01-22', '2024-01-22')).toEqual([])
  })

  it('lists nothing before the start or for an invalid start', () => {
    expect(repeatDates({ every: 'week', start: '2024-02-01' }, '2024-01-22')).toEqual([])
    expect(repeatDates({ every: 'week', start: 'nope' }, '2024-01-22')).toEqual([])
  })
})

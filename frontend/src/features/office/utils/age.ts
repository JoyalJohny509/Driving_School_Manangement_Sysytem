/**
 * Timezone-safe age calculation from a YYYY-MM-DD date-of-birth string.
 * Compares calendar year/month/day against today in Asia/Kolkata (IST).
 * Returns null for empty, malformed, or future dates.
 */
export function calculateAgeFromDob(dob?: string | null): number | null {
  if (!dob || typeof dob !== 'string') return null
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dob.trim())
  if (!match) return null

  const birthYear = Number(match[1])
  const birthMonth = Number(match[2])
  const birthDay = Number(match[3])
  if (
    birthMonth < 1 ||
    birthMonth > 12 ||
    birthDay < 1 ||
    birthDay > 31
  ) {
    return null
  }

  // Validate real calendar date (catches e.g. 2023-02-29)
  const check = new Date(Date.UTC(birthYear, birthMonth - 1, birthDay))
  if (
    check.getUTCFullYear() !== birthYear ||
    check.getUTCMonth() !== birthMonth - 1 ||
    check.getUTCDate() !== birthDay
  ) {
    return null
  }

  const todayStr = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
  }).format(new Date())
  const [curYear, curMonth, curDay] = todayStr.split('-').map(Number)

  // Reject future DOB
  if (
    birthYear > curYear ||
    (birthYear === curYear && birthMonth > curMonth) ||
    (birthYear === curYear && birthMonth === curMonth && birthDay > curDay)
  ) {
    return null
  }

  let age = curYear - birthYear
  if (curMonth < birthMonth || (curMonth === birthMonth && curDay < birthDay)) {
    age -= 1
  }
  return age >= 0 ? age : null
}


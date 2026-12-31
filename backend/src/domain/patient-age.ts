export function patientToday(timeZone: string, now = new Date()) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone, year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(now);
}

export function patientAge(dateOfBirth: Date | null, timeZone: string, now = new Date()) {
  if (!dateOfBirth) return null;
  const birth = dateOfBirth.toISOString().slice(0, 10);
  const today = patientToday(timeZone, now);
  if (birth > today) return null;
  const years = Number(today.slice(0, 4)) - Number(birth.slice(0, 4));
  return today.slice(5) < birth.slice(5) ? years - 1 : years;
}

export function patientBookingStatus(profile: { displayName: string; timeZone: string; dateOfBirth: Date | null } | null) {
  if (!profile?.displayName.trim() || !profile.timeZone) return 'PROFILE_REQUIRED';
  const age = patientAge(profile.dateOfBirth, 'UTC');
  if (age === null) return 'PROFILE_REQUIRED';
  return age < 18 ? 'GUARDIAN_REVIEW_REQUIRED' : 'READY';
}

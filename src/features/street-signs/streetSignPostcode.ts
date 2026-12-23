export function streetSignPostcode(districts: string) {
  const codes = districts.split(',').map((code) => code.trim().replace(/(\d)[a-z]+$/i, '$1'));
  return [...new Set(codes)].join(', ');
}

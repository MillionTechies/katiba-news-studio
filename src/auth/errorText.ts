/** Turn a DRF error body into one readable sentence. */
export function errorText(data: Record<string, unknown>) {
  return Object.entries(data)
    .map(([field, value]) => `${['detail', 'non_field_errors'].includes(field) ? '' : `${field.replaceAll('_', ' ')}: `}${Array.isArray(value) ? value.join(' ') : String(value)}`)
    .join(' ')
}

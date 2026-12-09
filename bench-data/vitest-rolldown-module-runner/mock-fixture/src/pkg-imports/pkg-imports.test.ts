import { expect, test, vi } from 'vitest'
import { read } from './uses'
// the original imports a package import missing from "imports"; only its mock runs
vi.mock('./original', () => ({ useFetcher: () => 'mocked' }))
test('a mocked module whose original imports a missing package import', () => {
  expect(read()).toBe('mocked')
})
test('an unmocked missing package import still fails', async () => {
  await expect(import('./unmocked')).rejects.toThrow(/#build\/fetch/)
})
test('a package import in "imports" still resolves', async () => {
  expect((await import('./present-user')).read()).toBe(true)
})

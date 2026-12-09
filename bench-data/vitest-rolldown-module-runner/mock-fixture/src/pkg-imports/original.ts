// `#build/fetch` is missing from this package's "imports": resolving it throws
// @ts-expect-error a package import that does not exist
import { fetcher } from '#build/fetch'
import { present } from '#build/present'
export const useFetcher = () => (present ? fetcher : undefined)

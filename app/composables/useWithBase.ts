// Public assets need the deploy base path prepended (e.g. GitHub Pages
// serves this app from /Portfolio/, not /). On Vercel the base is '/'.
export function useWithBase() {
  const runtimeConfig = useRuntimeConfig()
  return (path: string) => runtimeConfig.app.baseURL.replace(/\/$/, '') + path
}

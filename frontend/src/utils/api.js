import axios from 'axios'

const rawApiBase = (import.meta.env.VITE_API_URL || '/api').replace(/\/+$/, '')

export const API_BASE_URL = rawApiBase
export const ASSET_ORIGIN = rawApiBase.startsWith('http')
  ? rawApiBase.replace(/\/api$/, '')
  : ''

export function resolveAssetUrl(url) {
  if (!url) return ''
  if (url.startsWith('http://') || url.startsWith('https://') || url.startsWith('data:')) {
    return url
  }
  return `${ASSET_ORIGIN}${url.startsWith('/') ? '' : '/'}${url}`
}

const api = axios.create({ baseURL: API_BASE_URL })

// Attach token automatically
api.interceptors.request.use(config => {
  const token = localStorage.getItem('token')
  if (token) config.headers.Authorization = `Bearer ${token}`
  return config
})

// Handle 401 globally
api.interceptors.response.use(
  res => res,
  err => {
    if (err.response?.status === 401 && window.location.pathname !== '/login') {
      localStorage.removeItem('token')
      localStorage.removeItem('user')
      window.location.href = '/login'
    }
    return Promise.reject(err)
  }
)

export default api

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

const api = axios.create({
  baseURL: API_BASE_URL,
  timeout: 45000
})

const WAKE_RETRY_DELAYS_MS = [4000, 6000, 8000]
let activeWakeTrackers = 0

function emitWakeEvent(detail) {
  if (typeof window === 'undefined') return
  window.dispatchEvent(new CustomEvent('scml-azure-wake', { detail }))
}

function releaseWakeTracker(config) {
  if (!config?._azureWakeTracked) return
  config._azureWakeTracked = false
  activeWakeTrackers = Math.max(0, activeWakeTrackers - 1)
  if (activeWakeTrackers === 0) {
    emitWakeEvent({ active: false })
  }
}

function isRetryableWakeError(err) {
  const cfg = err?.config
  if (!cfg || cfg.skipWakeRetry) return false
  const status = err?.response?.status
  const code = err?.response?.data?.code
  const isSqlWaking = status === 503 && (code === 'AZURE_SQL_WAKING' || err?.response?.data?.waking === true)
  if (isSqlWaking) return true

  const method = String(cfg.method || 'get').toLowerCase()
  const url = String(cfg.url || '')
  const isSafeOrAuth =
    method === 'get' ||
    method === 'head' ||
    url.includes('/auth/login') ||
    url.includes('/auth/guest')
  if (!isSafeOrAuth) return false

  return status === 502 || status === 503 || status === 504 || (!err.response && err.code === 'ECONNABORTED')
}

// Attach token automatically
api.interceptors.request.use(config => {
  const token = localStorage.getItem('token')
  if (token) config.headers.Authorization = `Bearer ${token}`
  return config
})

// Handle 401 globally + automatic retry when Azure SQL Serverless Free resumes from Auto-Pause
api.interceptors.response.use(
  res => {
    releaseWakeTracker(res?.config)
    return res
  },
  async err => {
    const config = err?.config
    if (isRetryableWakeError(err)) {
      const attempt = Number(config._azureWakeRetryCount || 0)
      if (attempt < WAKE_RETRY_DELAYS_MS.length) {
        config._azureWakeRetryCount = attempt + 1
        if (!config._azureWakeTracked) {
          config._azureWakeTracked = true
          activeWakeTrackers += 1
        }
        const retrySecs = Number(err?.response?.data?.retryAfterSeconds || 0)
        const waitMs = retrySecs > 0
          ? Math.min(10000, Math.max(2500, retrySecs * 1000))
          : WAKE_RETRY_DELAYS_MS[attempt]

        emitWakeEvent({
          active: true,
          attempt: attempt + 1,
          maxRetries: WAKE_RETRY_DELAYS_MS.length,
          message: err?.response?.data?.message || 'ฐานข้อมูล Microsoft Azure SQL (Free Plan) กำลังตื่นจากการพักระบบ'
        })

        await new Promise(resolve => setTimeout(resolve, waitMs))
        return api(config)
      }
    }

    releaseWakeTracker(config)

    if (err.response?.status === 401 && window.location.pathname !== '/login') {
      localStorage.removeItem('token')
      localStorage.removeItem('user')
      window.location.href = '/login'
    }
    return Promise.reject(err)
  }
)

export default api

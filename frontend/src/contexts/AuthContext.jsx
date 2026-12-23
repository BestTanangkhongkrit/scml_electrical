import { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react'
import api from '../utils/api'

const AuthContext = createContext(null)
const MIN_AUTH_FOCUS_SYNC_MS = 60000

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(() => {
    const saved = localStorage.getItem('user')
    return saved ? JSON.parse(saved) : null
  })
  const [loading, setLoading] = useState(true)
  const lastAuthSyncRef = useRef(0)

  const refreshUser = useCallback(async ({ force = false } = {}) => {
    const token = localStorage.getItem('token')
    if (!token) return null
    const now = Date.now()
    if (!force && now - lastAuthSyncRef.current < MIN_AUTH_FOCUS_SYNC_MS) {
      return null
    }
    lastAuthSyncRef.current = now
    try {
      const res = await api.get('/auth/me')
      if (res.data?.user) {
        setUser(res.data.user)
        localStorage.setItem('user', JSON.stringify(res.data.user))
        return res.data.user
      }
      return null
    } catch (err) {
      if (err?.response?.status === 401) {
        localStorage.removeItem('token')
        localStorage.removeItem('user')
        setUser(null)
      }
      return null
    }
  }, [])

  useEffect(() => {
    const token = localStorage.getItem('token')
    if (token) {
      refreshUser({ force: true }).finally(() => setLoading(false))
    } else {
      setLoading(false)
    }
  }, [refreshUser])

  // Refresh user state cleanly on focus / visibility restore (throttled for Azure F1 CPU) and when temp permission expires
  useEffect(() => {
    if (!user) return undefined

    const onFocusOrVisible = () => {
      if (document.visibilityState === 'visible') {
        refreshUser()
      }
    }
    window.addEventListener('focus', onFocusOrVisible)
    document.addEventListener('visibilitychange', onFocusOrVisible)

    const expiries = user.permissionExpiries || user.permissions?.expiries || {}
    const now = Date.now()
    const nextExpiryMs = Object.values(expiries)
      .map(v => (v ? Date.parse(v) : NaN))
      .filter(ms => Number.isFinite(ms) && ms > now)
      .sort((a, b) => a - b)[0]

    let timerId = null
    if (nextExpiryMs) {
      const delayMs = Math.min(nextExpiryMs - now + 350, 12 * 60 * 60 * 1000)
      timerId = window.setTimeout(() => {
        refreshUser({ force: true })
      }, Math.max(500, delayMs))
    }

    return () => {
      window.removeEventListener('focus', onFocusOrVisible)
      document.removeEventListener('visibilitychange', onFocusOrVisible)
      if (timerId) window.clearTimeout(timerId)
    }
  }, [user, refreshUser])

  const login = async (username, password) => {
    const res = await api.post('/auth/login', { username, password })
    localStorage.setItem('token', res.data.token)
    localStorage.setItem('user', JSON.stringify(res.data.user))
    setUser(res.data.user)
    return res.data.user
  }

  const loginAsGuest = async () => {
    const res = await api.post('/auth/guest')
    localStorage.setItem('token', res.data.token)
    localStorage.setItem('user', JSON.stringify(res.data.user))
    setUser(res.data.user)
    return res.data.user
  }

  const register = async (userData) => {
    const res = await api.post('/auth/register', userData)
    localStorage.setItem('token', res.data.token)
    localStorage.setItem('user', JSON.stringify(res.data.user))
    setUser(res.data.user)
    return res.data.user
  }

  const updateProfile = async (profileData) => {
    const res = await api.put('/auth/profile', profileData)
    localStorage.setItem('user', JSON.stringify(res.data.user))
    setUser(res.data.user)
    return res.data.user
  }

  const logout = () => {
    localStorage.removeItem('token')
    localStorage.removeItem('user')
    setUser(null)
  }

  return (
    <AuthContext.Provider value={{ user, isGuest: user?.role === 'guest', login, loginAsGuest, register, updateProfile, refreshUser, logout, loading }}>
      {children}
    </AuthContext.Provider>
  )
}

export const useAuth = () => useContext(AuthContext)

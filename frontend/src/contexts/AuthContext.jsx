import { createContext, useContext, useState, useEffect, useCallback } from 'react'
import api, { clearClientReadCache } from '../utils/api'

const AuthContext = createContext(null)

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(() => {
    const saved = localStorage.getItem('user')
    return saved ? JSON.parse(saved) : null
  })
  const [loading, setLoading] = useState(true)

  const refreshUser = useCallback(async ({ force = false } = {}) => {
    const token = localStorage.getItem('token')
    if (!token) return null
    try {
      const res = await api.get('/auth/me', { forceRefresh: force })
      if (res.data?.user) {
        setUser(res.data.user)
        localStorage.setItem('user', JSON.stringify(res.data.user))
        return res.data.user
      }
      return null
    } catch (err) {
      if (err?.response?.status === 401) {
        clearClientReadCache()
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

  const login = async (username, password) => {
    clearClientReadCache()
    const res = await api.post('/auth/login', { username, password })
    localStorage.setItem('token', res.data.token)
    localStorage.setItem('user', JSON.stringify(res.data.user))
    setUser(res.data.user)
    return res.data.user
  }

  const loginAsGuest = async () => {
    clearClientReadCache()
    const res = await api.post('/auth/guest')
    localStorage.setItem('token', res.data.token)
    localStorage.setItem('user', JSON.stringify(res.data.user))
    setUser(res.data.user)
    return res.data.user
  }

  const register = async (userData) => {
    clearClientReadCache()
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
    clearClientReadCache()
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

import { createContext, useContext, useState, useEffect, useCallback } from 'react'
import api, { resolveAssetUrl } from '../utils/api'

export const DEFAULT_BRANDING = {
  appName: 'E-Electrical Safety',
  appSubtitle: 'ระบบตรวจเช็คความปลอดภัยเครื่องใช้ไฟฟ้าประจำเดือน',
  companyName: 'SCML (Thailand) Co., Ltd.',
  companyTagline: "SCML Thailand · JDE Peet's",
  loginTheme: 'coffee',
  primaryLogoUrl: '',
  secondaryLogoUrl: '',
  showSecondaryLogo: true
}

const BrandingContext = createContext({
  branding: DEFAULT_BRANDING,
  loadingBranding: false,
  refreshBranding: async () => DEFAULT_BRANDING,
  saveBranding: async () => DEFAULT_BRANDING,
  resetBranding: async () => DEFAULT_BRANDING
})

function normalizeClientBranding(raw = {}) {
  const merged = { ...DEFAULT_BRANDING, ...(raw || {}) }
  return {
    ...merged,
    primaryLogoUrl: merged.primaryLogoUrl ? resolveAssetUrl(merged.primaryLogoUrl) : '',
    secondaryLogoUrl: merged.secondaryLogoUrl ? resolveAssetUrl(merged.secondaryLogoUrl) : ''
  }
}

export function BrandingProvider({ children }) {
  const [branding, setBranding] = useState(DEFAULT_BRANDING)
  const [loadingBranding, setLoadingBranding] = useState(true)

  const applyBrandingPayload = useCallback((raw) => {
    const next = normalizeClientBranding(raw)
    setBranding(next)
    if (typeof document !== 'undefined' && next.appName) {
      document.title = `${next.appName} | SCML`
    }
    return next
  }, [])

  const refreshBranding = useCallback(async () => {
    try {
      const res = await api.get('/settings/branding')
      if (res.data?.data) {
        return applyBrandingPayload(res.data.data)
      }
      return DEFAULT_BRANDING
    } catch {
      return DEFAULT_BRANDING
    } finally {
      setLoadingBranding(false)
    }
  }, [applyBrandingPayload])

  useEffect(() => {
    refreshBranding()
  }, [refreshBranding])

  const saveBranding = async (formDataOrPayload) => {
    const res = await api.put('/settings/branding', formDataOrPayload)
    return applyBrandingPayload(res.data?.data)
  }

  const resetBranding = async () => {
    const res = await api.post('/settings/branding/reset')
    return applyBrandingPayload(res.data?.data)
  }

  return (
    <BrandingContext.Provider
      value={{
        branding,
        loadingBranding,
        refreshBranding,
        saveBranding,
        resetBranding
      }}
    >
      {children}
    </BrandingContext.Provider>
  )
}

export const useBranding = () => useContext(BrandingContext)

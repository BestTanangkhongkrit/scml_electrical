import { useState, useEffect } from 'react'
import toast from 'react-hot-toast'
import { useBranding, DEFAULT_BRANDING } from '../contexts/BrandingContext'
import { Palette, Upload, Trash2, RotateCcw, XCircle, Save, Image as ImageIcon, Shield } from 'lucide-react'

async function compressLogoFile(file, maxDim = 512) {
  if (!file || !file.type?.startsWith('image/')) return file
  return new Promise((resolve) => {
    const reader = new FileReader()
    reader.onload = () => {
      const img = new Image()
      img.onload = () => {
        try {
          const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1))
          const width = Math.max(1, Math.round(img.width * scale))
          const height = Math.max(1, Math.round(img.height * scale))
          const canvas = document.createElement('canvas')
          canvas.width = width
          canvas.height = height
          const ctx = canvas.getContext('2d')
          ctx.clearRect(0, 0, width, height)
          ctx.drawImage(img, 0, 0, width, height)
          // Preserve alpha transparency via PNG for small logos (or fallback WebP/JPEG cleanly)
          const outputMime = file.type === 'image/jpeg' ? 'image/jpeg' : 'image/png'
          canvas.toBlob(
            (blob) => {
              if (!blob) {
                resolve(file)
                return
              }
              const base = (file.name || 'logo').replace(/\.[^/.]+$/, '')
              const ext = outputMime === 'image/jpeg' ? 'jpg' : 'png'
              resolve(new File([blob], `${base}.${ext}`, { type: outputMime }))
            },
            outputMime,
            0.9
          )
        } catch {
          resolve(file)
        }
      }
      img.onerror = () => resolve(file)
      img.src = reader.result
    }
    reader.onerror = () => resolve(file)
    reader.readAsDataURL(file)
  })
}

export default function BrandingSettingsModal({ isOpen, onClose }) {
  const { branding, saveBranding, resetBranding } = useBranding()
  const [form, setForm] = useState({
    appName: DEFAULT_BRANDING.appName,
    appSubtitle: DEFAULT_BRANDING.appSubtitle,
    companyName: DEFAULT_BRANDING.companyName,
    companyTagline: DEFAULT_BRANDING.companyTagline,
    loginTheme: DEFAULT_BRANDING.loginTheme,
    showSecondaryLogo: true
  })
  const [primaryFile, setPrimaryFile] = useState(null)
  const [primaryPreview, setPrimaryPreview] = useState('')
  const [removePrimary, setRemovePrimary] = useState(false)

  const [secondaryFile, setSecondaryFile] = useState(null)
  const [secondaryPreview, setSecondaryPreview] = useState('')
  const [removeSecondary, setRemoveSecondary] = useState(false)

  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!isOpen) return
    setForm({
      appName: branding.appName || DEFAULT_BRANDING.appName,
      appSubtitle: branding.appSubtitle || DEFAULT_BRANDING.appSubtitle,
      companyName: branding.companyName || DEFAULT_BRANDING.companyName,
      companyTagline: branding.companyTagline ?? DEFAULT_BRANDING.companyTagline,
      loginTheme: branding.loginTheme || 'coffee',
      showSecondaryLogo: branding.showSecondaryLogo !== false
    })
    setPrimaryFile(null)
    setPrimaryPreview(branding.primaryLogoUrl || '')
    setRemovePrimary(false)
    setSecondaryFile(null)
    setSecondaryPreview(branding.secondaryLogoUrl || '')
    setRemoveSecondary(false)
  }, [isOpen, branding])

  if (!isOpen) return null

  const handleSelectLogo = async (e, slot) => {
    const raw = e.target.files?.[0]
    e.target.value = ''
    if (!raw) return
    const compressed = await compressLogoFile(raw)
    const previewUrl = URL.createObjectURL(compressed)
    if (slot === 'primary') {
      setPrimaryFile(compressed)
      setPrimaryPreview(previewUrl)
      setRemovePrimary(false)
    } else {
      setSecondaryFile(compressed)
      setSecondaryPreview(previewUrl)
      setRemoveSecondary(false)
    }
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    setSaving(true)
    try {
      const fd = new FormData()
      fd.append('appName', form.appName)
      fd.append('appSubtitle', form.appSubtitle)
      fd.append('companyName', form.companyName)
      fd.append('companyTagline', form.companyTagline)
      fd.append('loginTheme', form.loginTheme)
      fd.append('showSecondaryLogo', String(Boolean(form.showSecondaryLogo)))
      if (removePrimary) fd.append('removePrimaryLogo', 'true')
      if (removeSecondary) fd.append('removeSecondaryLogo', 'true')
      if (primaryFile) fd.append('primaryLogo', primaryFile)
      if (secondaryFile) fd.append('secondaryLogo', secondaryFile)

      await saveBranding(fd)
      toast.success('บันทึกโลโก้และแบรนด์ระบบเรียบร้อยแล้ว')
      onClose?.()
    } catch (err) {
      toast.error(err.response?.data?.message || 'ไม่สามารถบันทึกโลโก้และแบรนด์ได้')
    } finally {
      setSaving(false)
    }
  }

  const handleReset = async () => {
    setSaving(true)
    try {
      await resetBranding()
      toast.success('คืนค่าโลโก้และข้อความระบบเป็นค่าเริ่มต้นแล้ว')
      onClose?.()
    } catch (err) {
      toast.error(err.response?.data?.message || 'คืนค่าเริ่มต้นไม่สำเร็จ')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-3xl shadow-2xl border border-slate-200 w-full max-w-2xl max-h-[92vh] overflow-y-auto">
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between gap-3 bg-slate-50/70 rounded-t-3xl sticky top-0 z-10">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-amber-100 text-amber-800 flex items-center justify-center flex-shrink-0">
              <Palette className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="text-base font-bold text-slate-900">ตั้งค่าโลโก้บริษัท & ธีมหน้าล็อกอิน</h3>
              <p className="text-xs text-slate-500">ปรับเปลี่ยนโลโก้บนหน้า Login, แถบเมนู Sidebar, หัวเว็บ และข้อความได้ตลอดเวลา</p>
            </div>
          </div>
          <button
            type="button"
            disabled={saving}
            onClick={onClose}
            className="p-1.5 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-200/70 transition-colors"
            aria-label="ปิดหน้าต่าง"
          >
            <XCircle className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-5">
          {/* Login Theme Chooser */}
          <div className="space-y-2">
            <label className="block text-xs font-bold text-slate-700 uppercase tracking-wide">
              ธีมสีหน้าล็อกอิน (Login Theme)
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setForm(p => ({ ...p, loginTheme: 'coffee' }))}
                className={`p-3.5 rounded-2xl border-2 text-left flex items-center gap-3 transition-all ${
                  form.loginTheme === 'coffee'
                    ? 'border-[#8a4526] bg-[#faf5ee] shadow-sm'
                    : 'border-slate-200 bg-white hover:border-slate-300'
                }`}
              >
                <div className="flex items-center gap-1 flex-shrink-0">
                  <span className="w-6 h-6 rounded-lg bg-[#f6f1ea] border border-[#dfd3c3]" />
                  <span className="w-6 h-6 rounded-lg bg-[#7c3f23]" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-bold text-slate-900">โทนครีม-น้ำตาล (JDE Peet&apos;s)</div>
                  <div className="text-[11px] text-slate-500">ค่าเริ่มต้น สบายตาตามภาพตัวอย่าง</div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setForm(p => ({ ...p, loginTheme: 'blue' }))}
                className={`p-3.5 rounded-2xl border-2 text-left flex items-center gap-3 transition-all ${
                  form.loginTheme === 'blue'
                    ? 'border-blue-600 bg-blue-50/60 shadow-sm'
                    : 'border-slate-200 bg-white hover:border-slate-300'
                }`}
              >
                <div className="flex items-center gap-1 flex-shrink-0">
                  <span className="w-6 h-6 rounded-lg bg-[#122844]" />
                  <span className="w-6 h-6 rounded-lg bg-blue-600" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-bold text-slate-900">โทนน้ำเงิน-ฟ้า (E-Safety Navy)</div>
                  <div className="text-[11px] text-slate-500">เข้ากับโทนสีแถบเมนูหลักของแอป</div>
                </div>
              </button>
            </div>
          </div>

          {/* Logo Upload Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* Primary Logo */}
            <div className="p-4 rounded-2xl border border-slate-200 bg-slate-50/60 space-y-3">
              <div>
                <div className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                  <ImageIcon className="w-3.5 h-3.5 text-amber-700" />
                  1. โลโก้หลักบริษัท (Login & Sidebar)
                </div>
                <div className="text-[11px] text-slate-500 mt-0.5">รองรับไฟล์ PNG พื้นใส, JPG หรือ WebP</div>
              </div>

              <div className="h-24 rounded-xl bg-white border border-dashed border-slate-300 flex items-center justify-center p-2 overflow-hidden">
                {primaryPreview && !removePrimary ? (
                  <img src={primaryPreview} alt="Primary Logo Preview" className="max-h-full max-w-full object-contain" />
                ) : (
                  <div className="flex flex-col items-center gap-1 text-slate-400 text-[11px]">
                    <Shield className="w-6 h-6 text-slate-300" />
                    <span>ใช้ไอคอน/โลโก้เริ่มต้น</span>
                  </div>
                )}
              </div>

              <div className="flex items-center gap-2">
                <label className="flex-1 h-9 px-3 rounded-xl bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors">
                  <Upload className="w-3.5 h-3.5" />
                  <span>เปลี่ยนโลโก้หลัก</span>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/gif"
                    onChange={e => handleSelectLogo(e, 'primary')}
                    className="hidden"
                  />
                </label>
                {(primaryPreview && !removePrimary) && (
                  <button
                    type="button"
                    onClick={() => {
                      setPrimaryFile(null)
                      setPrimaryPreview('')
                      setRemovePrimary(true)
                    }}
                    className="h-9 px-2.5 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-semibold flex items-center gap-1"
                    title="ลบโลโก้หลัก"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>

            {/* Secondary Logo */}
            <div className="p-4 rounded-2xl border border-slate-200 bg-slate-50/60 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                    <ImageIcon className="w-3.5 h-3.5 text-blue-600" />
                    2. โลโก้รอง / โลโก้มุมหัวเว็บ
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5">แสดงมุมบนแถบระบบ & คู่หน้าล็อกอิน</div>
                </div>
                <label className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-600 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(form.showSecondaryLogo)}
                    onChange={e => setForm(p => ({ ...p, showSecondaryLogo: e.target.checked }))}
                    className="rounded border-slate-300 text-blue-600"
                  />
                  แสดง
                </label>
              </div>

              <div className="h-24 rounded-xl bg-white border border-dashed border-slate-300 flex items-center justify-center p-2 overflow-hidden">
                {secondaryPreview && !removeSecondary ? (
                  <img src={secondaryPreview} alt="Secondary Logo Preview" className="max-h-full max-w-full object-contain" />
                ) : (
                  <span className="text-slate-400 text-[11px]">ยังไม่ได้ตั้งค่าโลโก้รอง</span>
                )}
              </div>

              <div className="flex items-center gap-2">
                <label className="flex-1 h-9 px-3 rounded-xl bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors">
                  <Upload className="w-3.5 h-3.5" />
                  <span>เปลี่ยนโลโก้รอง</span>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/gif"
                    onChange={e => handleSelectLogo(e, 'secondary')}
                    className="hidden"
                  />
                </label>
                {(secondaryPreview && !removeSecondary) && (
                  <button
                    type="button"
                    onClick={() => {
                      setSecondaryFile(null)
                      setSecondaryPreview('')
                      setRemoveSecondary(true)
                    }}
                    className="h-9 px-2.5 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-semibold flex items-center gap-1"
                    title="ลบโลโก้รอง"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* System Titles */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">ชื่อระบบหลัก (App Title)</label>
              <input
                type="text"
                className="input text-sm"
                value={form.appName}
                onChange={e => setForm(p => ({ ...p, appName: e.target.value }))}
                required
                maxLength={100}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">ชื่อบริษัท / แบรนด์ย่อย (Tagline)</label>
              <input
                type="text"
                className="input text-sm"
                value={form.companyTagline}
                onChange={e => setForm(p => ({ ...p, companyTagline: e.target.value }))}
                maxLength={140}
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">คำอธิบายระบบใต้หัวข้อ (Subtitle)</label>
              <input
                type="text"
                className="input text-sm"
                value={form.appSubtitle}
                onChange={e => setForm(p => ({ ...p, appSubtitle: e.target.value }))}
                required
                maxLength={200}
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">ชื่อองค์กรบนหัวเว็บ (Header Company Name)</label>
              <input
                type="text"
                className="input text-sm"
                value={form.companyName}
                onChange={e => setForm(p => ({ ...p, companyName: e.target.value }))}
                required
                maxLength={140}
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-100">
            <button
              type="button"
              disabled={saving}
              onClick={handleReset}
              className="h-10 px-3.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-600 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>คืนค่าเริ่มต้นทั้งหมด</span>
            </button>
            <div className="flex items-center gap-2 ml-auto">
              <button
                type="button"
                disabled={saving}
                onClick={onClose}
                className="h-10 px-4 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs sm:text-sm font-semibold"
              >
                ยกเลิก
              </button>
              <button
                type="submit"
                disabled={saving}
                className="h-10 px-5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 shadow-sm disabled:opacity-60"
              >
                <Save className="w-4 h-4" />
                <span>{saving ? 'กำลังบันทึก...' : 'บันทึกการตั้งค่า'}</span>
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  )
}

import { useState, useEffect, useRef } from 'react'
import { useParams, useNavigate, useSearchParams, useLocation } from 'react-router-dom'
import api, { resolveAssetUrl } from '../../utils/api'
import { useAuth } from '../../contexts/AuthContext'
import EquipmentPhotoViewerModal from '../../components/EquipmentPhotoViewerModal'
import PhotoAttachmentField, { MAX_UPLOAD_PHOTOS, prepareValidCompressedImages } from '../../components/PhotoAttachmentField'
import CrossDeptInspectModal, { isCrossDeptEquipment, isUnauthorizedCrossDeptInspection } from '../../components/CrossDeptInspectModal'
import toast from 'react-hot-toast'
import {
  Camera, CameraOff, CheckCircle, ArrowLeft, Image as ImageIcon,
  User, Building, MapPin, Zap, Tag, Cloud, AlertTriangle, AlertCircle, Clock, Calendar, RotateCcw
} from 'lucide-react'
import { formatDate } from '../../utils/constants'
import { useDepartments } from '../../contexts/DepartmentContext'
import { useEquipmentDisplay } from '../../contexts/EquipmentDisplayContext'
import { useCustomization } from '../../contexts/CustomizationContext'
import EquipmentHiddenDetailsToggle from '../../components/EquipmentHiddenDetailsToggle'
import { getChecklistForType } from '../../utils/checklists'
import { isDailyEquipment, getBangkokTodayDate, formatPdLocationLabel } from '../../utils/pdGroups'
import { buildMonthlyInspectionMap } from '../../utils/inspectionStatus'

const MAX_ITEM_PHOTOS = 3

function isDefaultAudioItem(text = '') {
  return /^\s*(?:ไม่มี)?เสียง(?:ผิดปกติ|ดัง|มอเตอร์)/i.test(String(text || '').trim())
}

export default function InspectionFormPage() {
  const { equipmentId } = useParams()
  const navigate = useNavigate()
  const location = useLocation()
  const [searchParams] = useSearchParams()
  const { user } = useAuth()
  const { getDeptName } = useDepartments()
  const { isFieldVisible } = useEquipmentDisplay()
  const { customization } = useCustomization()
  const customRes = customization?.labelsAndSymbols?.inspectionResults || {}

  const [equipment, setEquipment] = useState(null)
  const [checklistTemplate, setChecklistTemplate] = useState(null)
  // เริ่มต้นแบบไม่มีการเลือกอัตโนมัติ (status: '') ให้ผู้ตรวจเลือกเองทุกข้อ
  const [checklist, setChecklist] = useState([])
  const [inspectionDate, setInspectionDate] = useState(() => {
    const paramDate = searchParams.get('date') || ''
    return /^\d{4}-\d{2}-\d{2}$/.test(paramDate) ? paramDate : getBangkokTodayDate()
  })
  const [monthLogs, setMonthLogs] = useState([])
  const [hasDefect, setHasDefect] = useState(false)
  const [defectDescription, setDefectDescription] = useState('')
  const [notes, setNotes] = useState('')
  const [responsibleAreaInput, setResponsibleAreaInput] = useState('')

  const [previewAfter, setPreviewAfter] = useState([])
  const [compressingCount, setCompressingCount] = useState(0)
  const compressingPhotos = compressingCount > 0
  const previewUrlsRef = useRef([])
  const photosAfterRef = useRef([])
  const [itemPhotos, setItemPhotos] = useState({}) // { [idx]: { files: File[], previews: string[] } }
  const itemPhotosRef = useRef({})
  const [optionalPhotoExpanded, setOptionalPhotoExpanded] = useState(() => new Set())
  const [overallPhotoUnavailable, setOverallPhotoUnavailable] = useState(false)
  const [overallPhotoUnavailableReason, setOverallPhotoUnavailableReason] = useState('')
  const [photoViewerIndex, setPhotoViewerIndex] = useState(null)
  const [submitting, setSubmitting] = useState(false)
  const [crossDeptConfirmed, setCrossDeptConfirmed] = useState(() => Boolean(location.state?.confirmedCrossDept))
  const [crossDeptReason, setCrossDeptReason] = useState(() => location.state?.crossDepartmentReason || '')

  const handleCompressingChange = (busy) => {
    setCompressingCount(prev => Math.max(0, prev + (busy ? 1 : -1)))
  }

  useEffect(() => {
    return () => {
      previewUrlsRef.current.forEach(url => URL.revokeObjectURL(url))
      previewUrlsRef.current = []
    }
  }, [])

  useEffect(() => {
    let cancelled = false
    Promise.all([
      api.get(`/equipment/${equipmentId}`),
      api.get(`/inspections/checklist/${equipmentId}`).catch(() => null)
    ])
      .then(([eqRes, tplRes]) => {
        if (cancelled) return
        const eq = eqRes.data.data
        setEquipment(eq)
        setResponsibleAreaInput(eq.responsibleArea || eq.location || user?.responsibleArea || '')

        const template = tplRes?.data?.template || null
        setChecklistTemplate(template)
        const dynamicItems = Array.isArray(tplRes?.data?.data) && tplRes.data.data.length > 0
          ? tplRes.data.data
          : getChecklistForType(eq.type, eq.name)
        const itemPhotoFlags = Array.isArray(template?.itemPhotoRequired) ? template.itemPhotoRequired : []
        const tplReqPhoto = template ? template.requirePhoto !== false : true

        setChecklist(dynamicItems.map((item, idx) => ({
          item: `${idx + 1}. ${item}`,
          status: '',
          note: '',
          photoUnavailable: false,
          photoUnavailableReason: '',
          requirePhoto: typeof itemPhotoFlags[idx] === 'boolean'
            ? itemPhotoFlags[idx]
            : (tplReqPhoto && !isDefaultAudioItem(item))
        })))
      })
      .catch(() => {
        if (!cancelled) {
          toast.error('ไม่พบข้อมูลเครื่องใช้ไฟฟ้า')
          navigate('/inspection')
        }
      })
    return () => { cancelled = true }
  }, [equipmentId])

  const isDaily = checklistTemplate?.frequency === 'daily' || isDailyEquipment(equipment)
  const isCrossDept = isCrossDeptEquipment(user, equipment)
  const optionStyle = checklistTemplate?.optionStyle === 'normal_abnormal' ? 'normal_abnormal' : 'pass_fail'
  const allowNa = checklistTemplate ? checklistTemplate.allowNa !== false : true
  const requirePhoto = checklistTemplate ? checklistTemplate.requirePhoto !== false : true
  const passOptionText = optionStyle === 'normal_abnormal' ? 'ปกติ' : (customRes.passLabel || 'ผ่าน')
  const failOptionText = optionStyle === 'normal_abnormal' ? 'ผิดปกติ' : (customRes.failLabel || 'ไม่ผ่าน')
  const naOptionText = customRes.naLabel || 'N/A'
  const selectedMonth = inspectionDate ? inspectionDate.slice(0, 7) : getBangkokTodayDate().slice(0, 7)

  useEffect(() => {
    if (!equipment) {
      setMonthLogs([])
      return
    }
    let cancelled = false
    api.get('/inspections', { params: { equipmentId, month: selectedMonth } })
      .then(res => {
        if (!cancelled) setMonthLogs(res.data.data || [])
      })
      .catch(() => {
        if (!cancelled) setMonthLogs([])
      })
    return () => { cancelled = true }
  }, [equipment, equipmentId, selectedMonth])

  const setCheckItem = (idx, status) => {
    setChecklist(prev => {
      const updated = prev.map((c, i) => (i === idx ? { ...c, status } : c))
      // ถ้ามีข้อใดเลือกไม่ผ่าน ให้เปิดช่องระบุข้อบกพร่องอัตโนมัติ
      const anyFail = updated.some(c => c.status === 'fail')
      if (anyFail) {
        setHasDefect(true)
      } else {
        setHasDefect(false)
      }
      return updated
    })
  }

  const setCheckItemNote = (idx, note) => {
    setChecklist(prev => prev.map((c, i) => (i === idx ? { ...c, note } : c)))
  }

  // คำนวณจำนวนข้อที่เลือกแล้ว (รองรับ ผ่าน, ไม่ผ่าน และ N/A โดย N/A ไม่นับเป็นไม่ผ่าน)
  const checkedCount = checklist.filter(c => c.status === 'pass' || c.status === 'fail' || c.status === 'na').length
  const isAllChecked = checklist.length > 0 && checkedCount === checklist.length
  const hasAnyFail = checklist.some(c => c.status === 'fail')
  const overallResult = isAllChecked ? (hasAnyFail ? 'fail' : 'pass') : 'pending'

  const handlePhotoSelect = async (files) => {
    const accepted = await prepareValidCompressedImages(
      files,
      photosAfterRef.current.length,
      MAX_UPLOAD_PHOTOS
    )
    if (accepted.length === 0) return

    const urls = accepted.map(f => URL.createObjectURL(f))
    previewUrlsRef.current.push(...urls)
    const combined = [...photosAfterRef.current, ...accepted].slice(0, MAX_UPLOAD_PHOTOS)
    photosAfterRef.current = combined
    setPreviewAfter(prev => [...prev, ...urls].slice(0, MAX_UPLOAD_PHOTOS))
  }

  const removePhoto = (index) => {
    const urlToRevoke = previewAfter[index]
    if (urlToRevoke) {
      URL.revokeObjectURL(urlToRevoke)
      previewUrlsRef.current = previewUrlsRef.current.filter(u => u !== urlToRevoke)
    }
    const updatedFiles = photosAfterRef.current.filter((_, i) => i !== index)
    photosAfterRef.current = updatedFiles
    setPreviewAfter(prev => prev.filter((_, i) => i !== index))
  }

  const handleItemPhotoSelect = async (idx, files) => {
    const current = itemPhotosRef.current[idx] || { files: [], previews: [] }
    const accepted = await prepareValidCompressedImages(files, current.files.length, MAX_ITEM_PHOTOS)
    if (accepted.length === 0) return

    const urls = accepted.map(f => URL.createObjectURL(f))
    previewUrlsRef.current.push(...urls)
    const nextEntry = {
      files: [...current.files, ...accepted].slice(0, MAX_ITEM_PHOTOS),
      previews: [...current.previews, ...urls].slice(0, MAX_ITEM_PHOTOS)
    }
    itemPhotosRef.current = { ...itemPhotosRef.current, [idx]: nextEntry }
    setItemPhotos(prev => ({ ...prev, [idx]: nextEntry }))
  }

  const removeItemPhoto = (idx, photoIndex) => {
    const current = itemPhotosRef.current[idx] || { files: [], previews: [] }
    const urlToRevoke = current.previews[photoIndex]
    if (urlToRevoke) {
      URL.revokeObjectURL(urlToRevoke)
      previewUrlsRef.current = previewUrlsRef.current.filter(u => u !== urlToRevoke)
    }
    const nextEntry = {
      files: current.files.filter((_, i) => i !== photoIndex),
      previews: current.previews.filter((_, i) => i !== photoIndex)
    }
    itemPhotosRef.current = { ...itemPhotosRef.current, [idx]: nextEntry }
    setItemPhotos(prev => ({ ...prev, [idx]: nextEntry }))
  }

  const clearItemPhotoEntry = (idx) => {
    const current = itemPhotosRef.current[idx]
    if (current?.previews?.length) {
      current.previews.forEach(url => {
        URL.revokeObjectURL(url)
        previewUrlsRef.current = previewUrlsRef.current.filter(u => u !== url)
      })
    }
    const nextMap = { ...itemPhotosRef.current }
    delete nextMap[idx]
    itemPhotosRef.current = nextMap
    setItemPhotos(prev => {
      const copy = { ...prev }
      delete copy[idx]
      return copy
    })
  }

  const toggleItemPhotoUnavailable = (idx, nextUnavailable) => {
    const flag = Boolean(nextUnavailable)
    if (flag) clearItemPhotoEntry(idx)
    setChecklist(prev => prev.map((c, i) => (
      i === idx
        ? {
            ...c,
            photoUnavailable: flag,
            photoUnavailableReason: flag ? (c.photoUnavailableReason || '') : ''
          }
        : c
    )))
  }

  const setItemPhotoUnavailableReason = (idx, reason) => {
    setChecklist(prev => prev.map((c, i) => (i === idx ? { ...c, photoUnavailableReason: reason } : c)))
  }

  const toggleOverallPhotoUnavailable = (nextUnavailable) => {
    const flag = Boolean(nextUnavailable)
    if (flag) {
      previewAfter.forEach(url => {
        URL.revokeObjectURL(url)
        previewUrlsRef.current = previewUrlsRef.current.filter(u => u !== url)
      })
      photosAfterRef.current = []
      setPreviewAfter([])
    } else {
      setOverallPhotoUnavailableReason('')
    }
    setOverallPhotoUnavailable(flag)
  }

  const photoRequiredItemCount = checklist.filter(c => c.requirePhoto).length
  const unavailablePhotoItemCount = checklist.filter(c => c.requirePhoto && c.photoUnavailable).length
  const isAllPhotoUnavailable =
    (photoRequiredItemCount > 0 ? unavailablePhotoItemCount === photoRequiredItemCount : true) &&
    (requirePhoto ? overallPhotoUnavailable : true) &&
    (photoRequiredItemCount > 0 || requirePhoto)

  const toggleAllEquipmentPhotoUnavailable = (nextUnavailable) => {
    const flag = Boolean(nextUnavailable)
    if (flag) {
      checklist.forEach((c, idx) => {
        if (c.requirePhoto) clearItemPhotoEntry(idx)
      })
    }
    setChecklist(prev => prev.map(c => (
      c.requirePhoto
        ? {
            ...c,
            photoUnavailable: flag,
            photoUnavailableReason: flag ? (c.photoUnavailableReason || overallPhotoUnavailableReason || '') : ''
          }
        : c
    )))
    toggleOverallPhotoUnavailable(flag)
  }

  const totalAttachedItemPhotos = checklist.reduce((sum, c, idx) => {
    if (c.status !== 'pass' && c.status !== 'fail') return sum
    if (c.photoUnavailable) return sum
    return sum + (itemPhotos[idx]?.files?.length || 0)
  }, 0)
  const hasAnyActiveItemRequiringPhoto = checklist.some(
    c => (c.status === 'pass' || c.status === 'fail') && c.requirePhoto
  )
  const isAllNa = checklist.length > 0 && checklist.every(c => c.status === 'na')
  const mustHaveBottomPhoto =
    requirePhoto && !overallPhotoUnavailable && totalAttachedItemPhotos === 0 && !hasAnyActiveItemRequiringPhoto && !isAllNa

  const handleSubmit = async (e) => {
    e.preventDefault()

    if (compressingPhotos) {
      toast.error('กรุณารอการย่อขนาดรูปภาพสักครู่')
      return
    }

    if (equipment?.isSuspended) {
      toast.error('อุปกรณ์นี้อยู่ระหว่างงดใช้งานชั่วคราว ไม่สามารถบันทึกผลการตรวจเช็คได้')
      return
    }

    if (isCrossDept && !crossDeptConfirmed) {
      toast.error('กรุณายืนยันการตรวจเช็คอุปกรณ์ของแผนกอื่นก่อนบันทึก')
      return
    }

    // ตรวจสอบว่าเลือกครบทุกข้อหรือยัง (ผ่าน / ไม่ผ่าน / N/A)
    if (!isAllChecked) {
      toast.error(`⚠️ กรุณาตรวจเช็คและเลือกผล (ผ่าน / ไม่ผ่าน / N/A) ให้ครบทั้ง ${checklist.length} ข้อ (ขณะนี้เลือกแล้ว ${checkedCount}/${checklist.length} ข้อ)`)
      return
    }

    // ตรวจสอบการแนบรูปภาพรายข้อสำหรับข้อที่เลือก ผ่าน/ปกติ หรือ ไม่ผ่าน/ผิดปกติ และกำหนดให้แนบรูป (ยกเว้นข้อ N/A, ข้อที่ปิดการแนบรูป และข้อที่ระบุไม่สามารถถ่ายรูปได้)
    const missingItemPhotoIdxs = []
    for (let idx = 0; idx < checklist.length; idx++) {
      const c = checklist[idx]
      if ((c.status === 'pass' || c.status === 'fail') && c.requirePhoto && !c.photoUnavailable) {
        const files = itemPhotosRef.current[idx]?.files || []
        if (files.length === 0) {
          missingItemPhotoIdxs.push(idx)
        }
      }
    }
    if (missingItemPhotoIdxs.length > 0) {
      document.getElementById(`checklist-item-${missingItemPhotoIdxs[0]}`)?.scrollIntoView({
        behavior: 'smooth',
        block: 'center'
      })
      const nums = missingItemPhotoIdxs.map(i => i + 1).join(', ')
      toast.error(`⚠️ กรุณาถ่ายหรือแนบรูปภาพประกอบข้อที่ ${nums} หรือกด "ไม่สามารถถ่ายรูปได้"`)
      return
    }

    const filesToSend = overallPhotoUnavailable ? [] : photosAfterRef.current
    if (mustHaveBottomPhoto && filesToSend.length === 0) {
      toast.error('⚠️ กรุณาแนบภาพถ่ายหลังการตรวจอย่างน้อย 1 ภาพ หรือกด "ไม่สามารถถ่ายรูปภาพรวมได้"')
      return
    }

    if (hasDefect && !defectDescription.trim()) {
      toast.error('กรุณาระบุรายละเอียดข้อบกพร่องที่พบ')
      return
    }

    const alreadyCheckedForPeriod = isDaily
      ? monthLogs.some(l => (l.inspectionDate || String(l.submittedAt || '').slice(0, 10)) === inspectionDate)
      : monthLogs.length > 0

    if (
      alreadyCheckedForPeriod &&
      !location.state?.confirmedReinspect &&
      !confirm(`เครื่อง ${equipment.assetId} (${equipment.name}) มีผลการตรวจเช็คใน${isDaily ? `วันที่ ${inspectionDate}` : `เดือน ${selectedMonth}`} แล้ว ยืนยันการตรวจซ้ำหรือไม่?`)
    ) {
      return
    }

    setSubmitting(true)
    try {
      const fd = new FormData()
      fd.append('equipmentId', equipmentId)
      const checklistPayload = checklist.map(({ item, status, note, photoUnavailable, photoUnavailableReason }) => ({
        item,
        status,
        note: note || '',
        photoUnavailable: status !== 'na' && Boolean(photoUnavailable),
        photoUnavailableReason: status !== 'na' && photoUnavailable ? String(photoUnavailableReason || '').trim() : '',
        photos: []
      }))
      const itemPhotoCounts = checklist.map((c, idx) => {
        if ((c.status !== 'pass' && c.status !== 'fail') || c.photoUnavailable) return 0
        const files = itemPhotosRef.current[idx]?.files || []
        return files.length
      })
      fd.append('checklist', JSON.stringify(checklistPayload))
      fd.append('itemPhotoCounts', JSON.stringify(itemPhotoCounts))
      checklist.forEach((c, idx) => {
        if ((c.status !== 'pass' && c.status !== 'fail') || c.photoUnavailable) return
        const files = itemPhotosRef.current[idx]?.files || []
        files.forEach(f => fd.append('itemPhotos', f))
      })
      if (overallPhotoUnavailable) {
        fd.append('overallPhotoUnavailable', 'true')
        if (overallPhotoUnavailableReason.trim()) {
          fd.append('overallPhotoUnavailableReason', overallPhotoUnavailableReason.trim())
        }
      }

      fd.append('overallResult', overallResult)
      fd.append('hasDefect', hasDefect)
      fd.append('defectDescription', defectDescription)
      fd.append('notes', notes)
      fd.append('responsibleArea', responsibleAreaInput)
      fd.append('inspectionDate', inspectionDate)
      fd.append('inspectionMonth', selectedMonth)
      if (isCrossDept) {
        fd.append('crossDepartmentConfirmed', 'true')
        if (crossDeptReason) fd.append('crossDepartmentReason', crossDeptReason)
      }

      filesToSend.forEach(f => fd.append('photosAfter', f))

      await api.post('/inspections', fd)

      toast.success(
        overallResult === 'pass'
          ? '🎉 บันทึกผลตรวจสำเร็จ (ผ่านเกณฑ์ - พร้อมขอเบิกสติกเกอร์)'
          : '⚠️ บันทึกผลตรวจสำเร็จ (พบข้อบกพร่อง - ส่งแจ้งเตือนซ่อมบำรุงแล้ว)'
      )
      navigate(isDaily ? '/inspection?tab=daily' : '/inspection')
    } catch (err) {
      toast.error(err.response?.data?.message || 'เกิดข้อผิดพลาดในการบันทึก')
    } finally {
      setSubmitting(false)
    }
  }

  if (!equipment) {
    return (
      <div className="flex flex-col items-center justify-center py-20">
        <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-blue-600 mb-3" />
        <p className="text-gray-500 text-sm">กำลังโหลดข้อมูลอุปกรณ์...</p>
      </div>
    )
  }

  const uniqueLoggedDates = new Set(monthLogs.map(l => l.inspectionDate || String(l.submittedAt || '').slice(0, 10)).filter(Boolean))
  const hasLogForSelectedDate = uniqueLoggedDates.has(inspectionDate)
  const pdLabel = formatPdLocationLabel(equipment)
  const monthEntry = buildMonthlyInspectionMap(monthLogs).get(String(equipment._id || equipment.id || ''))
  const latestMonthInsp = monthEntry?.latest || null
  const isLatestPass = latestMonthInsp?.overallResult === 'pass'

  if (isUnauthorizedCrossDeptInspection(user, equipment)) {
    return (
      <div className="max-w-lg mx-auto my-12 bg-white border-2 border-amber-200 rounded-3xl p-6 text-center space-y-4 shadow-sm">
        <div className="w-12 h-12 rounded-2xl bg-amber-100 text-amber-700 flex items-center justify-center mx-auto">
          <AlertTriangle className="w-6 h-6" />
        </div>
        <div className="space-y-1.5">
          <h2 className="text-base font-bold text-gray-900">ไม่มีสิทธิ์ตรวจเช็คอุปกรณ์ข้ามแผนก</h2>
          <p className="text-xs sm:text-sm text-gray-600 leading-relaxed">
            บัญชีผู้ใช้นี้{user?.department ? ` (แผนก ${user.department})` : ''} ยังไม่ได้รับสิทธิ์ในการตรวจเช็คอุปกรณ์ของแผนก {equipment.department} กรุณาติดต่อผู้ดูแลระบบ (Admin) เพื่อเปิดสิทธิ์ตรวจข้ามแผนก
          </p>
        </div>
        <button
          type="button"
          onClick={() => navigate(-1)}
          className="btn-secondary px-5 py-2.5 text-sm font-semibold inline-flex items-center gap-2"
        >
          <ArrowLeft className="w-4 h-4" /> ย้อนกลับ
        </button>
      </div>
    )
  }

  return (
    <div className="max-w-3xl mx-auto space-y-5 pb-16">
      {isCrossDept && !crossDeptConfirmed && (
        <CrossDeptInspectModal
          target={{ equipment }}
          user={user}
          onCancel={() => navigate(-1)}
          onConfirm={(confirmed) => {
            setCrossDeptConfirmed(true)
            setCrossDeptReason(confirmed?.crossDepartmentReason || '')
          }}
        />
      )}

      {/* Top Header */}
      <div className="flex items-center gap-3">
        <button
          onClick={() => navigate(-1)}
          className="p-2.5 hover:bg-gray-200/70 bg-white border border-gray-200 rounded-xl transition-colors shadow-sm"
        >
          <ArrowLeft className="w-5 h-5 text-gray-700" />
        </button>
        <div>
          <h1 className="text-lg sm:text-xl font-bold text-gray-900">บันทึกการตรวจเช็คความปลอดภัย</h1>
          <p className="text-gray-500 text-xs sm:text-sm">
            {isDaily
              ? "แบบตรวจสอบรายวัน (Daily Check Sheet) พร้อมสรุปผลเป็นรายเดือนตามมาตรฐาน SCML / JDE Peet's"
              : "แบบตรวจสอบเครื่องใช้ไฟฟ้าประจำเดือนตามมาตรฐาน SCML / JDE Peet's"}
          </p>
        </div>
      </div>

      {isCrossDept && crossDeptConfirmed && (
        <div className="p-4 rounded-2xl bg-amber-50 border-2 border-amber-300 text-amber-950 text-xs sm:text-sm flex items-start gap-3">
          <AlertTriangle className="w-5 h-5 text-amber-600 flex-shrink-0 mt-0.5" />
          <div className="space-y-0.5">
            <div className="font-bold">
              โหมดตรวจเช็คข้ามแผนก (กรณีจำเป็น) — คุณอยู่แผนก {user?.department} · กำลังตรวจอุปกรณ์แผนก {equipment.department}
            </div>
            <div className="text-xs text-amber-800">
              ผลตรวจจะถูกบันทึกเข้าสู่ทะเบียนของแผนก {equipment.department} พร้อมระบุชื่อคุณเป็นผู้ตรวจแทน
              {crossDeptReason ? ` · เหตุผล: ${crossDeptReason}` : ''}
            </div>
          </div>
        </div>
      )}

      {isDaily && (
        <div className="p-4 rounded-2xl bg-sky-50 border border-sky-200 text-sky-950 text-xs sm:text-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="font-bold flex items-center gap-2 text-sky-900">
              <Calendar className="w-4 h-4 text-sky-600 flex-shrink-0" />
              โหมดตรวจเช็ครายวัน → สรุปรายเดือนอัตโนมัติ ({equipment.type})
            </div>
            <div className="text-xs text-sky-800">
              เดือน {selectedMonth} มีบันทึกตรวจแล้ว <strong className="font-extrabold">{uniqueLoggedDates.size}</strong> วัน
              {hasLogForSelectedDate ? ` · วันที่ ${inspectionDate} มีบันทึกแล้ว (สามารถบันทึกเพิ่มเติมได้)` : ` · วันที่ ${inspectionDate} ยังไม่ได้ตรวจ`}
            </div>
          </div>

          <div className="flex items-center gap-2 flex-shrink-0">
            <label className="text-xs font-semibold text-sky-900 whitespace-nowrap">วันที่ตรวจ:</label>
            <input
              type="date"
              value={inspectionDate}
              onChange={e => setInspectionDate(e.target.value || getBangkokTodayDate())}
              className="input w-auto text-xs font-bold py-1.5 px-2.5 bg-white border-sky-300"
            />
          </div>
        </div>
      )}

      {!isDaily && latestMonthInsp && (
        <div
          className={`p-4 rounded-2xl border text-xs sm:text-sm flex items-start gap-3 ${
            isLatestPass
              ? 'bg-emerald-50 border-emerald-200 text-emerald-950'
              : 'bg-rose-50 border-rose-200 text-rose-950'
          }`}
        >
          <RotateCcw
            className={`w-5 h-5 flex-shrink-0 mt-0.5 ${
              isLatestPass ? 'text-emerald-600' : 'text-rose-600'
            }`}
          />
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2 font-bold">
              <span>เครื่องนี้ถูกตรวจเช็คในเดือน {selectedMonth} แล้ว — โหมดตรวจเช็คซ้ำ</span>
              <span
                className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${
                  isLatestPass
                    ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                    : 'bg-rose-100 text-rose-800 border border-rose-200'
                }`}
              >
                {isLatestPass ? 'ผ่านเกณฑ์' : 'ไม่ผ่านเกณฑ์'}
              </span>
            </div>
            <div className={isLatestPass ? 'text-xs text-emerald-800' : 'text-xs text-rose-800'}>
              ผลตรวจล่าสุด: <strong>{isLatestPass ? 'ผ่านเกณฑ์' : 'ไม่ผ่านเกณฑ์'}</strong>
              {latestMonthInsp.submittedAt && ` · เมื่อ ${formatDate(latestMonthInsp.submittedAt)}`}
              {latestMonthInsp.inspectorName && ` · ผู้ตรวจ: ${latestMonthInsp.inspectorName}`}
              {monthEntry?.count > 1 && ` (ตรวจแล้ว ${monthEntry.count} ครั้งในเดือนนี้)`}
            </div>
            <div className={`text-[11px] ${isLatestPass ? 'text-emerald-700' : 'text-rose-700'}`}>
              เมื่อบันทึกผลการตรวจครั้งนี้ ระบบและหน้า Dashboard จะอัปเดตสถานะตามผลการตรวจล่าสุดหรือการแก้ไขล่าสุดโดยอัตโนมัติ
            </div>
          </div>
        </div>
      )}

      {equipment.isSuspended && (
        <div className="p-4 rounded-2xl bg-amber-50 border-2 border-amber-300 text-amber-900 text-sm flex items-start gap-2.5">
          <AlertTriangle className="w-5 h-5 text-amber-600 flex-shrink-0 mt-0.5" />
          <div>
            <div className="font-bold">อุปกรณ์นี้อยู่ระหว่าง "งดใช้งานชั่วคราว"</div>
            <div className="text-xs text-amber-800 mt-0.5">
              {equipment.suspendedReason ? `เหตุผล: ${equipment.suspendedReason} — ` : ''}
              กรุณาเปิดใช้งานอุปกรณ์ในหน้าทะเบียนอุปกรณ์ก่อนจึงจะสามารถบันทึกผลการตรวจเช็คได้
            </div>
          </div>
        </div>
      )}

      {/* 5 KEY VARIABLES CARD */}
      <div className="bg-gradient-to-br from-blue-900 via-indigo-900 to-slate-900 text-white p-5 rounded-3xl shadow-xl shadow-blue-950/20">
        <div className="flex items-center justify-between mb-4 pb-3 border-b border-white/10">
          <div className="flex items-center gap-2">
            <span className="p-1.5 bg-blue-500/30 rounded-lg text-blue-300">
              <Zap className="w-4 h-4" />
            </span>
            <span className="text-xs font-semibold uppercase tracking-wider text-blue-200">
              ข้อมูลตัวแปรหลักการตรวจเช็ค
            </span>
          </div>
          <span className="flex items-center gap-1.5 text-[11px] bg-sky-500/20 text-sky-300 px-2.5 py-1 rounded-full border border-sky-400/30">
            <Cloud className="w-3.5 h-3.5" /> Microsoft Azure Storage
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3.5 text-xs sm:text-sm">
          {/* 1. ชื่อผู้ตรวจ */}
          <div className="bg-white/10 p-3 rounded-2xl backdrop-blur-sm border border-white/5">
            <div className="flex items-center gap-1.5 text-blue-200 text-xs mb-1">
              <User className="w-3.5 h-3.5" /> 1. ชื่อผู้ตรวจ (Inspector)
            </div>
            <div className="font-bold text-white text-sm truncate">{user?.name || '-'}</div>
            <div className="text-[11px] text-blue-300/80">รหัส: {user?.employeeId}</div>
          </div>

          {/* 2. แผนก */}
          {isFieldVisible('department') && (
            <div className="bg-white/10 p-3 rounded-2xl backdrop-blur-sm border border-white/5">
              <div className="flex items-center gap-1.5 text-blue-200 text-xs mb-1">
                <Building className="w-3.5 h-3.5" /> 2. แผนก (Department)
              </div>
              <div className="font-bold text-white text-sm">
                {equipment.department}{pdLabel ? ` · ${pdLabel}` : ''}
              </div>
              <div className="text-[11px] text-blue-300/80">{getDeptName(equipment.department)}</div>
            </div>
          )}

          {/* 3. พื้นที่รับผิดชอบ / ตำแหน่งติดตั้ง */}
          {(isFieldVisible('location') || isFieldVisible('responsibleArea')) && (
            <div className="bg-white/10 p-3 rounded-2xl backdrop-blur-sm border border-white/5">
              <div className="flex items-center gap-1.5 text-blue-200 text-xs mb-1">
                <MapPin className="w-3.5 h-3.5" /> 3. พื้นที่รับผิดชอบ (Area)
              </div>
              <div className="font-bold text-white text-sm">
                {(isFieldVisible('responsibleArea') ? equipment.responsibleArea : '') ||
                 (isFieldVisible('location') ? equipment.location : '') ||
                 '-'}
              </div>
            </div>
          )}

          {/* 4. ประเภทของอุปกรณ์ */}
          {isFieldVisible('type') && (
            <div className="bg-white/10 p-3 rounded-2xl backdrop-blur-sm border border-white/5">
              <div className="flex items-center gap-1.5 text-blue-200 text-xs mb-1">
                <Zap className="w-3.5 h-3.5" /> 4. ประเภทของอุปกรณ์ (Type)
              </div>
              <div className="font-bold text-white text-sm">{equipment.type}</div>
              {isFieldVisible('brandModel') && (
                <div className="text-[11px] text-blue-300/80">{equipment.brand} {equipment.model ? `· ${equipment.model}` : ''}</div>
              )}
            </div>
          )}

          {/* 5. รหัสอุปกรณ์ */}
          {(isFieldVisible('assetId') || isFieldVisible('name') || isFieldVisible('serialNumber') || isFieldVisible('responsiblePerson') || isFieldVisible('responsiblePosition')) && (
            <div className="bg-white/10 p-3 rounded-2xl backdrop-blur-sm border border-white/5 sm:col-span-2">
              <div className="flex items-center gap-1.5 text-blue-200 text-xs mb-1">
                <Tag className="w-3.5 h-3.5" /> 5. ข้อมูลอุปกรณ์เครื่องใช้ไฟฟ้า
              </div>
              <div>
                {isFieldVisible('assetId') && (
                  <span className="font-mono font-bold text-base text-yellow-300 tracking-wider mr-2">
                    {equipment.assetId}
                  </span>
                )}
                {isFieldVisible('name') && (
                  <span className="text-white text-xs font-medium">{isFieldVisible('assetId') ? `(${equipment.name})` : equipment.name}</span>
                )}
                {((isFieldVisible('serialNumber') && equipment.serialNumber) ||
                  (isFieldVisible('responsiblePerson') && equipment.responsiblePerson) ||
                  (isFieldVisible('responsiblePosition') && equipment.responsiblePosition)) && (
                  <div className="text-[11px] text-blue-200/90 mt-1 flex flex-wrap gap-x-3 gap-y-0.5">
                    {isFieldVisible('serialNumber') && equipment.serialNumber && (
                      <span>หมายเลขเครื่อง: <strong className="text-white font-mono">{equipment.serialNumber}</strong></span>
                    )}
                    {isFieldVisible('responsiblePerson') && equipment.responsiblePerson && (
                      <span>
                        ผู้ควบคุมดูแล: <strong className="text-white">{equipment.responsiblePerson}</strong>
                        {isFieldVisible('responsiblePosition') && equipment.responsiblePosition ? ` (${equipment.responsiblePosition})` : ''}
                      </span>
                    )}
                    {!isFieldVisible('responsiblePerson') && isFieldVisible('responsiblePosition') && equipment.responsiblePosition && (
                      <span>ตำแหน่ง: <strong className="text-white">{equipment.responsiblePosition}</strong></span>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}

          {isFieldVisible('photos') && Array.isArray(equipment.photos) && equipment.photos.length > 0 && (
            <div className="bg-white/10 p-3.5 rounded-2xl backdrop-blur-sm border border-white/10 sm:col-span-2 md:col-span-3">
              <div className="flex items-center justify-between gap-2 text-blue-200 text-xs mb-2.5">
                <span className="flex items-center gap-1.5 font-semibold">
                  <ImageIcon className="w-3.5 h-3.5" /> รูปภาพประกอบเครื่องใช้ไฟฟ้า ({equipment.photos.length} ภาพ)
                </span>
                <span className="text-[11px] text-blue-200/80">แตะที่รูปเพื่อขยายเต็มจอ</span>
              </div>
              <div className={equipment.photos.length === 1 ? 'flex justify-start' : 'flex items-center gap-3 overflow-x-auto pb-1'}>
                {equipment.photos.map((src, i) => (
                  <button
                    key={i}
                    type="button"
                    onClick={() => setPhotoViewerIndex(i)}
                    className={`relative rounded-2xl overflow-hidden border-2 border-white/25 hover:border-white flex-shrink-0 transition-all group bg-slate-900/40 ${
                      equipment.photos.length === 1
                        ? 'w-full max-w-sm h-48 sm:h-52'
                        : 'w-44 h-36 sm:w-48 sm:h-40'
                    }`}
                    title="แตะเพื่อดูรูปภาพขนาดใหญ่"
                  >
                    <img
                      src={resolveAssetUrl(src)}
                      alt={`${equipment.name} ${i + 1}`}
                      className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-200"
                    />
                    <span className="absolute bottom-2 right-2 px-2.5 py-1 rounded-full bg-black/70 text-white text-[11px] font-bold flex items-center gap-1 backdrop-blur-xs">
                      <ImageIcon className="w-3 h-3" />
                      {equipment.photos.length > 1 ? `${i + 1}/${equipment.photos.length} · ขยาย` : 'ขยายรูป'}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
        <div className="mt-2">
          <EquipmentHiddenDetailsToggle
            equipment={equipment}
            theme="dark"
            onPreviewPhotos={(_, initialIndex) => setPhotoViewerIndex(initialIndex)}
          />
        </div>
      </div>

      <form onSubmit={handleSubmit} className="space-y-5">
        {/* CHECKLIST CARD */}
        <div className="bg-white p-5 sm:p-6 rounded-3xl border border-gray-200 shadow-sm space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-gray-100">
            <div className="min-w-0 flex-1">
              <h2 className="font-bold text-gray-900 text-base flex items-center gap-2">
                <CheckCircle className="w-5 h-5 text-blue-600 flex-shrink-0" />
                รายการตรวจสอบ: {equipment.type || 'เครื่องใช้ไฟฟ้า'} ({checklist.length} ข้อ)
              </h2>
              <p className="text-xs text-gray-500 mt-0.5">
                {checklistTemplate?.description ? `${checklistTemplate.description} · ` : ''}
                ผู้ตรวจต้องพิจารณาและเลือกผล <strong className="text-green-700">{passOptionText}</strong>, <strong className="text-red-700">{failOptionText}</strong>
                {allowNa ? <> หรือ <strong className="text-slate-700">N/A</strong></> : null} ด้วยตนเองให้ครบทุกข้อ ({checklist.length} ข้อ)
              </p>
            </div>

            {/* Status Counter */}
            <div className="self-start sm:self-auto flex-shrink-0">
              <span className={`inline-flex items-center whitespace-nowrap text-xs font-bold px-3 py-1.5 rounded-xl border ${
                isAllChecked
                  ? 'bg-green-50 text-green-700 border-green-200'
                  : 'bg-amber-50 text-amber-700 border-amber-200'
              }`}>
                เลือกแล้ว {checkedCount} / {checklist.length} ข้อ
              </span>
            </div>
          </div>

          {(photoRequiredItemCount > 0 || requirePhoto) && (
            <div className={`p-3 rounded-2xl border flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 ${
              isAllPhotoUnavailable
                ? 'bg-amber-50/90 border-amber-300'
                : 'bg-slate-50 border-slate-200/80'
            }`}>
              <div className="min-w-0 flex-1 space-y-1">
                <div className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                  <CameraOff className={`w-4 h-4 flex-shrink-0 ${isAllPhotoUnavailable ? 'text-amber-600' : 'text-slate-500'}`} />
                  <span>
                    {isAllPhotoUnavailable
                      ? 'ระบุแล้วว่าเครื่องใช้ไฟฟ้านี้ไม่สามารถถ่ายรูปได้ (ข้ามการแนบรูปทุกข้อ)'
                      : 'กรณีเครื่องใช้ไฟฟ้านี้ไม่สามารถถ่ายรูปได้'}
                  </span>
                </div>
                {isAllPhotoUnavailable ? (
                  <input
                    type="text"
                    value={overallPhotoUnavailableReason}
                    onChange={e => {
                      const val = e.target.value
                      setOverallPhotoUnavailableReason(val)
                      setChecklist(prev => prev.map(item => (
                        item.photoUnavailable ? { ...item, photoUnavailableReason: val } : item
                      )))
                    }}
                    placeholder="ระบุเหตุผลสั้นๆ (ถ้ามี) เช่น เครื่องอยู่ในจุดอับ/ที่สูง/พื้นที่ห้ามถ่ายภาพ..."
                    className="w-full px-3 py-1.5 rounded-xl border border-amber-200 bg-white text-xs text-slate-700 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-amber-400"
                  />
                ) : (
                  <p className="text-[11px] text-slate-500">
                    หากไม่สามารถถ่ายรูปทั้งเครื่องได้ สามารถกดปุ่มด้านขวาเพื่อข้ามการแนบรูปทั้งหมด หรือกดระบุเฉพาะบางข้อด้านล่างได้
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => toggleAllEquipmentPhotoUnavailable(!isAllPhotoUnavailable)}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 whitespace-nowrap flex-shrink-0 transition-colors border ${
                  isAllPhotoUnavailable
                    ? 'bg-white hover:bg-amber-100 text-amber-800 border-amber-300'
                    : 'bg-amber-50 hover:bg-amber-100 text-amber-800 border-amber-300'
                }`}
              >
                <CameraOff className="w-3.5 h-3.5 flex-shrink-0" />
                <span>{isAllPhotoUnavailable ? 'ยกเลิก (กลับมาถ่ายรูปได้)' : 'เครื่องนี้ไม่สามารถถ่ายรูปได้'}</span>
              </button>
            </div>
          )}

          <div className="space-y-3">
            {checklist.map((c, idx) => {
              const isSelected = c.status === 'pass' || c.status === 'fail' || c.status === 'na'
              const itemEntry = itemPhotos[idx] || { files: [], previews: [] }
              const showItemPhotoPicker =
                (c.status === 'pass' || c.status === 'fail') &&
                (c.requirePhoto || itemEntry.previews.length > 0 || optionalPhotoExpanded.has(idx))

              return (
                <div
                  key={idx}
                  id={`checklist-item-${idx}`}
                  className={`p-4 rounded-2xl border-2 transition-all ${
                    c.status === 'pass'
                      ? 'border-green-300 bg-green-50/50 shadow-xs'
                      : c.status === 'fail'
                      ? 'border-red-300 bg-red-50/70 shadow-xs'
                      : c.status === 'na'
                      ? 'border-slate-300 bg-slate-50/80 shadow-xs'
                      : 'border-gray-200 bg-white hover:border-gray-300'
                  }`}
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex items-start gap-2.5 flex-1">
                      <span className={`mt-1.5 w-2 h-2 rounded-full flex-shrink-0 ${
                        c.status === 'pass' ? 'bg-green-500' : c.status === 'fail' ? 'bg-red-500' : c.status === 'na' ? 'bg-slate-500' : 'bg-gray-300'
                      }`} />
                      <div className="space-y-1">
                        <span className="text-xs sm:text-sm font-semibold text-gray-800 leading-snug block">
                          {c.item}
                        </span>
                        <div className="flex flex-wrap items-center gap-1.5">
                          {c.status === 'na' ? (
                            <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full bg-slate-200/80 text-slate-600">
                              <CameraOff className="w-3 h-3" /> เลือก N/A · ไม่ต้องแนบรูป
                            </span>
                          ) : c.photoUnavailable ? (
                            <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 border border-amber-200">
                              <CameraOff className="w-3 h-3" /> ไม่สามารถถ่ายรูปได้
                            </span>
                          ) : c.requirePhoto ? (
                            itemEntry.previews.length > 0 ? (
                              <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 border border-emerald-200">
                                <Camera className="w-3 h-3" /> แนบรูปข้อนี้แล้ว ({itemEntry.previews.length} รูป)
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200">
                                <Camera className="w-3 h-3" /> ต้องแนบรูปภาพข้อนี้
                              </span>
                            )
                          ) : (
                            <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full bg-slate-100 text-slate-500 border border-slate-200">
                              <CameraOff className="w-3 h-3" /> ไม่ต้องแนบรูป
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* RESPONSE BUTTONS */}
                    <div className={`grid gap-2 w-full sm:w-auto flex-shrink-0 ${
                      allowNa ? 'grid-cols-3 sm:min-w-[285px]' : 'grid-cols-2 sm:min-w-[190px]'
                    }`}>
                      <button
                        type="button"
                        onClick={() => setCheckItem(idx, 'pass')}
                        className={`w-full h-10 px-2 sm:px-3.5 rounded-full text-xs sm:text-sm font-bold transition-all inline-flex items-center justify-center gap-1.5 whitespace-nowrap ${
                          c.status === 'pass'
                            ? 'bg-green-600 text-white border-2 border-green-600 shadow-md shadow-green-600/25'
                            : 'bg-white border-2 border-slate-200 text-slate-700 hover:border-green-500 hover:text-green-700 hover:bg-green-50/30'
                        }`}
                      >
                        <CheckCircle className="w-4 h-4 flex-shrink-0" />
                        <span>{customRes.passSymbol && customRes.passSymbol !== '✓' ? `${customRes.passSymbol} ` : ''}{passOptionText}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setCheckItem(idx, 'fail')}
                        className={`w-full h-10 px-2 sm:px-3.5 rounded-full text-xs sm:text-sm font-bold transition-all inline-flex items-center justify-center gap-1.5 whitespace-nowrap ${
                          c.status === 'fail'
                            ? 'bg-red-600 text-white border-2 border-red-600 shadow-md shadow-red-600/25'
                            : 'bg-white border-2 border-slate-200 text-slate-700 hover:border-red-500 hover:text-red-700 hover:bg-red-50/30'
                        }`}
                      >
                        <AlertCircle className="w-4 h-4 flex-shrink-0" />
                        <span>{customRes.failSymbol && customRes.failSymbol !== '✗' ? `${customRes.failSymbol} ` : ''}{failOptionText}</span>
                      </button>

                      {allowNa && (
                        <button
                          type="button"
                          onClick={() => setCheckItem(idx, 'na')}
                          className={`w-full h-10 px-2 sm:px-3.5 rounded-full text-xs sm:text-sm font-bold transition-all inline-flex items-center justify-center whitespace-nowrap ${
                            c.status === 'na'
                              ? 'bg-slate-600 text-white border-2 border-slate-600 shadow-md shadow-slate-600/25'
                              : 'bg-white border-2 border-slate-200 text-slate-600 hover:border-slate-500 hover:text-slate-800 hover:bg-slate-50/50'
                          }`}
                        >
                          <span>{naOptionText}</span>
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Note input if fail */}
                  {c.status === 'fail' && (
                    <div className="mt-3 pt-2.5 border-t border-red-200/60">
                      <label className="block text-[11px] font-bold text-red-700 mb-1">
                        ⚠️ อธิบายจุดที่ชำรุดในข้อนี้:
                      </label>
                      <input
                        type="text"
                        className="input text-xs bg-white border-red-300 placeholder-red-300 text-red-800"
                        placeholder="เช่น สายไฟฉีกขาดเห็นทองแดงด้านใน, เปลือกแตก, ปลั๊กหลวม..."
                        value={c.note}
                        onChange={e => setCheckItemNote(idx, e.target.value)}
                      />
                    </div>
                  )}

                  {/* Per-item Photo Upload when pass / fail */}
                  {(c.status === 'pass' || c.status === 'fail') && (
                    <div className="mt-3 pt-2.5 border-t border-gray-200/70">
                      {showItemPhotoPicker ? (
                        <div className="space-y-1.5">
                          <PhotoAttachmentField
                            compact
                            label={`ภาพถ่ายประกอบข้อที่ ${idx + 1}`}
                            required={c.requirePhoto}
                            maxPhotos={MAX_ITEM_PHOTOS}
                            newPhotoPreviews={itemEntry.previews}
                            cameraLabel="ถ่ายรูปข้อนี้"
                            uploadLabel="เลือกไฟล์"
                            photoUnavailable={Boolean(c.photoUnavailable)}
                            photoUnavailableLabel="ไม่สามารถถ่ายรูปได้"
                            photoUnavailableNote={c.photoUnavailableReason || ''}
                            onTogglePhotoUnavailable={(c.requirePhoto || c.photoUnavailable)
                              ? (val) => toggleItemPhotoUnavailable(idx, val)
                              : undefined}
                            onChangePhotoUnavailableNote={(val) => setItemPhotoUnavailableReason(idx, val)}
                            onSelectFiles={(files) => handleItemPhotoSelect(idx, files)}
                            onRemoveNew={(pIdx) => removeItemPhoto(idx, pIdx)}
                            onCompressingChange={handleCompressingChange}
                          />
                          {c.requirePhoto && !c.photoUnavailable && itemEntry.previews.length === 0 && (
                            <p className="text-[11px] font-semibold text-amber-700 flex items-center gap-1">
                              <Camera className="w-3.5 h-3.5 flex-shrink-0" />
                              กรุณาถ่ายหรือแนบรูปภาพของส่วนที่ตรวจเช็คในข้อนี้ (หรือกด "ไม่สามารถถ่ายรูปได้")
                            </p>
                          )}
                        </div>
                      ) : (
                        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
                          <span className="inline-flex items-center gap-1">
                            <CameraOff className="w-3.5 h-3.5 text-slate-400" />
                            ข้อนี้ตั้งค่าไว้ว่าไม่ต้องแนบรูปภาพ (เช่น เสียง / จุดที่อยู่สูง)
                          </span>
                          <button
                            type="button"
                            onClick={() => setOptionalPhotoExpanded(prev => new Set([...prev, idx]))}
                            className="font-bold text-blue-600 hover:underline"
                          >
                            + แนบรูปเพิ่มเติม
                          </button>
                        </div>
                      )}
                    </div>
                  )}

                  {c.status === 'na' && (
                    <div className="mt-2.5 text-[11px] text-slate-500 italic">
                      เลือก N/A — ไม่ต้องแนบรูปภาพสำหรับข้อนี้
                    </div>
                  )}

                  {!isSelected && (
                    <div className="text-[11px] text-gray-400 mt-1.5 italic flex items-center gap-1">
                      <Clock className="w-3 h-3 text-amber-500" /> ยังไม่ได้ตรวจข้อนี้ (กรุณาแตะเลือก {optionStyle === 'normal_abnormal' ? 'ปกติ หรือ ผิดปกติ' : 'ผ่าน หรือ ไม่ผ่าน'}{allowNa ? ' หรือ N/A' : ''})
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        </div>

        {/* DEFECT DETAILS (IF FAILED) */}
        {hasDefect && (
          <div className="bg-red-50/80 p-5 rounded-3xl border border-red-200 space-y-3">
            <div className="flex items-center gap-2 text-red-800 font-bold text-sm">
              <AlertTriangle className="w-5 h-5 text-red-600" />
              รายละเอียดข้อบกพร่อง / จุดที่ต้องซ่อมบำรุง
            </div>
            <textarea
              className="input bg-white h-24 resize-none text-sm border-red-200"
              placeholder="เช่น สายไฟมีรอยฉีกขาดใกล้กับขั้วปลั๊ก, ปลั๊กแตก, ปุ่มกดค้าง..."
              value={defectDescription}
              onChange={e => setDefectDescription(e.target.value)}
              required={hasDefect}
            />
          </div>
        )}

        {/* PHOTO UPLOADS - ภาพถ่ายภาพรวมเพิ่มเติม */}
        <div className="bg-white p-5 sm:p-6 rounded-3xl border border-gray-200 shadow-sm space-y-4">
          <div className="pb-3 border-b border-gray-100">
            <h2 className="font-bold text-gray-900 text-base flex items-center gap-2">
              <Camera className="w-5 h-5 text-blue-600" />
              ภาพถ่ายภาพรวมเพิ่มเติม (ถ้ามี)
            </h2>
            <p className="text-xs text-gray-500 mt-0.5">
              {totalAttachedItemPhotos > 0
                ? `แนบรูปภาพรายข้อแล้วทั้งหมด ${totalAttachedItemPhotos} ภาพ · สามารถถ่ายภาพรวมหน้างานเพิ่มเติมได้ที่นี่`
                : 'ถ่ายภาพเครื่องใช้ไฟฟ้าภาพรวมหน้างานหลังการตรวจเช็ค (กรณีต้องการแนบเพิ่มจากรายข้อ)'}
            </p>
          </div>

          {/* Photos After (General) */}
          <PhotoAttachmentField
            label="ภาพรวมหลังการตรวจเช็ค"
            required={mustHaveBottomPhoto}
            newPhotoPreviews={previewAfter}
            maxPhotos={MAX_UPLOAD_PHOTOS}
            cameraLabel="ถ่ายรูปภาพรวม"
            uploadLabel="เลือกรูปภาพจากเครื่อง"
            helperText={`รองรับกล้องสมาร์ตโฟนและการเลือกไฟล์ ระบบจะย่อขนาดรูปภาพให้อัตโนมัติ (สูงสุด ${MAX_UPLOAD_PHOTOS} ภาพ)`}
            photoUnavailable={overallPhotoUnavailable}
            photoUnavailableLabel="ไม่สามารถถ่ายรูปภาพรวมได้"
            photoUnavailableNote={overallPhotoUnavailableReason}
            onTogglePhotoUnavailable={(mustHaveBottomPhoto || overallPhotoUnavailable || requirePhoto)
              ? toggleOverallPhotoUnavailable
              : undefined}
            onChangePhotoUnavailableNote={setOverallPhotoUnavailableReason}
            onSelectFiles={handlePhotoSelect}
            onRemoveNew={removePhoto}
            onCompressingChange={handleCompressingChange}
          />
        </div>

        {/* NOTES */}
        <div className="bg-white p-5 rounded-3xl border border-gray-200 shadow-sm">
          <label className="block text-xs font-semibold text-gray-700 mb-1.5">
            หมายเหตุหรือข้อเสนอแนะเพิ่มเติม
          </label>
          <textarea
            className="input h-20 resize-none text-xs sm:text-sm"
            placeholder="ข้อสังเกตเพิ่มเติมเกี่ยวกับการใช้งาน..."
            value={notes}
            onChange={e => setNotes(e.target.value)}
          />
        </div>

        {/* SUBMIT BUTTON */}
        <div className="flex gap-3 pt-2">
          <button
            type="button"
            onClick={() => navigate(-1)}
            className="btn-secondary flex-1 py-3.5 text-sm font-semibold rounded-2xl"
          >
            ยกเลิก
          </button>
          <button
            type="submit"
            disabled={submitting || equipment.isSuspended || compressingPhotos}
            className={`flex-2 py-3.5 px-6 rounded-2xl text-white font-bold text-sm sm:text-base shadow-lg transition-all flex items-center justify-center gap-2 ${
              !isAllChecked
                ? 'bg-gray-400 hover:bg-gray-500 cursor-pointer shadow-gray-400/20'
                : overallResult === 'pass'
                ? 'bg-gradient-to-r from-green-600 to-emerald-600 hover:from-green-700 hover:to-emerald-700 shadow-green-600/30'
                : 'bg-gradient-to-r from-red-600 to-rose-600 hover:from-red-700 hover:to-rose-700 shadow-red-600/30'
            } disabled:opacity-50`}
          >
            {compressingPhotos ? (
              'กำลังย่อขนาดรูปภาพ...'
            ) : submitting ? (
              'กำลังบันทึกข้อมูลและอัปโหลดรูปภาพ...'
            ) : !isAllChecked ? (
              <>
                <Clock className="w-5 h-5" />
                ยังตรวจไม่ครบ ({checkedCount}/{checklist.length} ข้อ)
              </>
            ) : (
              <>
                <CheckCircle className="w-5 h-5" />
                ยืนยันการบันทึกผล ({overallResult === 'pass' ? 'ผ่านเกณฑ์' : 'ไม่ผ่าน'})
              </>
            )}
          </button>
        </div>
      </form>

      {photoViewerIndex !== null && (
        <EquipmentPhotoViewerModal
          equipment={equipment}
          initialIndex={photoViewerIndex}
          onClose={() => setPhotoViewerIndex(null)}
        />
      )}
    </div>
  )
}

import { useState, useEffect, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import api, { resolveAssetUrl } from '../../utils/api'
import { useAuth } from '../../contexts/AuthContext'
import EquipmentPhotoViewerModal from '../../components/EquipmentPhotoViewerModal'
import PhotoAttachmentField, { MAX_UPLOAD_PHOTOS, prepareValidCompressedImages } from '../../components/PhotoAttachmentField'
import InspectionEditModal, { confirmAndDeleteInspection } from '../../components/InspectionEditModal'
import InspectionEditHistoryBox from '../../components/InspectionEditHistoryBox'
import ReinspectConfirmModal from '../../components/ReinspectConfirmModal'
import CrossDeptInspectModal, { isCrossDeptEquipment, isUnauthorizedCrossDeptInspection } from '../../components/CrossDeptInspectModal'
import InspectionPhotoPair from '../../components/InspectionPhotoPair'
import { buildMonthlyInspectionMap, collectInspectionPhotos } from '../../utils/inspectionStatus'
import { formatDate, getCurrentMonth } from '../../utils/constants'
import { useDepartments } from '../../contexts/DepartmentContext'
import { useEquipmentDisplay } from '../../contexts/EquipmentDisplayContext'
import { useCustomization } from '../../contexts/CustomizationContext'
import EquipmentDisplaySettingsModal from '../../components/EquipmentDisplaySettingsModal'
import EquipmentHiddenDetailsToggle from '../../components/EquipmentHiddenDetailsToggle'
import { getUserEquipmentPermissions, canUserCrossDepartmentInspect, isDepartmentScopedRole } from '../../utils/permissions'
import { ALL_32_EQUIPMENT_TYPES } from '../../utils/checklists'
import {
  PD_SUB_DEPARTMENTS,
  PD_WORK_ZONES,
  PD_GROUP_PRESETS,
  QAQC_SUB_DEPARTMENTS,
  QC_WORK_ZONES,
  QAQC_GROUP_PRESETS,
  isDailyEquipment,
  getBangkokTodayDate,
  matchesPdGroupPreset,
  matchesQaqcGroupPreset,
  formatSubUnitLabel
} from '../../utils/pdGroups'
import toast from 'react-hot-toast'
import {
  Plus, Search, Pencil, Trash2, ClipboardCheck, Zap, Building, Filter,
  CheckCircle2, AlertCircle, RefreshCw, History, ArrowRightLeft,
  PauseCircle, PlayCircle, Layers, Calendar, RotateCcw, ListChecks, ShieldAlert, SlidersHorizontal
} from 'lucide-react'

const EQUIPMENT_TYPES = ALL_32_EQUIPMENT_TYPES

const EQUIPMENT_FORM_FIELDS = [
  'name',
  'type',
  'department',
  'subDepartment',
  'workZone',
  'location',
  'responsibleArea',
  'responsiblePerson',
  'responsiblePosition',
  'brand',
  'model',
  'serialNumber',
  'purchaseYear',
  'notes',
  'isSuspended',
  'suspendedReason'
]

function buildEquipmentPayload(form, assetId) {
  const payload = { assetId }
  for (const field of EQUIPMENT_FORM_FIELDS) {
    if (form[field] !== undefined) {
      payload[field] = form[field]
    }
  }
  return payload
}

function buildEquipmentRequestData(form, { assetId, existingPhotos, newPhotoFiles, photosDirty }) {
  const payload = buildEquipmentPayload(form, assetId)
  if (!photosDirty && newPhotoFiles.length === 0) {
    return payload
  }
  const fd = new FormData()
  for (const [key, value] of Object.entries(payload)) {
    fd.append(key, value === null || value === undefined ? '' : String(value))
  }
  fd.append('photosUpdated', 'true')
  fd.append('existingPhotos', JSON.stringify(existingPhotos))
  newPhotoFiles.forEach(file => fd.append('photos', file))
  return fd
}

function EquipmentModal({ eq, defaultDepartment, defaultPdGroup, defaultQaqcGroup, typeOptions = EQUIPMENT_TYPES, dailyTypes = null, onClose, onSaved }) {
  const { user } = useAuth()
  const { departments, deptCodes, getDeptShortName } = useDepartments()
  const isEdit = !!(eq?._id || eq?.id)
  const baseTypeOptions = Array.isArray(typeOptions) && typeOptions.length > 0 ? typeOptions : EQUIPMENT_TYPES
  const modalTypeOptions = eq?.type && !baseTypeOptions.includes(eq.type)
    ? [...baseTypeOptions, eq.type]
    : baseTypeOptions
  const initialDept = eq?.department
    || (deptCodes.includes(defaultDepartment) ? defaultDepartment : null)
    || (deptCodes.includes(user.department) ? user.department : (deptCodes[0] || 'PD'))
  const presetDefault = initialDept === 'PD' && defaultPdGroup
    ? PD_GROUP_PRESETS.find(p => p.key === defaultPdGroup)
    : null
  const qaqcPresetDefault = initialDept === 'QAQC' && defaultQaqcGroup
    ? QAQC_GROUP_PRESETS.find(p => p.key === defaultQaqcGroup)
    : null
  const defaultSubDept = eq?.subDepartment
    || (initialDept === 'PD' && (defaultPdGroup === 'PD1' || defaultPdGroup === 'PD2')
      ? defaultPdGroup
      : (initialDept === 'QAQC' && (defaultQaqcGroup === 'QA' || defaultQaqcGroup === 'QC')
        ? defaultQaqcGroup
        : (presetDefault?.subDepartment || qaqcPresetDefault?.subDepartment || '')))
  const defaultZone = eq?.workZone || presetDefault?.workZone || qaqcPresetDefault?.workZone || ''
  const defaultType = presetDefault?.isCrane ? 'เครนและรอก' : (modalTypeOptions[0] || EQUIPMENT_TYPES[0])

  const [form, setForm] = useState(
    eq || {
      assetId: '',
      name: '',
      type: defaultType,
      department: initialDept,
      subDepartment: defaultSubDept,
      workZone: defaultZone,
      location: '',
      responsibleArea: '',
      responsiblePerson: '',
      responsiblePosition: '',
      brand: '',
      model: '',
      serialNumber: '',
      purchaseYear: new Date().getFullYear(),
      notes: '',
      isSuspended: false,
      suspendedReason: ''
    }
  )
  const [existingPhotos, setExistingPhotos] = useState(() =>
    Array.isArray(eq?.photos) ? eq.photos.filter(Boolean) : []
  )
  const [newPhotoFiles, setNewPhotoFiles] = useState([])
  const [newPhotoPreviews, setNewPhotoPreviews] = useState([])
  const [photosDirty, setPhotosDirty] = useState(false)
  const [compressingPhotos, setCompressingPhotos] = useState(false)
  const previewUrlsRef = useRef([])
  const newPhotoFilesRef = useRef([])
  const [saving, setSaving] = useState(false)
  const [checkingAssetId, setCheckingAssetId] = useState(false)
  const [assetCheck, setAssetCheck] = useState(null)

  useEffect(() => {
    return () => {
      previewUrlsRef.current.forEach(url => URL.revokeObjectURL(url))
      previewUrlsRef.current = []
    }
  }, [])

  const isMovingDepartment = isEdit && form.department !== eq.department
  const allowAssetIdCheck = !isEdit || isMovingDepartment

  const handlePhotoSelect = async (files) => {
    const accepted = await prepareValidCompressedImages(
      files,
      existingPhotos.length + newPhotoFilesRef.current.length,
      MAX_UPLOAD_PHOTOS
    )
    if (accepted.length === 0) return

    const urls = accepted.map(file => URL.createObjectURL(file))
    previewUrlsRef.current.push(...urls)
    const nextFiles = [...newPhotoFilesRef.current, ...accepted]
    newPhotoFilesRef.current = nextFiles
    setNewPhotoFiles(nextFiles)
    setNewPhotoPreviews(prev => [...prev, ...urls])
    setPhotosDirty(true)
  }

  const handleRemoveExistingPhoto = (index) => {
    setExistingPhotos(prev => prev.filter((_, i) => i !== index))
    setPhotosDirty(true)
  }

  const handleRemoveNewPhoto = (index) => {
    const urlToRevoke = newPhotoPreviews[index]
    if (urlToRevoke) {
      URL.revokeObjectURL(urlToRevoke)
      previewUrlsRef.current = previewUrlsRef.current.filter(u => u !== urlToRevoke)
    }
    const nextFiles = newPhotoFilesRef.current.filter((_, i) => i !== index)
    newPhotoFilesRef.current = nextFiles
    setNewPhotoFiles(nextFiles)
    setNewPhotoPreviews(prev => prev.filter((_, i) => i !== index))
  }

  const checkAssetIdAvailability = async (dept, candidateId = '', { autoFill = false } = {}) => {
    setCheckingAssetId(true)
    try {
      const params = { department: dept }
      if (isEdit) params.excludeId = eq._id || eq.id
      const trimmed = String(candidateId || '').trim()
      if (trimmed) params.assetId = trimmed
      const res = await api.get('/equipment/check-asset-id', { params })
      const data = res.data.data
      setAssetCheck(data)
      if (autoFill && data?.suggestedAssetId) {
        setForm(p => ({ ...p, assetId: data.suggestedAssetId }))
      }
      return data
    } catch (err) {
      toast.error(err.response?.data?.message || 'ไม่สามารถตรวจเช็ครหัสอุปกรณ์ได้')
      return null
    } finally {
      setCheckingAssetId(false)
    }
  }

  // Auto-suggest & verify assetId on department change (for new equipment or department transfer)
  useEffect(() => {
    if (isEdit && form.department === eq.department) {
      setForm(p => ({ ...p, assetId: eq.assetId || '' }))
      setAssetCheck(null)
      return
    }
    let cancelled = false
    const loadNextId = async () => {
      setCheckingAssetId(true)
      try {
        const params = { department: form.department }
        if (isEdit) params.excludeId = eq._id || eq.id
        const res = await api.get('/equipment/check-asset-id', { params })
        if (cancelled) return
        const data = res.data.data
        setAssetCheck(data)
        if (data?.suggestedAssetId) {
          setForm(p => ({ ...p, assetId: data.suggestedAssetId }))
        }
      } catch {
        // silent fallback; user can still click check button
      } finally {
        if (!cancelled) setCheckingAssetId(false)
      }
    }
    loadNextId()
    return () => { cancelled = true }
  }, [form.department, isEdit, eq])

  const handleUseSuggestedId = () => {
    if (!assetCheck?.suggestedAssetId) return
    const nextId = assetCheck.suggestedAssetId
    setForm(p => ({ ...p, assetId: nextId }))
    checkAssetIdAvailability(form.department, nextId)
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (compressingPhotos) {
      toast.error('กรุณารอการย่อขนาดรูปภาพสักครู่')
      return
    }
    setSaving(true)
    try {
      const filesToSend = newPhotoFilesRef.current
      const normalizedInput = String(form.assetId || '').trim().toUpperCase()
      if (allowAssetIdCheck) {
        const needsCheck =
          !assetCheck ||
          assetCheck.department !== form.department ||
          assetCheck.assetId !== normalizedInput

        const checkResult = needsCheck
          ? await checkAssetIdAvailability(form.department, normalizedInput, { autoFill: !normalizedInput })
          : assetCheck

        if (!checkResult) {
          setSaving(false)
          return
        }
        if (!checkResult.canCreate) {
          toast.error(checkResult.message)
          setSaving(false)
          return
        }

        const resolvedAssetId = checkResult.assetId || normalizedInput
        const reqData = buildEquipmentRequestData(form, {
          assetId: resolvedAssetId,
          existingPhotos,
          newPhotoFiles: filesToSend,
          photosDirty
        })

        if (isEdit) {
          const res = await api.put(`/equipment/${eq._id || eq.id}`, reqData)
          const newId = res.data?.data?.assetId || resolvedAssetId
          toast.success(`ย้ายแผนกสำเร็จ (${eq.assetId} → ${newId}) ข้อมูลตรวจเช็คเก่ายังคงอยู่`)
        } else {
          await api.post('/equipment', reqData)
          toast.success('ลงทะเบียนเครื่องใช้ไฟฟ้าใหม่สำเร็จ')
        }
      } else {
        const reqData = buildEquipmentRequestData(form, {
          assetId: eq.assetId || normalizedInput,
          existingPhotos,
          newPhotoFiles: filesToSend,
          photosDirty
        })
        await api.put(`/equipment/${eq._id || eq.id}`, reqData)
        toast.success('แก้ไขข้อมูลอุปกรณ์สำเร็จ')
      }
      onSaved()
    } catch (err) {
      if (err.response?.data?.check) {
        setAssetCheck(err.response.data.check)
      }
      toast.error(err.response?.data?.message || 'เกิดข้อผิดพลาดในการบันทึก')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
      <div className="bg-white rounded-3xl shadow-2xl w-full max-w-lg max-h-[90vh] overflow-y-auto">
        <div className="p-6 border-b border-gray-100 flex items-center justify-between">
          <div>
            <h2 className="text-lg font-bold text-gray-900">
              {isEdit ? '✏️ แก้ไขข้อมูล / ย้ายแผนกเครื่องใช้ไฟฟ้า' : '⚡ ลงทะเบียนเครื่องใช้ไฟฟ้าใหม่'}
            </h2>
            <p className="text-xs text-gray-500">ระบบทะเบียนเครื่อง SCML / JDE Peet's</p>
          </div>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600 text-2xl font-bold">&times;</button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">
                แผนกที่รับผิดชอบ <span className="text-red-500">*</span>
              </label>
              <select
                className="input text-sm"
                value={form.department}
                onChange={e => {
                  const nextDept = e.target.value
                  setForm(p => {
                    if (nextDept === 'PD') {
                      return {
                        ...p,
                        department: nextDept,
                        subDepartment: PD_SUB_DEPARTMENTS.includes(p.subDepartment) ? p.subDepartment : '',
                        workZone: p.type === 'เครนและรอก'
                          ? 'Mixing'
                          : (PD_WORK_ZONES.includes(p.workZone) ? p.workZone : '')
                      }
                    }
                    if (nextDept === 'QAQC') {
                      const nextSub = QAQC_SUB_DEPARTMENTS.includes(p.subDepartment) ? p.subDepartment : ''
                      return {
                        ...p,
                        department: nextDept,
                        subDepartment: nextSub,
                        workZone: nextSub === 'QC' && QC_WORK_ZONES.includes(p.workZone) ? p.workZone : ''
                      }
                    }
                    return {
                      ...p,
                      department: nextDept,
                      subDepartment: '',
                      workZone: ''
                    }
                  })
                }}
                disabled={isDepartmentScopedRole(user.role) && Boolean(user.department)}
              >
                {departments.map(d => (
                  <option key={d.code} value={d.code}>{d.code} — {getDeptShortName(d.code, d.shortName)}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">
                ประเภทอุปกรณ์ <span className="text-red-500">*</span>
              </label>
              <select
                className="input text-sm"
                value={form.type}
                onChange={e => {
                  const nextType = e.target.value
                  setForm(p => ({
                    ...p,
                    type: nextType,
                    workZone: p.department === 'PD' && isDailyEquipment({ type: nextType }, dailyTypes) ? 'Mixing' : p.workZone
                  }))
                }}
                required
              >
                {modalTypeOptions.map(t => (
                  <option key={t} value={t}>{t}</option>
                ))}
              </select>
            </div>

            {form.department === 'PD' && (
              <div className="sm:col-span-2 grid grid-cols-1 sm:grid-cols-2 gap-3 p-3 rounded-2xl bg-indigo-50/70 border border-indigo-200">
                <div>
                  <label className="block text-xs font-semibold text-indigo-950 mb-1">
                    หน่วยงานย่อยในแผนก PD (PD1 / PD2)
                  </label>
                  <select
                    className="input text-sm bg-white"
                    value={form.subDepartment || ''}
                    onChange={e => setForm(p => ({ ...p, subDepartment: e.target.value }))}
                  >
                    <option value="">-- เลือกสายการผลิต --</option>
                    {PD_SUB_DEPARTMENTS.map(sub => (
                      <option key={sub} value={sub}>{sub} — ฝ่ายผลิต {sub.replace('PD', '')}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-indigo-950 mb-1">
                    ฝั่งงาน (Mixing / Packing)
                  </label>
                  <select
                    className="input text-sm bg-white"
                    value={form.type === 'เครนและรอก' ? 'Mixing' : (form.workZone || '')}
                    onChange={e => setForm(p => ({ ...p, workZone: e.target.value }))}
                    disabled={form.type === 'เครนและรอก'}
                  >
                    <option value="">-- เลือกฝั่งงาน --</option>
                    {PD_WORK_ZONES.map(zone => (
                      <option key={zone} value={zone}>ฝั่ง {zone}</option>
                    ))}
                  </select>
                </div>

                {form.type === 'เครนและรอก' && (
                  <div className="sm:col-span-2 text-[11px] font-medium text-indigo-800 flex items-center gap-1.5">
                    <Calendar className="w-3.5 h-3.5 text-indigo-600 flex-shrink-0" />
                    <span>เครนและรอกอยู่ฝั่ง Mixing โดยอัตโนมัติ และตรวจเช็คเป็นรายวันแล้วสรุปผลเป็นรายเดือน</span>
                  </div>
                )}
              </div>
            )}

            {form.department === 'QAQC' && (
              <div className="sm:col-span-2 grid grid-cols-1 sm:grid-cols-2 gap-3 p-3 rounded-2xl bg-pink-50/70 border border-pink-200">
                <div>
                  <label className="block text-xs font-semibold text-pink-950 mb-1">
                    หน่วยงานย่อยในแผนก QAQC (QA / QC)
                  </label>
                  <select
                    className="input text-sm bg-white"
                    value={form.subDepartment || ''}
                    onChange={e => {
                      const nextSub = e.target.value
                      setForm(p => ({
                        ...p,
                        subDepartment: nextSub,
                        workZone: nextSub === 'QC' ? (QC_WORK_ZONES.includes(p.workZone) ? p.workZone : '') : ''
                      }))
                    }}
                  >
                    <option value="">-- เลือกหน่วยงานย่อย --</option>
                    <option value="QA">QA — ประกันคุณภาพ (ไม่มีกลุ่มย่อย)</option>
                    <option value="QC">QC — ควบคุมคุณภาพ (แยก QC1 / QC2)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-pink-950 mb-1">
                    กลุ่มย่อยใน QC (QC1 / QC2)
                  </label>
                  <select
                    className="input text-sm bg-white disabled:bg-gray-100 disabled:text-gray-500"
                    value={form.subDepartment === 'QC' ? (form.workZone || '') : ''}
                    onChange={e => setForm(p => ({ ...p, workZone: e.target.value }))}
                    disabled={form.subDepartment !== 'QC'}
                  >
                    <option value="">
                      {form.subDepartment === 'QA'
                        ? '-- QA ไม่มีกลุ่มย่อยเพิ่มเติม --'
                        : form.subDepartment === 'QC'
                        ? '-- เลือก QC1 หรือ QC2 --'
                        : '-- เลือก QC ก่อน --'}
                    </option>
                    {QC_WORK_ZONES.map(zone => (
                      <option key={zone} value={zone}>{zone}</option>
                    ))}
                  </select>
                </div>

                <div className="sm:col-span-2 text-[11px] font-medium text-pink-900">
                  ส่วน <strong>QA</strong> ไม่มีกลุ่มย่อยเพิ่มเติม · ส่วน <strong>QC</strong> แยกเป็น <strong>QC1</strong> และ <strong>QC2</strong>
                </div>
              </div>
            )}

            {form.department !== 'PD' && isDailyEquipment(form, dailyTypes) && (
              <div className="sm:col-span-2 px-3 py-2 rounded-xl bg-sky-50 border border-sky-200 text-xs text-sky-900 flex items-center gap-1.5">
                <Calendar className="w-4 h-4 text-sky-600 flex-shrink-0" />
                <span>อุปกรณ์ประเภท "{form.type}" ใช้การตรวจเช็คเป็นรายวัน แล้วสรุปผลเป็นรายเดือนโดยอัตโนมัติ</span>
              </div>
            )}

            {isMovingDepartment && (
              <div className="sm:col-span-2 p-3 rounded-xl bg-blue-50 border border-blue-200 text-xs text-blue-900 flex items-start gap-2">
                <ArrowRightLeft className="w-4 h-4 text-blue-600 flex-shrink-0 mt-0.5" />
                <div>
                  <div className="font-bold">
                    ย้ายแผนก: {eq.department} ({eq.assetId}) → {form.department} ({form.assetId || '...'})
                  </div>
                  <div className="text-[11px] text-blue-700 mt-0.5">
                    ระบบจะสร้างรหัสใหม่ให้แผนก {form.department} โดยแทนที่รหัสที่ขาดหายก่อน และข้อมูลประวัติการตรวจเช็คเดิมจะยังคงอยู่ครบถ้วน
                  </div>
                </div>
              </div>
            )}

            {/* รหัสอุปกรณ์ (Asset ID) พร้อมฟังก์ชันตรวจเช็คและดึงรหัสที่ขาดหายมาสร้างก่อน */}
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-gray-700 mb-1">
                รหัสอุปกรณ์ (Asset ID) <span className="text-red-500">*</span>
                <span className="text-[11px] font-normal text-gray-400 ml-1">
                  (ขึ้นต้นด้วย {form.department}- เช่น {form.department}-001)
                </span>
              </label>
              <div className="flex gap-2">
                <input
                  className="input text-sm font-mono uppercase flex-1"
                  value={form.assetId || ''}
                  onChange={e => {
                    const val = e.target.value.toUpperCase()
                    setForm(p => ({ ...p, assetId: val }))
                    if (allowAssetIdCheck) setAssetCheck(null)
                  }}
                  placeholder={`เช่น ${form.department}-001`}
                  disabled={!allowAssetIdCheck}
                  required
                />
                {allowAssetIdCheck && (
                  <button
                    type="button"
                    onClick={() => checkAssetIdAvailability(form.department, form.assetId, { autoFill: !String(form.assetId || '').trim() })}
                    disabled={checkingAssetId}
                    className="btn-secondary px-3 py-2 text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${checkingAssetId ? 'animate-spin' : ''}`} />
                    {checkingAssetId ? 'กำลังตรวจ...' : 'ตรวจเช็ครหัส'}
                  </button>
                )}
              </div>

              {allowAssetIdCheck && assetCheck && (
                <div className={`mt-2 p-2.5 rounded-xl text-xs border flex flex-col gap-1.5 ${
                  assetCheck.canCreate
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                    : assetCheck.hasEarlierGap
                    ? 'bg-amber-50 border-amber-200 text-amber-900'
                    : 'bg-red-50 border-red-200 text-red-800'
                }`}>
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-start gap-1.5">
                      {assetCheck.canCreate ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 flex-shrink-0 mt-0.5" />
                      ) : (
                        <AlertCircle className={`w-4 h-4 flex-shrink-0 mt-0.5 ${assetCheck.hasEarlierGap ? 'text-amber-600' : 'text-red-600'}`} />
                      )}
                      <span className="font-medium leading-snug">{assetCheck.message}</span>
                    </div>

                    {!assetCheck.canCreate && assetCheck.suggestedAssetId && (
                      <button
                        type="button"
                        onClick={handleUseSuggestedId}
                        className="px-2.5 py-1 rounded-lg bg-white border border-current text-[11px] font-bold hover:opacity-80 whitespace-nowrap flex-shrink-0"
                      >
                        ใช้ {assetCheck.suggestedAssetId}
                      </button>
                    )}
                  </div>

                  {assetCheck.missingAssetIds?.length > 0 && (
                    <div className="text-[11px] opacity-85 pl-5">
                      รหัสที่ขาดหายในแผนก {form.department}:{' '}
                      <span className="font-mono font-semibold">
                        {assetCheck.missingAssetIds.slice(0, 6).join(', ')}
                        {assetCheck.missingAssetIds.length > 6 ? ` (+อีก ${assetCheck.missingAssetIds.length - 6})` : ''}
                      </span>
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-gray-700 mb-1">
                ชื่อเครื่องใช้ไฟฟ้า / เครื่องจักร <span className="text-red-500">*</span>
              </label>
              <input
                className="input text-sm"
                value={form.name}
                onChange={e => setForm(p => ({ ...p, name: e.target.value }))}
                placeholder="เช่น ตู้กดน้ำดื่ม โรงอาหารกลาง"
                required
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">
                ตำแหน่งติดตั้ง
              </label>
              <input
                className="input text-sm"
                value={form.location || ''}
                onChange={e => setForm(p => ({ ...p, location: e.target.value }))}
                placeholder="เช่น ออฟฟิศชั้น 2, โรงอาหาร, ป้อม รปภ."
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">
                พื้นที่รับผิดชอบ
              </label>
              <input
                className="input text-sm"
                value={form.responsibleArea || ''}
                onChange={e => setForm(p => ({ ...p, responsibleArea: e.target.value }))}
                placeholder="เช่น อาคารสำนักงาน, สายการผลิต 1"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">
                ผู้ควบคุมดูแล
              </label>
              <input
                className="input text-sm"
                value={form.responsiblePerson || ''}
                onChange={e => setForm(p => ({ ...p, responsiblePerson: e.target.value }))}
                placeholder="เช่น จีรนันท์, จุไรรัตน์ มิ่งขวัญ"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">
                ตำแหน่ง
              </label>
              <input
                className="input text-sm"
                value={form.responsiblePosition || ''}
                onChange={e => setForm(p => ({ ...p, responsiblePosition: e.target.value }))}
                placeholder="เช่น แม่บ้าน, เจ้าหน้าที่ฝ่ายบุคคล"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">ยี่ห้อ (Brand)</label>
              <input
                className="input text-sm"
                value={form.brand || ''}
                onChange={e => setForm(p => ({ ...p, brand: e.target.value }))}
                placeholder="เช่น Bosch, Daikin"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">รุ่น (Model)</label>
              <input
                className="input text-sm"
                value={form.model || ''}
                onChange={e => setForm(p => ({ ...p, model: e.target.value }))}
                placeholder="เช่น Inverter 24000BTU"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-gray-700 mb-1">หมายเลขเครื่องจักรหรืออุปกรณ์</label>
              <input
                className="input text-sm font-mono"
                value={form.serialNumber || ''}
                onChange={e => setForm(p => ({ ...p, serialNumber: e.target.value }))}
                placeholder="SN-XXXXX"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-gray-700 mb-1">
                รายละเอียดเพิ่มเติมของเครื่องใช้ไฟฟ้า
              </label>
              <textarea
                className="input text-sm min-h-[76px] resize-y"
                value={form.notes || ''}
                onChange={e => setForm(p => ({ ...p, notes: e.target.value }))}
                placeholder="เช่น กำลังไฟ 220V, จุดสังเกตหน้างาน, รายละเอียดการใช้งาน หรือหมายเหตุอื่นๆ..."
              />
            </div>

            <div className="sm:col-span-2">
              <PhotoAttachmentField
                label="รูปภาพประกอบเครื่องใช้ไฟฟ้า"
                existingPhotos={existingPhotos}
                newPhotoPreviews={newPhotoPreviews}
                cameraLabel="ถ่ายรูปเครื่องใช้ไฟฟ้า"
                uploadLabel="เลือกรูปภาพจากเครื่อง"
                helperText={`รองรับการเปิดกล้องถ่ายภาพหรือเลือกไฟล์รูปภาพ ระบบจะย่อขนาดรูปให้อัตโนมัติ (สูงสุด ${MAX_UPLOAD_PHOTOS} ภาพ)`}
                onSelectFiles={handlePhotoSelect}
                onRemoveExisting={handleRemoveExistingPhoto}
                onRemoveNew={handleRemoveNewPhoto}
                onCompressingChange={setCompressingPhotos}
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">
                สถานะการใช้งาน
              </label>
              <select
                className="input text-sm"
                value={form.isSuspended ? 'suspended' : 'active'}
                onChange={e => {
                  const isSuspended = e.target.value === 'suspended'
                  setForm(p => ({
                    ...p,
                    isSuspended,
                    suspendedReason: isSuspended ? (p.suspendedReason || '') : ''
                  }))
                }}
              >
                <option value="active">ใช้งานปกติ</option>
                <option value="suspended">งดใช้งานชั่วคราว</option>
              </select>
            </div>

            {form.isSuspended && (
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  เหตุผลที่งดใช้งานชั่วคราว
                </label>
                <input
                  className="input text-sm"
                  value={form.suspendedReason || ''}
                  onChange={e => setForm(p => ({ ...p, suspendedReason: e.target.value }))}
                  placeholder="เช่น รอซ่อม, ส่งซ่อมภายนอก, ไม่ได้ใช้งาน"
                />
              </div>
            )}
          </div>

          <div className="flex gap-2 pt-3">
            <button type="button" onClick={onClose} className="btn-secondary flex-1">
              ยกเลิก
            </button>
            <button type="submit" disabled={saving || compressingPhotos} className="btn-primary flex-1 disabled:opacity-50">
              {compressingPhotos ? 'กำลังย่อขนาดรูปภาพ...' : saving ? (newPhotoFiles.length > 0 ? 'กำลังอัปโหลดรูปและบันทึก...' : 'กำลังบันทึก...') : 'บันทึกข้อมูล'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

function EquipmentHistoryModal({ eq, onClose, onPreviewPhoto, onChanged }) {
  const { user } = useAuth()
  const { isFieldVisible } = useEquipmentDisplay()
  const isAdmin = user?.role === 'admin'
  const [history, setHistory] = useState([])
  const [loading, setLoading] = useState(true)
  const [editingInsp, setEditingInsp] = useState(null)

  const loadHistory = async () => {
    setLoading(true)
    try {
      const res = await api.get('/inspections', { params: { equipmentId: eq._id || eq.id } })
      setHistory(res.data.data || [])
    } catch {
      toast.error('ไม่สามารถโหลดประวัติการตรวจเช็คได้')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadHistory()
  }, [eq])

  const equipPhotos = Array.isArray(eq.photos) ? eq.photos.filter(Boolean) : []

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
      <div className="bg-white rounded-3xl shadow-2xl w-full max-w-xl max-h-[88vh] flex flex-col">
        <div className="p-5 border-b border-gray-100 flex items-center justify-between gap-3">
          <div className="min-w-0 flex-1">
            <h3 className="font-bold text-gray-900 text-base flex items-center gap-2">
              <History className="w-5 h-5 text-blue-600" />
              ประวัติการตรวจเช็คอุปกรณ์{isFieldVisible('assetId') ? ` (${eq.assetId})` : ''}
            </h3>
            {(isFieldVisible('name') || isFieldVisible('department')) && (
              <p className="text-xs text-gray-500 mt-0.5">
                {isFieldVisible('name') ? eq.name : ''}
                {isFieldVisible('name') && isFieldVisible('department') ? ' · ' : ''}
                {isFieldVisible('department') ? (
                  <>
                    แผนก {eq.department}
                    {formatSubUnitLabel(eq) ? ` (${formatSubUnitLabel(eq)})` : ''}
                  </>
                ) : null}
              </p>
            )}
            {isFieldVisible('notes') && eq.notes && (
              <p className="text-[11px] text-gray-500 mt-0.5">รายละเอียดเพิ่มเติม: {eq.notes}</p>
            )}
            {isFieldVisible('photos') && equipPhotos.length > 0 && (
              <div className="flex items-center gap-1.5 mt-2 overflow-x-auto pb-0.5">
                {equipPhotos.map((src, i) => (
                  <button
                    key={i}
                    type="button"
                    onClick={() => onPreviewPhoto?.(eq, i)}
                    className="w-12 h-12 rounded-xl overflow-hidden border border-gray-200 hover:ring-2 hover:ring-blue-400 flex-shrink-0 transition-all"
                    title="ดูรูปภาพขนาดใหญ่"
                  >
                    <img
                      src={resolveAssetUrl(src)}
                      alt={`${eq.assetId} ${i + 1}`}
                      className="w-full h-full object-cover"
                    />
                  </button>
                ))}
              </div>
            )}
            <EquipmentHiddenDetailsToggle
              equipment={eq}
              onPreviewPhotos={(photos, initialIndex) => onPreviewPhoto?.({ ...eq, photos }, initialIndex)}
            />
          </div>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600 text-2xl font-bold self-start">&times;</button>
        </div>

        <div className="p-5 overflow-y-auto space-y-3 flex-1">
          {loading ? (
            <div className="py-12 text-center text-xs text-gray-400">กำลังโหลดประวัติการตรวจเช็ค...</div>
          ) : history.length === 0 ? (
            <div className="py-12 text-center text-xs text-gray-400">ยังไม่มีประวัติการตรวจเช็คสำหรับอุปกรณ์นี้</div>
          ) : (
            history.map(item => {
              const wasMoved = item.equipmentAssetId && item.equipmentAssetId !== eq.assetId
              const itemChecklist = Array.isArray(item.checklist) ? item.checklist : []
              const logPhotos = collectInspectionPhotos(item)
              return (
                <div key={item._id || item.id} className="p-4 rounded-2xl border border-gray-200 bg-gray-50/70 space-y-2 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-bold text-gray-900">รอบเดือน {item.inspectionMonth}</span>
                      {(item.inspectionFrequency === 'daily' || isDailyEquipment(eq)) && (
                        <span className="px-2 py-0.5 rounded-full bg-sky-100 text-sky-800 font-semibold text-[10px]">
                          ตรวจรายวัน{item.inspectionDate ? ` (${item.inspectionDate})` : ''}
                        </span>
                      )}
                      {wasMoved && (
                        <span className="px-2 py-0.5 rounded-md bg-amber-100 text-amber-800 font-semibold text-[11px]">
                          รหัสขณะตรวจ: {item.equipmentAssetId} ({item.department})
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span className={`px-2.5 py-0.5 rounded-full font-bold ${
                        item.overallResult === 'pass'
                          ? 'bg-green-100 text-green-700'
                          : 'bg-red-100 text-red-700'
                      }`}>
                        {item.overallResult === 'pass' ? '✓ ผ่าน' : '✗ ไม่ผ่าน'}
                      </span>
                      {isAdmin && (
                        <>
                          <button
                            type="button"
                            onClick={() => setEditingInsp(item)}
                            className="p-1 text-amber-600 hover:bg-amber-100 rounded-lg transition-colors"
                            title="แก้ไขผลการตรวจ"
                            aria-label="แก้ไขผลการตรวจ"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              confirmAndDeleteInspection(item, () => {
                                loadHistory()
                                onChanged?.()
                              })
                            }
                            className="p-1 text-red-600 hover:bg-red-100 rounded-lg transition-colors"
                            title="ลบผลการตรวจ"
                            aria-label="ลบผลการตรวจ"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                  <div className="text-gray-600 flex flex-wrap gap-x-3 gap-y-1">
                    <span>ผู้ตรวจ: <strong className="text-gray-800">{item.inspectorName || '-'}</strong></span>
                    <span>พื้นที่: <strong className="text-gray-800">{item.responsibleArea || '-'}</strong></span>
                    <span>วันที่: <strong className="text-gray-800">{formatDate(item.submittedAt)}</strong></span>
                  </div>
                  {item.hasDefect && (
                    <div className="text-red-700 bg-red-50 border border-red-200 rounded-xl p-2">
                      ข้อบกพร่อง: {item.defectDescription || '-'} ({item.repairStatus === 'repaired' ? 'ซ่อมแซมแล้ว' : 'รอการซ่อม'})
                    </div>
                  )}
                  {logPhotos.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                      {logPhotos.slice(0, 6).map((src, pi) => (
                        <button
                          key={pi}
                          type="button"
                          onClick={() => onPreviewPhoto?.({ ...eq, name: `${eq.name} (${item.inspectionMonth})`, photos: logPhotos }, pi)}
                          className="w-12 h-12 rounded-lg overflow-hidden border border-gray-200 bg-white hover:opacity-90 transition-opacity"
                          title="ดูภาพถ่ายการตรวจ"
                        >
                          <img src={resolveAssetUrl(src)} alt={`insp-${pi + 1}`} className="w-full h-full object-cover" />
                        </button>
                      ))}
                      {logPhotos.length > 6 && (
                        <button
                          type="button"
                          onClick={() => onPreviewPhoto?.({ ...eq, name: `${eq.name} (${item.inspectionMonth})`, photos: logPhotos }, 6)}
                          className="w-12 h-12 rounded-lg border border-gray-200 bg-white text-[11px] font-bold text-gray-600 hover:bg-gray-100"
                        >
                          +{logPhotos.length - 6}
                        </button>
                      )}
                    </div>
                  )}
                  {itemChecklist.length > 0 && (
                    <details className="rounded-xl bg-white border border-gray-200/80 px-2.5 py-1.5">
                      <summary className="cursor-pointer font-semibold text-[11px] text-gray-700 select-none">
                        ดูผลเช็กลิสต์และรูปรายข้อ ({itemChecklist.length} ข้อ)
                      </summary>
                      <div className="mt-2 space-y-1.5">
                        {itemChecklist.map((c, ci) => {
                          const cPhotos = Array.isArray(c?.photos) ? c.photos.filter(Boolean) : []
                          return (
                            <div key={ci} className="p-2 rounded-lg bg-gray-50 border border-gray-100 space-y-1.5">
                              <div className="flex items-start justify-between gap-2">
                                <span className="text-[11px] text-gray-800">{ci + 1}. {c.item}</span>
                                <span className={`px-1.5 py-0.5 rounded font-bold text-[10px] flex-shrink-0 ${
                                  c.status === 'pass' ? 'bg-green-100 text-green-700' : c.status === 'fail' ? 'bg-red-100 text-red-700' : 'bg-gray-200 text-gray-700'
                                }`}>
                                  {c.status === 'pass' ? 'ผ่าน' : c.status === 'fail' ? 'ไม่ผ่าน' : 'N/A'}
                                </span>
                              </div>
                              {c.note && <div className="text-[11px] text-red-600">หมายเหตุ: {c.note}</div>}
                              {c.photoUnavailable && cPhotos.length === 0 && (
                                <div className="text-[11px] font-semibold text-amber-800 bg-amber-50 border border-amber-200 rounded-md px-2 py-0.5 inline-flex items-center gap-1">
                                  <span>📷 ไม่สามารถถ่ายรูปได้{c.photoUnavailableReason ? `: ${c.photoUnavailableReason}` : ''}</span>
                                </div>
                              )}
                              {cPhotos.length > 0 && (
                                <div className="flex flex-wrap gap-1.5">
                                  {cPhotos.map((src, pi) => (
                                    <button
                                      key={pi}
                                      type="button"
                                      onClick={() => onPreviewPhoto?.({ ...eq, name: `${eq.name} — ข้อที่ ${ci + 1}`, photos: cPhotos }, pi)}
                                      className="w-12 h-12 rounded-lg overflow-hidden border border-gray-200 bg-white hover:opacity-90"
                                    >
                                      <img src={resolveAssetUrl(src)} alt={`item-${ci + 1}-${pi + 1}`} className="w-full h-full object-cover" />
                                    </button>
                                  ))}
                                </div>
                              )}
                            </div>
                          )
                        })}
                      </div>
                    </details>
                  )}
                  <InspectionEditHistoryBox editHistory={item.editHistory} compact />
                </div>
              )
            })
          )}
        </div>

        {editingInsp && (
          <InspectionEditModal
            item={editingInsp}
            onClose={() => setEditingInsp(null)}
            onSaved={() => {
              setEditingInsp(null)
              loadHistory()
              onChanged?.()
            }}
          />
        )}
      </div>
    </div>
  )
}

export default function EquipmentPage() {
  const { user } = useAuth()
  const { departments, deptCodes, getDeptShortName } = useDepartments()
  const { hiddenFields, isFieldVisible } = useEquipmentDisplay()
  const navigate = useNavigate()
  const [items, setItems] = useState([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [deptFilter, setDeptFilter] = useState('')
  const [pdGroupFilter, setPdGroupFilter] = useState('')
  const [qaqcGroupFilter, setQaqcGroupFilter] = useState('')
  const [typeFilter, setTypeFilter] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [modal, setModal] = useState(null) // null | 'add' | eq object
  const [historyEq, setHistoryEq] = useState(null)
  const [photoViewer, setPhotoViewer] = useState(null) // { equipment, initialIndex }
  const [showDisplaySettings, setShowDisplaySettings] = useState(false)
  const [currentMonthInsps, setCurrentMonthInsps] = useState([])
  const [equipmentTypes, setEquipmentTypes] = useState([])
  const [reinspectTarget, setReinspectTarget] = useState(null)
  const [crossDeptTarget, setCrossDeptTarget] = useState(null)
  const [showCrossDeptEquip, setShowCrossDeptEquip] = useState(false)

  const equipPerms = getUserEquipmentPermissions(user)
  const canAddEquipment = equipPerms.canAddEquipment
  const canEditEquipment = equipPerms.canEditEquipment
  const canDeleteEquipment = equipPerms.canDeleteEquipment
  const canCrossDeptInspect = canUserCrossDepartmentInspect(user)
  const isAdmin = user.role === 'admin'
  const isGuest = user.role === 'guest'
  const { customization } = useCustomization()
  const uiBtns = customization?.labelsAndSymbols?.uiButtons || {}
  const guestViewHistory = customization?.modesAndRoles?.guestPermissions?.viewInspectionHistory !== false
  const containerWidthCls = customization?.theme?.layoutWidth === 'wide' ? 'max-w-full' : 'max-w-6xl'
  const isDeptScopedRep = Boolean(isDepartmentScopedRole(user?.role) && user?.department)
  const canSeeOtherDeptButtons = isAdmin || canCrossDeptInspect || !user?.department
  const visibleDepartments = canSeeOtherDeptButtons
    ? departments
    : departments.filter(d => d.code === user.department)

  const load = async () => {
    setLoading(true)
    try {
      const currentMonth = getCurrentMonth()
      const eqParams = {}
      const inspParams = { month: currentMonth }
      if (isDeptScopedRep && canCrossDeptInspect && showCrossDeptEquip) {
        eqParams.forInspection = '1'
        inspParams.forInspection = '1'
      }
      const [res, inspRes, typesRes] = await Promise.all([
        api.get('/equipment', { params: eqParams }),
        api.get('/inspections', { params: inspParams }).catch(() => ({ data: { data: [] } })),
        api.get('/equipment-types').catch(() => null)
      ])
      setItems(res.data.data || [])
      setCurrentMonthInsps(inspRes.data?.data || [])
      if (Array.isArray(typesRes?.data?.data) && typesRes.data.data.length > 0) {
        setEquipmentTypes(typesRes.data.data)
      }
    } finally {
      setLoading(false)
    }
  }

  const activeTypeOptions = equipmentTypes.length > 0
    ? equipmentTypes.map(t => t.name)
    : EQUIPMENT_TYPES
  const dailyTypeNames = equipmentTypes.length > 0
    ? equipmentTypes.filter(t => t.frequency === 'daily').map(t => t.name)
    : null

  const currentMonthMap = buildMonthlyInspectionMap(currentMonthInsps)
  const todayDateStr = getBangkokTodayDate()

  const hasCrossDeptAccessNow =
    user?.role === 'admin' ||
    !user?.department ||
    (Boolean(user?.canCrossDepartmentInspect) &&
      (!user?.permissionExpiries?.canCrossDepartmentInspect ||
        Date.parse(user.permissionExpiries.canCrossDepartmentInspect) > Date.now()))

  useEffect(() => {
    if (!hasCrossDeptAccessNow) {
      if (showCrossDeptEquip) {
        setShowCrossDeptEquip(false)
        if (deptFilter && user?.department && deptFilter !== user.department) {
          setDeptFilter('')
        }
        return
      }
      if (deptFilter && user?.department && deptFilter !== user.department) {
        setDeptFilter('')
      }
    }
    load()
  }, [showCrossDeptEquip, hasCrossDeptAccessNow])

  const handleToggleStatus = async (eq) => {
    try {
      const res = await api.patch(`/equipment/${eq._id || eq.id}/status`, {
        isSuspended: !eq.isSuspended
      })
      toast.success(
        res.data?.message || (eq.isSuspended ? 'เปิดใช้งานอุปกรณ์เรียบร้อย' : 'งดใช้งานชั่วคราวเรียบร้อย')
      )
      load()
    } catch (err) {
      toast.error(err.response?.data?.message || 'เกิดข้อผิดพลาดในการเปลี่ยนสถานะ')
    }
  }

  const handleDelete = async (id, assetId) => {
    if (!confirm(`ยืนยันการลบเครื่องใช้ไฟฟ้า ${assetId}?`)) return
    try {
      await api.delete(`/equipment/${id}`)
      toast.success('ลบข้อมูลเรียบร้อย')
      load()
    } catch (err) {
      toast.error(err.response?.data?.message || 'เกิดข้อผิดพลาด')
    }
  }

  const showPdGroups = deptFilter === 'PD' || (!deptFilter && user.department === 'PD')
  const showQaqcGroups = deptFilter === 'QAQC' || (!deptFilter && user.department === 'QAQC')
  const activePdPreset = showPdGroups && pdGroupFilter
    ? PD_GROUP_PRESETS.find(p => p.key === pdGroupFilter)
    : null
  const activeQaqcPreset = showQaqcGroups && qaqcGroupFilter
    ? QAQC_GROUP_PRESETS.find(p => p.key === qaqcGroupFilter)
    : null

  const pdScopedItems = items.filter(eq => {
    if (deptFilter && eq.department !== deptFilter) return false
    if (showPdGroups && pdGroupFilter) {
      if (eq.department !== 'PD') return false
      if (pdGroupFilter === 'PD1' || pdGroupFilter === 'PD2') {
        return eq.subDepartment === pdGroupFilter
      }
      return activePdPreset ? matchesPdGroupPreset(eq, activePdPreset) : true
    }
    if (showQaqcGroups && qaqcGroupFilter) {
      if (eq.department !== 'QAQC') return false
      if (qaqcGroupFilter === 'QA' || qaqcGroupFilter === 'QC') {
        return eq.subDepartment === qaqcGroupFilter
      }
      return activeQaqcPreset ? matchesQaqcGroupPreset(eq, activeQaqcPreset) : true
    }
    return true
  })

  const itemTypeSet = new Set(pdScopedItems.map(e => e.type).filter(Boolean))
  const availableTypes = [
    ...activeTypeOptions.filter(t => itemTypeSet.has(t)),
    ...[...itemTypeSet].filter(t => !activeTypeOptions.includes(t))
  ]

  useEffect(() => {
    if (!loading && typeFilter && !pdScopedItems.some(e => e.type === typeFilter)) {
      setTypeFilter('')
    }
  }, [items, loading, deptFilter, pdGroupFilter, qaqcGroupFilter, typeFilter])

  const filtered = pdScopedItems.filter(eq => {
    const q = search.toLowerCase()
    const matchesSearch = !q ||
      eq.assetId?.toLowerCase().includes(q) ||
      eq.name?.toLowerCase().includes(q) ||
      eq.subDepartment?.toLowerCase().includes(q) ||
      eq.workZone?.toLowerCase().includes(q) ||
      eq.location?.toLowerCase().includes(q) ||
      eq.responsibleArea?.toLowerCase().includes(q) ||
      eq.type?.toLowerCase().includes(q) ||
      eq.serialNumber?.toLowerCase().includes(q) ||
      eq.responsiblePerson?.toLowerCase().includes(q) ||
      eq.responsiblePosition?.toLowerCase().includes(q) ||
      eq.notes?.toLowerCase().includes(q) ||
      eq.suspendedReason?.toLowerCase().includes(q)
    const matchesType = !typeFilter || eq.type === typeFilter
    const matchesStatus =
      !statusFilter ||
      (statusFilter === 'active' && !eq.isSuspended) ||
      (statusFilter === 'suspended' && Boolean(eq.isSuspended))
    return matchesSearch && matchesType && matchesStatus
  })

  const suspendedTotal = items.filter(e => e.isSuspended).length

  // Count equipments per department
  const deptCounts = deptCodes.reduce((acc, d) => {
    acc[d] = items.filter(e => e.department === d).length
    return acc
  }, {})

  return (
    <div className={`space-y-6 ${containerWidthCls} mx-auto pb-16`}>
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-5 rounded-3xl border border-gray-200/80 shadow-sm">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-xl sm:text-2xl font-extrabold text-gray-900">
              {uiBtns.equipmentRegistryTitle || 'ทะเบียนเครื่องใช้ไฟฟ้าและเครื่องจักร'}
            </h1>
            <span className="bg-blue-100 text-blue-800 text-xs font-bold px-2.5 py-0.5 rounded-full">
              รวม {items.length} เครื่อง ({canSeeOtherDeptButtons ? `${departments.length} แผนก` : `แผนก ${user.department}`})
            </span>
            {suspendedTotal > 0 && (
              <span className="bg-amber-100 text-amber-800 text-xs font-bold px-2.5 py-0.5 rounded-full border border-amber-200">
                งดใช้งานชั่วคราว {suspendedTotal} เครื่อง
              </span>
            )}
          </div>
          <p className="text-xs sm:text-sm text-gray-500 mt-0.5">
            ฐานข้อมูลอุปกรณ์เครื่องใช้ไฟฟ้าที่ต้องตรวจเช็คความปลอดภัยประจำเดือน (Electrical Asset Registry)
          </p>
        </div>

        {(canAddEquipment || isAdmin) && (
          <div className="flex flex-wrap items-center gap-2">
            {isAdmin && (
              <>
                <button
                  type="button"
                  onClick={() => setShowDisplaySettings(true)}
                  className="btn-secondary py-2.5 px-3.5 rounded-2xl flex items-center justify-center gap-1.5 text-xs sm:text-sm font-bold"
                >
                  <SlidersHorizontal className="w-4 h-4 text-slate-600" />
                  <span>ตั้งค่าการแสดงผล</span>
                  {hiddenFields.length > 0 && (
                    <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-slate-200 text-slate-700 font-bold">
                      ซ่อน {hiddenFields.length}
                    </span>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => navigate('/equipment-types')}
                  className="btn-secondary py-2.5 px-3.5 rounded-2xl flex items-center justify-center gap-1.5 text-xs sm:text-sm font-bold"
                >
                  <ListChecks className="w-4 h-4 text-indigo-600" /> ประเภท & เช็คลิสต์
                </button>
              </>
            )}
            {canAddEquipment && (
              <button
                onClick={() => setModal('add')}
                className="btn-primary py-2.5 px-4 rounded-2xl flex items-center justify-center gap-2 text-xs sm:text-sm font-bold shadow-md shadow-blue-500/20"
              >
                <Plus className="w-4 h-4" /> {uiBtns.addEquipmentAction || 'เพิ่มเครื่องใช้ไฟฟ้าใหม่'}
              </button>
            )}
          </div>
        )}
      </div>

      {/* DEPARTMENTS FILTER BAR */}
      <div className="bg-white p-4 rounded-2xl border border-gray-200/80 shadow-sm space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-bold text-gray-700 flex items-center gap-1.5">
            <Building className="w-3.5 h-3.5 text-blue-600" />
            {canSeeOtherDeptButtons
              ? `แผนกเป้าหมายทั้ง ${departments.length} แผนก:`
              : `แผนกที่รับผิดชอบของคุณ (${user.department}):`}
          </span>
          <div className="flex flex-wrap items-center gap-2">
            {isDeptScopedRep && canCrossDeptInspect && (
              <button
                type="button"
                onClick={() => {
                  setShowCrossDeptEquip(v => !v)
                  setDeptFilter('')
                  setPdGroupFilter('')
                  setQaqcGroupFilter('')
                }}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors flex items-center gap-1.5 ${
                  showCrossDeptEquip
                    ? 'bg-amber-600 text-white border-amber-600 hover:bg-amber-700'
                    : 'bg-amber-50 text-amber-800 border-amber-200 hover:bg-amber-100'
                }`}
              >
                <ShieldAlert className="w-3.5 h-3.5" />
                {showCrossDeptEquip ? 'กลับไปดูเฉพาะแผนกฉัน' : 'กรณีจำเป็น: ดูเครื่องแผนกอื่นเพื่อตรวจแทน'}
              </button>
            )}
            {deptFilter && canSeeOtherDeptButtons && (
              <button
                onClick={() => { setDeptFilter(''); setPdGroupFilter(''); setQaqcGroupFilter(''); }}
                className="text-xs text-blue-600 hover:underline font-semibold"
              >
                แสดงทุกแผนก ({items.length})
              </button>
            )}
          </div>
        </div>

        {isDeptScopedRep && canCrossDeptInspect && showCrossDeptEquip && (
          <div className="px-3 py-2 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 text-amber-600 flex-shrink-0" />
            <span>
              โหมดกรณีจำเป็น: สามารถเลือกดูและกด <strong>"ตรวจเช็คเครื่องนี้"</strong> ให้แผนกอื่นได้ (ระบบจะแจ้งเตือนยืนยันก่อนเข้าตรวจ)
            </span>
          </div>
        )}

        <div className={`grid gap-2 text-xs ${
          visibleDepartments.length <= 1
            ? 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3'
            : 'grid-cols-2 sm:grid-cols-4 lg:grid-cols-7'
        }`}>
          {visibleDepartments.map(deptObj => {
            const d = deptObj.code
            const isSelected = deptFilter === d || (!canSeeOtherDeptButtons && visibleDepartments.length === 1)
            return (
              <button
                key={d}
                type="button"
                onClick={() => {
                  if (!canSeeOtherDeptButtons) return
                  const next = deptFilter === d ? '' : d
                  if (isDeptScopedRep && canCrossDeptInspect && next && next !== user.department && !showCrossDeptEquip) {
                    setShowCrossDeptEquip(true)
                  }
                  setDeptFilter(next)
                  if (next !== 'PD') setPdGroupFilter('')
                  if (next !== 'QAQC') setQaqcGroupFilter('')
                }}
                className={`p-2.5 rounded-xl border text-left transition-all ${
                  isSelected
                    ? 'bg-blue-600 text-white font-bold border-blue-600 shadow-md shadow-blue-500/20'
                    : 'bg-gray-50 hover:bg-gray-100 text-gray-700 border-gray-200'
                }`}
              >
                <div className="flex justify-between items-center">
                  <span className="font-extrabold">{d}</span>
                  <span className={`text-[10px] px-1.5 py-0.2 rounded-full ${isSelected ? 'bg-white/20' : 'bg-gray-200'}`}>
                    {deptCounts[d] || 0}
                  </span>
                </div>
                <div className={`text-[10px] truncate mt-0.5 ${isSelected ? 'text-blue-100' : 'text-gray-400'}`}>
                  {getDeptShortName(d, deptObj.shortName)}
                </div>
              </button>
            )
          })}
        </div>

        {showPdGroups && (
          <div className="pt-3 border-t border-gray-100 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold text-indigo-900 flex items-center gap-1.5">
                <Layers className="w-3.5 h-3.5 text-indigo-600" /> แยกกลุ่มภายในแผนก PD (PD1 / PD2 · Mixing / Packing / เครนและรอก):
              </span>
              {pdGroupFilter && (
                <button
                  type="button"
                  onClick={() => setPdGroupFilter('')}
                  className="text-xs text-indigo-600 hover:underline font-semibold"
                >
                  แสดงทั้งหมดใน PD ({items.filter(e => e.department === 'PD').length})
                </button>
              )}
            </div>

            <div className="flex flex-wrap gap-2 text-xs">
              <button
                type="button"
                onClick={() => setPdGroupFilter('')}
                className={`px-3 py-1.5 rounded-xl border font-semibold transition-all ${
                  !pdGroupFilter
                    ? 'bg-indigo-600 text-white border-indigo-600 shadow-sm'
                    : 'bg-indigo-50/60 text-indigo-900 border-indigo-200 hover:bg-indigo-100'
                }`}
              >
                ทั้งหมดใน PD ({items.filter(e => e.department === 'PD').length})
              </button>
              {PD_SUB_DEPARTMENTS.map(sub => {
                const subCount = items.filter(e => e.department === 'PD' && e.subDepartment === sub).length
                const isActive = pdGroupFilter === sub
                return (
                  <button
                    key={sub}
                    type="button"
                    onClick={() => setPdGroupFilter(isActive ? '' : sub)}
                    className={`px-3 py-1.5 rounded-xl border font-semibold transition-all ${
                      isActive
                        ? 'bg-indigo-600 text-white border-indigo-600 shadow-sm'
                        : 'bg-indigo-50/60 text-indigo-900 border-indigo-200 hover:bg-indigo-100'
                    }`}
                  >
                    {sub} · ฝ่ายผลิต {sub.replace('PD', '')} ({subCount})
                  </button>
                )
              })}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 text-xs">
              {PD_GROUP_PRESETS.map(preset => {
                const count = items.filter(e => matchesPdGroupPreset(e, preset)).length
                const isSelected = pdGroupFilter === preset.key
                return (
                  <button
                    key={preset.key}
                    type="button"
                    onClick={() => setPdGroupFilter(isSelected ? '' : preset.key)}
                    className={`p-2.5 rounded-xl border text-left flex items-center justify-between gap-2 transition-all ${
                      isSelected
                        ? preset.isCrane
                          ? 'bg-sky-600 text-white border-sky-600 shadow-sm'
                          : 'bg-blue-600 text-white border-blue-600 shadow-sm'
                        : preset.isCrane
                        ? 'bg-sky-50/70 hover:bg-sky-100 text-sky-900 border-sky-200'
                        : 'bg-gray-50 hover:bg-gray-100 text-gray-800 border-gray-200'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="font-bold truncate">{preset.label}</div>
                      <div className={`text-[10px] mt-0.5 ${isSelected ? 'text-white/85' : preset.isCrane ? 'text-sky-700' : 'text-gray-500'}`}>
                        {preset.badge}
                      </div>
                    </div>
                    <span className={`text-xs font-extrabold px-2 py-0.5 rounded-full flex-shrink-0 ${
                      isSelected ? 'bg-white/20 text-white' : 'bg-white border border-gray-200 text-gray-800'
                    }`}>
                      {count}
                    </span>
                  </button>
                )
              })}
            </div>
          </div>
        )}

        {showQaqcGroups && (
          <div className="pt-3 border-t border-gray-100 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold text-pink-950 flex items-center gap-1.5">
                <Layers className="w-3.5 h-3.5 text-pink-600" /> แยกกลุ่มภายในแผนก QAQC (QA · QC1 / QC2):
              </span>
              {qaqcGroupFilter && (
                <button
                  type="button"
                  onClick={() => setQaqcGroupFilter('')}
                  className="text-xs text-pink-700 hover:underline font-semibold"
                >
                  แสดงทั้งหมดใน QAQC ({items.filter(e => e.department === 'QAQC').length})
                </button>
              )}
            </div>

            <div className="flex flex-wrap gap-2 text-xs">
              <button
                type="button"
                onClick={() => setQaqcGroupFilter('')}
                className={`px-3 py-1.5 rounded-xl border font-semibold transition-all ${
                  !qaqcGroupFilter
                    ? 'bg-pink-600 text-white border-pink-600 shadow-sm'
                    : 'bg-pink-50/60 text-pink-950 border-pink-200 hover:bg-pink-100'
                }`}
              >
                ทั้งหมดใน QAQC ({items.filter(e => e.department === 'QAQC').length})
              </button>
              {QAQC_SUB_DEPARTMENTS.map(sub => {
                const subCount = items.filter(e => e.department === 'QAQC' && e.subDepartment === sub).length
                const isActive = qaqcGroupFilter === sub
                return (
                  <button
                    key={sub}
                    type="button"
                    onClick={() => setQaqcGroupFilter(isActive ? '' : sub)}
                    className={`px-3 py-1.5 rounded-xl border font-semibold transition-all ${
                      isActive
                        ? 'bg-pink-600 text-white border-pink-600 shadow-sm'
                        : 'bg-pink-50/60 text-pink-950 border-pink-200 hover:bg-pink-100'
                    }`}
                  >
                    {sub === 'QA' ? `QA · ประกันคุณภาพ (${subCount})` : `QC · ควบคุมคุณภาพ (${subCount})`}
                  </button>
                )
              })}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
              {QAQC_GROUP_PRESETS.map(preset => {
                const count = items.filter(e => matchesQaqcGroupPreset(e, preset)).length
                const isSelected = qaqcGroupFilter === preset.key
                return (
                  <button
                    key={preset.key}
                    type="button"
                    onClick={() => setQaqcGroupFilter(isSelected ? '' : preset.key)}
                    className={`p-2.5 rounded-xl border text-left flex items-center justify-between gap-2 transition-all ${
                      isSelected
                        ? 'bg-pink-600 text-white border-pink-600 shadow-sm'
                        : 'bg-gray-50 hover:bg-gray-100 text-gray-800 border-gray-200'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="font-bold truncate">{preset.label}</div>
                      <div className={`text-[10px] mt-0.5 ${isSelected ? 'text-white/85' : 'text-gray-500'}`}>
                        {preset.badge}
                      </div>
                    </div>
                    <span className={`text-xs font-extrabold px-2 py-0.5 rounded-full flex-shrink-0 ${
                      isSelected ? 'bg-white/20 text-white' : 'bg-white border border-gray-200 text-gray-800'
                    }`}>
                      {count}
                    </span>
                  </button>
                )
              })}
            </div>
          </div>
        )}
      </div>

      {/* Search & Type Filter */}
      <div className="flex flex-wrap gap-2.5">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
          <input
            className="input pl-9 text-xs sm:text-sm py-2"
            placeholder="ค้นหาตามรหัสเครื่อง (เช่น PD-001), ชื่ออุปกรณ์, สถานที่..."
            value={search}
            onChange={e => setSearch(e.target.value)}
          />
        </div>

        <select
          className="input w-auto text-xs sm:text-sm py-2"
          value={typeFilter}
          onChange={e => setTypeFilter(e.target.value)}
        >
          <option value="">ทุกประเภท ({availableTypes.length} ประเภท)</option>
          {availableTypes.map(t => (
            <option key={t} value={t}>{t}</option>
          ))}
        </select>

        <select
          className="input w-auto text-xs sm:text-sm py-2"
          value={statusFilter}
          onChange={e => setStatusFilter(e.target.value)}
        >
          <option value="">ทุกสถานะการใช้งาน</option>
          <option value="active">ใช้งานปกติ</option>
          <option value="suspended">งดใช้งานชั่วคราว</option>
        </select>
      </div>

      {/* Main List */}
      {loading ? (
        <div className="flex flex-col items-center justify-center py-16">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600 mb-2" />
          <p className="text-gray-400 text-xs">กำลังโหลดทะเบียนเครื่องใช้ไฟฟ้า...</p>
        </div>
      ) : filtered.length === 0 ? (
        <div className="bg-white rounded-3xl p-10 text-center border border-gray-200 shadow-sm space-y-3">
          <Zap className="w-12 h-12 text-gray-300 mx-auto" />
          {isDeptScopedRep && !showCrossDeptEquip && deptFilter && deptFilter !== user.department ? (
            <>
              <h3 className="font-bold text-gray-800 text-base">
                ไม่พบรายการเครื่องใช้ไฟฟ้าแผนก {deptFilter} ในมุมมองแผนก {user.department}
              </h3>
              <p className="text-xs text-gray-500 max-w-md mx-auto">
                ระบบจะแสดงเฉพาะเครื่องใช้ไฟฟ้าของแผนก {user.department} เท่านั้น หากจำเป็นต้องดูหรือตรวจแทนแผนก {deptFilter} สามารถกดเปิดโหมดตรวจแทนด้านล่างได้
              </p>
              <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setShowCrossDeptEquip(true)}
                  className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold inline-flex items-center gap-1.5 transition-colors"
                >
                  <ShieldAlert className="w-4 h-4" /> ดูเครื่องแผนก {deptFilter} เพื่อตรวจแทน
                </button>
                <button
                  type="button"
                  onClick={() => setDeptFilter('')}
                  className="px-4 py-2 rounded-xl bg-gray-100 hover:bg-gray-200 text-gray-700 text-xs font-bold transition-colors"
                >
                  กลับไปดูแผนก {user.department}
                </button>
              </div>
            </>
          ) : (
            <>
              <h3 className="font-bold text-gray-800 text-base">ไม่พบรายการเครื่องใช้ไฟฟ้า</h3>
              <p className="text-xs text-gray-500">กรุณาปรับตัวกรองค้นหา หรือกดเพิ่มเครื่องใช้ไฟฟ้าใหม่</p>
            </>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {filtered.map(eq => {
            const eqId = String(eq._id || eq.id)
            const monthEntry = currentMonthMap.get(eqId)
            const latestInsp = monthEntry?.latest || null
            const isDaily = isDailyEquipment(eq, dailyTypeNames)
            const alreadyChecked = isDaily
              ? Boolean(monthEntry?.datesSet?.has(todayDateStr))
              : Boolean(latestInsp)
            const isPassChecked = latestInsp?.overallResult !== 'fail'
            const isCrossDept = isCrossDeptEquipment(user, eq)
            const eqPhotos = Array.isArray(eq.photos) ? eq.photos.filter(Boolean) : []
            const latestAfterPhotos = collectInspectionPhotos(latestInsp)

            const showAssetId = isFieldVisible('assetId')
            const showName = isFieldVisible('name')
            const showDept = isFieldVisible('department')
            const showType = isFieldVisible('type')
            const showSerial = isFieldVisible('serialNumber')
            const showLocation = isFieldVisible('location')
            const showRespArea = isFieldVisible('responsibleArea')
            const showRespPerson = isFieldVisible('responsiblePerson')
            const showRespPosition = isFieldVisible('responsiblePosition')
            const showBrandModel = isFieldVisible('brandModel')
            const showNotes = isFieldVisible('notes')
            const showPhotos = isFieldVisible('photos')
            const visibleEqPhotos = showPhotos ? eqPhotos : []
            const brandModelText = [eq.brand, eq.model].map(v => String(v || '').trim()).filter(Boolean).join(' · ')
            const hasVisibleSpecRows = Boolean(
              showType ||
              showSerial ||
              showLocation ||
              (showRespArea && eq.responsibleArea) ||
              (showRespPerson && eq.responsiblePerson) ||
              (showRespPosition && eq.responsiblePosition) ||
              (showBrandModel && brandModelText) ||
              (showNotes && eq.notes) ||
              (eq.isSuspended && eq.suspendedReason)
            )

            return (
            <div
              key={eqId}
              className={`p-4 sm:p-5 rounded-2xl border shadow-sm space-y-3 hover:shadow-md transition-shadow flex flex-col justify-between ${
                eq.isSuspended
                  ? 'bg-amber-50/40 border-amber-300'
                  : alreadyChecked
                  ? (isPassChecked ? 'bg-emerald-50/35 border-emerald-300' : 'bg-rose-50/35 border-rose-300')
                  : 'bg-white border-gray-200/80'
              }`}
            >
              <div className="space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {showAssetId && (
                      <span className="font-mono font-extrabold text-blue-700 text-sm bg-blue-50 px-2.5 py-0.5 rounded-lg border border-blue-200">
                        {eq.assetId}
                      </span>
                    )}
                    <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                      eq.isSuspended
                        ? 'bg-amber-100 text-amber-800 border-amber-300'
                        : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                    }`}>
                      {eq.isSuspended ? '⏸ งดใช้งานชั่วคราว' : '● ใช้งานปกติ'}
                    </span>
                    {!eq.isSuspended && alreadyChecked && (
                      <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full text-white ${
                        isPassChecked ? 'bg-emerald-600' : 'bg-rose-600'
                      }`}>
                        {isDaily
                          ? (isPassChecked ? '✓ ตรวจแล้ววันนี้' : '✗ ไม่ผ่านวันนี้')
                          : (isPassChecked ? '✓ ตรวจแล้วเดือนนี้' : '✗ ไม่ผ่านเดือนนี้')}
                      </span>
                    )}
                    {isDaily && (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full border bg-sky-50 text-sky-700 border-sky-200">
                        ตรวจรายวัน
                      </span>
                    )}
                  </div>
                  {showDept && (
                    <div className="flex flex-col items-end gap-1">
                      <span className="text-[11px] font-bold px-2 py-0.5 bg-gray-100 text-gray-700 rounded-md whitespace-nowrap">
                        {eq.department} · {getDeptShortName(eq.department)}
                      </span>
                      {isCrossDept && (
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-md border bg-amber-100 text-amber-800 border-amber-300 whitespace-nowrap">
                          ข้ามแผนก ({eq.department})
                        </span>
                      )}
                      {formatSubUnitLabel(eq) && (
                        <span className={`text-[10px] font-bold px-2 py-0.5 border rounded-md whitespace-nowrap ${
                          eq.department === 'QAQC'
                            ? 'bg-pink-50 text-pink-700 border-pink-200'
                            : 'bg-indigo-50 text-indigo-700 border-indigo-200'
                        }`}>
                          {formatSubUnitLabel(eq)}
                        </span>
                      )}
                    </div>
                  )}
                </div>

                {showName && (
                  <h3 className={`font-bold text-sm leading-snug ${eq.isSuspended ? 'text-gray-600' : 'text-gray-900'}`}>{eq.name}</h3>
                )}

                {(visibleEqPhotos.length > 0 || latestAfterPhotos.length > 0) && (
                  <InspectionPhotoPair
                    equipmentPhotos={visibleEqPhotos}
                    latestInspectionPhotos={latestAfterPhotos}
                    onPreview={(photos, label) =>
                      setPhotoViewer({
                        equipment: { assetId: eq.assetId, name: `${eq.name} (${label})`, photos },
                        initialIndex: 0
                      })
                    }
                  />
                )}

                {hasVisibleSpecRows && (
                  <div className="grid grid-cols-2 gap-1.5 text-xs text-gray-600 bg-gray-50 p-2.5 rounded-xl">
                    {showType && (
                      <div><span className="text-gray-400">ประเภท:</span> <span className="font-medium text-gray-800">{eq.type}</span></div>
                    )}
                    {showSerial && (
                      <div><span className="text-gray-400">หมายเลขเครื่อง:</span> <span className="font-medium font-mono text-gray-800">{eq.serialNumber || '-'}</span></div>
                    )}
                    {showLocation && (
                      <div className="col-span-2 truncate"><span className="text-gray-400">ตำแหน่งติดตั้ง:</span> <span className="font-medium text-gray-800">{eq.location || '-'}</span></div>
                    )}
                    {showRespArea && eq.responsibleArea && (
                      <div className="col-span-2 truncate"><span className="text-gray-400">พื้นที่รับผิดชอบ:</span> <span className="font-medium text-gray-800">{eq.responsibleArea}</span></div>
                    )}
                    {showRespPerson && eq.responsiblePerson && (
                      <div className={showRespPosition && eq.responsiblePosition ? 'truncate' : 'col-span-2 truncate'}>
                        <span className="text-gray-400">ผู้ควบคุมดูแล:</span> <span className="font-medium text-gray-800">{eq.responsiblePerson}</span>
                      </div>
                    )}
                    {showRespPosition && eq.responsiblePosition && (
                      <div className={showRespPerson && eq.responsiblePerson ? 'truncate' : 'col-span-2 truncate'}>
                        <span className="text-gray-400">ตำแหน่ง:</span> <span className="font-medium text-gray-800">{eq.responsiblePosition}</span>
                      </div>
                    )}
                    {showBrandModel && brandModelText && (
                      <div className="col-span-2 truncate"><span className="text-gray-400">ยี่ห้อ / รุ่น:</span> <span className="font-medium text-gray-800">{brandModelText}</span></div>
                    )}
                    {showNotes && eq.notes && (
                      <div className="col-span-2 break-words"><span className="text-gray-400">รายละเอียดเพิ่มเติม:</span> <span className="font-medium text-gray-800">{eq.notes}</span></div>
                    )}
                    {eq.isSuspended && eq.suspendedReason && (
                      <div className="col-span-2 break-words text-amber-800">
                        <span className="text-amber-600">เหตุผลงดใช้งาน:</span> <span className="font-medium">{eq.suspendedReason}</span>
                      </div>
                    )}
                  </div>
                )}

                <EquipmentHiddenDetailsToggle
                  equipment={eq}
                  onPreviewPhotos={(photos, initialIndex) =>
                    setPhotoViewer({
                      equipment: { assetId: eq.assetId, name: `${eq.name} (รูปอุปกรณ์)`, photos },
                      initialIndex
                    })
                  }
                />
              </div>

              {/* Action buttons */}
              <div className="flex items-center justify-between gap-2 pt-2 border-t border-gray-100 text-xs">
                <div className="flex items-center gap-1.5">
                  {isGuest ? (
                    <span className="px-2.5 py-1 rounded-lg bg-amber-50 text-amber-800 border border-amber-200 text-[11px] font-bold">
                      ดูอย่างเดียว (Guest Mode)
                    </span>
                  ) : (
                  <button
                    type="button"
                    disabled={!!eq.isSuspended}
                    onClick={() => {
                      if (eq.isSuspended) return
                      if (isUnauthorizedCrossDeptInspection(user, eq)) {
                        toast.error('บัญชีของคุณไม่ได้รับสิทธิ์ให้ตรวจเช็คอุปกรณ์ข้ามแผนก กรุณาติดต่อ Admin เพื่อเปิดสิทธิ์')
                        return
                      }
                      if (isCrossDept) {
                        setCrossDeptTarget({
                          equipment: eq,
                          latestInspection: alreadyChecked ? latestInsp : null,
                          alreadyChecked
                        })
                        return
                      }
                      if (alreadyChecked) {
                        setReinspectTarget({ equipment: eq, latestInspection: latestInsp })
                        return
                      }
                      navigate(`/inspection/new/${eqId}`)
                    }}
                    title={eq.isSuspended ? 'งดใช้งานชั่วคราว' : alreadyChecked ? 'ตรวจเช็คซ้ำ' : 'ตรวจเช็คเครื่องนี้'}
                    className={`text-xs py-1.5 px-3 rounded-xl flex items-center gap-1 font-bold whitespace-nowrap ${
                      eq.isSuspended
                        ? 'bg-gray-100 text-gray-400 border border-gray-200 cursor-not-allowed'
                        : alreadyChecked
                        ? (isPassChecked
                          ? 'bg-emerald-100 hover:bg-emerald-200 text-emerald-800 border border-emerald-300'
                          : 'bg-rose-100 hover:bg-rose-200 text-rose-800 border border-rose-300')
                        : 'btn-primary'
                    }`}
                  >
                    {alreadyChecked ? (
                      <>
                        <RotateCcw className="w-3.5 h-3.5" /> {uiBtns.reinspectAction || 'ตรวจซ้ำ'}
                      </>
                    ) : (
                      <>
                        <ClipboardCheck className="w-3.5 h-3.5" /> ตรวจเช็คเครื่องนี้
                      </>
                    )}
                  </button>
                  )}
                  {(!isGuest || guestViewHistory) && (
                    <button
                      onClick={() => setHistoryEq(eq)}
                      className="p-1.5 text-gray-500 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg transition-colors flex items-center gap-1"
                      title="ดูประวัติการตรวจเช็ค"
                    >
                      <History className="w-4 h-4" />
                    </button>
                  )}
                </div>

                {!isCrossDept && (canEditEquipment || canDeleteEquipment) && (
                  <div className="flex items-center gap-1">
                    {canEditEquipment && (
                      <>
                        <button
                          onClick={() => handleToggleStatus(eq)}
                          className={`p-1.5 rounded-lg border transition-colors ${
                            eq.isSuspended
                              ? 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100 border-emerald-200'
                              : 'bg-amber-50 text-amber-700 hover:bg-amber-100 border-amber-200'
                          }`}
                          title={eq.isSuspended ? 'เปิดใช้งานอุปกรณ์' : 'ปิด / งดใช้งานชั่วคราว'}
                          aria-label={eq.isSuspended ? 'เปิดใช้งานอุปกรณ์' : 'ปิด / งดใช้งานชั่วคราว'}
                        >
                          {eq.isSuspended ? (
                            <PlayCircle className="w-4 h-4" />
                          ) : (
                            <PauseCircle className="w-4 h-4" />
                          )}
                        </button>
                        <button
                          onClick={() => setModal(eq)}
                          className="p-1.5 text-gray-500 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-colors"
                          title={isDepartmentScopedRole(user.role) ? 'แก้ไขข้อมูลอุปกรณ์' : 'แก้ไข / ย้ายแผนก'}
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                      </>
                    )}
                    {canDeleteEquipment && (
                      <button
                        onClick={() => handleDelete(eq._id || eq.id, eq.assetId)}
                        className="p-1.5 text-gray-500 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                        title="ลบ"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>
            )
          })}
        </div>
      )}

      {/* Add / Edit Modal */}
      {modal && (
        <EquipmentModal
          eq={modal === 'add' ? null : modal}
          defaultDepartment={deptFilter}
          defaultPdGroup={pdGroupFilter}
          defaultQaqcGroup={qaqcGroupFilter}
          typeOptions={activeTypeOptions}
          dailyTypes={dailyTypeNames}
          onClose={() => setModal(null)}
          onSaved={() => { setModal(null); load(); }}
        />
      )}

      {/* Inspection History Modal */}
      {historyEq && (
        <EquipmentHistoryModal
          eq={historyEq}
          onClose={() => setHistoryEq(null)}
          onPreviewPhoto={(targetEq, initialIndex) => setPhotoViewer({ equipment: targetEq, initialIndex })}
          onChanged={load}
        />
      )}

      {/* Fullscreen Photo Viewer Modal */}
      {photoViewer && (
        <EquipmentPhotoViewerModal
          equipment={photoViewer.equipment}
          initialIndex={photoViewer.initialIndex}
          onClose={() => setPhotoViewer(null)}
        />
      )}

      {/* Cross-department Emergency Inspection Warning Modal */}
      <CrossDeptInspectModal
        target={crossDeptTarget}
        user={user}
        onCancel={() => setCrossDeptTarget(null)}
        onConfirm={(target) => {
          const id = target.equipment._id || target.equipment.id
          setCrossDeptTarget(null)
          if (target.alreadyChecked) {
            setReinspectTarget({ ...target, confirmedCrossDept: true })
            return
          }
          navigate(`/inspection/new/${id}`, {
            state: {
              confirmedCrossDept: true,
              crossDepartmentReason: target.crossDepartmentReason || ''
            }
          })
        }}
      />

      {/* Re-inspection Confirmation Modal */}
      <ReinspectConfirmModal
        target={reinspectTarget}
        onCancel={() => setReinspectTarget(null)}
        onConfirm={(target) => {
          const id = target.equipment._id || target.equipment.id
          setReinspectTarget(null)
          navigate(`/inspection/new/${id}`, {
            state: {
              confirmedReinspect: true,
              confirmedCrossDept: Boolean(target.confirmedCrossDept),
              crossDepartmentReason: target.crossDepartmentReason || ''
            }
          })
        }}
      />
      {/* Admin Equipment Display Visibility Settings Modal */}
      <EquipmentDisplaySettingsModal
        isOpen={isAdmin && showDisplaySettings}
        onClose={() => setShowDisplaySettings(false)}
      />
    </div>
  )
}

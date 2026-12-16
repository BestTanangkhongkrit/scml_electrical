import { useState, useEffect } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import api, { resolveAssetUrl } from '../../utils/api'
import { useAuth } from '../../contexts/AuthContext'
import toast from 'react-hot-toast'
import InspectionEditModal, { confirmAndDeleteInspection } from '../../components/InspectionEditModal'
import InspectionEditHistoryBox from '../../components/InspectionEditHistoryBox'
import ReinspectConfirmModal from '../../components/ReinspectConfirmModal'
import CrossDeptInspectModal, { isCrossDeptEquipment } from '../../components/CrossDeptInspectModal'
import EquipmentPhotoViewerModal from '../../components/EquipmentPhotoViewerModal'
import InspectionPhotoPair from '../../components/InspectionPhotoPair'
import { buildMonthlyInspectionMap, getInspectionEquipId, getInspectionActivityMs } from '../../utils/inspectionStatus'
import { formatDate, getCurrentMonth, formatMonth } from '../../utils/constants'
import { useDepartments } from '../../contexts/DepartmentContext'
import {
  PD_SUB_DEPARTMENTS,
  PD_WORK_ZONES,
  QAQC_SUB_DEPARTMENTS,
  QC_WORK_ZONES,
  isDailyEquipment,
  getBangkokTodayDate,
  formatPdLocationLabel
} from '../../utils/pdGroups'
import {
  Search, Eye, Image, Plus, CheckCircle, AlertTriangle, ZoomIn, ShieldAlert,
  MapPin, Zap, Filter, Calendar, Layers, Check, XCircle,
  Pencil, Trash2, History, RotateCcw, Clock, Wrench, PowerOff
} from 'lucide-react'

function InspectionDetailModal({ item, latestInspectPhotos = null, isAdmin, onPreviewPhoto, onEdit, onDelete, onClose }) {
  const { getDeptName } = useDepartments()
  if (!item) return null

  const assetId = item.equipmentAssetId || item.equipment?.assetId || '-'
  const equipName = item.equipmentName || item.equipment?.name || '-'
  const equipType = item.equipmentCategory || item.equipment?.type || '-'
  const area = item.responsibleArea || item.equipment?.location || '-'
  const inspector = item.inspectorName || item.inspector?.name || '-'
  const editHistory = Array.isArray(item.editHistory) ? item.editHistory : []

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
      <div className="bg-white rounded-3xl shadow-2xl w-full max-w-2xl max-h-[92vh] overflow-y-auto">
        <div className="p-5 sm:p-6 border-b border-gray-100 flex justify-between items-center gap-3 bg-gray-50/50 rounded-t-3xl">
          <div>
            <h2 className="text-lg font-bold text-gray-900">รายละเอียดผลการตรวจเช็ค</h2>
            <p className="text-xs text-gray-500">รหัสอุปกรณ์: {assetId} · วันที่ {formatDate(item.submittedAt)}</p>
          </div>
          <div className="flex items-center gap-1.5">
            {isAdmin && (
              <>
                <button
                  type="button"
                  onClick={() => onEdit?.(item)}
                  className="px-3 py-1.5 rounded-xl bg-blue-50 hover:bg-blue-100 text-blue-700 text-xs font-bold flex items-center gap-1 transition-colors"
                >
                  <Pencil className="w-3.5 h-3.5" /> แก้ไข
                </button>
                <button
                  type="button"
                  onClick={() => onDelete?.(item)}
                  className="px-3 py-1.5 rounded-xl bg-red-50 hover:bg-red-100 text-red-700 text-xs font-bold flex items-center gap-1 transition-colors"
                >
                  <Trash2 className="w-3.5 h-3.5" /> ลบ
                </button>
              </>
            )}
            <button
              onClick={onClose}
              className="text-gray-400 hover:text-gray-700 text-2xl font-bold w-8 h-8 rounded-full hover:bg-gray-200/50 flex items-center justify-center transition-colors"
            >
              &times;
            </button>
          </div>
        </div>

        <div className="p-5 sm:p-6 space-y-5">
          {/* 5 KEY VARIABLES BADGES */}
          <div className="bg-blue-50/70 p-4 rounded-2xl border border-blue-100 text-xs sm:text-sm">
            <div className="font-bold text-blue-900 mb-2.5 flex items-center gap-1.5">
              <Zap className="w-4 h-4 text-blue-600" /> ข้อมูลตัวแปรหลัก
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div><span className="text-gray-500">1. ผู้ตรวจ:</span> <span className="font-semibold text-gray-800">{inspector}</span></div>
              <div>
                <span className="text-gray-500">2. แผนก:</span>{' '}
                <span className="font-semibold text-gray-800">
                  {item.department} ({getDeptName(item.department)})
                  {formatPdLocationLabel(item.equipment) ? ` · ${formatPdLocationLabel(item.equipment)}` : ''}
                </span>
                {item.isCrossDepartment && (
                  <span className="ml-1.5 inline-block px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 border border-amber-300 text-[10px] font-bold">
                    ตรวจแทนข้ามแผนก{item.inspectorDepartment ? ` (ผู้ตรวจ: ${item.inspectorDepartment})` : ''}
                  </span>
                )}
              </div>
              <div><span className="text-gray-500">3. พื้นที่รับผิดชอบ:</span> <span className="font-semibold text-gray-800">{area}</span></div>
              <div>
                <span className="text-gray-500">4. ประเภทอุปกรณ์:</span>{' '}
                <span className="font-semibold text-gray-800">{equipType}</span>
                {(item.inspectionFrequency === 'daily' || isDailyEquipment({ type: equipType })) && (
                  <span className="ml-1.5 inline-block px-2 py-0.5 rounded-full bg-sky-100 text-sky-800 text-[10px] font-bold">
                    รายวัน{item.inspectionDate ? ` (${item.inspectionDate})` : ''}
                  </span>
                )}
              </div>
              <div className="sm:col-span-2">
                <span className="text-gray-500">5. รหัสอุปกรณ์:</span>
                <span className="font-mono font-bold text-blue-700 ml-1.5">{assetId}</span>
                <span className="text-gray-700 ml-1">({equipName})</span>
                {item.equipment?.assetId && item.equipment.assetId !== assetId && (
                  <span className="ml-2 inline-block px-2 py-0.5 rounded-md bg-amber-100 text-amber-800 text-[11px] font-semibold">
                    ปัจจุบันย้ายเป็น: {item.equipment.assetId} ({item.equipment.department})
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Result Banner */}
          <div className={`p-3.5 rounded-2xl text-center font-bold text-sm ${
            item.overallResult === 'pass'
              ? 'bg-green-100 text-green-800 border border-green-200'
              : 'bg-red-100 text-red-800 border border-red-200'
          }`}>
            {item.overallResult === 'pass' ? '✅ ผลการตรวจ: ผ่านเกณฑ์ความปลอดภัย' : '❌ ผลการตรวจ: ไม่ผ่านเกณฑ์'}
          </div>

          {/* Checklist results */}
          <div>
            <h3 className="font-bold text-gray-800 text-sm mb-2.5">รายการตรวจสอบ ({item.checklist?.length || 0} ข้อ):</h3>
            <div className="space-y-1.5">
              {item.checklist?.map((c, i) => (
                <div
                  key={i}
                  className={`flex items-center justify-between p-2.5 rounded-xl text-xs sm:text-sm border ${
                    c.status === 'pass'
                      ? 'bg-green-50/60 border-green-100 text-green-900'
                      : c.status === 'fail'
                      ? 'bg-red-50 border-red-200 text-red-900'
                      : 'bg-gray-50 border-gray-100 text-gray-600'
                  }`}
                >
                  <span className="font-medium pr-2">{c.item}</span>
                  <span className={`font-bold px-2 py-0.5 rounded-lg text-xs flex-shrink-0 ${
                    c.status === 'pass' ? 'bg-green-600 text-white' : c.status === 'fail' ? 'bg-red-600 text-white' : 'bg-gray-300 text-gray-700'
                  }`}>
                    {c.status === 'pass' ? 'ผ่าน' : c.status === 'fail' ? 'ไม่ผ่าน' : 'N/A'}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Defect if any */}
          {item.hasDefect && (
            <div className="bg-red-50 p-4 rounded-2xl border border-red-200 space-y-1.5">
              <div className="font-bold text-red-800 text-sm flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-red-600" /> ข้อบกพร่องที่พบ
              </div>
              <p className="text-xs sm:text-sm text-red-700">{item.defectDescription || 'ไม่ระบุรายละเอียด'}</p>
              <div className="text-xs text-gray-500 pt-1">
                สถานะการซ่อม: <span className="font-semibold">{item.repairStatus === 'repaired' ? 'ซ่อมแซมแล้ว' : 'รอการซ่อมแซม'}</span>
              </div>
            </div>
          )}

          {/* Photos */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-gray-800 text-sm flex items-center gap-1.5">
                <Image className="w-4 h-4 text-blue-600" /> รูปภาพเปรียบเทียบอุปกรณ์และผลตรวจ
              </h3>
            </div>

            <InspectionPhotoPair
              equipmentPhotos={item.equipment?.photos || []}
              latestInspectionPhotos={
                Array.isArray(latestInspectPhotos) && latestInspectPhotos.length > 0
                  ? latestInspectPhotos
                  : ((item.photosAfter?.length > 0 ? item.photosAfter : item.photosBefore) || [])
              }
              onPreview={(photos, label) => onPreviewPhoto?.(photos, `${equipName} (${label})`)}
            />

            {/* After Photos (Primary Gallery) */}
            {item.photosAfter?.length > 0 ? (
              <div className="space-y-1.5 pt-1">
                <div className="text-xs font-semibold text-gray-700">📷 ภาพถ่ายการตรวจทั้งหมด ({item.photosAfter.length} ภาพ):</div>
                <div className="grid grid-cols-3 gap-2">
                  {item.photosAfter.map((src, i) => {
                    const resolved = resolveAssetUrl(src)
                    return (
                      <a key={i} href={resolved} target="_blank" rel="noreferrer" className="block rounded-xl overflow-hidden border border-gray-200 hover:opacity-90 shadow-xs">
                        <img src={resolved} alt="after" className="w-full h-24 object-cover" />
                      </a>
                    )
                  })}
                </div>
              </div>
            ) : (!item.photosBefore || item.photosBefore.length === 0) ? (
              <div className="text-xs text-gray-400 italic">ยังไม่มีภาพถ่ายจากการตรวจในรายการนี้</div>
            ) : null}

            {/* Before Photos (if legacy records have them) */}
            {item.photosBefore?.length > 0 && (
              <div className="space-y-1.5">
                <div className="text-xs font-semibold text-gray-500">📷 ภาพก่อนการตรวจ (ประวัติเดิม):</div>
                <div className="grid grid-cols-3 gap-2">
                  {item.photosBefore.map((src, i) => {
                    const resolved = resolveAssetUrl(src)
                    return (
                      <a key={i} href={resolved} target="_blank" rel="noreferrer" className="block rounded-xl overflow-hidden border border-gray-200 hover:opacity-90">
                        <img src={resolved} alt="before" className="w-full h-24 object-cover" />
                      </a>
                    )
                  })}
                </div>
              </div>
            )}
          </div>

          <InspectionEditHistoryBox editHistory={editHistory} />
        </div>
      </div>
    </div>
  )
}

export default function InspectionListPage() {
  const { user } = useAuth()
  const { departments, getDeptName } = useDepartments()
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const isAdmin = user?.role === 'admin'
  const isDeptScopedRep = Boolean(user?.role === 'representative' && user?.department)

  const [activeTab, setActiveTab] = useState(() => {
    const t = searchParams.get('tab')
    if (t === 'daily' || t === 'history') return t
    return 'list'
  })
  const [items, setItems] = useState([])
  const [dailySummary, setDailySummary] = useState(null)
  const [loadingDaily, setLoadingDaily] = useState(false)
  const [equipmentList, setEquipmentList] = useState([])
  const [loading, setLoading] = useState(true)
  const [month, setMonth] = useState(getCurrentMonth())
  const [deptFilter, setDeptFilter] = useState('')
  const [pdSubFilter, setPdSubFilter] = useState('')
  const [pdZoneFilter, setPdZoneFilter] = useState('')
  const [freqFilter, setFreqFilter] = useState('')
  const [resultFilter, setResultFilter] = useState('')
  const [search, setSearch] = useState('')
  const [selected, setSelected] = useState(null)
  const [editingItem, setEditingItem] = useState(null)
  const [pickerStatusFilter, setPickerStatusFilter] = useState('all')
  const [allowCrossDeptPicker, setAllowCrossDeptPicker] = useState(false)
  const [currentMonthInsps, setCurrentMonthInsps] = useState([])
  const [dailyTypeNames, setDailyTypeNames] = useState(['เครนและรอก'])
  const [reinspectTarget, setReinspectTarget] = useState(null)
  const [crossDeptTarget, setCrossDeptTarget] = useState(null)
  const [photoViewer, setPhotoViewer] = useState(null) // { equipment, initialIndex }

  const handleTabChange = (tab) => {
    setActiveTab(tab)
    if (tab === 'daily' || tab === 'history') {
      setSearchParams({ tab })
    } else {
      setSearchParams({})
    }
  }

  const load = async () => {
    setLoading(true)
    try {
      const params = new URLSearchParams({ month })
      if (deptFilter) params.set('department', deptFilter)
      if (resultFilter) params.set('result', resultFilter)
      if (freqFilter) params.set('frequency', freqFilter)
      if (pdSubFilter) params.set('subDepartment', pdSubFilter)
      if (pdZoneFilter) params.set('workZone', pdZoneFilter)
      if (isDeptScopedRep && allowCrossDeptPicker) params.set('forInspection', '1')
      const res = await api.get(`/inspections?${params}`)
      setItems(res.data.data || [])
    } finally {
      setLoading(false)
    }
  }

  const loadDailySummary = async () => {
    setLoadingDaily(true)
    try {
      const params = new URLSearchParams({ month })
      if (deptFilter) params.set('department', deptFilter)
      if (pdSubFilter) params.set('subDepartment', pdSubFilter)
      if (isDeptScopedRep && allowCrossDeptPicker) params.set('forInspection', '1')
      const res = await api.get(`/inspections/daily-monthly-summary?${params}`)
      setDailySummary(res.data)
    } catch {
      setDailySummary(null)
    } finally {
      setLoadingDaily(false)
    }
  }

  const loadEquipment = async () => {
    try {
      const eqParams = {}
      const inspParams = { month }
      if (isDeptScopedRep && allowCrossDeptPicker) {
        eqParams.forInspection = '1'
        inspParams.forInspection = '1'
      }
      const [eqRes, inspRes, typesRes] = await Promise.all([
        api.get('/equipment', { params: eqParams }),
        api.get('/inspections', { params: inspParams }),
        api.get('/equipment-types').catch(() => null)
      ])
      setEquipmentList(eqRes.data.data || [])
      setCurrentMonthInsps(inspRes.data.data || [])
      const typesData = typesRes?.data?.data
      if (Array.isArray(typesData) && typesData.length > 0) {
        setDailyTypeNames(typesData.filter(t => t.frequency === 'daily').map(t => t.name))
      }
    } catch {}
  }

  useEffect(() => {
    load()
    loadEquipment()
  }, [month, deptFilter, resultFilter, freqFilter, pdSubFilter, pdZoneFilter, allowCrossDeptPicker])

  useEffect(() => {
    if (activeTab === 'daily') {
      loadDailySummary()
    }
  }, [activeTab, month, deptFilter, pdSubFilter, allowCrossDeptPicker])

  const filtered = items.filter(i => {
    const asset = i.equipmentAssetId || i.equipment?.assetId || ''
    const currentAsset = i.equipment?.assetId || ''
    const currentDept = i.equipment?.department || ''
    const subDept = i.equipment?.subDepartment || ''
    const zone = i.equipment?.workZone || ''
    const name = i.equipmentName || i.equipment?.name || ''
    const inspector = i.inspectorName || ''
    const area = i.responsibleArea || ''
    const type = i.equipmentCategory || i.equipment?.type || ''
    const text = `${asset} ${currentAsset} ${i.department || ''} ${currentDept} ${subDept} ${zone} ${name} ${inspector} ${area} ${type}`.toLowerCase()
    return text.includes(search.toLowerCase())
  })

  const currentMonthMap = buildMonthlyInspectionMap(currentMonthInsps)

  // Latest inspection photo map per equipment (prioritizing newest photosAfter, fallback legacy photosBefore)
  const latestPhotoByEquip = new Map()
  const sortedPhotoCandidates = [...items, ...currentMonthInsps].sort(
    (a, b) => getInspectionActivityMs(b) - getInspectionActivityMs(a)
  )
  for (const log of sortedPhotoCandidates) {
    const eqId = getInspectionEquipId(log)
    if (!eqId || latestPhotoByEquip.has(eqId)) continue
    const afterPhotos = Array.isArray(log.photosAfter) ? log.photosAfter.filter(Boolean) : []
    const beforePhotos = Array.isArray(log.photosBefore) ? log.photosBefore.filter(Boolean) : []
    const photos = afterPhotos.length > 0 ? afterPhotos : beforePhotos
    if (photos.length > 0) {
      latestPhotoByEquip.set(eqId, photos)
    }
  }
  const getLatestInspectPhotosForItem = (item) => {
    const eqId = getInspectionEquipId(item)
    const fromEquipMap = eqId ? latestPhotoByEquip.get(eqId) : null
    if (fromEquipMap && fromEquipMap.length > 0) return fromEquipMap
    const rowAfter = Array.isArray(item?.photosAfter) ? item.photosAfter.filter(Boolean) : []
    if (rowAfter.length > 0) return rowAfter
    const rowBefore = Array.isArray(item?.photosBefore) ? item.photosBefore.filter(Boolean) : []
    return rowBefore
  }

  const pickerTodayDate = getBangkokTodayDate()
  const isCurrentMonthSelected = month === getCurrentMonth()
  const getEquipStatusInfo = (eq) => {
    const eqId = String(eq?._id || eq?.id || '')
    const entry = currentMonthMap.get(eqId) || null
    const latestInsp = entry?.latest || null
    const latestEdit = entry?.latestEdit || null
    const isDaily = isDailyEquipment(eq, dailyTypeNames)
    const checkedInPeriod = entry
      ? (isDaily
          ? (isCurrentMonthSelected ? entry.datesSet.has(pickerTodayDate) : entry.count > 0)
          : Boolean(latestInsp))
      : false
    const isSuspended = Boolean(eq?.isSuspended)
    const isDefect = Boolean(checkedInPeriod && latestInsp?.overallResult === 'fail')
    const isRepaired = Boolean(latestInsp?.repairStatus === 'repaired')
    const isPassed = Boolean(checkedInPeriod && latestInsp?.overallResult !== 'fail')
    const isCrossDept = isCrossDeptEquipment(user, eq)
    return {
      eqId,
      entry,
      latestInsp,
      latestEdit,
      isDaily,
      isSuspended,
      checkedInPeriod,
      isDefect,
      isRepaired,
      isPassed,
      isCrossDept
    }
  }

  const isEquipCheckedForCurrentPeriod = (eq) => getEquipStatusInfo(eq).checkedInPeriod

  // Equipment scoped by department, sub-unit, and frequency (used for KPI cards & segmented counts)
  const baseSelectableEquip = equipmentList.filter(eq => {
    if (isDeptScopedRep && !allowCrossDeptPicker && eq.department !== user.department) {
      return false
    }
    if (deptFilter && eq.department !== deptFilter) {
      return false
    }
    if (pdSubFilter && eq.subDepartment !== pdSubFilter) {
      return false
    }
    if (pdZoneFilter && eq.workZone !== pdZoneFilter) {
      return false
    }
    if (freqFilter === 'daily' && !isDailyEquipment(eq, dailyTypeNames)) {
      return false
    }
    if (freqFilter === 'monthly' && isDailyEquipment(eq, dailyTypeNames)) {
      return false
    }
    return true
  })

  const totalEquipCount = baseSelectableEquip.length
  const dailyEquipCount = baseSelectableEquip.filter(eq => isDailyEquipment(eq, dailyTypeNames)).length
  const pickerInspectedCount = baseSelectableEquip.filter(eq => {
    const s = getEquipStatusInfo(eq)
    return !s.isSuspended && s.isPassed
  }).length
  const pickerPendingCount = baseSelectableEquip.filter(eq => {
    const s = getEquipStatusInfo(eq)
    return !s.isSuspended && !s.checkedInPeriod
  }).length
  const pickerDefectCount = baseSelectableEquip.filter(eq => {
    const s = getEquipStatusInfo(eq)
    return !s.isSuspended && s.isDefect
  }).length
  const pickerRepairedCount = baseSelectableEquip.filter(eq => {
    const s = getEquipStatusInfo(eq)
    return !s.isSuspended && s.isRepaired
  }).length
  const pickerSuspendedCount = baseSelectableEquip.filter(eq => Boolean(eq.isSuspended)).length

  const searchQueryLower = search.trim().toLowerCase()
  const selectableEquip = baseSelectableEquip
    .filter(eq => {
      const s = getEquipStatusInfo(eq)
      if (pickerStatusFilter === 'pending' && (s.isSuspended || s.checkedInPeriod)) return false
      if (pickerStatusFilter === 'inspected' && (s.isSuspended || !s.isPassed)) return false
      if (pickerStatusFilter === 'defect' && (s.isSuspended || !s.isDefect)) return false
      if (pickerStatusFilter === 'repaired' && (s.isSuspended || !s.isRepaired)) return false
      if (pickerStatusFilter === 'suspended' && !s.isSuspended) return false

      if (!searchQueryLower) return true
      return [
        eq.assetId,
        eq.name,
        eq.type,
        eq.department,
        getDeptName(eq.department),
        eq.subDepartment,
        eq.workZone,
        eq.location,
        eq.responsibleArea,
        eq.serialNumber,
        eq.responsiblePerson,
        eq.responsiblePosition,
        s.latestInsp?.inspectorName
      ].some(v => String(v || '').toLowerCase().includes(searchQueryLower))
    })
    .sort((a, b) => {
      if (Boolean(a.isSuspended) !== Boolean(b.isSuspended)) {
        return a.isSuspended ? 1 : -1
      }
      return String(a.assetId || '').localeCompare(String(b.assetId || ''), undefined, { numeric: true })
    })

  const handleInspectEquipment = (eq) => {
    if (!eq || eq.isSuspended) return
    const status = getEquipStatusInfo(eq)
    if (status.isCrossDept) {
      setCrossDeptTarget({
        equipment: eq,
        latestInspection: status.checkedInPeriod ? status.latestInsp : null,
        alreadyChecked: status.checkedInPeriod
      })
      return
    }
    if (status.checkedInPeriod) {
      setReinspectTarget({ equipment: eq, latestInspection: status.latestInsp })
      return
    }
    navigate(`/inspection/new/${status.eqId}`)
  }

  const hasDeptFilterDropdown = user?.role !== 'representative' || !user?.department || allowCrossDeptPicker
  const hasPdSubFilters = deptFilter === 'PD' || (!allowCrossDeptPicker && user?.department === 'PD')
  const hasQaqcSubFilters = deptFilter === 'QAQC' || (!allowCrossDeptPicker && user?.department === 'QAQC')
  const filterControlCls =
    'w-full h-10 px-3 rounded-xl border border-slate-200 bg-white text-xs sm:text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent'

  const filterPillOptions = [
    { key: 'all', label: `ทั้งหมด (${totalEquipCount})`, icon: null },
    { key: 'pending', label: `ยังไม่ตรวจ (${pickerPendingCount})`, icon: Clock },
    { key: 'inspected', label: `ตรวจแล้ว (${pickerInspectedCount})`, icon: CheckCircle },
    { key: 'defect', label: `พบปัญหา (${pickerDefectCount})`, icon: AlertTriangle },
    { key: 'suspended', label: `งดใช้งาน (${pickerSuspendedCount})`, icon: PowerOff }
  ]

  return (
    <div className="space-y-4 max-w-6xl mx-auto pb-16">
      {/* Top Horizontal Underline Tabs */}
      <div className="border-b border-slate-200 bg-white/95 rounded-t-2xl px-3 sm:px-4">
        <div className="flex items-center gap-5 sm:gap-7 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          <button
            type="button"
            onClick={() => handleTabChange('list')}
            className={`relative py-3.5 px-0.5 text-sm font-bold whitespace-nowrap flex items-center gap-2 transition-colors border-b-2 -mb-px ${
              activeTab === 'list'
                ? 'border-blue-600 text-slate-900'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <span>1. ตรวจเช็คอุปกรณ์</span>
            <span
              className={`text-[11px] font-extrabold px-2 py-0.5 rounded-full ${
                activeTab === 'list' ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-600'
              }`}
            >
              {totalEquipCount}
            </span>
          </button>

          <button
            type="button"
            onClick={() => handleTabChange('daily')}
            className={`relative py-3.5 px-0.5 text-sm font-bold whitespace-nowrap flex items-center gap-2 transition-colors border-b-2 -mb-px ${
              activeTab === 'daily'
                ? 'border-blue-600 text-slate-900'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <span>2. เครนและรอก รายวัน</span>
            <span
              className={`text-[11px] font-extrabold px-2 py-0.5 rounded-full ${
                activeTab === 'daily' ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-600'
              }`}
            >
              {dailyEquipCount}
            </span>
          </button>

          <button
            type="button"
            onClick={() => handleTabChange('history')}
            className={`relative py-3.5 px-0.5 text-sm font-bold whitespace-nowrap flex items-center gap-2 transition-colors border-b-2 -mb-px ${
              activeTab === 'history'
                ? 'border-blue-600 text-slate-900'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <span>3. ประวัติการตรวจเช็ค</span>
            <span
              className={`text-[11px] font-extrabold px-2 py-0.5 rounded-full ${
                activeTab === 'history' ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-600'
              }`}
            >
              {filtered.length}
            </span>
          </button>
        </div>
      </div>

      {/* KPI Summary Cards (Equipment Check View) */}
      {activeTab === 'list' && (
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 sm:gap-3">
          <button
            type="button"
            onClick={() => setPickerStatusFilter('all')}
            className={`text-left rounded-2xl p-3.5 sm:p-4 transition-all shadow-sm bg-slate-900 text-white border border-slate-900 flex flex-col justify-between min-h-[84px] ${
              pickerStatusFilter === 'all' ? 'ring-2 ring-blue-500/40' : 'opacity-95 hover:opacity-100'
            }`}
          >
            <span className="text-xs font-medium text-slate-300 truncate block">
              ทั้งหมด ({deptFilter || (isDeptScopedRep && !allowCrossDeptPicker ? user?.department : 'ทุกแผนก')})
            </span>
            <span className="text-2xl sm:text-3xl font-extrabold tracking-tight mt-1.5">{totalEquipCount}</span>
          </button>

          <button
            type="button"
            onClick={() => setPickerStatusFilter(prev => (prev === 'inspected' ? 'all' : 'inspected'))}
            className={`text-left rounded-2xl p-3.5 sm:p-4 transition-all bg-white border flex flex-col justify-between min-h-[84px] ${
              pickerStatusFilter === 'inspected'
                ? 'border-blue-500 ring-2 ring-blue-500/20 bg-blue-50/30 shadow-xs'
                : 'border-slate-200/90 hover:border-blue-300'
            }`}
          >
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500">
              <CheckCircle className="w-3.5 h-3.5 text-emerald-600 flex-shrink-0" />
              <span>ตรวจแล้ว</span>
            </span>
            <span className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight mt-1.5">{pickerInspectedCount}</span>
          </button>

          <button
            type="button"
            onClick={() => setPickerStatusFilter(prev => (prev === 'pending' ? 'all' : 'pending'))}
            className={`text-left rounded-2xl p-3.5 sm:p-4 transition-all bg-white border flex flex-col justify-between min-h-[84px] ${
              pickerStatusFilter === 'pending'
                ? 'border-blue-500 ring-2 ring-blue-500/20 bg-blue-50/30 shadow-xs'
                : 'border-slate-200/90 hover:border-blue-300'
            }`}
          >
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500">
              <Clock className="w-3.5 h-3.5 text-amber-500 flex-shrink-0" />
              <span>ยังไม่ตรวจ</span>
            </span>
            <span className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight mt-1.5">{pickerPendingCount}</span>
          </button>

          <button
            type="button"
            onClick={() => setPickerStatusFilter(prev => (prev === 'defect' ? 'all' : 'defect'))}
            className={`text-left rounded-2xl p-3.5 sm:p-4 transition-all bg-white border flex flex-col justify-between min-h-[84px] ${
              pickerStatusFilter === 'defect'
                ? 'border-blue-500 ring-2 ring-blue-500/20 bg-blue-50/30 shadow-xs'
                : 'border-slate-200/90 hover:border-blue-300'
            }`}
          >
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500">
              <AlertTriangle className="w-3.5 h-3.5 text-rose-500 flex-shrink-0" />
              <span>พบปัญหา</span>
            </span>
            <span className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight mt-1.5">{pickerDefectCount}</span>
          </button>

          <button
            type="button"
            onClick={() => setPickerStatusFilter(prev => (prev === 'repaired' ? 'all' : 'repaired'))}
            className={`col-span-2 sm:col-span-1 text-left rounded-2xl p-3.5 sm:p-4 transition-all bg-white border flex flex-col justify-between min-h-[84px] ${
              pickerStatusFilter === 'repaired'
                ? 'border-blue-500 ring-2 ring-blue-500/20 bg-blue-50/30 shadow-xs'
                : 'border-slate-200/90 hover:border-blue-300'
            }`}
          >
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500">
              <Wrench className="w-3.5 h-3.5 text-blue-600 flex-shrink-0" />
              <span>แก้ไขแล้ว</span>
            </span>
            <span className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight mt-1.5">{pickerRepairedCount}</span>
          </button>
        </div>
      )}

      {/* Search & Compact Filters */}
      <div className="space-y-2.5">
        <div className="relative">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none" />
          <input
            className="w-full h-11 pl-10 pr-9 rounded-2xl border border-slate-200 bg-white text-sm text-slate-800 placeholder:text-slate-400 shadow-xs focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
            placeholder="ค้นหารหัส, ชื่ออุปกรณ์, สถานที่, ผู้รับผิดชอบ..."
            value={search}
            onChange={e => setSearch(e.target.value)}
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch('')}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-1"
              title="ล้างคำค้นหา"
            >
              <XCircle className="w-4 h-4" />
            </button>
          )}
        </div>

        <div className="grid grid-cols-2 sm:flex sm:flex-wrap sm:items-center gap-2">
          <div className="col-span-1 sm:w-44">
            <input
              type="month"
              value={month}
              onChange={e => setMonth(e.target.value)}
              className={`${filterControlCls} appearance-none`}
            />
          </div>

          {hasDeptFilterDropdown && (
            <div className="col-span-1 sm:w-48">
              <select
                className={filterControlCls}
                value={deptFilter}
                onChange={e => {
                  const next = e.target.value
                  setDeptFilter(next)
                  setPdSubFilter('')
                  setPdZoneFilter('')
                }}
              >
                <option value="">ทุกแผนก ({departments.length} แผนก)</option>
                {departments.map(d => (
                  <option key={d.code} value={d.code}>{d.code} — {d.name}</option>
                ))}
              </select>
            </div>
          )}

          {isDeptScopedRep && (
            <div className={hasDeptFilterDropdown ? 'col-span-2 sm:w-auto' : 'col-span-1 sm:w-auto'}>
              <button
                type="button"
                onClick={() => {
                  setAllowCrossDeptPicker(v => !v)
                  setDeptFilter('')
                  setPdSubFilter('')
                  setPdZoneFilter('')
                }}
                className={`w-full h-10 px-3.5 rounded-xl text-xs font-bold border transition-all flex items-center justify-center gap-1.5 whitespace-nowrap ${
                  allowCrossDeptPicker
                    ? 'bg-amber-100 text-amber-900 border-amber-300 shadow-xs'
                    : 'bg-white text-slate-700 border-slate-200 hover:bg-amber-50 hover:text-amber-800'
                }`}
              >
                <ShieldAlert className="w-3.5 h-3.5 text-amber-600 flex-shrink-0" />
                <span className="truncate">{allowCrossDeptPicker ? 'ตรวจข้ามแผนก (เปิดอยู่)' : 'ตรวจแทนแผนกอื่น'}</span>
              </button>
            </div>
          )}

          {hasPdSubFilters && (
            <>
              <div className="col-span-1 sm:w-44">
                <select
                  className={`${filterControlCls} bg-indigo-50/50 border-indigo-200`}
                  value={pdSubFilter}
                  onChange={e => setPdSubFilter(e.target.value)}
                >
                  <option value="">PD1 & PD2 (ทั้งหมด)</option>
                  {PD_SUB_DEPARTMENTS.map(sub => (
                    <option key={sub} value={sub}>{sub} — ฝ่ายผลิต {sub.replace('PD', '')}</option>
                  ))}
                </select>
              </div>

              {activeTab !== 'daily' && (
                <div className="col-span-1 sm:w-44">
                  <select
                    className={`${filterControlCls} bg-indigo-50/50 border-indigo-200`}
                    value={pdZoneFilter}
                    onChange={e => setPdZoneFilter(e.target.value)}
                  >
                    <option value="">ทุกฝั่ง (Mixing / Packing)</option>
                    {PD_WORK_ZONES.map(z => (
                      <option key={z} value={z}>ฝั่ง {z}</option>
                    ))}
                  </select>
                </div>
              )}
            </>
          )}

          {hasQaqcSubFilters && (
            <>
              <div className="col-span-1 sm:w-44">
                <select
                  className={`${filterControlCls} bg-pink-50/60 border-pink-200`}
                  value={pdSubFilter}
                  onChange={e => {
                    const nextSub = e.target.value
                    setPdSubFilter(nextSub)
                    if (nextSub !== 'QC') setPdZoneFilter('')
                  }}
                >
                  <option value="">QA & QC (ทั้งหมด)</option>
                  {QAQC_SUB_DEPARTMENTS.map(sub => (
                    <option key={sub} value={sub}>
                      {sub === 'QA' ? 'QA — ประกันคุณภาพ (ไม่แยก)' : 'QC — ควบคุมคุณภาพ'}
                    </option>
                  ))}
                </select>
              </div>

              {activeTab !== 'daily' && pdSubFilter !== 'QA' && (
                <div className="col-span-1 sm:w-44">
                  <select
                    className={`${filterControlCls} bg-pink-50/60 border-pink-200`}
                    value={pdZoneFilter}
                    onChange={e => setPdZoneFilter(e.target.value)}
                  >
                    <option value="">ทุกกลุ่ม QC (QC1 / QC2)</option>
                    {QC_WORK_ZONES.map(z => (
                      <option key={z} value={z}>{z}</option>
                    ))}
                  </select>
                </div>
              )}
            </>
          )}

          {activeTab === 'history' && (
            <>
              <div className="col-span-1 sm:w-36">
                <select
                  className={filterControlCls}
                  value={resultFilter}
                  onChange={e => setResultFilter(e.target.value)}
                >
                  <option value="">ผลตรวจทั้งหมด</option>
                  <option value="pass">ผ่าน (Pass)</option>
                  <option value="fail">ไม่ผ่าน (Fail)</option>
                </select>
              </div>

              <div className="col-span-1 sm:w-48">
                <select
                  className={filterControlCls}
                  value={freqFilter}
                  onChange={e => setFreqFilter(e.target.value)}
                >
                  <option value="">ทุกรอบตรวจ (รายเดือน/รายวัน)</option>
                  <option value="monthly">ตรวจรายเดือน</option>
                  <option value="daily">ตรวจรายวัน (เครนและรอก)</option>
                </select>
              </div>
            </>
          )}
        </div>

        {/* Segmented Status Pill Filter Strip */}
        {activeTab === 'list' && (
          <div className="bg-slate-100/95 border border-slate-200/80 p-1 rounded-2xl flex items-center gap-1 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {filterPillOptions.map(({ key, label, icon: Icon }) => {
              const active = pickerStatusFilter === key
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => setPickerStatusFilter(key)}
                  className={`px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap flex items-center gap-1.5 transition-all flex-shrink-0 ${
                    active
                      ? (key === 'all' ? 'bg-white text-slate-900 shadow-xs' : 'bg-slate-900 text-white shadow-xs')
                      : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
                  }`}
                >
                  {Icon && <Icon className="w-3.5 h-3.5 flex-shrink-0" />}
                  <span>{label}</span>
                </button>
              )
            })}
            {pickerStatusFilter === 'repaired' && (
              <button
                type="button"
                onClick={() => setPickerStatusFilter('all')}
                className="px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap flex items-center gap-1.5 bg-slate-900 text-white shadow-xs flex-shrink-0"
              >
                <Wrench className="w-3.5 h-3.5 flex-shrink-0" />
                <span>แก้ไขแล้ว ({pickerRepairedCount})</span>
              </button>
            )}
          </div>
        )}
      </div>

      {/* Main Content: Daily-to-Monthly Crane Summary OR Equipment Inspection Cards OR Audit History */}
      {activeTab === 'daily' ? (
        <div className="space-y-4">
          {loadingDaily ? (
            <div className="flex flex-col items-center justify-center py-16 bg-white rounded-3xl border border-gray-200">
              <div className="animate-spin rounded-full h-9 w-9 border-b-2 border-sky-600 mb-3" />
              <p className="text-gray-400 text-xs">กำลังสรุปผลตรวจรายวัน → รายเดือน (เครนและรอก)...</p>
            </div>
          ) : !dailySummary || dailySummary.items?.length === 0 ? (
            <div className="bg-white rounded-3xl p-12 text-center border border-gray-200 shadow-sm space-y-2">
              <Calendar className="w-12 h-12 text-sky-300 mx-auto" />
              <h3 className="font-bold text-gray-800 text-base">ยังไม่มีรายการ "เครนและรอก" ในขอบเขตที่เลือก</h3>
              <p className="text-xs text-gray-500">
                เพิ่มอุปกรณ์ประเภท "เครนและรอก" ในหน้าทะเบียนอุปกรณ์ (ระบุ PD1 / PD2 ฝั่ง Mixing) เพื่อเริ่มตรวจรายวันและสรุปรายเดือน
              </p>
            </div>
          ) : (
            <>
              {/* Daily->Monthly KPI Strip */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                <div className="bg-white p-4 rounded-2xl border border-gray-200 shadow-xs">
                  <div className="text-gray-500">เครนและรอก (ใช้งานปกติ)</div>
                  <div className="text-xl font-extrabold text-gray-900 mt-1">{dailySummary.summary?.totalEquipment || 0} ตัว</div>
                </div>
                <div className="bg-white p-4 rounded-2xl border border-gray-200 shadow-xs">
                  <div className="text-gray-500">สรุปเดือนนี้: ตรวจแล้ว</div>
                  <div className="text-xl font-extrabold text-sky-700 mt-1">
                    {dailySummary.summary?.inspected || 0} / {dailySummary.summary?.totalEquipment || 0} ตัว
                  </div>
                </div>
                <div className="bg-white p-4 rounded-2xl border border-emerald-200 shadow-xs">
                  <div className="text-gray-500">สรุปเดือนนี้: ผ่านเกณฑ์</div>
                  <div className="text-xl font-extrabold text-emerald-700 mt-1">{dailySummary.summary?.passed || 0} ตัว</div>
                </div>
                <div className="bg-white p-4 rounded-2xl border border-red-200 shadow-xs">
                  <div className="text-gray-500">พบข้อบกพร่องรอซ่อม</div>
                  <div className="text-xl font-extrabold text-red-600 mt-1">{dailySummary.summary?.failed || 0} ตัว</div>
                </div>
              </div>

              {/* Group cranes by PD1 (Mixing), PD2 (Mixing), Others */}
              {[
                { key: 'PD1', title: 'PD1 — เครนและรอก (ฝั่ง Mixing)', filterFn: r => r.department === 'PD' && r.subDepartment === 'PD1' },
                { key: 'PD2', title: 'PD2 — เครนและรอก (ฝั่ง Mixing)', filterFn: r => r.department === 'PD' && r.subDepartment === 'PD2' },
                { key: 'OTHER', title: 'เครนและรอกอื่น ๆ (ยังไม่ระบุ PD1/PD2 หรือต่างแผนก)', filterFn: r => !(r.department === 'PD' && (r.subDepartment === 'PD1' || r.subDepartment === 'PD2')) }
              ].map(section => {
                const sectionRows = dailySummary.items.filter(section.filterFn)
                if (sectionRows.length === 0) return null
                const todayStr = getBangkokTodayDate()
                const dayNumbers = Array.from({ length: dailySummary.daysInMonth || 31 }, (_, idx) => idx + 1)

                return (
                  <div key={section.key} className="bg-white rounded-3xl border border-sky-200/80 shadow-sm p-4 sm:p-5 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-gray-100">
                      <h2 className="font-bold text-gray-900 text-sm sm:text-base flex items-center gap-2">
                        <Layers className="w-4 h-4 text-sky-600" />
                        {section.title}
                        <span className="text-xs font-bold bg-sky-100 text-sky-800 px-2 py-0.5 rounded-full">
                          {sectionRows.length} ตัว
                        </span>
                      </h2>
                      <span className="text-[11px] text-gray-500">
                        ประจำเดือน {formatMonth(month)} · แตะวันที่เพื่อบันทึกผลตรวจรายวัน
                      </span>
                    </div>

                    <div className="space-y-3">
                      {sectionRows.map(row => {
                        const statusPill = row.isSuspended
                          ? { label: '⏸ งดใช้งานชั่วคราว', cls: 'bg-amber-100 text-amber-800 border-amber-300' }
                          : row.monthlyStatus === 'pass'
                          ? { label: '✓ สรุปเดือน: ผ่านเกณฑ์', cls: 'bg-emerald-100 text-emerald-800 border-emerald-300' }
                          : row.monthlyStatus === 'fail'
                          ? { label: '✗ สรุปเดือน: พบจุดชำรุดรอซ่อม', cls: 'bg-red-100 text-red-800 border-red-300' }
                          : { label: '⏳ ยังไม่ตรวจในเดือนนี้', cls: 'bg-gray-100 text-gray-700 border-gray-200' }

                        return (
                          <div key={row.equipmentId} className="p-3.5 sm:p-4 rounded-2xl border border-gray-200/90 bg-slate-50/50 space-y-3">
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                              <div>
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="font-mono font-extrabold text-blue-700 text-xs bg-blue-50 px-2.5 py-0.5 rounded-lg border border-blue-200">
                                    {row.assetId}
                                  </span>
                                  <span className="font-bold text-sm text-gray-900">{row.name}</span>
                                  <span className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full border ${statusPill.cls}`}>
                                    {statusPill.label}
                                  </span>
                                </div>
                                <div className="text-xs text-gray-500 mt-1 flex flex-wrap gap-x-3 gap-y-0.5">
                                  <span>โซน: <strong className="text-gray-700">{row.workZone || row.location || 'Mixing'}</strong></span>
                                  <span>ผู้ดูแล: <strong className="text-gray-700">{row.responsiblePerson || '-'}</strong></span>
                                  <span>ตรวจแล้ว: <strong className="text-sky-700">{row.daysInspected} วัน</strong></span>
                                  <span className="text-emerald-700 font-semibold">ผ่าน {row.dailyPassCount} วัน</span>
                                  {row.dailyFailCount > 0 && (
                                    <span className="text-red-600 font-bold">ไม่ผ่าน {row.dailyFailCount} วัน</span>
                                  )}
                                </div>
                              </div>

                              <button
                                type="button"
                                disabled={row.isSuspended}
                                onClick={() => {
                                  if (row.isSuspended) return
                                  const rowEquip = {
                                    _id: row.equipmentId,
                                    id: row.equipmentId,
                                    assetId: row.assetId,
                                    name: row.name,
                                    department: row.department
                                  }
                                  if (isCrossDeptEquipment(user, rowEquip)) {
                                    setCrossDeptTarget({
                                      equipment: rowEquip,
                                      alreadyChecked: false,
                                      dateKey: todayStr
                                    })
                                    return
                                  }
                                  navigate(`/inspection/new/${row.equipmentId}?date=${todayStr}`)
                                }}
                                className={`text-xs font-bold py-2 px-3.5 rounded-xl whitespace-nowrap flex items-center gap-1.5 self-start sm:self-auto ${
                                  row.isSuspended
                                    ? 'bg-gray-100 text-gray-400 border border-gray-200 cursor-not-allowed'
                                    : 'btn-primary'
                                }`}
                              >
                                <Plus className="w-3.5 h-3.5" />
                                ตรวจวันนี้
                              </button>
                            </div>

                            {/* Day 1..31 status grid */}
                            <div className="overflow-x-auto pb-1">
                              <div className="grid grid-flow-col auto-cols-[30px] gap-1 w-max">
                                {dayNumbers.map(dayNum => {
                                  const dateKey = `${month}-${String(dayNum).padStart(2, '0')}`
                                  const log = row.dailyByDate?.[dateKey]
                                  const isToday = dateKey === todayStr
                                  const cellStyle = !log
                                    ? 'bg-white text-gray-400 border-gray-200 hover:border-sky-400 hover:text-sky-700'
                                    : log.status === 'pass'
                                    ? 'bg-emerald-500 text-white border-emerald-600'
                                    : log.status === 'repaired'
                                    ? 'bg-teal-500 text-white border-teal-600'
                                    : 'bg-red-500 text-white border-red-600'

                                  return (
                                    <button
                                      key={dateKey}
                                      type="button"
                                      disabled={row.isSuspended}
                                      onClick={() => {
                                        if (row.isSuspended) return
                                        const rowEquip = {
                                          _id: row.equipmentId,
                                          id: row.equipmentId,
                                          assetId: row.assetId,
                                          name: row.name,
                                          department: row.department
                                        }
                                        const latestInspObj = log ? {
                                          overallResult: log.status === 'fail' ? 'fail' : 'pass',
                                          submittedAt: row.latestSubmittedAt || `${dateKey}T00:00:00`,
                                          inspectorName: log.inspectorName || ''
                                        } : null
                                        if (isCrossDeptEquipment(user, rowEquip)) {
                                          setCrossDeptTarget({
                                            equipment: rowEquip,
                                            latestInspection: latestInspObj,
                                            alreadyChecked: Boolean(log),
                                            dateKey,
                                            dateLabel: dateKey
                                          })
                                          return
                                        }
                                        if (log) {
                                          setReinspectTarget({
                                            equipment: rowEquip,
                                            latestInspection: latestInspObj,
                                            dateKey,
                                            dateLabel: dateKey
                                          })
                                          return
                                        }
                                        navigate(`/inspection/new/${row.equipmentId}?date=${dateKey}`)
                                      }}
                                      title={
                                        log
                                          ? `${dateKey}: ${log.status === 'pass' ? 'ผ่าน' : log.status === 'repaired' ? 'ซ่อมแล้ว' : 'ไม่ผ่าน'} (${log.inspectorName || '-'})`
                                          : `${dateKey}: ยังไม่ตรวจ (คลิกเพื่อบันทึกผลตรวจ)`
                                      }
                                      className={`h-8 rounded-lg border text-[10px] font-bold flex flex-col items-center justify-center leading-none transition-all ${cellStyle} ${
                                        isToday ? 'ring-2 ring-blue-500 ring-offset-1' : ''
                                      } disabled:opacity-50 disabled:cursor-not-allowed`}
                                    >
                                      <span>{dayNum}</span>
                                      <span className="text-[9px] mt-0.5">
                                        {!log ? '·' : log.status === 'fail' ? '✗' : '✓'}
                                      </span>
                                    </button>
                                  )
                                })}
                              </div>
                            </div>
                          </div>
                        )
                      })}
                    </div>
                  </div>
                )
              })}
            </>
          )}
        </div>
      ) : activeTab === 'list' ? (
        loading && equipmentList.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-20 bg-white rounded-3xl border border-slate-200/80">
            <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-blue-600 mb-3" />
            <p className="text-slate-400 text-xs">กำลังโหลดรายการอุปกรณ์...</p>
          </div>
        ) : selectableEquip.length === 0 ? (
          <div className="bg-white rounded-3xl p-10 text-center border border-slate-200/80 shadow-xs space-y-3">
            <div className="w-14 h-14 bg-blue-50 text-blue-600 rounded-2xl flex items-center justify-center mx-auto">
              <Zap className="w-7 h-7" />
            </div>
            <h3 className="font-bold text-slate-900 text-base">ไม่พบรายการอุปกรณ์ตามตัวกรองที่เลือก</h3>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              ลองล้างคำค้นหาหรือเปลี่ยนตัวกรองสถานะเพื่อแสดงรายการทั้งหมดในขอบเขตแผนกของคุณ
            </p>
            {(search || pickerStatusFilter !== 'all' || pdSubFilter || pdZoneFilter || deptFilter) && (
              <button
                type="button"
                onClick={() => {
                  setSearch('')
                  setPickerStatusFilter('all')
                  setPdSubFilter('')
                  setPdZoneFilter('')
                  setDeptFilter('')
                }}
                className="px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold inline-flex items-center gap-1.5 hover:bg-slate-800 transition-colors"
              >
                <RotateCcw className="w-3.5 h-3.5" /> รีเซ็ตตัวกรอง
              </button>
            )}
          </div>
        ) : (
          <div className="space-y-3">
            <div className="flex items-center justify-between px-1 text-xs text-slate-500">
              <span>
                แสดง <strong className="text-slate-800">{selectableEquip.length}</strong> จาก {totalEquipCount} รายการ
                {isDeptScopedRep && allowCrossDeptPicker ? ' (รวมทุกแผนก — โหมดตรวจแทนฉุกเฉิน)' : ''}
              </span>
              <span className="hidden sm:inline">เดือนที่แสดงผล: {formatMonth(month)}</span>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5 sm:gap-4">
              {selectableEquip.map(eq => {
                const status = getEquipStatusInfo(eq)
                const eqPhotos = Array.isArray(eq.photos) ? eq.photos.filter(Boolean) : []
                const latestInspPhotos = status.latestInsp
                  ? getLatestInspectPhotosForItem(status.latestInsp)
                  : (latestPhotoByEquip.get(status.eqId) || [])
                const subLabel = formatPdLocationLabel(eq)
                const locationText =
                  [eq.location || eq.responsibleArea, subLabel].filter(Boolean).join(' · ') || eq.name || '-'
                const deptDisplay = getDeptName(eq.department)
                  ? `${eq.department} (${getDeptName(eq.department)})`
                  : (eq.department || '-')

                const noteBannerText = status.latestEdit?.editReason
                  ? `${status.latestEdit.editReason}${status.latestEdit.editedByName ? ` — โดย ${status.latestEdit.editedByName}` : ''}`
                  : (status.isRepaired
                      ? (status.latestInsp?.notes || status.latestInsp?.defectDescription || 'แก้ไขเรียบร้อยแล้ว')
                      : (status.latestInsp?.defectDescription || status.latestInsp?.notes || ''))

                const previewPhotos = eqPhotos.length > 0 ? eqPhotos : latestInspPhotos
                const previewLabel = eqPhotos.length > 0 ? 'รูปอุปกรณ์' : 'รูปการตรวจเช็คล่าสุด'

                return (
                  <div
                    key={status.eqId}
                    className={`rounded-3xl border p-4 sm:p-5 transition-all flex flex-col justify-between gap-3.5 ${
                      status.isSuspended
                        ? 'bg-slate-50/70 border-slate-200/80 shadow-xs'
                        : 'bg-white border-slate-200/90 shadow-xs hover:shadow-md hover:border-blue-200'
                    }`}
                  >
                    <div className="space-y-3">
                      {/* Card Header: Asset ID + Status Pill + Right Pill */}
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2 min-w-0">
                          <span className="text-lg font-extrabold text-slate-900 tracking-tight font-mono">
                            {eq.assetId}
                          </span>

                          {status.isSuspended ? (
                            <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-slate-200/80 text-slate-600">
                              <PowerOff className="w-3 h-3" /> งดใช้งาน
                            </span>
                          ) : status.isDefect ? (
                            <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-rose-50 text-rose-700 border border-rose-200">
                              <AlertTriangle className="w-3 h-3" /> พบปัญหา
                            </span>
                          ) : status.isRepaired ? (
                            <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                              <CheckCircle className="w-3 h-3" /> แก้ไขแล้ว
                            </span>
                          ) : status.isPassed ? (
                            <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                              <CheckCircle className="w-3 h-3" />
                              {status.isDaily && isCurrentMonthSelected ? 'ตรวจแล้ววันนี้' : 'ตรวจแล้ว'}
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-amber-50 text-amber-700 border border-amber-200">
                              <Clock className="w-3 h-3" />
                              {status.isDaily && status.entry?.count > 0
                                ? `ตรวจ ${status.entry.count} วัน (วันนี้ยังไม่ตรวจ)`
                                : 'ยังไม่ตรวจ'}
                            </span>
                          )}
                        </div>

                        {status.isSuspended ? (
                          <span className="text-[11px] font-semibold px-2.5 py-1 rounded-full bg-slate-100 text-slate-500 whitespace-nowrap flex-shrink-0">
                            งดใช้งานชั่วคราว
                          </span>
                        ) : status.isCrossDept ? (
                          <span className="text-[11px] font-semibold px-2.5 py-1 rounded-full bg-amber-50 text-amber-700 border border-amber-200 whitespace-nowrap flex-shrink-0">
                            ข้ามแผนก
                          </span>
                        ) : status.isDaily ? (
                          <span className="text-[11px] font-semibold px-2.5 py-1 rounded-full bg-blue-50 text-blue-700 border border-blue-200 whitespace-nowrap flex-shrink-0">
                            รายวัน ({status.entry?.datesSet?.size || 0} วัน)
                          </span>
                        ) : (
                          <span className="text-[11px] font-semibold px-2.5 py-1 rounded-full bg-slate-100 text-slate-600 whitespace-nowrap flex-shrink-0">
                            ปกติ
                          </span>
                        )}
                      </div>

                      {/* Location Row */}
                      <div className="flex items-start gap-1.5 text-sm">
                        <MapPin className="w-4 h-4 text-blue-600 mt-0.5 flex-shrink-0" />
                        <span className="text-slate-500 flex-shrink-0">สถานที่:</span>
                        <span className="font-semibold text-slate-800 break-words">{locationText}</span>
                      </div>

                      {/* Inner Light Gray Spec Box */}
                      <div className="bg-slate-50 border border-slate-100 rounded-2xl p-3.5 grid grid-cols-2 gap-x-4 gap-y-2.5 text-xs">
                        <div className="min-w-0">
                          <span className="text-slate-400">ประเภท:</span>
                          <p className="font-bold text-slate-800 mt-0.5 truncate">{eq.type || '-'}</p>
                        </div>
                        <div className="min-w-0">
                          <span className="text-slate-400">ชื่ออุปกรณ์:</span>
                          <p className="font-bold text-slate-800 mt-0.5 truncate">{eq.name || '-'}</p>
                        </div>
                        <div className="min-w-0">
                          <span className="text-slate-400">แผนก:</span>
                          <p className="font-bold text-slate-800 mt-0.5 truncate">{deptDisplay}</p>
                        </div>
                        <div className="min-w-0">
                          <span className="text-slate-400">หมายเลขเครื่องจักรหรืออุปกรณ์:</span>
                          <p className="font-bold text-slate-800 mt-0.5 truncate">{eq.serialNumber || '-'}</p>
                        </div>
                      </div>

                      {/* Optional Defect / Repair / Edit Note Highlight Card */}
                      {(noteBannerText || status.latestEdit) && (
                        <div
                          className={`rounded-2xl px-3.5 py-2.5 border text-xs ${
                            status.isDefect
                              ? 'bg-rose-50/75 border-rose-200/80 text-rose-900'
                              : 'bg-blue-50/75 border-blue-200/80 text-slate-800'
                          }`}
                        >
                          <div className="flex items-center gap-1.5 font-bold mb-0.5">
                            <Wrench className={`w-3.5 h-3.5 flex-shrink-0 ${status.isDefect ? 'text-rose-600' : 'text-blue-600'}`} />
                            <span>{status.isDefect ? 'บันทึกปัญหา / ข้อบกพร่อง:' : 'บันทึกการแก้ไข:'}</span>
                          </div>
                          <p className="text-slate-700 leading-relaxed break-words">
                            {noteBannerText || `แก้ไขผลตรวจล่าสุด ${formatDate(status.latestEdit?.editedAt)}`}
                          </p>
                        </div>
                      )}

                      {/* Responsible Person & Latest Check Line */}
                      <div className="space-y-1 text-xs text-slate-500 px-0.5">
                        <p className="truncate">
                          ผู้ดูแลรับผิดชอบ:{' '}
                          <span className="font-medium text-slate-800">{eq.responsiblePerson || '-'}</span>
                          {eq.responsiblePosition ? <span className="text-slate-500"> ({eq.responsiblePosition})</span> : null}
                        </p>
                        <p className="truncate">
                          ตรวจล่าสุด:{' '}
                          {status.latestInsp ? (
                            <>
                              <span className="font-medium text-slate-800">
                                {formatDate(status.latestInsp.submittedAt || status.latestInsp.createdAt || status.latestInsp.inspectionDate)}
                              </span>{' '}
                              โดย <span className="font-medium text-slate-800">{status.latestInsp.inspectorName || '-'}</span>
                            </>
                          ) : (
                            <span className="text-slate-400">ยังไม่มีประวัติในเดือนนี้</span>
                          )}
                        </p>
                      </div>

                      {/* Side-by-Side 2-Photo Pair */}
                      <InspectionPhotoPair
                        equipmentPhotos={eqPhotos}
                        latestInspectionPhotos={latestInspPhotos}
                        onPreview={(photos, label) =>
                          setPhotoViewer({
                            equipment: { assetId: eq.assetId, name: label, photos },
                            initialIndex: 0
                          })
                        }
                      />
                    </div>

                    {/* Footer Toolbar & Primary CTA */}
                    <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1">
                        {status.latestInsp && (
                          <button
                            type="button"
                            onClick={() => setSelected(status.latestInsp)}
                            className="p-2 rounded-xl text-slate-500 hover:text-blue-600 hover:bg-blue-50 transition-colors"
                            title="ดูรายละเอียดผลตรวจล่าสุด"
                          >
                            <Eye className="w-4 h-4" />
                          </button>
                        )}
                        {previewPhotos.length > 0 && (
                          <button
                            type="button"
                            onClick={() =>
                              setPhotoViewer({
                                equipment: { assetId: eq.assetId, name: previewLabel, photos: previewPhotos },
                                initialIndex: 0
                              })
                            }
                            className="p-2 rounded-xl text-slate-500 hover:text-blue-600 hover:bg-blue-50 transition-colors"
                            title="ขยายดูรูปภาพ"
                          >
                            <ZoomIn className="w-4 h-4" />
                          </button>
                        )}
                        {isAdmin && status.latestInsp && (
                          <>
                            <button
                              type="button"
                              onClick={() => setEditingItem(status.latestInsp)}
                              className="p-2 rounded-xl text-slate-500 hover:text-amber-600 hover:bg-amber-50 transition-colors"
                              title="แก้ไขผลตรวจ"
                            >
                              <Pencil className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                confirmAndDeleteInspection(status.latestInsp, () => {
                                  load()
                                  loadEquipment()
                                  if (activeTab === 'daily') loadDailySummary()
                                })
                              }
                              className="p-2 rounded-xl text-slate-500 hover:text-rose-600 hover:bg-rose-50 transition-colors"
                              title="ลบผลตรวจ"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </>
                        )}
                      </div>

                      {status.isSuspended ? (
                        <button
                          type="button"
                          disabled
                          className="px-4 py-2.5 rounded-xl bg-slate-100 text-slate-400 text-xs font-bold flex items-center gap-1.5 cursor-not-allowed whitespace-nowrap"
                        >
                          <PowerOff className="w-4 h-4" />
                          <span>งดใช้งานชั่วคราว</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleInspectEquipment(eq)}
                          className={`px-4 py-2.5 rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-xs transition-all whitespace-nowrap ${
                            status.checkedInPeriod
                              ? 'bg-slate-900 hover:bg-slate-800 text-white'
                              : 'bg-blue-600 hover:bg-blue-700 text-white shadow-blue-500/20'
                          }`}
                        >
                          {status.checkedInPeriod ? (
                            <>
                              <RotateCcw className="w-4 h-4" />
                              <span>ตรวจซ้ำ</span>
                            </>
                          ) : (
                            <>
                              <Check className="w-4 h-4" />
                              <span>ตรวจเช็คอุปกรณ์</span>
                            </>
                          )}
                        </button>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        )
      ) : loading ? (
        <div className="flex flex-col items-center justify-center py-20">
          <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-blue-600 mb-3" />
          <p className="text-gray-400 text-xs">กำลังโหลดประวัติการตรวจ...</p>
        </div>
      ) : filtered.length === 0 ? (
        <div className="bg-white rounded-3xl p-12 text-center border border-gray-200 shadow-sm space-y-3">
          <div className="w-16 h-16 bg-blue-50 text-blue-500 rounded-full flex items-center justify-center mx-auto">
            <Zap className="w-8 h-8" />
          </div>
          <h3 className="font-bold text-gray-800 text-base">ไม่พบข้อมูลการตรวจเช็คในเดือนนี้</h3>
          <p className="text-xs text-gray-500 max-w-md mx-auto">
            ท่านสามารถกดไปที่แท็บ "1. ตรวจเช็คอุปกรณ์" เพื่อเลือกอุปกรณ์และบันทึกผลการตรวจเช็คพร้อมรูปภาพได้ทันที
          </p>
          <button
            type="button"
            onClick={() => handleTabChange('list')}
            className="btn-primary text-xs py-2 px-4 rounded-xl inline-flex items-center gap-1.5 mt-2"
          >
            <Check className="w-4 h-4" /> ไปหน้าตรวจเช็คอุปกรณ์
          </button>
        </div>
      ) : (
        <>
          {/* Mobile Cards (sm:hidden) */}
          <div className="grid grid-cols-1 gap-3 sm:hidden">
            {filtered.map(item => {
              const assetId = item.equipmentAssetId || item.equipment?.assetId || '-'
              const name = item.equipmentName || item.equipment?.name || '-'
              const type = item.equipmentCategory || item.equipment?.type || '-'
              const area = item.responsibleArea || item.equipment?.location || '-'
              const inspector = item.inspectorName || '-'
              const editHistory = Array.isArray(item.editHistory) ? item.editHistory : []
              const latestEdit = editHistory.length > 0 ? editHistory[editHistory.length - 1] : null
              const equipPhotos = Array.isArray(item.equipment?.photos) ? item.equipment.photos.filter(Boolean) : []
              const latestInspPhotos = getLatestInspectPhotosForItem(item)

              return (
                <div
                  key={item._id || item.id}
                  onClick={() => setSelected(item)}
                  className="bg-white p-4 rounded-2xl border border-gray-200 shadow-sm space-y-3 active:scale-[0.99] transition-transform"
                >
                  <div className="flex items-start justify-between">
                    <div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-mono font-bold text-blue-700 text-sm">{assetId}</span>
                        {item.equipment?.assetId && item.equipment.assetId !== assetId && (
                          <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-amber-100 text-amber-800">
                            ปัจจุบัน: {item.equipment.assetId}
                          </span>
                        )}
                      </div>
                      <h4 className="font-semibold text-gray-900 text-sm leading-tight mt-0.5">{name}</h4>
                    </div>
                    <span className={`px-2.5 py-0.5 rounded-full text-xs font-bold ${
                      item.overallResult === 'pass'
                        ? 'bg-green-100 text-green-700'
                        : 'bg-red-100 text-red-700'
                    }`}>
                      {item.overallResult === 'pass' ? '✓ ผ่าน' : '✗ ไม่ผ่าน'}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-1.5 text-xs text-gray-600 bg-gray-50 p-2.5 rounded-xl">
                    <div><span className="text-gray-400">ประเภท:</span> <span className="font-medium text-gray-800">{type}</span></div>
                    <div>
                      <span className="text-gray-400">แผนก:</span>{' '}
                      <span className="font-medium text-gray-800">
                        {item.department}{formatPdLocationLabel(item.equipment) ? ` · ${formatPdLocationLabel(item.equipment)}` : ''}
                      </span>
                    </div>
                    <div><span className="text-gray-400">พื้นที่:</span> <span className="font-medium text-gray-800">{area}</span></div>
                    <div><span className="text-gray-400">ผู้ตรวจ:</span> <span className="font-medium text-gray-800">{inspector}</span></div>
                  </div>

                  <InspectionPhotoPair
                    equipmentPhotos={equipPhotos}
                    latestInspectionPhotos={latestInspPhotos}
                    onPreview={(photos, label) =>
                      setPhotoViewer({
                        equipment: { assetId, name: `${name} (${label})`, photos },
                        initialIndex: 0
                      })
                    }
                  />

                  {latestEdit && (
                    <div className="text-[11px] font-medium text-amber-800 bg-amber-50 border border-amber-200 rounded-xl px-2.5 py-1 flex items-center gap-1.5">
                      <History className="w-3 h-3 text-amber-600 flex-shrink-0" />
                      <span>แก้ไขล่าสุด: {formatDate(latestEdit.editedAt)} ({editHistory.length} ครั้ง)</span>
                    </div>
                  )}

                  <div className="flex items-center justify-between text-xs text-gray-400 pt-1">
                    <span>
                      {(item.inspectionFrequency === 'daily' || isDailyEquipment({ type }))
                        ? `รายวัน (${item.inspectionDate || formatDate(item.submittedAt)})`
                        : formatDate(item.submittedAt)}
                    </span>
                    <div className="flex items-center gap-2">
                      {isAdmin && (
                        <>
                          <button
                            type="button"
                            onClick={(e) => { e.stopPropagation(); setEditingItem(item) }}
                            className="p-1.5 text-amber-600 hover:bg-amber-50 rounded-lg transition-colors"
                            title="แก้ไขผลการตรวจ"
                            aria-label="แก้ไขผลการตรวจ"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation()
                              confirmAndDeleteInspection(item, () => {
                                load()
                                loadEquipment()
                                if (activeTab === 'daily') loadDailySummary()
                              })
                            }}
                            className="p-1.5 text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                            title="ลบผลการตรวจ"
                            aria-label="ลบผลการตรวจ"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </>
                      )}
                      <span className="text-blue-600 font-semibold flex items-center gap-1">
                        <Eye className="w-3.5 h-3.5" /> ดูผลตรวจ
                      </span>
                    </div>
                  </div>
                </div>
              )
            })}
          </div>

          {/* Desktop Table (hidden sm:block) */}
          <div className="hidden sm:block bg-white rounded-3xl border border-gray-200/80 shadow-sm overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="bg-gray-50/80 border-b border-gray-100 text-xs font-semibold text-gray-600">
                    <th className="px-5 py-3.5">รหัส / ชื่ออุปกรณ์ (5 ตัวแปร)</th>
                    <th className="px-4 py-3.5">ประเภทอุปกรณ์</th>
                    <th className="px-4 py-3.5">แผนก</th>
                    <th className="px-4 py-3.5">พื้นที่รับผิดชอบ</th>
                    <th className="px-4 py-3.5">ผู้ตรวจ</th>
                    <th className="px-4 py-3.5 text-center">ผลการตรวจ</th>
                    <th className="px-4 py-3.5 text-center">ภาพถ่าย</th>
                    <th className="px-4 py-3.5 text-right">จัดการ / ดูผล</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {filtered.map(item => {
                    const assetId = item.equipmentAssetId || item.equipment?.assetId || '-'
                    const name = item.equipmentName || item.equipment?.name || '-'
                    const type = item.equipmentCategory || item.equipment?.type || '-'
                    const area = item.responsibleArea || item.equipment?.location || '-'
                    const inspector = item.inspectorName || '-'
                    const editHistory = Array.isArray(item.editHistory) ? item.editHistory : []
                    const latestEdit = editHistory.length > 0 ? editHistory[editHistory.length - 1] : null
                    const equipPhotos = Array.isArray(item.equipment?.photos) ? item.equipment.photos.filter(Boolean) : []
                    const latestInspPhotos = getLatestInspectPhotosForItem(item)

                    return (
                      <tr key={item._id || item.id} className="hover:bg-blue-50/30 transition-colors">
                        <td className="px-5 py-3.5">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-mono font-bold text-blue-700 text-xs tracking-wider">{assetId}</span>
                            {item.equipment?.assetId && item.equipment.assetId !== assetId && (
                              <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-amber-100 text-amber-800">
                                ปัจจุบัน: {item.equipment.assetId}
                              </span>
                            )}
                          </div>
                          <div className="font-semibold text-gray-900 text-sm">{name}</div>
                          {latestEdit && (
                            <div
                              className="inline-flex items-center gap-1 mt-1 px-2 py-0.5 rounded-md bg-amber-50 border border-amber-200 text-amber-800 text-[10px] font-semibold"
                              title={`แก้ไขโดย ${latestEdit.editedBy || 'Admin'} (${editHistory.length} ครั้ง)`}
                            >
                              <History className="w-2.5 h-2.5 text-amber-600" />
                              แก้ไขเมื่อ {formatDate(latestEdit.editedAt)}
                            </div>
                          )}
                        </td>
                        <td className="px-4 py-3.5 text-xs text-gray-700 font-medium">
                          <div>{type}</div>
                          {(item.inspectionFrequency === 'daily' || isDailyEquipment({ type })) && (
                            <span className="inline-block mt-0.5 text-[10px] font-bold px-2 py-0.5 rounded-full bg-sky-50 text-sky-700 border border-sky-200">
                              รายวัน {item.inspectionDate ? `· ${item.inspectionDate}` : ''}
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3.5">
                          <span className="px-2 py-0.5 bg-blue-50 text-blue-700 font-semibold text-xs rounded-md border border-blue-200">
                            {item.department}
                          </span>
                          {item.isCrossDepartment && (
                            <div className="mt-1">
                              <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 border border-amber-300 whitespace-nowrap">
                                ข้ามแผนก ({item.inspectorDepartment || 'แผนกอื่น'})
                              </span>
                            </div>
                          )}
                          {formatPdLocationLabel(item.equipment) && (
                            <div className="text-[10px] font-semibold text-indigo-700 mt-0.5">
                              {formatPdLocationLabel(item.equipment)}
                            </div>
                          )}
                        </td>
                        <td className="px-4 py-3.5 text-xs text-gray-600">{area}</td>
                        <td className="px-4 py-3.5 text-xs font-medium text-gray-800">{inspector}</td>
                        <td className="px-4 py-3.5 text-center">
                          <span className={`inline-block px-2.5 py-0.5 text-xs font-bold rounded-full ${
                            item.overallResult === 'pass'
                              ? 'bg-green-100 text-green-700 border border-green-200'
                              : 'bg-red-100 text-red-700 border border-red-200'
                          }`}>
                            {item.overallResult === 'pass' ? '✓ ผ่าน' : '✗ ไม่ผ่าน'}
                          </span>
                        </td>
                        <td className="px-4 py-3.5 text-center">
                          <InspectionPhotoPair
                            compact
                            equipmentPhotos={equipPhotos}
                            latestInspectionPhotos={latestInspPhotos}
                            onPreview={(photos, label) =>
                              setPhotoViewer({
                                equipment: { assetId, name: `${name} (${label})`, photos },
                                initialIndex: 0
                              })
                            }
                          />
                        </td>
                        <td className="px-4 py-3.5 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            <button
                              onClick={() => setSelected(item)}
                              className="p-1.5 text-blue-600 hover:bg-blue-100/60 rounded-xl transition-colors"
                              title="ดูรายละเอียด"
                            >
                              <Eye className="w-4 h-4" />
                            </button>
                            {isAdmin && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => setEditingItem(item)}
                                  className="p-1.5 text-amber-600 hover:bg-amber-50 rounded-xl transition-colors"
                                  title="แก้ไขผลการตรวจ"
                                  aria-label="แก้ไขผลการตรวจ"
                                >
                                  <Pencil className="w-4 h-4" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    confirmAndDeleteInspection(item, () => {
                                      load()
                                      loadEquipment()
                                      if (activeTab === 'daily') loadDailySummary()
                                    })
                                  }
                                  className="p-1.5 text-red-600 hover:bg-red-50 rounded-xl transition-colors"
                                  title="ลบผลการตรวจ"
                                  aria-label="ลบผลการตรวจ"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
            <div className="px-5 py-3 text-xs text-gray-400 border-t border-gray-100">
              แสดงข้อมูลทั้งหมด {filtered.length} รายการ
            </div>
          </div>
        </>
      )}

      {/* Fullscreen Equipment Photo Viewer Modal */}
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
          const url = target.dateKey ? `/inspection/new/${id}?date=${target.dateKey}` : `/inspection/new/${id}`
          setCrossDeptTarget(null)
          if (target.alreadyChecked) {
            setReinspectTarget({ ...target, confirmedCrossDept: true })
            return
          }
          navigate(url, {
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
          const url = target.dateKey ? `/inspection/new/${id}?date=${target.dateKey}` : `/inspection/new/${id}`
          setReinspectTarget(null)
          navigate(url, {
            state: {
              confirmedReinspect: true,
              confirmedCrossDept: Boolean(target.confirmedCrossDept),
              crossDepartmentReason: target.crossDepartmentReason || ''
            }
          })
        }}
      />

      {/* Inspection Detail Modal */}
      {selected && (
        <InspectionDetailModal
          item={selected}
          latestInspectPhotos={getLatestInspectPhotosForItem(selected)}
          isAdmin={isAdmin}
          onPreviewPhoto={(photos, title) =>
            setPhotoViewer({
              equipment: {
                assetId: selected.equipmentAssetId || selected.equipment?.assetId || '-',
                name: title,
                photos
              },
              initialIndex: 0
            })
          }
          onEdit={(targetItem) => {
            setSelected(null)
            setEditingItem(targetItem)
          }}
          onDelete={(targetItem) =>
            confirmAndDeleteInspection(targetItem, () => {
              setSelected(null)
              load()
              loadEquipment()
              if (activeTab === 'daily') loadDailySummary()
            })
          }
          onClose={() => setSelected(null)}
        />
      )}

      {/* Admin Edit Inspection Modal */}
      {editingItem && (
        <InspectionEditModal
          item={editingItem}
          onClose={() => setEditingItem(null)}
          onSaved={() => {
            setEditingItem(null)
            load()
            loadEquipment()
            if (activeTab === 'daily') loadDailySummary()
          }}
        />
      )}
    </div>
  )
}
